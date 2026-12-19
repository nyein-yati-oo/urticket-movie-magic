package com.urticket;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.urticket.email.EmailSender;

/**
 * Starts the whole app against the real PostgreSQL test database (urticket_test).
 * The database is wiped and re-migrated once when the Spring context starts.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"dev", "test"})
@org.springframework.context.annotation.Import(IntegrationTestBase.TestDatabaseConfig.class)
public abstract class IntegrationTestBase {

    protected static final String ADMIN_EMAIL = "admin@urticket.local";
    protected static final String ADMIN_PASSWORD = "Admin@12345";

    @TestConfiguration
    static class TestDatabaseConfig {
        /** Keeps emails in memory instead of sending them, so tests can read them. */
        @Bean
        @Primary
        CapturingEmailSender capturingEmailSender() {
            return new CapturingEmailSender();
        }

        @Bean
        FlywayMigrationStrategy cleanThenMigrate() {
            return flyway -> {
                flyway.clean();
                flyway.migrate();
            };
        }
    }

    public static class CapturingEmailSender implements EmailSender {
        public final java.util.List<OutgoingEmail> sent = new java.util.concurrent.CopyOnWriteArrayList<>();

        @Override
        public void send(OutgoingEmail email) {
            sent.add(email);
        }

        /** Emails are sent on a background thread, so wait a little for one to arrive. */
        public OutgoingEmail awaitTo(String to, String subjectPart) throws InterruptedException {
            for (int i = 0; i < 50; i++) {
                for (OutgoingEmail e : sent) {
                    if (e.to().equalsIgnoreCase(to) && e.subject().contains(subjectPart)) return e;
                }
                Thread.sleep(100);
            }
            throw new AssertionError("No email to " + to + " with subject containing '" + subjectPart + "'");
        }
    }

    @Autowired
    protected CapturingEmailSender emails;

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected ObjectMapper json;

    protected String body(Object o) throws Exception {
        return json.writeValueAsString(o);
    }

    protected JsonNode read(String content) throws Exception {
        return json.readTree(content);
    }

    protected String login(String email, String password) throws Exception {
        String res = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(new java.util.HashMap<>(java.util.Map.of("email", email, "password", password)))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return read(res).get("token").asText();
    }

    protected String adminToken() throws Exception {
        return login(ADMIN_EMAIL, ADMIN_PASSWORD);
    }

    /** Registers a brand-new customer and returns their token. */
    protected String newCustomerToken() throws Exception {
        return newCustomerToken("user-" + UUID.randomUUID() + "@test.local");
    }

    protected String newCustomerToken(String email) throws Exception {
        String res = mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(java.util.Map.of("username", "Test User", "email", email,
                                "password", "password123"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return read(res).get("token").asText();
    }

    /** The demo UrBank account tests pay with (2,000,000 KS test money, PIN 123456). */
    protected static final String PAYER_PHONE = "09333333333";

    /** Pays a pending booking at UrBank, like the customer would on the pay page. */
    protected JsonNode pay(String paymentReference) throws Exception {
        String res = mvc.perform(post("/api/bank/payments/" + paymentReference + "/pay")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(java.util.Map.of("phone", PAYER_PHONE, "pin", "123456"))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return read(res);
    }

    protected static String bearer(String token) {
        return "Bearer " + token;
    }
}
