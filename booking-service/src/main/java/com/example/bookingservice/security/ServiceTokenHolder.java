package com.example.bookingservice.security;

/**
 * Carries the caller's Authorization header to threads that run outside a
 * request (the payment executor), where the SecurityContext is empty and
 * {@link ForwardAuthorizationHeaderConfiguration} would otherwise forward no
 * token at all. The value must be cleared once the background work finishes,
 * because executor threads are pooled and reused.
 */
public final class ServiceTokenHolder {

    private static final ThreadLocal<String> AUTHORIZATION = new ThreadLocal<>();

    private ServiceTokenHolder() {
    }

    public static void set(String authorization) {
        AUTHORIZATION.set(authorization);
    }

    public static String get() {
        return AUTHORIZATION.get();
    }

    public static void clear() {
        AUTHORIZATION.remove();
    }
}
