package com.urticket.user;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.urticket.common.ApiException;
import com.urticket.config.AppProperties;
import com.urticket.email.EmailSender;
import com.urticket.email.EmailTemplates;

@Service
public class PasswordResetService {

    static final int VALID_MINUTES = 30;

    private final SecureRandom random = new SecureRandom();
    private final UserRepository users;
    private final PasswordResetTokenRepository tokens;
    private final PasswordEncoder passwordEncoder;
    private final EmailSender email;
    private final String frontendUrl;

    public PasswordResetService(UserRepository users, PasswordResetTokenRepository tokens,
                                PasswordEncoder passwordEncoder, EmailSender email, AppProperties props) {
        this.users = users;
        this.tokens = tokens;
        this.passwordEncoder = passwordEncoder;
        this.email = email;
        this.frontendUrl = props.frontendUrl() == null ? "http://localhost:8080" : props.frontendUrl().replaceAll("/+$", "");
    }

    /**
     * Emails a reset link if the account exists. Says nothing either way, so this
     * can't be used to find out who has an account. At most one email per minute per account.
     */
    @Transactional
    public void requestReset(String emailAddress) {
        users.findByEmailIgnoreCase(emailAddress.trim()).ifPresent(user -> {
            Instant now = Instant.now();
            if (tokens.existsByUserIdAndCreatedAtAfter(user.getId(), now.minus(1, ChronoUnit.MINUTES))) {
                return;
            }
            byte[] raw = new byte[32];
            random.nextBytes(raw);
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
            tokens.save(new PasswordResetToken(user, sha256(token), now.plus(VALID_MINUTES, ChronoUnit.MINUTES)));
            String link = frontendUrl + "/reset-password?token=" + token;
            email.send(EmailTemplates.passwordReset(user.getUsername(), user.getEmail(), link, VALID_MINUTES));
        });
    }

    @Transactional
    public void resetPassword(String token, String newPassword) {
        Instant now = Instant.now();
        PasswordResetToken t = tokens.findByTokenHash(sha256(token == null ? "" : token))
                .filter(x -> x.isUsable(now))
                .orElseThrow(() -> ApiException.badRequest("This reset link is invalid or has expired. Please ask for a new one."));
        User user = t.getUser();
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        tokens.invalidateAllForUser(user.getId(), now);
    }

    static String sha256(String s) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
