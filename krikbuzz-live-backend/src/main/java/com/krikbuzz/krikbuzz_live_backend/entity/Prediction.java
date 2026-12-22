package com.krikbuzz.krikbuzz_live_backend.entity;

import com.krikbuzz.krikbuzz_live_backend.enums.Bucket;
import com.krikbuzz.krikbuzz_live_backend.enums.PredictionStatus;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "predictions")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor(access = AccessLevel.PRIVATE)
@Builder
public class Prediction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "match_id", nullable = false, length = 64)
    private String matchId;

    @Column(name = "sim_cycle", nullable = false)
    private int cycle;

    @Column(nullable = false)
    private int innings;

    @Column(name = "over_no", nullable = false)
    private int overNo;

    @Column(name = "over_index", nullable = false)
    private long overIndex;                      // unique with (user_id, match_id)

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Bucket bucket;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    @Builder.Default
    private PredictionStatus status = PredictionStatus.OPEN;

    @Column(nullable = false)
    @Builder.Default
    private int points = 0;

    private Boolean correct;                     // null until scored

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() { if (createdAt == null) createdAt = Instant.now(); }

    /** Idempotent guard: a scored prediction can never be scored again. */
    public void markScored(int awardedPoints, boolean exact) {
        if (status != PredictionStatus.OPEN) {
            throw new IllegalStateException("Prediction " + id + " is already scored");
        }
        this.status = PredictionStatus.SCORED;
        this.points = awardedPoints;
        this.correct = exact;
    }
}
