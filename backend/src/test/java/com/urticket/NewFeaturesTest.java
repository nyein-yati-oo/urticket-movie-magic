package com.urticket;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;

/** QR tickets + check-in, emails + password reset, reviews, promo codes, loyalty, Swagger. */
class NewFeaturesTest extends IntegrationTestBase {

    private static final DateTimeFormatter ISO = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    /** Showtime id -> the private theater created for it. */
    private final Map<Long, Long> theaterOf = new java.util.concurrent.ConcurrentHashMap<>();

    /** Every showtime gets its own fresh theater (14x12, standard prices), so tests never clash. */
    private long newShowtime(long movieId, LocalDateTime startsAt) throws Exception {
        String admin = adminToken();
        String t = mvc.perform(post("/api/theaters").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "TEST " + UUID.randomUUID().toString().substring(0, 6),
                                "location", "Test", "rowCount", 14, "seatsPerRow", 12,
                                "premiumRows", 2, "regularRows", 3, "economyRows", 3,
                                "pricing", Map.of("premium", 26000, "regular", 12000, "economy", 11000, "basic", 5000),
                                "facilities", List.of("2D"), "status", "ACTIVE"))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long theaterId = read(t).get("id").asLong();
        String res = mvc.perform(post("/api/showtimes").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("movieId", movieId, "theaterId", theaterId, "startsAt", ISO.format(startsAt), "format", "2D"))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long id = read(res).get("id").asLong();
        theaterOf.put(id, theaterId);
        return id;
    }

    /** Moves a showtime to a new start time (used to pretend a show has started). */
    private void moveShowtime(long id, long movieId, LocalDateTime startsAt) throws Exception {
        mvc.perform(put("/api/showtimes/" + id).header(HttpHeaders.AUTHORIZATION, bearer(adminToken()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("movieId", movieId, "theaterId", theaterOf.get(id),
                                "startsAt", ISO.format(startsAt), "format", "2D"))))
                .andExpect(status().isOk());
    }

    private LocalDateTime farFuture() {
        return LocalDateTime.of(2040, 1, 1, 10, 0);
    }

    private String book(String token, long showtimeId, List<String> seats, Map<String, Object> extra) throws Exception {
        var req = new java.util.HashMap<String, Object>(Map.of("showtimeId", showtimeId, "seats", seats));
        req.putAll(extra);
        String res = mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content(body(req)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        var booking = read(res);
        if ("PENDING_PAYMENT".equals(booking.get("status").asText())) {
            pay(booking.get("paymentReference").asText());
        }
        return booking.get("code").asText();
    }

    // ---- QR + check-in ---------------------------------------------------------------

    @Test
    void qrTicketDecodesToBookingCodeAndCheckInRules() throws Exception {
        String alice = newCustomerToken();
        LocalDateTime start = farFuture();
        long st = newShowtime(3, start);
        String code = book(alice, st, List.of("A1"), Map.of());

        // The PNG really is a QR code containing the booking code.
        byte[] png = mvc.perform(get("/api/bookings/" + code + "/qr").header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andReturn().getResponse().getContentAsByteArray();
        BufferedImage img = ImageIO.read(new ByteArrayInputStream(png));
        int[] pixels = img.getRGB(0, 0, img.getWidth(), img.getHeight(), null, 0, img.getWidth());
        String decoded = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(
                new RGBLuminanceSource(img.getWidth(), img.getHeight(), pixels)))).getText();
        assertThat(decoded).isEqualTo(code);

        // Someone else can't fetch Alice's QR; customers can't check in.
        mvc.perform(get("/api/bookings/" + code + "/qr").header(HttpHeaders.AUTHORIZATION, bearer(newCustomerToken())))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/admin/check-in").header(HttpHeaders.AUTHORIZATION, bearer(alice))
                        .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("code", code))))
                .andExpect(status().isForbidden());

        String admin = adminToken();
        // Too early: the show is years away.
        mvc.perform(post("/api/admin/check-in").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("code", code))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.startsWith("Too early")));

        // Show starts in 30 minutes: check-in works once, lower-case code is fine.
        moveShowtime(st, 3, LocalDateTime.now().plusMinutes(30));
        mvc.perform(post("/api/admin/check-in").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("code", code.toLowerCase()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.checkedInAt").isNotEmpty())
                .andExpect(jsonPath("$.seats[0].label").value("A1"));
        mvc.perform(post("/api/admin/check-in").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("code", code))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("already used")));
        // A used ticket can't be cancelled; unknown codes are 404.
        mvc.perform(post("/api/bookings/" + code + "/cancel").header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/admin/check-in").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("code", "BKNOPE0000"))))
                .andExpect(status().isNotFound());

        // A cancelled ticket is refused at the door.
        String bob = newCustomerToken();
        String cancelled = book(bob, st, List.of("A2"), Map.of());
        mvc.perform(post("/api/bookings/" + cancelled + "/cancel").header(HttpHeaders.AUTHORIZATION, bearer(bob)))
                .andExpect(status().isOk());
        mvc.perform(post("/api/admin/check-in").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("code", cancelled))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("cancelled")));
    }

    // ---- emails ----------------------------------------------------------------------

    @Test
    void bookingSendsConfirmationEmailWithQr() throws Exception {
        String email = "mail-" + UUID.randomUUID() + "@test.local";
        String token = newCustomerToken(email);
        String code = book(token, newShowtime(1, farFuture()), List.of("C3"), Map.of());

        var mail = emails.awaitTo(email, code);
        assertThat(mail.html()).contains("cid:qr").contains(code).contains("C3");
        assertThat(mail.inlineImages()).containsKey("qr");
        assertThat(mail.plainText()).contains(code);
    }

    @Test
    void forgotAndResetPassword() throws Exception {
        String email = "reset-" + UUID.randomUUID() + "@test.local";
        newCustomerToken(email);

        mvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", email))))
                .andExpect(status().isNoContent());
        var mail = emails.awaitTo(email, "Reset your UrTicket password");
        Matcher m = Pattern.compile("reset-password\\?token=([A-Za-z0-9_-]+)").matcher(mail.plainText());
        assertThat(m.find()).isTrue();
        String resetToken = m.group(1);

        // Unknown emails get the same answer and no email.
        int before = emails.sent.size();
        mvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", "nobody-" + UUID.randomUUID() + "@test.local"))))
                .andExpect(status().isNoContent());
        assertThat(emails.sent.size()).isEqualTo(before);

        mvc.perform(post("/api/auth/reset-password").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("token", resetToken, "newPassword", "brand-new-pass"))))
                .andExpect(status().isNoContent());
        login(email, "brand-new-pass");
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", email, "password", "password123"))))
                .andExpect(status().isUnauthorized());

        // The link works only once.
        mvc.perform(post("/api/auth/reset-password").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("token", resetToken, "newPassword", "another-pass-1"))))
                .andExpect(status().isBadRequest());
    }

    // ---- reviews ---------------------------------------------------------------------

    @Test
    void onlyViewersCanReview() throws Exception {
        long movieId = 4; // Free Guy
        String viewer = newCustomerToken();
        String stranger = newCustomerToken();
        long st = newShowtime(movieId, farFuture());
        book(viewer, st, List.of("D4"), Map.of());

        // Not watched yet (show in the future).
        mvc.perform(get("/api/movies/" + movieId + "/reviews/me").header(HttpHeaders.AUTHORIZATION, bearer(viewer)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canReview").value(false));
        mvc.perform(get("/api/movies/" + movieId + "/reviews/me"))
                .andExpect(status().isUnauthorized());

        moveShowtime(st, movieId, LocalDateTime.now().minusMinutes(20)); // the show has started

        mvc.perform(put("/api/movies/" + movieId + "/reviews/me").header(HttpHeaders.AUTHORIZATION, bearer(stranger))
                        .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("rating", 5, "comment", "fake"))))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/movies/" + movieId + "/reviews/me").header(HttpHeaders.AUTHORIZATION, bearer(viewer))
                        .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("rating", 4, "comment", "Funny!"))))
                .andExpect(status().isOk());
        // Editing replaces the same review (still one review).
        mvc.perform(put("/api/movies/" + movieId + "/reviews/me").header(HttpHeaders.AUTHORIZATION, bearer(viewer))
                        .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("rating", 5, "comment", "Even better 2nd time"))))
                .andExpect(status().isOk());
        mvc.perform(put("/api/movies/" + movieId + "/reviews/me").header(HttpHeaders.AUTHORIZATION, bearer(viewer))
                        .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("rating", 9))))
                .andExpect(status().isBadRequest());

        String res = mvc.perform(get("/api/movies/" + movieId + "/reviews"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(1))
                .andExpect(jsonPath("$.average").value(5.0))
                .andExpect(jsonPath("$.reviews[0].comment").value("Even better 2nd time"))
                .andReturn().getResponse().getContentAsString();
        mvc.perform(get("/api/movies/" + movieId))
                .andExpect(jsonPath("$.reviewCount").value(1))
                .andExpect(jsonPath("$.reviewAverage").value(5.0));

        // Admin moderation.
        long reviewId = read(res).get("reviews").get(0).get("id").asLong();
        mvc.perform(delete("/api/admin/reviews/" + reviewId).header(HttpHeaders.AUTHORIZATION, bearer(adminToken())))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/movies/" + movieId + "/reviews")).andExpect(jsonPath("$.count").value(0));
    }

    // ---- promo codes -----------------------------------------------------------------

    @Test
    void promoCodesQuoteBookAndLimits() throws Exception {
        String token = newCustomerToken();
        long st = newShowtime(2, farFuture());

        // Row C = REGULAR 12,000; two seats = 24,000; WELCOME10 = 2,400 off.
        mvc.perform(post("/api/bookings/quote").header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", st, "seats", List.of("C1", "C2"), "promoCode", "welcome10"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.promoDiscount").value(2400))
                .andExpect(jsonPath("$.total").value(21600))
                .andExpect(jsonPath("$.promoCode").value("WELCOME10"));

        // A bad code in a quote is a message, not an error; in a booking it's an error.
        mvc.perform(post("/api/bookings/quote").header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", st, "seats", List.of("C1"), "promoCode", "NOPE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.promoDiscount").value(0))
                .andExpect(jsonPath("$.promoMessage").value(org.hamcrest.Matchers.containsString("doesn't exist")));
        // POPCORN3000 needs 30,000 KS.
        mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", st, "seats", List.of("C1"), "promoCode", "POPCORN3000"))))
                .andExpect(status().isBadRequest());

        String res = mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", st, "seats", List.of("C1", "C2"), "promoCode", "WELCOME10"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.discountTotal").value(2400))
                .andExpect(jsonPath("$.total").value(21600))
                .andExpect(jsonPath("$.promoCode").value("WELCOME10"))
                .andReturn().getResponse().getContentAsString();

        // Admin makes a one-use code: the 2nd booking can't use it until the 1st is cancelled.
        String admin = adminToken();
        String promoCode = "ONCE" + (System.nanoTime() % 100000);
        mvc.perform(post("/api/admin/promos").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("code", promoCode, "discountType", "FIXED", "discountValue", 1000, "maxUses", 1))))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/admin/promos").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("code", "BAD", "discountType", "PERCENT", "discountValue", 150))))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/admin/promos").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isForbidden());

        String first = book(token, st, List.of("D1"), Map.of("promoCode", promoCode));
        mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", st, "seats", List.of("D2"), "promoCode", promoCode))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("fully used")));
        mvc.perform(post("/api/bookings/" + first + "/cancel").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isOk());
        book(token, st, List.of("D2"), Map.of("promoCode", promoCode));

        read(res);
    }

    // ---- loyalty ---------------------------------------------------------------------

    @Test
    void fiveWatchedEarnsOneFreeSeat() throws Exception {
        String token = newCustomerToken();
        long st = newShowtime(1, farFuture());
        for (String seat : List.of("E1", "E2", "E3", "E4", "E5")) {
            book(token, st, List.of(seat), Map.of());
        }
        // Booked but not watched yet: no stamps.
        mvc.perform(get("/api/users/me/loyalty").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(jsonPath("$.stamps").value(0))
                .andExpect(jsonPath("$.rewardsAvailable").value(0));
        // Can't use a reward you don't have.
        long next = newShowtime(1, farFuture());
        mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", next, "seats", List.of("A1"), "useLoyaltyReward", true))))
                .andExpect(status().isBadRequest());

        moveShowtime(st, 1, LocalDateTime.now().minusMinutes(30)); // all 5 now "watched"
        mvc.perform(get("/api/users/me/loyalty").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(jsonPath("$.stamps").value(5))
                .andExpect(jsonPath("$.rewardsAvailable").value(1));

        // Premium A1 (26,000) + basic N1 (5,000): the cheapest seat is free.
        mvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("showtimeId", next, "seats", List.of("A1", "N1"), "useLoyaltyReward", true))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.loyaltyRewardUsed").value(true))
                .andExpect(jsonPath("$.discountTotal").value(5000))
                .andExpect(jsonPath("$.total").value(26000));
        mvc.perform(get("/api/users/me/loyalty").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(jsonPath("$.rewardsUsed").value(1))
                .andExpect(jsonPath("$.rewardsAvailable").value(0));
    }

    // ---- Swagger ---------------------------------------------------------------------

    @Test
    void swaggerIsPublic() throws Exception {
        mvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.info.title").value("UrTicket API"))
                .andExpect(jsonPath("$.paths['/api/bookings/quote']").exists());
        mvc.perform(get("/swagger-ui/index.html")).andExpect(status().isOk());
    }
}
