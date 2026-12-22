package com.krikbuzz.krikbuzz_live_backend.security;


import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;

import com.krikbuzz.krikbuzz_live_backend.dto.response.AuthResponse;
import com.krikbuzz.krikbuzz_live_backend.dto.response.UserDto;
import com.krikbuzz.krikbuzz_live_backend.entity.OAuthLoginCode;
import com.krikbuzz.krikbuzz_live_backend.entity.User;
import com.krikbuzz.krikbuzz_live_backend.enums.AuthProvider;
import com.krikbuzz.krikbuzz_live_backend.enums.ErrorCode;
import com.krikbuzz.krikbuzz_live_backend.enums.Role;
import com.krikbuzz.krikbuzz_live_backend.error.UnauthorizedException;
import com.krikbuzz.krikbuzz_live_backend.repository.OAuthLoginCodeRepository;
import com.krikbuzz.krikbuzz_live_backend.repository.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OAuthLoginService {

    private static final Duration CODE_TTL = Duration.ofSeconds(60);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final OAuthLoginCodeRepository codes;
    private final JwtService jwtService;

    public OAuthLoginService(UserRepository users, OAuthLoginCodeRepository codes, JwtService jwtService) {
        this.users = users;
        this.codes = codes;
        this.jwtService = jwtService;
    }

    /** Called by the success handler. Returns the raw one-time code, or throws OAuthLoginException. */
    @Transactional
    String createLoginCode(OidcUser oidc) {
        String email = oidc.getEmail();
        if (email == null || email.isBlank()) {
            throw new OAuthLoginException("no_email");
        }
        if (!Boolean.TRUE.equals(oidc.getEmailVerified())) {
            throw new OAuthLoginException("email_unverified");
        }

        User user = users.findByAuthProviderAndProviderSubject(AuthProvider.GOOGLE, oidc.getSubject())
                .orElseGet(() -> register(oidc, email));

        byte[] raw = new byte[32];
        RANDOM.nextBytes(raw);
        String code = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        codes.save(OAuthLoginCode.builder()
                .codeHash(Hashing.sha256Hex(code))
                .userId(user.getId())
                .expiresAt(Instant.now().plus(CODE_TTL))
                .build());
        return code;
    }

    /** POST /api/auth/oauth/exchange calls this. A code works once, within 60 seconds. */
    @Transactional
    public AuthResponse exchange(String code) {
        String hash = Hashing.sha256Hex(code);
        if (codes.consume(hash, Instant.now()) != 1) {
            throw new UnauthorizedException(ErrorCode.INVALID_CODE, "Invalid or expired code");
        }
        OAuthLoginCode saved = codes.findById(hash)
                .orElseThrow(() -> new UnauthorizedException(ErrorCode.INVALID_CODE, "Invalid or expired code"));
        User user = users.findById(saved.getUserId())
                .orElseThrow(() -> new UnauthorizedException(ErrorCode.INVALID_CODE, "Invalid or expired code"));
        return new AuthResponse(jwtService.issue(user), UserDto.from(user));
    }

    @Scheduled(fixedDelayString = "PT10M", initialDelayString = "PT1M")
    @Transactional
    void cleanUpOldCodes() {
        codes.deleteExpiredBefore(Instant.now().minus(Duration.ofDays(1)));
    }

    private User register(OidcUser oidc, String email) {
        // We never link a Google login to an account that already uses this email. That blocks account takeover.
        if (users.existsByEmailIgnoreCase(email)) {
            throw new OAuthLoginException("email_in_use");
        }
        String name = oidc.getFullName() != null && !oidc.getFullName().isBlank()
                ? oidc.getFullName() : email.substring(0, email.indexOf('@'));
        try {
            return users.saveAndFlush(User.builder()
                    .email(email)
                    .name(name.length() > 80 ? name.substring(0, 80) : name)
                    .role(Role.FAN)
                    .authProvider(AuthProvider.GOOGLE)
                    .providerSubject(oidc.getSubject())
                    .build());
        } catch (DataIntegrityViolationException race) {
            throw new OAuthLoginException("email_in_use");
        }
    }
}
