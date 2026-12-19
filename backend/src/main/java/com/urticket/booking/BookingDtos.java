package com.urticket.booking;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class BookingDtos {

    private BookingDtos() {
    }

    public record FoodLine(@NotNull Long foodId, @NotNull @Min(1) @Max(20) Integer quantity) {
    }

    /**
     * e.g. {"showtimeId": 3, "seats": ["C5","C6"], "food": [{"foodId": 1, "quantity": 2}],
     *       "promoCode": "WELCOME10", "useLoyaltyReward": true}
     */
    public record CreateBookingRequest(@NotNull Long showtimeId,
                                       @NotEmpty @Size(max = 10, message = "at most 10 seats per booking")
                                       List<String> seats,
                                       @Valid List<FoodLine> food,
                                       @Size(max = 30) String promoCode,
                                       Boolean useLoyaltyReward) {
    }

    /** Price preview. promoMessage explains why a code did or didn't apply. */
    public record QuoteResponse(BigDecimal seatTotal, BigDecimal foodTotal, BigDecimal loyaltyDiscount,
                                BigDecimal promoDiscount, BigDecimal total, String promoCode,
                                String promoMessage, long loyaltyRewardsAvailable) {
    }

    public record SeatLine(String label, String tier, BigDecimal price) {
    }

    public record FoodLineResponse(Long foodId, String name, int quantity, BigDecimal unitPrice) {
    }

    public record BookingResponse(Long id, String code, String status, String paymentStatus,
                                  Long showtimeId, String movieTitle, String theaterName, LocalDateTime startsAt,
                                  String customerName, String customerEmail,
                                  List<SeatLine> seats, List<FoodLineResponse> food,
                                  BigDecimal seatTotal, BigDecimal foodTotal, BigDecimal discountTotal,
                                  BigDecimal total, String promoCode, boolean loyaltyRewardUsed,
                                  Instant createdAt, Instant checkedInAt,
                                  Instant holdExpiresAt, String paymentReference) {

        public static BookingResponse from(Booking b) {
            var s = b.getShowtime();
            return new BookingResponse(b.getId(), b.getCode(), b.getStatus().name(), b.getPaymentStatus().name(),
                    s.getId(), s.getMovie().getTitle(), s.getTheater().getName(), s.getStartsAt(),
                    b.getUser().getUsername(), b.getUser().getEmail(),
                    b.getSeats().stream().map(x -> new SeatLine(x.getSeatLabel(), x.getTier(), x.getPrice())).toList(),
                    b.getFood().stream().map(f -> new FoodLineResponse(f.getFoodItem().getId(),
                            f.getFoodItem().getName(), f.getQuantity(), f.getUnitPrice())).toList(),
                    b.getSeatTotal(), b.getFoodTotal(), b.getDiscountTotal(), b.getTotal(),
                    b.getPromoCode(), b.isLoyaltyRewardUsed(), b.getCreatedAt(), b.getCheckedInAt(),
                    b.getHoldExpiresAt(), b.getPaymentReference());
        }
    }
}
