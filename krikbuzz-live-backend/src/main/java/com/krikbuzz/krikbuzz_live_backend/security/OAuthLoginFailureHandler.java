package com.krikbuzz.krikbuzz_live_backend.security;

import com.krikbuzz.krikbuzz_live_backend.config.AppProperties;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.authentication.AuthenticationFailureHandler;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(prefix = "krikbuzz.oauth", name = "enabled", havingValue = "true")
class OAuthLoginFailureHandler implements AuthenticationFailureHandler {

    private static final Logger log = LoggerFactory.getLogger(OAuthLoginFailureHandler.class);

    private final String callbackUrl;

    OAuthLoginFailureHandler(AppProperties props) {
        this.callbackUrl = props.frontendUrl().replaceAll("/+$", "") + "/auth/callback";
    }

    @Override
    public void onAuthenticationFailure(HttpServletRequest request, HttpServletResponse response,
                                        AuthenticationException exception) throws IOException {
        log.warn("OAuth login failed: {}", exception.getClass().getSimpleName());
        response.sendRedirect(callbackUrl + "#error=oauth_failed");
    }
}
