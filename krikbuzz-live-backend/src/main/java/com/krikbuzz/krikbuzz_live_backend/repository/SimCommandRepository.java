package com.krikbuzz.krikbuzz_live_backend.repository;


import com.krikbuzz.krikbuzz_live_backend.entity.SimCommand;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface SimCommandRepository extends JpaRepository<SimCommand, Long> {

    List<SimCommand> findByMatchIdAndConsumedAtIsNullOrderByIdAsc(String matchId);

    /** Returns 1 only for the caller that claimed it, so a command runs once. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update SimCommand c set c.consumedAt = :at where c.id = :id and c.consumedAt is null")
    int markConsumed(@Param("id") Long id, @Param("at") Instant at);
}