package com.urticket.booking;

import java.time.Instant;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Every 15 seconds, releases seats of bookings that weren't paid in time. */
@Component
public class BookingExpiryJob {

    private static final Logger log = LoggerFactory.getLogger(BookingExpiryJob.class);

    private final BookingRepository bookings;
    private final BookingService service;

    public BookingExpiryJob(BookingRepository bookings, BookingService service) {
        this.bookings = bookings;
        this.service = service;
    }

    @Scheduled(fixedDelayString = "${app.booking.expiry-check-ms:15000}", initialDelay = 5000)
    public void releaseUnpaid() {
        for (String code : bookings.findOverdueCodes(Instant.now())) {
            try {
                service.expireIfUnpaid(code); // each in its own transaction
                log.info("Booking {} expired unpaid; seats released", code);
            } catch (RuntimeException e) {
                log.warn("Could not expire booking {}: {}", code, e.getMessage());
            }
        }
    }
}
