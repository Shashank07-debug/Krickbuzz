package com.krikbuzz.krikbuzz_live_backend.service;

import java.time.Instant;
import java.util.List;

import com.krikbuzz.krikbuzz_live_backend.entity.Ball;
import com.krikbuzz.krikbuzz_live_backend.entity.Match;
import com.krikbuzz.krikbuzz_live_backend.entity.SimCommand;
import com.krikbuzz.krikbuzz_live_backend.enums.MatchStatus;
import com.krikbuzz.krikbuzz_live_backend.repository.BallRepository;
import com.krikbuzz.krikbuzz_live_backend.repository.MatchRepository;
import com.krikbuzz.krikbuzz_live_backend.repository.SimCommandRepository;
import com.krikbuzz.krikbuzz_live_backend.simulator.engine.BallFacts;
import com.krikbuzz.krikbuzz_live_backend.websocket.BallSaved;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BallRecorder {

    private final MatchRepository matches;
    private final BallRepository balls;
    private final SimCommandRepository commands;
    private final ApplicationEventPublisher events;

    public BallRecorder(MatchRepository matches, BallRepository balls,
                        SimCommandRepository commands, ApplicationEventPublisher events) {
        this.matches = matches;
        this.balls = balls;
        this.commands = commands;
        this.events = events;
    }

    @Transactional
    public Ball record(String matchId, BallFacts f) {
        Match match = matches.findByIdForUpdate(matchId).orElseThrow();
        long seq = match.getLastSeq() + 1;

        Ball ball = balls.save(Ball.builder()
                .matchId(matchId).seq(seq)
                .cycle(f.cycle()).innings(f.innings()).overNo(f.overNo())
                .overIndex(f.overIndex()).ballInOver(f.ballInOver())
                .legal(f.legal()).runsBat(f.runsBat()).extras(f.extras()).extraType(f.extraType())
                .wicket(f.wicket()).wicketType(f.wicketType()).dismissed(f.dismissed())
                .batter(f.batter()).nonStriker(f.nonStriker()).bowler(f.bowler())
                .scoreAfter(f.scoreAfter().toSnapshot())
                .build());

        match.setLastSeq(seq);
        match.setCurrentCycle(f.cycle());
        match.setCurrentInnings(f.innings());
        match.setCurrentOver(f.overNo());
        match.setCurrentOverIndex(f.overIndex());

        events.publishEvent(new BallSaved(ball));   // sent to sockets only after commit
        return ball;
    }

    @Transactional
    public void setStatus(String matchId, MatchStatus status) {
        matches.findByIdForUpdate(matchId).orElseThrow().setStatus(status);
    }

    /** Returns the pending commands and marks them used. */
    @Transactional
    public List<SimCommand> claimCommands(String matchId) {
        return commands.findByMatchIdAndConsumedAtIsNullOrderByIdAsc(matchId).stream()
                .filter(c -> commands.markConsumed(c.getId(), Instant.now()) == 1)
                .toList();
    }
}