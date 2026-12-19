package com.urticket.config;

import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.time.Duration;
import java.util.HexFormat;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import com.urticket.common.RateLimiter;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Slows down password and PIN guessing, and mass sign-ups, per IP address.
 * Limits are generous because many phone customers can share one address.
 * One login also has a stricter limit of its own in UserController.
 */
@Configuration
public class RateLimitConfig implements WebMvcConfigurer {

    private final RateLimiter limiter;

    public RateLimitConfig(RateLimiter limiter) {
        this.limiter = limiter;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        // Only failed tries count here.
        registry.addInterceptor(new Limit("login", 30, Duration.ofMinutes(15), true))
                .addPathPatterns("/api/auth/login");
        registry.addInterceptor(new Limit("pin", 30, Duration.ofMinutes(15), true))
                .addPathPatterns("/api/bank/payments/*/pay", "/api/bank/account", "/api/bank/account/*");
        // Every request counts here.
        registry.addInterceptor(new Limit("register", 20, Duration.ofHours(1), false))
                .addPathPatterns("/api/auth/register");
        registry.addInterceptor(new Limit("reset", 20, Duration.ofHours(1), false))
                .addPathPatterns("/api/auth/forgot-password", "/api/auth/reset-password");
        registry.addInterceptor(new Limit("open-account", 10, Duration.ofHours(1), false))
                .addPathPatterns("/api/bank/accounts");
        registry.addInterceptor(new Limit("recipient", 60, Duration.ofHours(1), false))
                .addPathPatterns("/api/bank/account/recipient");
    }

    private final class Limit implements HandlerInterceptor {
        private final String name;
        private final int max;
        private final Duration per;
        private final boolean failuresOnly;

        Limit(String name, int max, Duration per, boolean failuresOnly) {
            this.name = name;
            this.max = max;
            this.per = per;
            this.failuresOnly = failuresOnly;
        }

        @Override
        public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) {
            if ("POST".equals(req.getMethod())) limiter.acquire(key(req), max, per);
            return true;
        }

        /** The attempt is counted first and taken back on success, so parallel guesses can't slip through. */
        @Override
        public void afterCompletion(HttpServletRequest req, HttpServletResponse res, Object handler, Exception ex) {
            if (failuresOnly && "POST".equals(req.getMethod()) && res.getStatus() < 300) limiter.release(key(req));
        }

        private String key(HttpServletRequest req) {
            return name + "|" + clientAddress(req);
        }
    }

    /** IPv6 customers get a whole /64 block of addresses, so the block counts as one. */
    public static String clientAddress(HttpServletRequest req) {
        String ip = req.getRemoteAddr();
        if (ip == null || ip.indexOf(':') < 0) return String.valueOf(ip);
        try {
            return InetAddress.getByName(ip) instanceof Inet6Address a
                    ? HexFormat.of().formatHex(a.getAddress(), 0, 8) : ip;
        } catch (UnknownHostException e) {
            return ip;
        }
    }
}
