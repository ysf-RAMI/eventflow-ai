package com.eventflow.gateway.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.web.server.SecurityWebFilterChain;

/**
 * Gateway security.
 *
 * <p>Public event reads and health checks are available without a token. Protected routes
 * require a valid Keycloak JWT, and {@code /internal/**} is never reachable through the gateway.
 */
@Configuration
@EnableWebFluxSecurity
public class SecurityConfig {

    @Bean
    SecurityWebFilterChain securityWebFilterChain(ServerHttpSecurity http) {
        return http
                .csrf(ServerHttpSecurity.CsrfSpec::disable)
                .authorizeExchange(ex -> ex
                        .pathMatchers("/internal/**").denyAll()
                        .pathMatchers("/actuator/health/**", "/actuator/info").permitAll()
                        .pathMatchers("/swagger-ui.html", "/swagger-ui/**", "/webjars/**", "/v3/api-docs/**",
                                "/catalog/v3/api-docs", "/inventory/v3/api-docs",
                                "/booking/v3/api-docs", "/payment/v3/api-docs",
                                "/ai-agent/v3/api-docs").permitAll()
                        .pathMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .pathMatchers(HttpMethod.GET, "/api/bookings/event/**").hasRole("ADMIN")
                        .pathMatchers("/api/bookings/**").hasRole("CUSTOMER")
                        .pathMatchers(HttpMethod.GET, "/api/events/**").permitAll()
                        .pathMatchers(HttpMethod.POST, "/api/events/**").hasRole("ADMIN")
                        .pathMatchers(HttpMethod.PUT, "/api/events/**").hasRole("ADMIN")
                        .pathMatchers(HttpMethod.PATCH, "/api/events/**").hasRole("ADMIN")
                        .pathMatchers(HttpMethod.DELETE, "/api/events/**").hasRole("ADMIN")
                        .pathMatchers(HttpMethod.GET, "/api/seats/**", "/api/inventory/**").permitAll()
                        .pathMatchers("/api/holds/**").hasRole("CUSTOMER")
                        .pathMatchers(HttpMethod.POST, "/api/agent/chat").permitAll()
                        .pathMatchers(HttpMethod.GET, "/api/agent/policies/**").permitAll()
                        .pathMatchers("/api/agent/**").authenticated()
                        .anyExchange().authenticated())
                .oauth2ResourceServer(oauth -> oauth.jwt(jwt ->
                        jwt.jwtAuthenticationConverter(new KeycloakRoleConverter())))
                .build();
    }
}
