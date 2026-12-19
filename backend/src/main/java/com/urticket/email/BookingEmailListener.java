package com.urticket.email;

import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.urticket.booking.BookingRepository;
import com.urticket.booking.BookingService.BookingConfirmedEvent;
import com.urticket.booking.QrCodeService;

/**
 * Sends the confirmation email only after the booking is really saved (AFTER_COMMIT),
 * on a background thread (@Async) so the customer doesn't wait for the mail server.
 */
@Component
public class BookingEmailListener {

    private final BookingRepository bookings;
    private final QrCodeService qr;
    private final EmailSender email;

    public BookingEmailListener(BookingRepository bookings, QrCodeService qr, EmailSender email) {
        this.bookings = bookings;
        this.qr = qr;
        this.email = email;
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Transactional(propagation = Propagation.REQUIRES_NEW, readOnly = true)
    public void onBookingConfirmed(BookingConfirmedEvent event) {
        bookings.findById(event.bookingId()).ifPresent(b -> {
            // Touch lazy collections inside the transaction.
            b.getSeats().size();
            b.getFood().forEach(f -> f.getFoodItem().getName());
            email.send(EmailTemplates.bookingConfirmed(b, qr.png(b.getCode(), 440)));
        });
    }
}
