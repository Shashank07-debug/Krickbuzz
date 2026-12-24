package com.krikbuzz.krikbuzz_live_backend.simulator;

import java.util.*;

import com.krikbuzz.krikbuzz_live_backend.config.AppProperties;
import com.krikbuzz.krikbuzz_live_backend.entity.Ball;
import com.krikbuzz.krikbuzz_live_backend.entity.Match;
import com.krikbuzz.krikbuzz_live_backend.entity.Player;
import com.krikbuzz.krikbuzz_live_backend.entity.SimCommand;
import com.krikbuzz.krikbuzz_live_backend.enums.MatchStatus;
import com.krikbuzz.krikbuzz_live_backend.enums.PlayerRole;
import com.krikbuzz.krikbuzz_live_backend.enums.SimEvent;
import com.krikbuzz.krikbuzz_live_backend.repository.BallRepository;
import com.krikbuzz.krikbuzz_live_backend.repository.MatchRepository;
import com.krikbuzz.krikbuzz_live_backend.repository.PlayerRepository;
import com.krikbuzz.krikbuzz_live_backend.service.BallRecorder;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.Delivery;
import com.krikbuzz.krikbuzz_live_backend.simulator.engine.BallGenerator;
import com.krikbuzz.krikbuzz_live_backend.simulator.engine.Roster;
import com.krikbuzz.krikbuzz_live_backend.simulator.engine.SimState;
import com.krikbuzz.krikbuzz_live_backend.simulator.engine.Step;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
@ConditionalOnProperty(prefix = "krikbuzz.simulator", name = "enabled", havingValue = "true")
public class SimulatorService {

    private static final Logger log = LoggerFactory.getLogger(SimulatorService.class);
    private final SimulatorGuard guard;
    private final AppProperties.Simulator config;
    private final MatchRepository matches;
    private final BallRepository balls;
    private final PlayerRepository players;
    private final BallRecorder recorder;
    private final Random rng = new Random();
    private final Deque<SimEvent> events = new ArrayDeque<>();

    private Roster roster;
    private SimState state;
    private boolean started;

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
            started = false;      // start fresh if this instance takes the lock later
            state = null;
            return;
        }
        String id = config.matchId();
        try {
            Match match = matches.findById(id).orElse(null);
            if (match == null) {
                log.warn("Match {} not found. Check the seed migration", id);
                return;
            }
            if (!started) {
                recorder.setStatus(id, config.autostart() ? MatchStatus.LIVE : MatchStatus.PAUSED);
                started = true;
            }
            for (SimCommand c : recorder.claimCommands(id)) {
                switch (c.getType()) {
                    case START -> recorder.setStatus(id, MatchStatus.LIVE);
                    case PAUSE -> recorder.setStatus(id, MatchStatus.PAUSED);
                    case INJECT_EVENT -> events.add(SimEvent.valueOf(c.getPayload()));
                }
            }
            if (matches.findById(id).orElseThrow().getStatus() != MatchStatus.LIVE) {
                return;
            }
            if (state == null) {
                roster = loadRoster(match);
                state = restore(match);
            }
            SimEvent event = events.peek();
            Delivery delivery = event == null
                    ? BallGenerator.next(state, rng)
                    : BallGenerator.forced(state, event, rng);
            Step step = state.apply(delivery, roster, config.oversPerInnings());
            recorder.record(id, step.ball());
            state = step.next();
            events.poll();
        } catch (RuntimeException e) {
            log.error("Simulator tick failed", e);
            state = null;   // rebuild from the database on the next tick
        }
    }

    /** Replays the stored balls of the latest innings, so a restart continues exactly. */
    private SimState restore(Match match) {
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