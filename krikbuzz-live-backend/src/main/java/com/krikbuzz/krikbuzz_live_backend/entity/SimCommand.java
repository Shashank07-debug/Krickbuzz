package com.krikbuzz.krikbuzz_live_backend.entity;

import com.krikbuzz.krikbuzz_live_backend.enums.SimCommandType;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "sim_commands")
@Getter @Setter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor(access = AccessLevel.PRIVATE)
@Builder
public class SimCommand {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "match_id", nullable = false, length = 64)
    private String matchId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private SimCommandType type;

    @Column(length = 200)
    private String payload;                      // e.g. "WICKET", plain text, no JSON column

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "consumed_at")
    private Instant consumedAt;

    @PrePersist
    void onCreate() { if (createdAt == null) createdAt = Instant.now(); }
}