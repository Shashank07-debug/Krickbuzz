package com.krikbuzz.krikbuzz_live_backend.simulator;

import java.util.*;

import com.krikbuzz.krikbuzz_live_backend.config.AppProperties;
import com.krikbuzz.krikbuzz_live_backend.entity.*;
import com.krikbuzz.krikbuzz_live_backend.enums.*;
import com.krikbuzz.krikbuzz_live_backend.repository.*;
import com.krikbuzz.krikbuzz_live_backend.service.BallRecorder;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.Delivery;
import com.krikbuzz.krikbuzz_live_backend.simulator.engine.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.domain.Sort;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
@ConditionalOnProperty(prefix = "krikbuzz.simulator", name = "enabled", havingValue = "true")
public class SimulatorService {

    /** In-memory position of one match. */
    private static final class Run {
        Roster roster;
        SimState state;
        final Deque<SimEvent> events = new ArrayDeque<>();
    }

    private static final Logger log = LoggerFactory.getLogger(SimulatorService.class);
    private final SimulatorGuard guard;
    private final AppProperties.Simulator config;
    private final MatchRepository matches;
    private final BallRepository balls;
    private final PlayerRepository players;
    private final BallRecorder recorder;
    private final Random rng = new Random();
    private final Map<String, Run> runs = new HashMap<>();

    public SimulatorService(AppProperties props, MatchRepository matches, BallRepository balls,
                            PlayerRepository players, BallRecorder recorder, SimulatorGuard guard) {
        this.config = props.simulator();
        this.matches = matches;
        this.balls = balls;
        this.players = players;
        this.recorder = recorder;
        this.guard = guard;
    }

    @Scheduled(fixedDelayString = "${krikbuzz.simulator.tick-ms:2000}")
    public void tick() {
        if (!guard.isActive()) {
            runs.clear();          // start fresh if this instance takes the lock later
            return;
        }
        for (Match match : matches.findAll(Sort.by("id"))) {
            try {
                play(match);
            } catch (RuntimeException e) {       // one broken match must not stop the others
                log.error("Simulator tick failed for match {}", match.getId(), e);
                Run run = runs.get(match.getId());
                if (run != null) run.state = null;
            }
        }
    }

    private void play(Match match) {
        String id = match.getId();
        Run run = runs.get(id);
        if (run == null) {
            recorder.setStatus(id, config.autostart() ? MatchStatus.LIVE : MatchStatus.PAUSED);
            run = new Run();
            runs.put(id, run);
        }
        for (SimCommand c : recorder.claimCommands(id)) {
            switch (c.getType()) {
                case START -> recorder.setStatus(id, MatchStatus.LIVE);
                case PAUSE -> recorder.setStatus(id, MatchStatus.PAUSED);
                case INJECT_EVENT -> run.events.add(SimEvent.valueOf(c.getPayload()));
            }
        }
        if (matches.findById(id).orElseThrow().getStatus() != MatchStatus.LIVE) return;

        if (run.state == null) {
            run.roster = loadRoster(match);
            run.state = restore(match, run.roster);
        }
        SimEvent event = run.events.peek();
        Delivery delivery = event == null
                ? BallGenerator.next(run.state, rng)
                : BallGenerator.forced(run.state, event, rng);
        Step step = run.state.apply(delivery, run.roster, config.oversPerInnings());
        recorder.record(id, step.ball());
        run.state = step.next();
        run.events.poll();
    }

    /** Replays the stored balls of the latest innings, so a restart continues exactly. */
    private SimState restore(Match match, Roster roster) {
        Ball last = balls.findTopByMatchIdOrderBySeqDesc(match.getId()).orElse(null);
        if (last == null) {
            return SimState.start(Math.max(1, match.getCurrentCycle()), 1, roster);
        }
        SimState s = SimState.start(last.getCycle(), last.getInnings(), roster);
        for (Ball b : balls.findByMatchIdAndCycleAndInningsOrderBySeqAsc(
                match.getId(), last.getCycle(), last.getInnings())) {
            boolean striker = !s.nonStriker().equals(b.getDismissed());
            Delivery d = new Delivery(b.getRunsBat(), b.getExtras(), b.isLegal(),
                    b.getExtraType(), b.getWicketType(), striker);
            s = s.apply(d, roster, config.oversPerInnings()).next();
        }
        return s;
    }

    private Roster loadRoster(Match m) {
        List<Player> a = players.findByTeamOrderByIdAsc(m.getTeamA());
        List<Player> b = players.findByTeamOrderByIdAsc(m.getTeamB());
        return new Roster(names(a), bowlers(a), names(b), bowlers(b));
    }

    private static List<String> names(List<Player> team) {
        return team.stream().map(Player::getName).toList();
    }

    private static List<String> bowlers(List<Player> team) {
        return team.stream()
                .filter(p -> p.getRole() == PlayerRole.BOWLER || p.getRole() == PlayerRole.ALL_ROUNDER)
                .map(Player::getName).toList();
    }
}