package com.urticket.booking;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.urticket.bank.PaymentGateway;
import com.urticket.bank.PaymentGateway.PaymentCancelledEvent;
import com.urticket.bank.PaymentGateway.PaymentSucceededEvent;
import com.urticket.booking.BookingDtos.CreateBookingRequest;
import com.urticket.config.AppProperties;
import com.urticket.booking.BookingDtos.FoodLine;
import com.urticket.booking.BookingDtos.QuoteResponse;
import com.urticket.common.ApiException;
import com.urticket.food.FoodItem;
import com.urticket.food.FoodItemRepository;
import com.urticket.promo.PromoCode;
import com.urticket.promo.PromoCodeRepository;
import com.urticket.showtime.Showtime;
import com.urticket.showtime.ShowtimeRepository;
import com.urticket.theater.Theater;
import com.urticket.user.User;

@Service
public class BookingService {

    /** Published when a booking is confirmed (paid); the email listener picks it up after commit. */
    public record BookingConfirmedEvent(Long bookingId) {
    }

    /** How long before the show the door opens for check-in. */
    static final int CHECK_IN_OPENS_MINUTES_BEFORE = 120;

    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private final SecureRandom random = new SecureRandom();

    private final BookingRepository bookings;
    private final BookingSeatRepository bookingSeats;
    private final ShowtimeRepository showtimes;
    private final FoodItemRepository food;
    private final PromoCodeRepository promos;
    private final LoyaltyService loyalty;
    private final ApplicationEventPublisher events;
    private final PaymentGateway payments;
    private final int holdMinutes;

    public BookingService(BookingRepository bookings, BookingSeatRepository bookingSeats,
                          ShowtimeRepository showtimes, FoodItemRepository food, PromoCodeRepository promos,
                          LoyaltyService loyalty, ApplicationEventPublisher events, PaymentGateway payments,
                          AppProperties props) {
        this.bookings = bookings;
        this.bookingSeats = bookingSeats;
        this.showtimes = showtimes;
        this.food = food;
        this.promos = promos;
        this.loyalty = loyalty;
        this.events = events;
        this.payments = payments;
        this.holdMinutes = props.booking() == null || props.booking().holdMinutes() <= 0 ? 10 : props.booking().holdMinutes();
    }

    // ---- price preview -------------------------------------------------------------

    /**
     * Works out the price without saving anything, so the checkout page can show
     * discounts before the customer confirms. A bad promo code is reported in
     * promoMessage instead of failing.
     */
    @Transactional(readOnly = true)
    public QuoteResponse quote(User user, CreateBookingRequest req) {
        Showtime showtime = showtimes.findById(req.showtimeId())
                .orElseThrow(() -> ApiException.notFound("Showtime", req.showtimeId()));
        Booking draft = draft(user, showtime, req);
        Discounts d = discounts(user, draft, req, false);
        long rewards = loyalty.status(user.getId()).rewardsAvailable();
        return new QuoteResponse(draft.getSeatTotal(), draft.getFoodTotal(), d.loyalty(), d.promo(),
                draft.getSeatTotal().add(draft.getFoodTotal()).subtract(d.loyalty()).subtract(d.promo()).max(BigDecimal.ZERO),
                d.promoCode() == null ? null : d.promoCode().getCode(), d.promoMessage(), rewards);
    }

    // ---- booking -------------------------------------------------------------------

    /**
     * Books seats (and optional food) in one transaction.
     * 1. Lock the showtime row so concurrent bookings for it queue up.
     * 2. Validate seats against the layout and what's already taken.
     * 3. Apply loyalty reward and promo code (claiming one promo use atomically).
     * 4. Save; the uq_active_seat index is a last line of defence.
     * 5. If there's something to pay, hold the seats and create a payment at UrBank;
     *    the booking is confirmed when the bank says it's paid ({@link #onPaymentSucceeded}).
     */
    @Transactional
    public Booking create(User user, CreateBookingRequest req) {
        Showtime showtime = showtimes.findByIdForUpdate(req.showtimeId())
                .orElseThrow(() -> ApiException.notFound("Showtime", req.showtimeId()));
        Booking booking = draft(user, showtime, req);
        Discounts d = discounts(user, booking, req, true);
        if (d.promoCode() != null && promos.claimUse(d.promoCode().getId()) == 0) {
            throw ApiException.conflict("Promo code " + d.promoCode().getCode() + " has just been fully used");
        }
        booking.applyDiscount(d.loyalty().add(d.promo()),
                d.promoCode() == null ? null : d.promoCode().getCode(),
                d.loyalty().signum() > 0);
        if (booking.getTotal().signum() == 0) {
            booking.confirmFree();
            Booking saved = bookings.saveAndFlush(booking);
            events.publishEvent(new BookingConfirmedEvent(saved.getId()));
            return saved;
        }
        Instant holdUntil = Instant.now().plusSeconds(holdMinutes * 60L);
        String description = showtime.getMovie().getTitle() + " · " + booking.getSeats().size()
                + " seat" + (booking.getSeats().size() > 1 ? "s" : "") + " · " + booking.getCode();
        String reference = payments.createPayment(booking.getCode(), booking.getTotal(), description, holdUntil);
        booking.awaitPayment(reference, holdUntil);
        return bookings.saveAndFlush(booking);
    }

    // ---- payment results from the bank ------------------------------------------------

    /**
     * Runs inside the bank's payment transaction: if anything here fails, the customer's
     * money movement is rolled back too, so nobody pays for a booking that didn't happen.
     */
    @EventListener
    public void onPaymentSucceeded(PaymentSucceededEvent e) {
        Booking b = bookings.findByCode(e.merchantReference())
                .orElseThrow(() -> new IllegalStateException("No booking " + e.merchantReference()));
        if (b.getStatus() != Booking.Status.PENDING_PAYMENT) {
            throw ApiException.conflict("This booking is no longer waiting for payment");
        }
        b.confirmPaid();
        events.publishEvent(new BookingConfirmedEvent(b.getId()));
    }

    @EventListener
    public void onPaymentCancelled(PaymentCancelledEvent e) {
        bookings.findByCode(e.merchantReference())
                .filter(b -> b.getStatus() == Booking.Status.PENDING_PAYMENT)
                .ifPresent(this::cancelAndRelease);
    }

    /** Called by BookingExpiryJob for each booking whose hold ran out. */
    @Transactional
    public void expireIfUnpaid(String code) {
        Booking b = bookings.findByCode(code).orElse(null);
        if (b == null || b.getStatus() != Booking.Status.PENDING_PAYMENT) return;
        if (b.getPaymentReference() != null && !payments.expireUnpaid(b.getPaymentReference())) {
            return; // it was paid at the last second; the payment listener confirmed it
        }
        b.expire();
        if (b.getPromoCode() != null) promos.releaseUse(b.getPromoCode());
    }

    private void cancelAndRelease(Booking b) {
        b.cancel();
        if (b.getPromoCode() != null) promos.releaseUse(b.getPromoCode());
    }

    /** Builds an unsaved booking with seats and food, checking everything except discounts. */
    private Booking draft(User user, Showtime showtime, CreateBookingRequest req) {
        if (!showtime.isBookable(LocalDateTime.now())) {
            throw ApiException.badRequest("This showtime can no longer be booked");
        }
        Theater theater = showtime.getTheater();
        Set<String> requested = new LinkedHashSet<>();
        for (String label : req.seats()) {
            Theater.Seat seat = theater.findSeat(label)
                    .orElseThrow(() -> ApiException.badRequest("Seat " + label + " does not exist in " + theater.getName()));
            if (!requested.add(seat.label())) {
                throw ApiException.badRequest("Seat " + seat.label() + " is listed twice");
            }
        }
        Set<String> taken = new HashSet<>(bookingSeats.findActiveSeatLabels(showtime.getId()));
        List<String> clash = requested.stream().filter(taken::contains).toList();
        if (!clash.isEmpty()) {
            throw ApiException.conflict("Already booked: " + String.join(", ", clash));
        }

        Booking booking = new Booking(newCode(), user, showtime);
        for (String label : requested) {
            Theater.Seat seat = theater.findSeat(label).orElseThrow();
            booking.addSeat(seat.label(), seat.tier().name(), seat.price());
        }
        if (req.food() != null) {
            for (FoodLine line : req.food()) {
                FoodItem item = food.findById(line.foodId())
                        .filter(FoodItem::isAvailable)
                        .orElseThrow(() -> ApiException.badRequest("Food item " + line.foodId() + " is not available"));
                booking.addFood(item, line.quantity());
            }
        }
        return booking;
    }

    private record Discounts(BigDecimal loyalty, BigDecimal promo, PromoCode promoCode, String promoMessage) {
    }

    /**
     * Loyalty first (the cheapest seat is free), then the promo code on what's left.
     * When strict, a bad promo code or unavailable reward is an error; otherwise it's a message.
     */
    private Discounts discounts(User user, Booking booking, CreateBookingRequest req, boolean strict) {
        BigDecimal loyaltyDiscount = BigDecimal.ZERO;
        if (Boolean.TRUE.equals(req.useLoyaltyReward())) {
            if (loyalty.status(user.getId()).rewardsAvailable() > 0) {
                loyaltyDiscount = booking.getSeats().stream().map(BookingSeat::getPrice)
                        .min(Comparator.naturalOrder()).orElse(BigDecimal.ZERO);
            } else if (strict) {
                throw ApiException.badRequest("You don't have a free-ticket reward yet");
            }
        }

        BigDecimal afterLoyalty = booking.getSeatTotal().add(booking.getFoodTotal()).subtract(loyaltyDiscount);
        String code = req.promoCode() == null ? "" : req.promoCode().trim();
        if (code.isEmpty()) {
            return new Discounts(loyaltyDiscount, BigDecimal.ZERO, null, null);
        }
        PromoCode promo = promos.findByCodeIgnoreCase(code).orElse(null);
        String problem = promo == null ? "Promo code " + code.toUpperCase() + " doesn't exist"
                : promo.problemWith(afterLoyalty, LocalDate.now()).orElse(null);
        if (problem != null) {
            if (strict) throw ApiException.badRequest(problem);
            return new Discounts(loyaltyDiscount, BigDecimal.ZERO, null, problem);
        }
        BigDecimal promoDiscount = promo.discountFor(afterLoyalty);
        return new Discounts(loyaltyDiscount, promoDiscount, promo,
                (promo.getDescription() == null ? "Promo applied" : promo.getDescription()));
    }

    // ---- cancel / view -------------------------------------------------------------

    /** Customers cancel their own bookings before the show starts; admins can cancel any. */
    @Transactional
    public Booking cancel(String code, User actor) {
        Booking b = bookings.findByCode(code).orElseThrow(() -> ApiException.notFound("Booking", code));
        boolean isAdmin = actor.getRole() == User.Role.ADMIN;
        if (!isAdmin && !b.getUser().getId().equals(actor.getId())) {
            // 404 rather than 403, so codes of other people's bookings can't be discovered.
            throw ApiException.notFound("Booking", code);
        }
        if (b.getStatus() == Booking.Status.CANCELLED || b.getStatus() == Booking.Status.EXPIRED) {
            throw ApiException.conflict("Booking is already " + b.getStatus().name().toLowerCase());
        }
        if (b.getCheckedInAt() != null) {
            throw ApiException.conflict("This ticket has already been used at the door");
        }
        if (!isAdmin && !b.getShowtime().getStartsAt().isAfter(LocalDateTime.now())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "The show has already started");
        }
        if (b.getPaymentReference() != null) {
            if (b.getStatus() == Booking.Status.PENDING_PAYMENT) {
                if (!payments.cancelUnpaid(b.getPaymentReference())) {
                    throw ApiException.conflict("This booking was just paid. Refresh and try again to cancel with a refund.");
                }
            } else if (b.getPaymentStatus() == Booking.PaymentStatus.PAID) {
                payments.refund(b.getPaymentReference(), "booking " + b.getCode() + " cancelled");
            }
        }
        cancelAndRelease(b);
        return b;
    }

    @Transactional(readOnly = true)
    public Booking getForUser(String code, User actor) {
        Booking b = bookings.findByCode(code).orElseThrow(() -> ApiException.notFound("Booking", code));
        if (actor.getRole() != User.Role.ADMIN && !b.getUser().getId().equals(actor.getId())) {
            throw ApiException.notFound("Booking", code);
        }
        return b;
    }

    // ---- check-in at the door ------------------------------------------------------

    /**
     * Marks a ticket as used. Refused if it's cancelled, already used, too early
     * (more than 2 hours before the show) or the show has ended.
     */
    @Transactional
    public Booking checkIn(String code) {
        String normalized = code == null ? "" : code.trim().toUpperCase();
        Booking b = bookings.findByCode(normalized)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "No ticket with code " + normalized));
        switch (b.getStatus()) {
            case CANCELLED -> throw ApiException.conflict("Ticket " + normalized + " was cancelled");
            case EXPIRED -> throw ApiException.conflict("Ticket " + normalized + " was never paid (expired)");
            case PENDING_PAYMENT -> throw ApiException.conflict("Ticket " + normalized + " hasn't been paid yet");
            case CONFIRMED -> { }
        }
        if (b.getCheckedInAt() != null) {
            String when = DateTimeFormatter.ofPattern("HH:mm 'on' d MMM").withZone(ZoneId.systemDefault())
                    .format(b.getCheckedInAt());
            throw ApiException.conflict("Ticket " + normalized + " was already used at " + when);
        }
        LocalDateTime now = LocalDateTime.now();
        Showtime s = b.getShowtime();
        if (now.isBefore(s.getStartsAt().minusMinutes(CHECK_IN_OPENS_MINUTES_BEFORE))) {
            throw ApiException.badRequest("Too early: check-in opens 2 hours before the show ("
                    + s.getStartsAt().toLocalDate() + " " + s.getStartsAt().toLocalTime() + ")");
        }
        if (now.isAfter(s.blockedUntil())) {
            throw ApiException.badRequest("This show has already ended");
        }
        b.checkIn(Instant.now());
        return b;
    }

    private String newCode() {
        String code;
        do {
            StringBuilder sb = new StringBuilder("BK");
            for (int i = 0; i < 8; i++) {
                sb.append(CODE_CHARS.charAt(random.nextInt(CODE_CHARS.length())));
            }
            code = sb.toString();
        } while (bookings.existsByCode(code));
        return code;
    }
}
