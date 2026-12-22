package com.krikbuzz.krikbuzz_live_backend.repository;

import com.krikbuzz.krikbuzz_live_backend.entity.User;
import com.krikbuzz.krikbuzz_live_backend.enums.AuthProvider;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    Optional<User> findByAuthProviderAndProviderSubject(AuthProvider provider, String subject);
}