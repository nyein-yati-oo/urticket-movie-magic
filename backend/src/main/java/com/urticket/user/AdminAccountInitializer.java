package com.urticket.user;

import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import com.urticket.config.AppProperties;
import com.urticket.config.UnsafeConfigException;
import com.urticket.user.UserDtos.RegisterRequest;

/**
 * Creates the first admin from app.admin.* settings, so you can log in to the admin pages.
 * Outside the "dev" profile it also makes sure no admin keeps the public default password,
 * e.g. when a database from your computer is moved online.
 * Runs before the web server starts, so there is never a moment when the old password works.
 */
@Component
public class AdminAccountInitializer implements SmartInitializingSingleton {

    static final String DEFAULT_EMAIL = "admin@urticket.local";
    static final String DEFAULT_PASSWORD = "Admin@12345";
    private static final int MIN_PASSWORD = 12;

    private static final Logger log = LoggerFactory.getLogger(AdminAccountInitializer.class);

    private final UserRepository users;
    private final UserService userService;
    private final PasswordEncoder passwordEncoder;
    private final AppProperties props;
    private final boolean dev;

    public AdminAccountInitializer(UserRepository users, UserService userService, PasswordEncoder passwordEncoder,
                                   AppProperties props, Environment env) {
        this.users = users;
        this.userService = userService;
        this.passwordEncoder = passwordEncoder;
        this.props = props;
        this.dev = env.acceptsProfiles(Profiles.of("dev"));
    }

    @Override
    public void afterSingletonsInstantiated() {
        AppProperties.Admin admin = props.admin();
        if (admin == null || admin.email() == null || admin.email().isBlank()) {
            return;
        }
        if (!dev) replaceDefaultPasswords(admin);
        if (!users.existsByEmailIgnoreCase(admin.email())) {
            userService.create(new RegisterRequest(admin.username(), admin.email(), safePassword(admin)), User.Role.ADMIN);
            log.info("Created initial admin account {}", admin.email());
        }
    }

    private void replaceDefaultPasswords(AppProperties.Admin admin) {
        Stream.of(DEFAULT_EMAIL, admin.email().toLowerCase()).distinct()
                .flatMap(email -> users.findByEmailIgnoreCase(email).stream())
                .filter(u -> passwordEncoder.matches(DEFAULT_PASSWORD, u.getPasswordHash()))
                .forEach(u -> {
                    u.setPasswordHash(passwordEncoder.encode(safePassword(admin)));
                    users.save(u);
                    log.warn("{} still had the default password. It was changed to ADMIN_PASSWORD.", u.getEmail());
                });
    }

    private String safePassword(AppProperties.Admin admin) {
        String password = admin.password();
        if (!dev && (password == null || password.length() < MIN_PASSWORD || password.equals(DEFAULT_PASSWORD))) {
            throw new UnsafeConfigException("The admin account needs its own password.",
                    "Set ADMIN_PASSWORD to a password of at least " + MIN_PASSWORD + " characters that you don't use anywhere else.");
        }
        return password;
    }
}
