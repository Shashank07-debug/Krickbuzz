package com.krikbuzz.krikbuzz_live_backend.controller;

import com.krikbuzz.krikbuzz_live_backend.dto.request.LoginRequest;
import com.krikbuzz.krikbuzz_live_backend.dto.request.OAuthExchangeRequest;
import com.krikbuzz.krikbuzz_live_backend.dto.request.SignupRequest;
import com.krikbuzz.krikbuzz_live_backend.dto.response.AuthResponse;
import com.krikbuzz.krikbuzz_live_backend.dto.response.UserDto;
import com.krikbuzz.krikbuzz_live_backend.security.OAuthLoginService;
import com.krikbuzz.krikbuzz_live_backend.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final OAuthLoginService oauthLoginService;

    public AuthController(AuthService authService, OAuthLoginService oauthLoginService) {
        this.authService = authService;
        this.oauthLoginService = oauthLoginService;
    }

    @PostMapping("/signup")
    public ResponseEntity<AuthResponse> signup(@Valid @RequestBody SignupRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.signup(request));
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    /** The frontend trades the one-time code from the Google redirect for the app token. */
    @PostMapping("/oauth/exchange")
    public AuthResponse exchange(@Valid @RequestBody OAuthExchangeRequest request) {
        return oauthLoginService.exchange(request.code());
    }

    @GetMapping("/me")
    public UserDto me() {
        return authService.me();
    }
}