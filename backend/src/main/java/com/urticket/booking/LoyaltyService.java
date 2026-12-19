package com.urticket.booking;

import java.time.LocalDateTime;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Watch 5, get 1 free": every confirmed booking whose show has started is a stamp.
 * Each 5 stamps earn one reward = one free seat (the cheapest seat in the booking).
 * A booking paid for with a reward doesn't earn a stamp itself.
 */
@Service
public class LoyaltyService {

    public static final int STAMPS_PER_REWARD = 5;

    public record LoyaltyStatus(long stamps, int stampsPerReward, long stampsTowardNext,
                                long rewardsEarned, long rewardsUsed, long rewardsAvailable) {
    }

    private final BookingRepository bookings;

    public LoyaltyService(BookingRepository bookings) {
        this.bookings = bookings;
    }

    @Transactional(readOnly = true)
    public LoyaltyStatus status(Long userId) {
        long stamps = bookings.countLoyaltyStamps(userId, LocalDateTime.now());
        long used = bookings.countLoyaltyRewardsUsed(userId);
        long earned = stamps / STAMPS_PER_REWARD;
        return new LoyaltyStatus(stamps, STAMPS_PER_REWARD, stamps % STAMPS_PER_REWARD,
                earned, used, Math.max(0, earned - used));
    }
}
