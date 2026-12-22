package com.krikbuzz.krikbuzz_live_backend.security;

import com.krikbuzz.krikbuzz_live_backend.config.AppProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@ConditionalOnProperty(prefix = "krikbuzz.oauth", name = "enabled", havingValue = "true")
class OAuth2LoginConfig {

    @Bean
    ClientRegistrationRepository clientRegistrationRepository(AppProperties props) {
        AppProperties.Oauth.Google google = props.oauth().google();
        if (google == null || isBlank(google.clientId()) || isBlank(google.clientSecret())) {
            throw new IllegalStateException(
                    "OAUTH_ENABLED=true needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET");
        }
        ClientRegistration registration = CommonOAuth2Provider.GOOGLE.getBuilder("google")
                .clientId(google.clientId())
                .clientSecret(google.clientSecret())
                .scope("openid", "profile", "email")
                .build();
        return new InMemoryClientRegistrationRepository(registration);
    }

    /** Only the two OAuth paths use sessions, and only for the few seconds of the login redirect. */
    @Bean
    @Order(1)
    SecurityFilterChain oauthChain(HttpSecurity http, ClientRegistrationRepository registrations,
                                   OAuthLoginSuccessHandler success, OAuthLoginFailureHandler failure) throws Exception {
        http
                .securityMatcher("/oauth2/**", "/login/oauth2/**")
                .authorizeHttpRequests(a -> a.anyRequest().permitAll())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED))
                .oauth2Login(o -> o.successHandler(success).failureHandler(failure));
        return http.build();
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
