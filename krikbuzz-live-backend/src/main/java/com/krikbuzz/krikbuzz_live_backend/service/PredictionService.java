package com.krikbuzz.krikbuzz_live_backend.service;

import java.util.*;

import com.krikbuzz.krikbuzz_live_backend.config.AppProperties;
import com.krikbuzz.krikbuzz_live_backend.entity.*;
import com.krikbuzz.krikbuzz_live_backend.enums.*;
import com.krikbuzz.krikbuzz_live_backend.error.*;
import com.krikbuzz.krikbuzz_live_backend.repository.*;
import com.krikbuzz.krikbuzz_live_backend.security.CurrentUser;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PredictionService {

    public record Row(int rank, String name, long points, long correct) {
    }

    private final PredictionRepository predictions;
    private final MatchRepository matches;
    private final BallRepository balls;
    private final UserRepository users;
    private final AppProperties props;

    public PredictionService(PredictionRepository predictions, MatchRepository matches,
                             BallRepository balls, UserRepository users, AppProperties props) {
        this.predictions = predictions;
        this.matches = matches;
        this.balls = balls;
        this.users = users;
        this.props = props;
    }

    @Transactional
    public void predict(String matchId, int innings, int over, String bucketText) {
        Bucket bucket = Bucket.fromLabel(bucketText)
                .orElseThrow(() -> new BadRequestException("bucket must be 0-5, 6-10 or 11+"));
        int overs = props.simulator().oversPerInnings();
        if (innings < 1 || innings > 2 || over < 1 || over > overs) {
            throw new BadRequestException("Invalid innings or over");
        }
        Match match = matches.findByIdForShare(matchId)
                .orElseThrow(() -> new BadRequestException("Unknown match"));
        long current = match.getCurrentOverIndex();
        int cycle = Math.max(1, match.getCurrentCycle());
        long target = OverIndex.of(cycle, innings, over, overs);
        if (target <= current) {                       // may mean the next loop
            cycle++;
            target = OverIndex.of(cycle, innings, over, overs);
        }
        if (target - current > 2) {
            throw new ConflictException(ErrorCode.PREDICTION_LOCKED, "This over is not open for predictions");
        }
        long userId = CurrentUser.requireId();
        if (predictions.existsByUser_IdAndMatchIdAndOverIndex(userId, matchId, target)) {
            throw new ConflictException(ErrorCode.ALREADY_PREDICTED, "You already predicted this over");
        }
        predictions.saveAndFlush(Prediction.builder()
                .user(users.getReferenceById(userId))
                .matchId(matchId).cycle(cycle).innings(innings).overNo(over)
                .overIndex(target).bucket(bucket)
                .build());
    }

    @Scheduled(fixedDelay = 1000)
    @Transactional
    public void scoreFinishedOvers() {
        String matchId = props.simulator().matchId();
        Ball last = balls.findTopByMatchIdOrderBySeqDesc(matchId).orElse(null);
        if (last == null) return;
        long finished = last.isLegal() && last.getBallInOver() == 6
                ? last.getOverIndex() : last.getOverIndex() - 1;
        for (long index : predictions.findOverIndexesToScore(matchId, PredictionStatus.OPEN, finished)) {
            int runs = (int) balls.sumRunsInOver(matchId, index);
            for (Prediction p : predictions.findByMatchIdAndOverIndexAndStatus(matchId, index, PredictionStatus.OPEN)) {
                BucketScorer.Result r = BucketScorer.score(p.getBucket(), runs);
                p.markScored(r.points(), r.exact());
            }
        }
    }

    @Transactional(readOnly = true)
    public List<Row> leaderboard(String matchId) {
        List<Row> rows = new ArrayList<>();
        for (var r : predictions.leaderboard(matchId, PredictionStatus.SCORED, PageRequest.ofSize(100))) {
            rows.add(new Row(rows.size() + 1, r.getName(), r.getPoints(), r.getCorrect()));
        }
        return rows;
    }
}
