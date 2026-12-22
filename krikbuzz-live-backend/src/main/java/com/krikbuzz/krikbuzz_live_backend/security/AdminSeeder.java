package com.krikbuzz.krikbuzz_live_backend.security;

import com.krikbuzz.krikbuzz_live_backend.config.AppProperties;
import com.krikbuzz.krikbuzz_live_backend.enums.AuthProvider;
import com.krikbuzz.krikbuzz_live_backend.enums.Role;
import com.krikbuzz.krikbuzz_live_backend.entity.User;
import com.krikbuzz.krikbuzz_live_backend.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/** Creates or updates the admin from ADMIN_EMAIL and ADMIN_PASSWORD. Safe to run on every instance. */
@Component
class AdminSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminSeeder.class);
    private static final int MIN_PASSWORD_LENGTH = 12;

    private final AppProperties props;
    private final UserRepository users;
    private final PasswordEncoder encoder;

    AdminSeeder(AppProperties props, UserRepository users, PasswordEncoder encoder) {
        this.props = props;
        this.users = users;
        this.encoder = encoder;
    }

    @Override
    public void run(ApplicationArguments args) {
        AppProperties.Admin admin = props.admin();
        if (admin.email() == null || admin.email().isBlank()) {
            log.warn("ADMIN_EMAIL is not set, so no admin account is created");
            return;
        }
        String password = admin.password();
        if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
            throw new IllegalStateException("ADMIN_PASSWORD must be at least " + MIN_PASSWORD_LENGTH + " characters");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalStateException("ADMIN_PASSWORD must be at most 72 bytes (a BCrypt limit)");
        }

        String email = admin.email().trim().toLowerCase(Locale.ROOT);
        Optional<User> existing = users.findByEmailIgnoreCase(email);

        if (existing.isEmpty()) {
            try {
                users.saveAndFlush(User.builder()
                        .email(email)
                        .passwordHash(encoder.encode(password))
                        .name("Administrator")
                        .role(Role.ADMIN)
                        .authProvider(AuthProvider.LOCAL)
                        .build());
                log.info("Admin account created for {}", email);
            } catch (DataIntegrityViolationException race) {
                log.info("Admin account was created by another instance");
            }
            return;
        }

        User user = existing.get();
        if (user.getRole() != Role.ADMIN || user.getAuthProvider() != AuthProvider.LOCAL) {
            // Never promote an existing account. Someone could have signed up with this email first.
            throw new IllegalStateException(
                    "ADMIN_EMAIL belongs to an existing non-admin or OAuth account. Use another email or delete that user.");
        }
        if (!encoder.matches(password, user.getPasswordHash())) {
            user.setPasswordHash(encoder.encode(password));
            users.save(user);
            log.info("Admin password updated from ADMIN_PASSWORD");
        }
    }
}