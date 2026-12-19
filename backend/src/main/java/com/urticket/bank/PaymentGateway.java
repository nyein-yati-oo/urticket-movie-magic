package com.urticket.bank;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * What the booking code needs from a payment provider. UrBank (TEST MODE) implements it today;
 * a real KBZPay / WavePay adapter could implement the same interface later.
 *
 * When a customer pays or cancels on the bank's page, the gateway publishes a
 * {@link PaymentSucceededEvent} or {@link PaymentCancelledEvent} carrying the merchant's reference
 * (the booking code). Listeners run in the same transaction, so money and booking change together.
 */
public interface PaymentGateway {

    record PaymentSucceededEvent(String paymentReference, String merchantReference) {
    }

    record PaymentCancelledEvent(String paymentReference, String merchantReference) {
    }

    /** Creates a payment request and returns its reference (used in the pay page URL). */
    String createPayment(String merchantReference, BigDecimal amount, String description, Instant expiresAt);

    /** Cancels an unpaid payment. Returns false if it was already paid (then nothing changes). */
    boolean cancelUnpaid(String paymentReference);

    /** Marks an unpaid payment as expired. Returns false if it was already paid. */
    boolean expireUnpaid(String paymentReference);

    /** Gives a paid payment's money back to the customer. */
    void refund(String paymentReference, String reason);
}
