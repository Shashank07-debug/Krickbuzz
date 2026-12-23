package com.krikbuzz.krikbuzz_live_backend.repository;

import com.krikbuzz.krikbuzz_live_backend.entity.Ball;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface BallRepository extends JpaRepository<Ball, Long> {

    /** Replay and GET /balls?since=. Pass PageRequest.ofSize(500) to page long gaps. */
    List<Ball> findByMatchIdAndSeqGreaterThanOrderBySeqAsc(String matchId, long seq, Pageable page);

    Optional<Ball> findTopByMatchIdOrderBySeqDesc(String matchId);

    List<Ball> findByMatchIdAndOverIndexOrderBySeqAsc(String matchId, long overIndex);

    boolean existsByMatchIdAndOverIndex(String matchId, long overIndex);

    /** Over total includes extras, as the blueprint requires. */
    @Query("""
           select coalesce(sum(b.runsBat + b.extras), 0)
           from Ball b
           where b.matchId = :matchId and b.overIndex = :overIndex
           """)
    long sumRunsInOver(@Param("matchId") String matchId, @Param("overIndex") long overIndex);

    /** Async commentary writes only this column, so it never reloads or overwrites the ball. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Ball b set b.commentary = :text where b.matchId = :matchId and b.seq = :seq")
    int updateCommentary(@Param("matchId") String matchId, @Param("seq") long seq, @Param("text") String text);

    List<Ball> findByMatchIdAndCycleAndInningsOrderBySeqAsc(String matchId, int cycle, int innings);
}
