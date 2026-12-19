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

    /** Every simultaneous payment must be charged, and every one must reach the merchant. */
    @Test
    void concurrentPaymentsKeepMoneyRight() throws Exception {
        String token = newCustomerToken();
        long st = showtime();
        int n = 8;
        List<String> refs = new java.util.ArrayList<>();
        for (int i = 1; i <= n; i++) refs.add(book(token, st, "C" + i).get("paymentReference").asText());
        String mq = "select balance from bank_account where type='MERCHANT'";
        BigDecimal m0 = jdbc.queryForObject(mq, BigDecimal.class);
        BigDecimal p0 = balance(PAYER_PHONE);
        var pool = java.util.concurrent.Executors.newFixedThreadPool(n);
        var go = new java.util.concurrent.CountDownLatch(1);
        List<java.util.concurrent.Future<Integer>> fs = new java.util.ArrayList<>();
        for (String r : refs) fs.add(pool.submit(() -> { go.await();
            return mvc.perform(post("/api/bank/payments/" + r + "/pay").contentType(MediaType.APPLICATION_JSON)
                .content(body(Map.of("phone", PAYER_PHONE, "pin", "123456")))).andReturn().getResponse().getStatus(); }));
        go.countDown();
        int ok = 0;
        for (var f : fs) if (f.get() == 200) ok++;
        pool.shutdown();
        assertThat(ok).isEqualTo(n);
        BigDecimal paid = p0.subtract(balance(PAYER_PHONE));
        BigDecimal got = jdbc.queryForObject(mq, BigDecimal.class).subtract(m0);
        assertThat(paid).isEqualByComparingTo(new BigDecimal(12000 * ok));
        assertThat(got).isEqualByComparingTo(new BigDecimal(12000 * ok));
    }

    private org.springframework.test.web.servlet.ResultActions bankPost(String path, Object... kv) throws Exception {
        Map<String, Object> m = new java.util.HashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return mvc.perform(post("/api/bank" + path).contentType(MediaType.APPLICATION_JSON).content(body(m)));
    }

    /** Opens an account with a random phone number, PIN 246810 and some test money. */
    private String newAccount(String name, int money) throws Exception {
        String phone = "09" + (100000000 + java.util.concurrent.ThreadLocalRandom.current().nextInt(800000000));
        bankPost("/accounts", "name", name, "phone", phone, "pin", "246810").andExpect(status().isCreated())
                .andExpect(jsonPath("$.balance").value(0));
        bankPost("/account/top-up", "phone", phone, "pin", "246810", "amount", money).andExpect(status().isOk());
        return phone;
    }

    private BigDecimal rawBalance(String phone) {
        return jdbc.queryForObject("select balance from bank_account where phone = ?", BigDecimal.class, phone);
    }

    @Test
    void openAccountAndChangePin() throws Exception {
        String phone = newAccount("Su Su", 5000);
        // One account per phone number, however it's written.
        bankPost("/accounts", "name", "Copy", "phone", "+95" + phone.substring(1), "pin", "246810").andExpect(status().isConflict());
        bankPost("/accounts", "name", "X", "phone", "12345", "pin", "246810").andExpect(status().isBadRequest());
        bankPost("/accounts", "name", "X", "phone", "09700000001", "pin", "111111").andExpect(status().isBadRequest());
        bankPost("/accounts", "name", "X", "phone", "09700000001", "pin", "123456").andExpect(status().isBadRequest());

        bankPost("/account/change-pin", "phone", phone, "pin", "999000", "newPin", "135790").andExpect(status().isBadRequest());
        bankPost("/account/change-pin", "phone", phone, "pin", "246810", "newPin", "246810").andExpect(status().isBadRequest());
        bankPost("/account/change-pin", "phone", phone, "pin", "246810", "newPin", "000000").andExpect(status().isBadRequest());
        bankPost("/account/change-pin", "phone", phone, "pin", "246810", "newPin", "135790").andExpect(status().isNoContent());
        bankPost("/account", "phone", phone, "pin", "246810").andExpect(status().isBadRequest());
        bankPost("/account", "phone", phone, "pin", "135790").andExpect(status().isOk());
    }

    @Test
    void transferMovesMoneyOnce() throws Exception {
        String a = newAccount("Su Su", 50000);
        String b = newAccount("Ko Ko", 1);
        bankPost("/account/recipient", "phone", a, "pin", "246810", "toPhone", b)
                .andExpect(status().isOk()).andExpect(jsonPath("$.maskedName").value("Ko K***"));
        bankPost("/account/recipient", "phone", a, "pin", "246810", "toPhone", "09799999999").andExpect(status().isNotFound());

        // The same request sent twice moves the money once.
        UUID id = UUID.randomUUID();
        for (int i = 0; i < 2; i++) {
            bankPost("/account/transfer", "phone", a, "pin", "246810", "toPhone", b, "amount", 20000, "note", "Lunch", "requestId", id)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.balance").value(30000))
                    .andExpect(jsonPath("$.transactions[0].type").value("TRANSFER_OUT"));
        }
        bankPost("/account", "phone", b, "pin", "246810")
                .andExpect(jsonPath("$.balance").value(20001))
                .andExpect(jsonPath("$.transactions[0].type").value("TRANSFER_IN"))
                .andExpect(jsonPath("$.transactions[0].description").value(org.hamcrest.Matchers.containsString("Lunch")));

        // Refused, and nothing moves: too much, yourself, zero, negative, part of a kyat, wrong PIN.
        Object[][] bad = {{b, 30001, "246810", 402}, {a, 100, "246810", 400}, {b, 0, "246810", 400},
                {b, -500, "246810", 400}, {b, 0.5, "246810", 400}, {b, 100, "999000", 400}};
        for (Object[] x : bad) {
            bankPost("/account/transfer", "phone", a, "pin", x[2], "toPhone", x[0], "amount", x[1], "requestId", UUID.randomUUID())
                    .andExpect(status().is((Integer) x[3]));
        }
        assertThat(rawBalance(a)).isEqualByComparingTo("30000");
        assertThat(rawBalance(b)).isEqualByComparingTo("20001");
    }

    /** A->B and B->A at the same moment: no deadlock, and no money created or lost. */
    @Test
    void oppositeTransfersAtTheSameTime() throws Exception {
        String a = newAccount("Su Su", 100000);
        String b = newAccount("Ko Ko", 100000);
        var pool = java.util.concurrent.Executors.newFixedThreadPool(10);
        var go = new java.util.concurrent.CountDownLatch(1);
        List<java.util.concurrent.Future<Integer>> results = new java.util.ArrayList<>();
        for (int i = 0; i < 20; i++) {
            boolean forward = i % 2 == 0;
            results.add(pool.submit(() -> {
                go.await();
                return bankPost("/account/transfer", "phone", forward ? a : b, "pin", "246810", "toPhone", forward ? b : a,
                        "amount", forward ? 1000 : 3000, "requestId", UUID.randomUUID()).andReturn().getResponse().getStatus();
            }));
        }
        go.countDown();
        for (var r : results) assertThat(r.get()).isEqualTo(200);
        pool.shutdown();
        assertThat(rawBalance(a)).isEqualByComparingTo("120000");
        assertThat(rawBalance(b)).isEqualByComparingTo("80000");
    }

    /** If the booking can't be confirmed, the customer must not be charged. */
    @Test
    void paymentIsUndoneWhenBookingCannotBeConfirmed() throws Exception {
        String token = newCustomerToken();
        JsonNode b = book(token, showtime(), "C1");
        String ref = b.get("paymentReference").asText();
        String phone = newAccount("Su Su", 50000);
        jdbc.update("update booking set status = 'CANCELLED', payment_status = 'VOIDED' where code = ?", b.get("code").asText());
        bankPost("/payments/" + ref + "/pay", "phone", phone, "pin", "246810").andExpect(status().isConflict());
        assertThat(rawBalance(phone)).isEqualByComparingTo("50000");
        mvc.perform(get("/api/bank/payments/" + ref)).andExpect(jsonPath("$.status").value("PENDING"));
    }

    @Test
    void adminSeesPaymentsAndTotals() throws Exception {
        String customer = newCustomerToken();
        for (String path : List.of("summary", "payments")) {
            mvc.perform(get("/api/admin/bank/" + path)).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/admin/bank/" + path).header(HttpHeaders.AUTHORIZATION, bearer(customer)))
                    .andExpect(status().isForbidden());
        }
        JsonNode b = book(customer, showtime(), "A1");
        String code = b.get("code").asText();
        pay(b.get("paymentReference").asText());
        String admin = adminToken();
        mvc.perform(get("/api/admin/bank/payments?status=SUCCEEDED&q=" + code.toLowerCase()).header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].bookingCode").value(code))
                .andExpect(jsonPath("$.items[0].payerName").value("Kyaw Kyaw"));
        // Payments nobody has paid have no payer, and must still be listed.
        String unpaid = book(customer, showtime(), "A2").get("code").asText();
        mvc.perform(get("/api/admin/bank/payments?q=" + unpaid).header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(jsonPath("$.totalItems").value(1));

        mvc.perform(post("/api/bookings/" + code + "/cancel").header(HttpHeaders.AUTHORIZATION, bearer(admin))).andExpect(status().isOk());
        mvc.perform(get("/api/admin/bank/payments?status=REFUNDED&q=" + code).header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(jsonPath("$.items[0].refundedAt").isNotEmpty());
        JsonNode s = read(mvc.perform(get("/api/admin/bank/summary").header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(s.get("balance").decimalValue())
                .isEqualByComparingTo(s.get("paid").decimalValue().subtract(s.get("refunded").decimalValue()));
        assertThat(s.get("refundedCount").asInt()).isPositive();
    }

    private String emailOf(String token) throws Exception {
        String res = mvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andReturn().getResponse().getContentAsString();
        return read(res).get("email").asText();
    }
}
