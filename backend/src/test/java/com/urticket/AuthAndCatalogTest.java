package com.urticket;

import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

class AuthAndCatalogTest extends IntegrationTestBase {

    @Test
    void registerLoginAndProfile() throws Exception {
        String token = newCustomerToken();
        mvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("USER"));

        mvc.perform(put("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("username", "New Name", "phone", "09123456789"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("New Name"));
    }

    @Test
    void wrongPasswordAndDuplicateEmailAreRejected() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", ADMIN_EMAIL, "password", "wrong-password"))))
                .andExpect(status().isUnauthorized());

        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("username", "x", "email", ADMIN_EMAIL, "password", "password123"))))
                .andExpect(status().isConflict());

        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("username", "x", "email", "not-an-email", "password", "short"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fields.email").exists())
                .andExpect(jsonPath("$.fields.password").exists());
    }

    @Test
    void catalogIsPublicButEditingNeedsAdmin() throws Exception {
        mvc.perform(get("/api/movies").param("status", "NOW_SHOWING"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(5)));
        mvc.perform(get("/api/theaters")).andExpect(status().isOk()).andExpect(jsonPath("$.length()", org.hamcrest.Matchers.greaterThanOrEqualTo(3)));
        mvc.perform(get("/api/food")).andExpect(status().isOk()).andExpect(jsonPath("$.length()", greaterThan(0)));
        mvc.perform(get("/api/theaters/1/seats")).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(168)));

        Map<String, Object> movie = Map.of("title", "Dune: Part Three", "durationMinutes", 160,
                "genre", "Sci-Fi", "status", "COMING_SOON");

        mvc.perform(post("/api/movies").contentType(MediaType.APPLICATION_JSON).content(body(movie)))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/movies").header(HttpHeaders.AUTHORIZATION, bearer(newCustomerToken()))
                        .contentType(MediaType.APPLICATION_JSON).content(body(movie)))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/movies").header(HttpHeaders.AUTHORIZATION, bearer(adminToken()))
                        .contentType(MediaType.APPLICATION_JSON).content(body(movie)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").exists())
                .andExpect(jsonPath("$.language").value("English"));
    }

    @Test
    void adminCanChangeSeatPricing() throws Exception {
        mvc.perform(put("/api/theaters/2/pricing").header(HttpHeaders.AUTHORIZATION, bearer(adminToken()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("premium", 30000, "regular", 15000, "economy", 11000, "basic", 6000))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pricing.premium").value(30000));
    }

    @Test
    void overlappingShowtimeIsRejected() throws Exception {
        String admin = adminToken();
        String first = mvc.perform(post("/api/showtimes").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("movieId", 1, "theaterId", 1,
                                "startsAt", "2030-01-01T10:00:00", "format", "2D"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        // Candyman is 134 min + 15 min cleanup, so 12:00 the same day clashes.
        mvc.perform(post("/api/showtimes").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("movieId", 2, "theaterId", 1,
                                "startsAt", "2030-01-01T12:00:00", "format", "2D"))))
                .andExpect(status().isConflict());

        // IMAX isn't a facility of CINEMA 02.
        mvc.perform(post("/api/showtimes").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("movieId", 2, "theaterId", 2,
                                "startsAt", "2030-01-01T12:00:00", "format", "IMAX"))))
                .andExpect(status().isBadRequest());

        read(first); // created fine
    }
}
