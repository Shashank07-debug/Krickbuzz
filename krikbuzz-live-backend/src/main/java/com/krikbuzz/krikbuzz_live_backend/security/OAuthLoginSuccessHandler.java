package com.krikbuzz.krikbuzz_live_backend.security;

import com.krikbuzz.krikbuzz_live_backend.config.AppProperties;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(prefix = "krikbuzz.oauth", name = "enabled", havingValue = "true")
class OAuthLoginSuccessHandler implements AuthenticationSuccessHandler {

    private static final Logger log = LoggerFactory.getLogger(OAuthLoginSuccessHandler.class);

    private final OAuthLoginService service;
    private final String callbackUrl;

    OAuthLoginSuccessHandler(OAuthLoginService service, AppProperties props) {
        this.service = service;
        this.callbackUrl = props.frontendUrl().replaceAll("/+$", "") + "/auth/callback";
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
                                        Authentication authentication) throws IOException {
        String target;
        try {
            if (!(authentication.getPrincipal() instanceof OidcUser oidc)) {
                throw new OAuthLoginException("oauth_failed");
            }
            target = callbackUrl + "#code=" + service.createLoginCode(oidc);
        } catch (OAuthLoginException e) {
            log.warn("OAuth login refused: {}", e.reason());
            target = callbackUrl + "#error=" + e.reason();
        }
        // The session only existed to carry the OAuth state. The app is stateless after this.
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
        response.setHeader("Cache-Control", "no-store");
        response.sendRedirect(target);
    }
}