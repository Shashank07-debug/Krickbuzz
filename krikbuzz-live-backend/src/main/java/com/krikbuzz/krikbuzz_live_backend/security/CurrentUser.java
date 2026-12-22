package com.krikbuzz.krikbuzz_live_backend.security;


import java.util.Optional;

import com.krikbuzz.krikbuzz_live_backend.enums.ErrorCode;
import com.krikbuzz.krikbuzz_live_backend.error.UnauthorizedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/** Reads the logged-in user from the JWT. Services call this, controllers do not parse tokens. */
public final class CurrentUser {

    private CurrentUser() {
    }

    public static Optional<Long> id() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken token) {
            return Optional.of(Long.parseLong(token.getToken().getSubject()));
        }
        return Optional.empty();
    }

    public static long requireId() {
        return id().orElseThrow(() -> new UnauthorizedException(ErrorCode.UNAUTHORIZED, "Authentication required"));
    }

    public static boolean isAdmin() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
    }
}
