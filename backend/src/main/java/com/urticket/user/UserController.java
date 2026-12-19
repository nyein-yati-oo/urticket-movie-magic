package com.urticket.user;

import java.time.Duration;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.urticket.common.RateLimiter;
import com.urticket.config.RateLimitConfig;
import com.urticket.user.UserDtos.AuthResponse;
import com.urticket.user.UserDtos.LoginRequest;
import com.urticket.user.UserDtos.RegisterRequest;
import com.urticket.user.UserDtos.UpdateProfileRequest;
import com.urticket.user.UserDtos.UserResponse;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

@RestController
public class UserController {

    public record ForgotPasswordRequest(@jakarta.validation.constraints.NotBlank
                                        @jakarta.validation.constraints.Email String email) {
    }

    public record ResetPasswordRequest(@jakarta.validation.constraints.NotBlank String token,
                                       @jakarta.validation.constraints.NotBlank
                                       @jakarta.validation.constraints.Size(min = 8, max = 72, message = "must be 8 to 72 characters")
                                       String newPassword) {
    }

    private final UserService service;
    private static final int MAX_LOGIN_TRIES = 5;
    private static final Duration LOGIN_WINDOW = Duration.ofMinutes(15);

    private final PasswordResetService passwordReset;
    private final RateLimiter limiter;

    public UserController(UserService service, PasswordResetService passwordReset, RateLimiter limiter) {
        this.service = service;
        this.passwordReset = passwordReset;
        this.limiter = limiter;
    }

    /** Always answers 204, whether or not the email has an account. */
    @PostMapping("/api/auth/forgot-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void forgotPassword(@Valid @RequestBody ForgotPasswordRequest req) {
        passwordReset.requestReset(req.email());
    }

    @PostMapping("/api/auth/reset-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPassword(@Valid @RequestBody ResetPasswordRequest req) {
        passwordReset.resetPassword(req.token(), req.newPassword());
    }

    @PostMapping("/api/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse register(@Valid @RequestBody RegisterRequest req) {
        return service.register(req);
    }

    /**
     * 5 wrong passwords block this email for 15 minutes, but only from the same address,
     * so nobody can lock a customer (or the admin) out by guessing on purpose.
     */
    @PostMapping("/api/auth/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req, HttpServletRequest http) {
        String key = "login-email|" + RateLimitConfig.clientAddress(http) + "|" + req.email().trim().toLowerCase();
        limiter.acquire(key, MAX_LOGIN_TRIES, LOGIN_WINDOW);
        AuthResponse response = service.login(req);
        limiter.reset(key);
        return response;
    }

    @GetMapping("/api/users/me")
    public UserResponse me(@AuthenticationPrincipal Jwt jwt) {
        return UserResponse.from(service.current(jwt));
    }

    @PutMapping("/api/users/me")
    public UserResponse updateMe(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody UpdateProfileRequest req) {
        return service.updateProfile(jwt, req);
    }

    /** Matches the frontend's "Add Admin" page. Only admins can reach /api/admin/**. */
    @PostMapping("/api/admin/users")
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse addAdmin(@Valid @RequestBody RegisterRequest req) {
        return UserResponse.from(service.create(req, User.Role.ADMIN));
    }
}
