package com.urticket;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;

import com.fasterxml.jackson.databind.JsonNode;
import com.urticket.booking.BookingExpiryJob;

/** UrBank (TEST MODE): hold seats, pay with phone + PIN, refunds, cancel, expiry, lockout. */
class UrBankTest extends IntegrationTestBase {

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    BookingExpiryJob expiryJob;

    private static int seatRow = 0;

    /** A future showtime in a theater of its own, so seats never clash between tests. */
    private long showtime() throws Exception {
        String admin = adminToken();
        String t = mvc.perform(post("/api/theaters").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "BANK " + UUID.randomUUID().toString().substring(0, 6),
                                "location", "Test", "rowCount", 14, "seatsPerRow", 12,
                                "premiumRows", 2, "regularRows", 3, "economyRows", 3,
                                "pricing", Map.of("premium", 26000, "regular", 12000, "economy", 11000, "basic", 5000),
                                "facilities", List.of("2D"), "status", "ACTIVE"))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String s = mvc.perform(post("/api/showtimes").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("movieId", 1, "theaterId", read(t).get("id").asLong(),
                                "startsAt", "2041-06-0" + (1 + (seatRow++ % 8)) + "T19:00:00", "format", "2D"))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return read(s).get("id").asLong();
    }

    private JsonNode book(String token, long showtimeId, String... seats) throws Exception {
        String res = mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", showtimeId, "seats", List.of(seats)))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return read(res);
    }

    private BigDecimal balance(String phone) throws Exception {
        String res = mvc.perform(post("/api/bank/account").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("phone", phone, "pin", "123456"))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return read(res).get("balance").decimalValue();
    }

    private String bookingStatus(String token, String code) throws Exception {
        String res = mvc.perform(get("/api/bookings/" + code).header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andReturn().getResponse().getContentAsString();
        return read(res).get("status").asText() + "/" + read(res).get("paymentStatus").asText();
    }

    @Test
    void payThenRefund() throws Exception {
        String token = newCustomerToken();
        long st = showtime();
        JsonNode b = book(token, st, "A1"); // premium 26,000
        String code = b.get("code").asText();
        String ref = b.get("paymentReference").asText();
        assertThat(ref).startsWith("PAY-");

        // While unpaid: seat is held, no QR, no check-in.
        mvc.perform(get("/api/showtimes/" + st + "/seats"))
                .andExpect(jsonPath("$.seats[?(@.label == 'A1')].status").value("BOOKED"));
        mvc.perform(get("/api/bookings/" + code + "/qr").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isConflict());

        // The pay page sees the request.
        mvc.perform(get("/api/bank/payments/" + ref))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.merchantName").value("UrTicket Cinemas"))
                .andExpect(jsonPath("$.amount").value(26000))
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.secondsLeft").value(org.hamcrest.Matchers.greaterThan(500)));

        BigDecimal before = balance("09111111111");
        // Phone written any common way works.
        mvc.perform(post("/api/bank/payments/" + ref + "/pay").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("phone", "+95 9 111 111 111", "pin", "123456"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amount").value(26000))
                .andExpect(jsonPath("$.merchantReference").value(code))
                .andExpect(jsonPath("$.transactionReference").value(org.hamcrest.Matchers.startsWith("TX")));
        assertThat(balance("09111111111")).isEqualByComparingTo(before.subtract(new BigDecimal("26000")));
        assertThat(bookingStatus(token, code)).isEqualTo("CONFIRMED/PAID");
        emails.awaitTo(emailOf(token), code); // confirmation email after payment

        // Can't pay twice.
        mvc.perform(post("/api/bank/payments/" + ref + "/pay").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("phone", "09111111111", "pin", "123456"))))
                .andExpect(status().isConflict());

        // Cancelling a paid booking refunds the money.
        mvc.perform(post("/api/bookings/" + code + "/cancel").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("REFUNDED"));
        assertThat(balance("09111111111")).isEqualByComparingTo(before);
        mvc.perform(get("/api/bank/payments/" + ref)).andExpect(jsonPath("$.status").value("REFUNDED"));
        String statement = mvc.perform(post("/api/bank/account").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("phone", "09111111111", "pin", "123456"))))
                .andReturn().getResponse().getContentAsString();
        assertThat(read(statement).get("transactions").get(0).get("type").asText()).isEqualTo("REFUND");
    }

    @Test
    void cancelOnBankPageReleasesSeats() throws Exception {
        String token = newCustomerToken();
        long st = showtime();
        JsonNode b = book(token, st, "B5");
        mvc.perform(post("/api/bank/payments/" + b.get("paymentReference").asText() + "/cancel"))
                .andExpect(status().isNoContent());
        assertThat(bookingStatus(token, b.get("code").asText())).isEqualTo("CANCELLED/VOIDED");
        mvc.perform(get("/api/showtimes/" + st + "/seats"))
                .andExpect(jsonPath("$.seats[?(@.label == 'B5')].status").value("AVAILABLE"));
        // Customer cancelling an unpaid booking from UrTicket voids the payment too.
        JsonNode b2 = book(token, st, "B6");
        mvc.perform(post("/api/bookings/" + b2.get("code").asText() + "/cancel").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(jsonPath("$.paymentStatus").value("VOIDED"));
        mvc.perform(get("/api/bank/payments/" + b2.get("paymentReference").asText()))
                .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void unpaidBookingExpiresAndSeatsReturn() throws Exception {
        String token = newCustomerToken();
        long st = showtime();
        JsonNode b = book(token, st, "C7");
        String code = b.get("code").asText();
        String ref = b.get("paymentReference").asText();

        // Pretend 10 minutes have passed.
        jdbc.update("update booking set hold_expires_at = now() - interval '1 minute' where code = ?", code);
        jdbc.update("update bank_payment set expires_at = now() - interval '1 minute' where reference = ?", ref);
        expiryJob.releaseUnpaid();

        assertThat(bookingStatus(token, code)).isEqualTo("EXPIRED/VOIDED");
        mvc.perform(get("/api/showtimes/" + st + "/seats"))
                .andExpect(jsonPath("$.seats[?(@.label == 'C7')].status").value("AVAILABLE"));
        mvc.perform(post("/api/bank/payments/" + ref + "/pay").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("phone", "09111111111", "pin", "123456"))))
                .andExpect(status().isGone());
        mvc.perform(post("/api/admin/check-in").header(HttpHeaders.AUTHORIZATION, bearer(adminToken()))
                        .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("code", code))))
                .andExpect(status().isConflict());
    }

    /** Uses Mya Mya (10,000 KS): first "not enough money", then 3 wrong PINs lock the account. */
    @Test
    void insufficientFundsAndPinLockout() throws Exception {
        String token = newCustomerToken();
        String ref = book(token, showtime(), "A3").get("paymentReference").asText(); // 26,000

        mvc.perform(post("/api/bank/payments/" + ref + "/pay").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("phone", "09222222222", "pin", "123456"))))
                .andExpect(status().isPaymentRequired())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("Not enough money")));

        mvc.perform(post("/api/bank/payments/" + ref + "/pay").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("phone", "09222222222", "pin", "000000"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("2 tries left")));
        mvc.perform(post("/api/bank/payments/" + ref + "/pay").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("phone", "09222222222", "pin", "000000"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("1 try left")));
        mvc.perform(post("/api/bank/payments/" + ref + "/pay").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("phone", "09222222222", "pin", "000000"))))
                .andExpect(status().isLocked());
        // Even the right PIN is refused while locked.
        mvc.perform(post("/api/bank/account").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("phone", "09222222222", "pin", "123456"))))
                .andExpect(status().isLocked());
        // The booking is still waiting; another account can pay it.
        pay(ref);
    }

    @Test
    void topUpAddsTestMoney() throws Exception {
        BigDecimal before = balance("09111111111");
        mvc.perform(post("/api/bank/account/top-up").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("phone", "09111111111", "pin", "123456", "amount", 100000))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.transactions[0].type").value("TOP_UP"));
        assertThat(balance("09111111111")).isEqualByComparingTo(before.add(new BigDecimal("100000")));
        mvc.perform(post("/api/bank/account/top-up").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("phone", "09111111111", "pin", "123456", "amount", 5000000))))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/bank/payments/PAY-DOESNOTEXIST")).andExpect(status().isNotFound());
    }

    private String emailOf(String token) throws Exception {
        String res = mvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andReturn().getResponse().getContentAsString();
        return read(res).get("email").asText();
    }
}
