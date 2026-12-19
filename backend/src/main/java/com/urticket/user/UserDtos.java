package com.urticket.user;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request and response shapes for auth and profile endpoints (Java records = immutable data classes). */
public final class UserDtos {

    private UserDtos() {
    }

    public record RegisterRequest(
            @NotBlank @Size(max = 50) String username,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 8, max = 72, message = "must be 8 to 72 characters") String password) {
    }

    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {
    }

    public record UpdateProfileRequest(
            @NotBlank @Size(max = 50) String username,
            @Size(max = 30) String phone,
            String currentPassword,
            @Size(min = 8, max = 72, message = "must be 8 to 72 characters") String newPassword) {
    }

    public record UserResponse(Long id, String username, String email, String phone, String role) {
        public static UserResponse from(User u) {
            return new UserResponse(u.getId(), u.getUsername(), u.getEmail(), u.getPhone(), u.getRole().name());
        }
    }

    public record AuthResponse(String token, long expiresInSeconds, UserResponse user) {
    }
}
