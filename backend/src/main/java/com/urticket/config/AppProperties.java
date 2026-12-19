package com.urticket.config;

import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Typed view of the "app:" section of application.yml. */
@ConfigurationProperties(prefix = "app")
public record AppProperties(Jwt jwt, Cors cors, Admin admin, Mail mail, String frontendUrl, BookingSettings booking,
                            Bank bank, RateLimit rateLimit) {

    public record Jwt(String secret, long expirationMinutes) {
    }

    public record Cors(List<String> allowedOrigins) {
    }

    public record Admin(String email, String password, String username) {
    }

    public record Mail(String from) {
    }

    /** testMode: demo accounts and free top-ups. Off unless asked for. */
    public record Bank(boolean testMode) {
    }

    public record RateLimit(boolean enabled) {
    }

    /** holdMinutes: how long seats stay held while the customer pays. */
    public record BookingSettings(int holdMinutes) {
    }
}
