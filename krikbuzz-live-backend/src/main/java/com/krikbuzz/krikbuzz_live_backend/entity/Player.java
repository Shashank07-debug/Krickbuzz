package com.krikbuzz.krikbuzz_live_backend.entity;

import com.krikbuzz.krikbuzz_live_backend.enums.PlayerRole;
import jakarta.persistence.*;
import lombok.*;


@Entity
@Table(name = "players")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor(access = AccessLevel.PRIVATE)
@Builder
public class Player {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 60)
    private String team;

    @Column(nullable = false, length = 80)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private PlayerRole role;

    @Column(name = "in_xi", nullable = false)
    private boolean inXi;
}