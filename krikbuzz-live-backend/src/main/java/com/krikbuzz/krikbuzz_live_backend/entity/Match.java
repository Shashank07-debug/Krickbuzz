package com.krikbuzz.krikbuzz_live_backend.entity;

import com.krikbuzz.krikbuzz_live_backend.enums.MatchStatus;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "matches")
@Getter
@Setter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor(access = AccessLevel.PRIVATE)
@Builder
public class Match {

    @Id
    @Column(length = 64)
    private String id;                           // "demo"

    @Column(name = "team_a", nullable = false, length = 60)
    private String teamA;

    @Column(name = "team_b", nullable = false, length = 60)
    private String teamB;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private MatchStatus status;

    @Column(name = "current_cycle", nullable = false)
    private int currentCycle;

    @Column(length = 80)
    private String striker;

    @Column(name = "non_striker", length = 80)
    private String nonStriker;

    @Column(length = 80)
    private String bowler; // starts at 1, +1 each loop

    @Column(name = "current_innings", nullable = false)
    private int currentInnings;

    @Column(name = "current_over", nullable = false)
    private int currentOver;                     // 1-based

    /**
     * Over index of the last saved ball. An over counts as started once
     * overIndex <= currentOverIndex. BallRecorder updates this in the same
     * transaction as the ball insert, and predictions read it under FOR SHARE.
     */
    @Column(name = "current_over_index", nullable = false)
    private long currentOverIndex;

    @Column(name = "last_seq", nullable = false)
    private long lastSeq;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() { if (createdAt == null) createdAt = Instant.now(); }
}
