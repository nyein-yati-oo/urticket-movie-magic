package com.urticket;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.util.ReflectionTestUtils;

import com.urticket.config.AppProperties;
import com.urticket.config.SecurityConfig;
import com.urticket.config.UnsafeConfigException;
import com.urticket.user.AdminAccountInitializer;

/**
 * The app as it runs online: no "dev" profile, so no demo accounts or default passwords.
 * Uses its own database schema, so it can't disturb the other tests.
 */
@ActiveProfiles(profiles = "test", inheritProfiles = false)
@TestPropertySource(properties = {
        "spring.datasource.url=${TEST_DB_URL:jdbc:postgresql://localhost:5432/urticket_test}?currentSchema=secure_mode",
        "spring.flyway.default-schema=secure_mode",
        "app.jwt.secret=only-for-this-test-0123456789-0123456789",
        "app.admin.password=" + SecureModeTest.OWN_PASSWORD,
        "app.rate-limit.enabled=true"})
class SecureModeTest extends IntegrationTestBase {

    static final String OWN_PASSWORD = "a-password-only-for-this-test";

    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    PasswordEncoder encoder;
    @Autowired
    AdminAccountInitializer adminInitializer;

    private ResultActions send(String ip, String path, Object... kv) throws Exception {
        Map<String, Object> m = new HashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(body(m))
                .with(r -> { r.setRemoteAddr(ip); return r; }));
    }

    @Test
    void defaultAdminPasswordNeverWorks() throws Exception {
        send("10.0.0.1", "/api/auth/login", "email", ADMIN_EMAIL, "password", ADMIN_PASSWORD).andExpect(status().isUnauthorized());
        send("10.0.0.1", "/api/auth/login", "email", ADMIN_EMAIL, "password", OWN_PASSWORD).andExpect(status().isOk());

        // A database brought over from a developer's computer is fixed when the app starts.
        jdbc.update("update app_user set password_hash = ? where email = ?", encoder.encode(ADMIN_PASSWORD), ADMIN_EMAIL);
        adminInitializer.afterSingletonsInstantiated();
        send("10.0.0.1", "/api/auth/login", "email", ADMIN_EMAIL, "password", ADMIN_PASSWORD).andExpect(status().isUnauthorized());
        send("10.0.0.1", "/api/auth/login", "email", ADMIN_EMAIL, "password", OWN_PASSWORD).andExpect(status().isOk());
    }

    @Test
    void noDemoAccountsAndNoFreeMoney() throws Exception {
        mvc.perform(get("/api/bank/config")).andExpect(jsonPath("$.testMode").value(false));
        assertThat(jdbc.queryForObject("select count(*) from bank_account where type = 'MERCHANT'", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from bank_account where account_no like '2000-0000-000%'", Integer.class)).isZero();

        send("10.0.0.2", "/api/bank/accounts", "name", "Su Su", "phone", "09700000001", "pin", "246810").andExpect(status().isCreated());
        send("10.0.0.2", "/api/bank/account/top-up", "phone", "09700000001", "pin", "246810", "amount", 1000)
                .andExpect(status().isForbidden());

        // A demo account left over from testing can't be used.
        jdbc.update("insert into bank_account (account_no, phone, holder_name, pin_hash, balance, type) values "
                + "('2000-0000-0001', '09111111111', 'Aung Aung', ?, 500000, 'CUSTOMER')", encoder.encode("123456"));
        send("10.0.0.2", "/api/bank/account", "phone", "09111111111", "pin", "123456").andExpect(status().isBadRequest());
    }

    @Test
    void fiveWrongPasswordsBlockThatEmailFromThatAddressOnly() throws Exception {
        for (int i = 0; i < 5; i++) {
            send("10.0.0.3", "/api/auth/login", "email", ADMIN_EMAIL, "password", "wrong" + i).andExpect(status().isUnauthorized());
        }
        send("10.0.0.3", "/api/auth/login", "email", ADMIN_EMAIL, "password", OWN_PASSWORD)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.message").value("Too many attempts. Try again in 15 minutes."));
        send("10.0.0.4", "/api/auth/login", "email", ADMIN_EMAIL, "password", OWN_PASSWORD).andExpect(status().isOk());
    }

    @Test
    void guessingManyAccountsFromOneAddressIsBlocked() throws Exception {
        // Good logins never add up.
        for (int i = 0; i < 35; i++) {
            send("10.0.0.5", "/api/auth/login", "email", ADMIN_EMAIL, "password", OWN_PASSWORD).andExpect(status().isOk());
        }
        for (int i = 0; i < 30; i++) {
            send("10.0.0.5", "/api/auth/login", "email", "x" + i + "@test.local", "password", "password").andExpect(status().isUnauthorized());
            send("10.0.0.5", "/api/bank/account", "phone", "0980000" + (1000 + i), "pin", "135790").andExpect(status().isBadRequest());
        }
        send("10.0.0.5", "/api/auth/login", "email", "y@test.local", "password", "password").andExpect(status().isTooManyRequests());
        send("10.0.0.5", "/api/bank/account", "phone", "09800009999", "pin", "135790").andExpect(status().isTooManyRequests());
        send("10.0.0.5", "/api/bank/payments/PAY-X/pay", "phone", "09800009999", "pin", "135790").andExpect(status().isTooManyRequests());
        // An IPv6 block counts as one address.
        for (int i = 0; i < 30; i++) {
            send("2001:db8:1:2::" + (i + 1), "/api/auth/login", "email", "z" + i + "@test.local", "password", "password").andExpect(status().isUnauthorized());
        }
        send("2001:db8:1:2::ffff", "/api/auth/login", "email", "z@test.local", "password", "password").andExpect(status().isTooManyRequests());
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "short", "change-me-this-is-a-local-dev-secret-only-123456"})
    void refusesMissingOrPublicLoginSecret(String secret) {
        AppProperties props = new AppProperties(new AppProperties.Jwt(secret, 60), null, null, null, null, null, null, null);
        assertThatThrownBy(() -> ReflectionTestUtils.invokeMethod(new SecurityConfig(), "jwtSecretKey", props, new MockEnvironment()))
                .isInstanceOf(UnsafeConfigException.class);
    }
}
