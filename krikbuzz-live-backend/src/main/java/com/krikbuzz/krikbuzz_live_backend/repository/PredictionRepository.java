package com.krikbuzz.krikbuzz_live_backend.repository;


import com.krikbuzz.krikbuzz_live_backend.entity.Prediction;
import com.krikbuzz.krikbuzz_live_backend.enums.PredictionStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface PredictionRepository extends JpaRepository<Prediction, Long> {

    boolean existsByUser_IdAndMatchIdAndOverIndex(Long userId, String matchId, long overIndex);

    List<Prediction> findByMatchIdAndOverIndexAndStatus(String matchId, long overIndex, PredictionStatus status);

    /** Finished overs that still have OPEN rows: the reconciler scores these after a crash. */
    @Query("""
           select distinct p.overIndex from Prediction p
           where p.matchId = :matchId and p.status = :status and p.overIndex <= :lastFinishedOverIndex
           order by p.overIndex
           """)
    List<Long> findOverIndexesToScore(@Param("matchId") String matchId,
                                      @Param("status") PredictionStatus status,
                                      @Param("lastFinishedOverIndex") long lastFinishedOverIndex);

    /** Rank = row number in the service. Ties break on the earliest first prediction. */
    @Query("""
           select u.name as name,
                  sum(p.points) as points,
                  sum(case when p.correct = true then 1 else 0 end) as correct,
                  min(p.createdAt) as firstPredictionAt
           from Prediction p join p.user u
           where p.matchId = :matchId and p.status = :status
           group by u.id, u.name
           order by sum(p.points) desc, min(p.createdAt) asc
           """)
    List<LeaderboardRow> leaderboard(@Param("matchId") String matchId,
                                     @Param("status") PredictionStatus status,
                                     Pageable page);

    interface LeaderboardRow {
        String getName();
        Long getPoints();
        Long getCorrect();
        Instant getFirstPredictionAt();
    }
}