package com.example.bookingservice.security;

import feign.RequestInterceptor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

@Configuration
public class ForwardAuthorizationHeaderConfiguration {

    @Bean
    RequestInterceptor forwardAuthorizationHeader() {
        return requestTemplate -> {
            if (SecurityContextHolder.getContext().getAuthentication()
                    instanceof JwtAuthenticationToken authentication) {
                requestTemplate.header(
                        "Authorization",
                        "Bearer " + authentication.getToken().getTokenValue());
            } else {
                // Background threads (payment executor) have no SecurityContext;
                // fall back to the token captured when the task was scheduled.
                String forwarded = ServiceTokenHolder.get();
                if (forwarded != null) {
                    requestTemplate.header("Authorization", forwarded);
                }
            }
        };
    }
}
