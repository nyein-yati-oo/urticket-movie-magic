package com.urticket;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import com.fasterxml.jackson.databind.JsonNode;

class BookingFlowTest extends IntegrationTestBase {

    private long firstUpcomingShowtimeInCinema1() throws Exception {
        String res = mvc.perform(get("/api/showtimes").param("theaterId", "1"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode list = read(res);
        assertThat(list.size()).isGreaterThan(0);
        return list.get(0).get("id").asLong();
    }

    private String createShowtime(String startsAt) throws Exception {
        String res = mvc.perform(post("/api/showtimes").header(HttpHeaders.AUTHORIZATION, bearer(adminToken()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("movieId", 3, "theaterId", 2, "startsAt", startsAt, "format", "2D"))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return read(res).get("id").asText();
    }

    @Test
    void fullBookingLifecycle() throws Exception {
        long showtimeId = firstUpcomingShowtimeInCinema1();
        String alice = newCustomerToken();
        String bob = newCustomerToken();

        // Alice books two REGULAR seats (row C, 12,000 KS each) and 2 Large Popcorn (6,000 KS each).
        String res = mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", showtimeId, "seats", List.of("c5", "C6"),
                                "food", List.of(Map.of("foodId", 1, "quantity", 2))))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING_PAYMENT"))
                .andExpect(jsonPath("$.paymentStatus").value("PENDING"))
                .andExpect(jsonPath("$.holdExpiresAt").isNotEmpty())
                .andExpect(jsonPath("$.seats[0].tier").value("REGULAR"))
                .andExpect(jsonPath("$.seatTotal").value(24000))
                .andExpect(jsonPath("$.foodTotal").value(12000))
                .andExpect(jsonPath("$.total").value(36000))
                .andReturn().getResponse().getContentAsString();
        String code = read(res).get("code").asText();
        pay(read(res).get("paymentReference").asText());
        mvc.perform(get("/api/bookings/" + code).header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));

        // Seat map now shows C5 as booked.
        mvc.perform(get("/api/showtimes/" + showtimeId + "/seats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.seats[?(@.label == 'C5')].status").value("BOOKED"))
                .andExpect(jsonPath("$.seats[?(@.label == 'C7')].status").value("AVAILABLE"));

        // Bob can't take C6, can't book a seat that doesn't exist, and can't see Alice's booking.
        mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(bob))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", showtimeId, "seats", List.of("C6", "C7")))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Already booked: C6"));
        mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(bob))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", showtimeId, "seats", List.of("Z99")))))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/bookings/" + code).header(HttpHeaders.AUTHORIZATION, bearer(bob)))
                .andExpect(status().isNotFound());

        // Alice sees it in her list, then cancels; the seat frees up and Bob gets it.
        mvc.perform(get("/api/bookings/me").header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").value(code));
        mvc.perform(post("/api/bookings/" + code + "/cancel").header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.paymentStatus").value("REFUNDED"));
        mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(bob))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", showtimeId, "seats", List.of("C6")))))
                .andExpect(status().isCreated());

        // Admin endpoints.
        mvc.perform(get("/api/admin/bookings").header(HttpHeaders.AUTHORIZATION, bearer(adminToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").exists());
        mvc.perform(get("/api/admin/stats").header(HttpHeaders.AUTHORIZATION, bearer(adminToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticketsSold").exists())
                .andExpect(jsonPath("$.topMovies").isArray());
        mvc.perform(get("/api/admin/stats").header(HttpHeaders.AUTHORIZATION, bearer(bob)))
                .andExpect(status().isForbidden());
    }

    @Test
    void pastShowtimeCannotBeBooked() throws Exception {
        String id = createShowtime("2020-06-01T10:00:00");
        mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(newCustomerToken()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", Long.parseLong(id), "seats", List.of("A1")))))
                .andExpect(status().isBadRequest());
    }

    /** 12 people click "book A1" at the same moment: exactly one must win. */
    @Test
    void concurrentBookingsOfSameSeatOnlyOneWins() throws Exception {
        long showtimeId = Long.parseLong(createShowtime("2031-03-03T18:00:00"));
        int people = 12;
        List<String> tokens = new ArrayList<>();
        for (int i = 0; i < people; i++) {
            tokens.add(newCustomerToken());
        }

        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(people);
        List<Future<Integer>> results = new ArrayList<>();
        for (String token : tokens) {
            Callable<Integer> attempt = () -> {
                start.await();
                return mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(token))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body(Map.of("showtimeId", showtimeId, "seats", List.of("A1")))))
                        .andReturn().getResponse().getStatus();
            };
            results.add(pool.submit(attempt));
        }
        start.countDown();

        int created = 0;
        int conflicts = 0;
        for (Future<Integer> f : results) {
            int code = f.get();
            if (code == 201) created++;
            else if (code == 409) conflicts++;
        }
        pool.shutdown();

        assertThat(created).isEqualTo(1);
        assertThat(conflicts).isEqualTo(people - 1);
        mvc.perform(get("/api/showtimes/" + showtimeId))
                .andExpect(jsonPath("$.seatsAvailable").value(167));
    }
}
