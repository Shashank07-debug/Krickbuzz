package com.krikbuzz.krikbuzz_live_backend.repository;

import java.time.Instant;

import com.krikbuzz.krikbuzz_live_backend.entity.OAuthLoginCode;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OAuthLoginCodeRepository extends JpaRepository<OAuthLoginCode, String> {

    /** Returns 1 only for the caller that used a valid, unused code. That makes a code single-use. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
           update OAuthLoginCode c set c.consumedAt = :now
           where c.codeHash = :hash and c.consumedAt is null and c.expiresAt > :now
           """)
    int consume(@Param("hash") String hash, @Param("now") Instant now);

    @Modifying
    @Query("delete from OAuthLoginCode c where c.expiresAt < :cutoff")
    int deleteExpiredBefore(@Param("cutoff") Instant cutoff);
}
