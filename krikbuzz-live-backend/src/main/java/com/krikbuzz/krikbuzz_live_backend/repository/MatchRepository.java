package com.krikbuzz.krikbuzz_live_backend.repository;


import com.krikbuzz.krikbuzz_live_backend.entity.Match;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface MatchRepository extends JpaRepository<Match, String> {

    /** SELECT ... FOR UPDATE. BallRecorder uses this so only one writer advances seq. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from Match m where m.id = :id")
    Optional<Match> findByIdForUpdate(@Param("id") String id);

    /** SELECT ... FOR SHARE on PostgreSQL. PredictionService uses this to avoid the lock race. */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select m from Match m where m.id = :id")
    Optional<Match> findByIdForShare(@Param("id") String id);
}
