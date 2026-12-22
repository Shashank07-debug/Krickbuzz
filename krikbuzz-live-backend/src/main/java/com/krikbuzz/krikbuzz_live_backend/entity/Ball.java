package com.krikbuzz.krikbuzz_live_backend.entity;

import com.krikbuzz.krikbuzz_live_backend.enums.ExtraType;
import com.krikbuzz.krikbuzz_live_backend.enums.WicketType;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "balls")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor(access = AccessLevel.PRIVATE)
@Builder
public class Ball {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "match_id", nullable = false, length = 64)
    private String matchId;

    @Column(nullable = false)
    private long seq;                            // unique per match, assigned by BallRecorder

    @Column(name = "sim_cycle", nullable = false)
    private int cycle;

    @Column(nullable = false)
    private int innings;

    @Column(name = "over_no", nullable = false)
    private int overNo;                          // 1-based

    @Column(name = "over_index", nullable = false)
    private long overIndex;                      // global, never repeats across loops

    @Column(name = "ball_in_over", nullable = false)
    private int ballInOver;                      // legal balls completed in the over, 0 to 6

    @Column(nullable = false)
    private boolean legal;

    @Column(name = "runs_bat", nullable = false)
    private int runsBat;

    @Column(nullable = false)
    private int extras;

    @Column(length = 80)
    private String dismissed;

    @Enumerated(EnumType.STRING)
    @Column(name = "extra_type", length = 16)
    private ExtraType extraType;

    @Column(name = "is_wicket", nullable = false)
    private boolean wicket;

    @Enumerated(EnumType.STRING)
    @Column(name = "wicket_type", length = 16)
    private WicketType wicketType;

    @Column(nullable = false, length = 80)
    private String batter;

    @Column(name = "non_striker", nullable = false, length = 80)
    private String nonStriker;

    @Column(nullable = false, length = 80)
    private String bowler;

    @Column(length = 400)
    private String commentary;                   // filled in later by the async job

    @Embedded
    private ScoreSnapshot scoreAfter;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() { if (createdAt == null) createdAt = Instant.now(); }
}