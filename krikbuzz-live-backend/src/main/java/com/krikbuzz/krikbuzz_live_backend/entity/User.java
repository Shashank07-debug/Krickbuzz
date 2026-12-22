package com.krikbuzz.krikbuzz_live_backend.entity;

import com.krikbuzz.krikbuzz_live_backend.enums.AuthProvider;
import com.krikbuzz.krikbuzz_live_backend.enums.Role;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.Locale;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor(access = AccessLevel.PRIVATE)
@Builder
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 254)
    private String email;                       // stored lower-case

    @Column(name = "password_hash", length = 100)
    private String passwordHash;                // null for OAuth users

    @Column(nullable = false, length = 80)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Role role;                          // set by the server only

    @Enumerated(EnumType.STRING)
    @Column(name = "auth_provider", nullable = false, length = 16)
    private AuthProvider authProvider;

    @Column(name = "provider_subject", length = 128)
    private String providerSubject;             // the provider's user id, null for LOCAL

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    @PreUpdate
    void normalize() {
        email = email.toLowerCase(Locale.ROOT).trim();
        if (createdAt == null) createdAt = Instant.now();
    }
}