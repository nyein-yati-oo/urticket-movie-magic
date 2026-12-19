package com.urticket.user;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.urticket.common.ApiException;
import com.urticket.user.UserDtos.AuthResponse;
import com.urticket.user.UserDtos.LoginRequest;
import com.urticket.user.UserDtos.RegisterRequest;
import com.urticket.user.UserDtos.UpdateProfileRequest;
import com.urticket.user.UserDtos.UserResponse;

@Service
public class UserService {

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final TokenService tokens;
    private final String unknownUserHash;

    public UserService(UserRepository users, PasswordEncoder passwordEncoder, TokenService tokens) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.tokens = tokens;
        this.unknownUserHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        User user = create(req, User.Role.USER);
        return authResponse(user);
    }

    /** Used by register (role USER) and by admins adding other admins (role ADMIN). */
    @Transactional
    public User create(RegisterRequest req, User.Role role) {
        String email = req.email().trim().toLowerCase();
        if (users.existsByEmailIgnoreCase(email)) {
            throw ApiException.conflict("Email is already registered");
        }
        return users.save(new User(req.username().trim(), email, passwordEncoder.encode(req.password()), role));
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest req) {
        User user = users.findByEmailIgnoreCase(req.email().trim()).orElse(null);
        // Same message and same time taken for "no such email" and "wrong password", so emails can't be probed.
        boolean ok = passwordEncoder.matches(req.password(), user == null ? unknownUserHash : user.getPasswordHash());
        if (user == null || !ok) throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        return authResponse(user);
    }

    @Transactional(readOnly = true)
    public User current(Jwt jwt) {
        Long id = Long.valueOf(jwt.getSubject());
        return users.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Account no longer exists"));
    }

    @Transactional
    public UserResponse updateProfile(Jwt jwt, UpdateProfileRequest req) {
        User user = current(jwt);
        user.setUsername(req.username().trim());
        user.setPhone(req.phone());
        if (req.newPassword() != null && !req.newPassword().isBlank()) {
            if (req.currentPassword() == null
                    || !passwordEncoder.matches(req.currentPassword(), user.getPasswordHash())) {
                throw ApiException.badRequest("Current password is incorrect");
            }
            user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        }
        return UserResponse.from(users.save(user));
    }

    private AuthResponse authResponse(User user) {
        return new AuthResponse(tokens.issue(user), tokens.expiresInSeconds(), UserResponse.from(user));
    }
}
