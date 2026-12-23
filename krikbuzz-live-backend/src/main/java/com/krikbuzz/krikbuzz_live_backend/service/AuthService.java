package com.krikbuzz.krikbuzz_live_backend.service;

import static java.nio.charset.StandardCharsets.UTF_8;

import com.krikbuzz.krikbuzz_live_backend.dto.request.LoginRequest;
import com.krikbuzz.krikbuzz_live_backend.dto.request.SignupRequest;
import com.krikbuzz.krikbuzz_live_backend.dto.response.AuthResponse;
import com.krikbuzz.krikbuzz_live_backend.dto.response.UserDto;
import com.krikbuzz.krikbuzz_live_backend.entity.User;
import com.krikbuzz.krikbuzz_live_backend.enums.AuthProvider;
import com.krikbuzz.krikbuzz_live_backend.enums.ErrorCode;
import com.krikbuzz.krikbuzz_live_backend.enums.Role;
import com.krikbuzz.krikbuzz_live_backend.error.BadRequestException;
import com.krikbuzz.krikbuzz_live_backend.error.ConflictException;
import com.krikbuzz.krikbuzz_live_backend.error.UnauthorizedException;
import com.krikbuzz.krikbuzz_live_backend.repository.UserRepository;
import com.krikbuzz.krikbuzz_live_backend.security.CurrentUser;
import com.krikbuzz.krikbuzz_live_backend.security.JwtService;
import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private static final int BCRYPT_MAX_BYTES = 72;

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final JwtService jwtService;
    /** Compared against when the email is unknown, so a missing account takes as long as a wrong password. */
    private final String dummyHash;

    public AuthService(UserRepository users, PasswordEncoder encoder, JwtService jwtService) {
        this.users = users;
        this.encoder = encoder;
        this.jwtService = jwtService;
        this.dummyHash = encoder.encode("not-a-real-password");
    }

    @Transactional
    public AuthResponse signup(SignupRequest request) {
        if (request.password().getBytes(UTF_8).length > BCRYPT_MAX_BYTES) {
            throw new BadRequestException("Password must be at most 72 bytes");
        }
        String email = normalize(request.email());
        if (users.existsByEmailIgnoreCase(email)) {
            throw emailTaken();
        }
        try {
            User user = users.saveAndFlush(User.builder()
                    .email(email)
                    .passwordHash(encoder.encode(request.password()))
                    .name(request.name().trim())
                    .role(Role.FAN)                       // the server decides the role, never the client
                    .authProvider(AuthProvider.LOCAL)
                    .build());
            return respond(user);
        } catch (DataIntegrityViolationException race) {
            throw emailTaken();                           // two signups with one email at the same moment
        }
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        if (request.password().getBytes(UTF_8).length > BCRYPT_MAX_BYTES) {
            throw invalidCredentials();
        }
        User user = users.findByEmailIgnoreCase(normalize(request.email()))
                .filter(u -> u.getAuthProvider() == AuthProvider.LOCAL && u.getPasswordHash() != null)
                .orElse(null);
        boolean matches = encoder.matches(request.password(), user != null ? user.getPasswordHash() : dummyHash);
        if (user == null || !matches) {
            throw invalidCredentials();                   // one message for "no such user" and "wrong password"
        }
        return respond(user);
    }

    @Transactional(readOnly = true)
    public UserDto me() {
        return users.findById(CurrentUser.requireId())
                .map(UserDto::from)
                .orElseThrow(() -> new UnauthorizedException(ErrorCode.UNAUTHORIZED, "Authentication required"));
    }

    private AuthResponse respond(User user) {
        return new AuthResponse(jwtService.issue(user), UserDto.from(user));
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static ConflictException emailTaken() {
        return new ConflictException(ErrorCode.EMAIL_ALREADY_REGISTERED, "An account with this email already exists");
    }

    private static UnauthorizedException invalidCredentials() {
        return new UnauthorizedException(ErrorCode.INVALID_CREDENTIALS, "Invalid email or password");
    }
}