package com.urticket.booking;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import com.urticket.showtime.Showtime;
import com.urticket.user.User;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;

@Entity
public class Booking {

    /** PENDING_PAYMENT: seats held until holdExpiresAt while the customer pays. */
    public enum Status { PENDING_PAYMENT, CONFIRMED, CANCELLED, EXPIRED }

    /** VOIDED: never paid (cancelled or expired before payment). */
    public enum PaymentStatus { PENDING, PAID, REFUNDED, VOIDED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String code;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "showtime_id")
    private Showtime showtime;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_status", nullable = false)
    private PaymentStatus paymentStatus;

    @Column(name = "seat_total", nullable = false)
    private BigDecimal seatTotal = BigDecimal.ZERO;
    @Column(name = "food_total", nullable = false)
    private BigDecimal foodTotal = BigDecimal.ZERO;
    @Column(name = "discount_total", nullable = false)
    private BigDecimal discountTotal = BigDecimal.ZERO;
    @Column(nullable = false)
    private BigDecimal total = BigDecimal.ZERO;

    @Column(name = "promo_code")
    private String promoCode;
    @Column(name = "loyalty_reward_used", nullable = false)
    private boolean loyaltyRewardUsed;
    @Column(name = "checked_in_at")
    private Instant checkedInAt;

    @Column(name = "hold_expires_at")
    private Instant holdExpiresAt;

    @Column(name = "payment_reference")
    private String paymentReference;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @OneToMany(mappedBy = "booking", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("seatLabel")
    private List<BookingSeat> seats = new ArrayList<>();

    @OneToMany(mappedBy = "booking", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<BookingFood> food = new ArrayList<>();

    protected Booking() {
    }

    public Booking(String code, User user, Showtime showtime) {
        this.code = code;
        this.user = user;
        this.showtime = showtime;
        this.status = Status.PENDING_PAYMENT;
        this.paymentStatus = PaymentStatus.PENDING;
    }

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
    }

    public void addSeat(String label, String tier, BigDecimal price) {
        seats.add(new BookingSeat(this, label, tier, price));
        seatTotal = seatTotal.add(price);
        recalculate();
    }

    public void addFood(com.urticket.food.FoodItem item, int quantity) {
        food.add(new BookingFood(this, item, quantity, item.getPrice()));
        foodTotal = foodTotal.add(item.getPrice().multiply(BigDecimal.valueOf(quantity)));
        recalculate();
    }

    /** Applies discounts worked out by PricingService. The total never goes below zero. */
    public void applyDiscount(BigDecimal amount, String promoCode, boolean loyaltyRewardUsed) {
        this.discountTotal = amount.min(seatTotal.add(foodTotal));
        this.promoCode = promoCode;
        this.loyaltyRewardUsed = loyaltyRewardUsed;
        recalculate();
    }

    private void recalculate() {
        total = seatTotal.add(foodTotal).subtract(discountTotal).max(BigDecimal.ZERO);
    }

    public void checkIn(Instant when) {
        this.checkedInAt = when;
    }

    /** Seats stay held until `until` while the customer pays at the bank. */
    public void awaitPayment(String paymentReference, Instant until) {
        this.paymentReference = paymentReference;
        this.holdExpiresAt = until;
    }

    public void confirmPaid() {
        requirePending();
        status = Status.CONFIRMED;
        paymentStatus = PaymentStatus.PAID;
        holdExpiresAt = null;
    }

    /** Nothing to pay (discounts covered everything). */
    public void confirmFree() {
        requirePending();
        status = Status.CONFIRMED;
        paymentStatus = PaymentStatus.PAID;
    }

    public void cancel() {
        paymentStatus = paymentStatus == PaymentStatus.PAID ? PaymentStatus.REFUNDED : PaymentStatus.VOIDED;
        status = Status.CANCELLED;
        holdExpiresAt = null;
        seats.forEach(BookingSeat::release);
    }

    public void expire() {
        requirePending();
        status = Status.EXPIRED;
        paymentStatus = PaymentStatus.VOIDED;
        seats.forEach(BookingSeat::release);
    }

    private void requirePending() {
        if (status != Status.PENDING_PAYMENT) {
            throw new IllegalStateException("Booking " + code + " is " + status + ", not waiting for payment");
        }
    }

    public Long getId() { return id; }
    public String getCode() { return code; }
    public User getUser() { return user; }
    public Showtime getShowtime() { return showtime; }
    public Status getStatus() { return status; }
    public PaymentStatus getPaymentStatus() { return paymentStatus; }
    public BigDecimal getSeatTotal() { return seatTotal; }
    public BigDecimal getFoodTotal() { return foodTotal; }
    public BigDecimal getDiscountTotal() { return discountTotal; }
    public BigDecimal getTotal() { return total; }
    public String getPromoCode() { return promoCode; }
    public boolean isLoyaltyRewardUsed() { return loyaltyRewardUsed; }
    public Instant getCheckedInAt() { return checkedInAt; }
    public Instant getHoldExpiresAt() { return holdExpiresAt; }
    public String getPaymentReference() { return paymentReference; }
    public Instant getCreatedAt() { return createdAt; }
    public List<BookingSeat> getSeats() { return seats; }
    public List<BookingFood> getFood() { return food; }
}
