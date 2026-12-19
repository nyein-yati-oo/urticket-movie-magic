package com.urticket.user;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import com.urticket.config.AppProperties;
import com.urticket.user.UserDtos.RegisterRequest;

/** Creates the first admin from app.admin.* settings, so you can log in to the admin pages. */
@Component
public class AdminAccountInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminAccountInitializer.class);

    private final UserRepository users;
    private final UserService userService;
    private final AppProperties props;

    public AdminAccountInitializer(UserRepository users, UserService userService, AppProperties props) {
        this.users = users;
        this.userService = userService;
        this.props = props;
    }

    @Override
    public void run(ApplicationArguments args) {
        AppProperties.Admin admin = props.admin();
        if (admin == null || admin.email() == null || admin.email().isBlank()) {
            return;
        }
        if (!users.existsByEmailIgnoreCase(admin.email())) {
            userService.create(new RegisterRequest(admin.username(), admin.email(), admin.password()), User.Role.ADMIN);
            log.info("Created initial admin account {}", admin.email());
        }
    }
}
