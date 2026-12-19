package com.urticket.bank;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.List;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.urticket.common.ApiException;

/**
 * UrBank, a pretend bank in TEST MODE. Customers approve payments with phone number + 6-digit PIN.
 * Money only ever moves inside these tables; nothing touches a real bank.
 */
@Service
public class UrBankService implements PaymentGateway {

    static final int MAX_PIN_ATTEMPTS = 3;
    static final int LOCK_MINUTES = 5;
    static final BigDecimal MAX_TOP_UP = new BigDecimal("1000000");

    private static final String CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private final SecureRandom random = new SecureRandom();

    private final BankAccountRepository accounts;
    private final BankPaymentRepository payments;
    private final BankTransactionRepository transactions;
    private final PasswordEncoder passwordEncoder;
    private final ApplicationEventPublisher events;

    public UrBankService(BankAccountRepository accounts, BankPaymentRepository payments,
                         BankTransactionRepository transactions, PasswordEncoder passwordEncoder,
                         ApplicationEventPublisher events) {
        this.accounts = accounts;
        this.payments = payments;
        this.transactions = transactions;
        this.passwordEncoder = passwordEncoder;
        this.events = events;
    }

    // ---- PaymentGateway (called by the booking code) ------------------------------

    @Override
    @Transactional
    public String createPayment(String merchantReference, BigDecimal amount, String description, Instant expiresAt) {
        BankAccount merchant = accounts.findFirstByType(BankAccount.Type.MERCHANT)
                .orElseThrow(() -> new IllegalStateException("UrBank has no merchant account"));
        String reference = "PAY-" + randomCode(16);
        payments.save(new BankPayment(reference, merchant, merchantReference, description, amount, expiresAt));
        return reference;
    }

    @Override
    @Transactional
    public boolean cancelUnpaid(String reference) {
        BankPayment p = lock(reference);
        if (p.getStatus() == BankPayment.Status.SUCCEEDED || p.getStatus() == BankPayment.Status.REFUNDED) return false;
        if (p.getStatus() == BankPayment.Status.PENDING) p.setStatus(BankPayment.Status.CANCELLED);
        return true;
    }

    @Override
    @Transactional
    public boolean expireUnpaid(String reference) {
        BankPayment p = lock(reference);
        if (p.getStatus() == BankPayment.Status.SUCCEEDED || p.getStatus() == BankPayment.Status.REFUNDED) return false;
        if (p.getStatus() == BankPayment.Status.PENDING) p.setStatus(BankPayment.Status.EXPIRED);
        return true;
    }

    @Override
    @Transactional
    public void refund(String reference, String reason) {
        BankPayment p = lock(reference);
        if (p.getStatus() == BankPayment.Status.REFUNDED) return;
        if (p.getStatus() != BankPayment.Status.SUCCEEDED) {
            throw ApiException.conflict("Payment " + reference + " was never paid, so it can't be refunded");
        }
        Instant now = Instant.now();
        moveMoney(p.getMerchant(), p.getPayer(), p.getAmount(), p,
                BankTransaction.Type.REFUND, "Refund to customer: " + reason,
                BankTransaction.Type.REFUND, "Refund: " + p.getDescription());
        p.markRefunded(now);
    }

    // ---- The pay page ------------------------------------------------------------------

    public record PaymentView(String reference, String merchantName, String description, BigDecimal amount,
                              BankPayment.Status status, Instant expiresAt, long secondsLeft,
                              String merchantReference) {
    }

    public record PayResult(String paymentReference, String transactionReference, BigDecimal amount,
                            BigDecimal balanceAfter, String payerName, String accountNo, Instant paidAt,
                            String merchantReference) {
    }

    @Transactional(readOnly = true)
    public PaymentView view(String reference) {
        BankPayment p = payments.findByReference(reference)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Payment not found"));
        Instant now = Instant.now();
        BankPayment.Status shown = p.getStatus() == BankPayment.Status.PENDING && !now.isBefore(p.getExpiresAt())
                ? BankPayment.Status.EXPIRED : p.getStatus();
        long left = Math.max(0, p.getExpiresAt().getEpochSecond() - now.getEpochSecond());
        return new PaymentView(p.getReference(), p.getMerchant().getHolderName(), p.getDescription(), p.getAmount(),
                shown, p.getExpiresAt(), shown == BankPayment.Status.PENDING ? left : 0, p.getMerchantReference());
    }

    /**
     * The customer approves the payment. Checks run before any money moves; the PIN-attempt
     * counter is saved even when the PIN is wrong (noRollbackFor), so lockout really works.
     */
    @Transactional(noRollbackFor = ApiException.class)
    public PayResult pay(String reference, String phone, String pin) {
        BankPayment p = lock(reference);
        Instant now = Instant.now();
        switch (p.getStatus()) {
            case SUCCEEDED, REFUNDED -> throw ApiException.conflict("This payment has already been made");
            case CANCELLED -> throw new ApiException(HttpStatus.GONE, "This payment was cancelled");
            case EXPIRED -> throw new ApiException(HttpStatus.GONE, "This payment request has expired");
            case PENDING -> { }
        }
        if (!now.isBefore(p.getExpiresAt())) {
            throw new ApiException(HttpStatus.GONE, "This payment request has expired");
        }

        BankAccount payer = checkPin(phone, pin, now);
        if (payer.getBalance().compareTo(p.getAmount()) < 0) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Not enough money in this account. Balance: "
                    + payer.getBalance().stripTrailingZeros().toPlainString() + " KS");
        }

        BankTransaction tx = moveMoney(payer, p.getMerchant(), p.getAmount(), p,
                BankTransaction.Type.PAYMENT, "Paid " + p.getMerchant().getHolderName() + ": " + p.getDescription(),
                BankTransaction.Type.RECEIVED, "From " + payer.getHolderName() + ": " + p.getDescription());
        p.markPaid(payer, now);
        // The booking is confirmed in this same transaction (listener in BookingService).
        events.publishEvent(new PaymentSucceededEvent(p.getReference(), p.getMerchantReference()));
        return new PayResult(p.getReference(), tx.getReference(), p.getAmount(), payer.getBalance(),
                payer.getHolderName(), payer.getAccountNo(), now, p.getMerchantReference());
    }

    /** The customer presses "Cancel payment" on the pay page. */
    @Transactional
    public void cancelByCustomer(String reference) {
        BankPayment p = lock(reference);
        if (p.getStatus() != BankPayment.Status.PENDING) {
            throw ApiException.conflict("This payment can no longer be cancelled");
        }
        p.setStatus(BankPayment.Status.CANCELLED);
        events.publishEvent(new PaymentCancelledEvent(p.getReference(), p.getMerchantReference()));
    }

    // ---- Online banking ----------------------------------------------------------------

    public record TransactionView(String reference, BankTransaction.Type type, BigDecimal amount,
                                  BigDecimal balanceAfter, String description, Instant createdAt) {
        static TransactionView from(BankTransaction t) {
            return new TransactionView(t.getReference(), t.getType(), t.getAmount(), t.getBalanceAfter(),
                    t.getDescription(), t.getCreatedAt());
        }
    }

    public record AccountView(String accountNo, String holderName, String phone, BigDecimal balance,
                              List<TransactionView> transactions) {
    }

    @Transactional(noRollbackFor = ApiException.class)
    public AccountView account(String phone, String pin) {
        BankAccount a = checkPin(phone, pin, Instant.now());
        return summary(a);
    }

    /** TEST MODE only: adds pretend money to an account. */
    @Transactional(noRollbackFor = ApiException.class)
    public AccountView topUp(String phone, String pin, BigDecimal amount) {
        if (amount == null || amount.signum() <= 0 || amount.compareTo(MAX_TOP_UP) > 0) {
            throw ApiException.badRequest("Top up between 1 and 1,000,000 KS at a time");
        }
        BankAccount a = checkPin(phone, pin, Instant.now());
        BankAccount locked = accounts.lockById(a.getId()).orElseThrow();
        locked.credit(amount);
        transactions.save(new BankTransaction(txRef(), locked, null, BankTransaction.Type.TOP_UP, amount,
                "Test money top-up"));
        return summary(locked);
    }

    // ---- helpers -----------------------------------------------------------------------

    private AccountView summary(BankAccount a) {
        List<TransactionView> list = transactions.findByAccountIdOrderByCreatedAtDescIdDesc(a.getId(), PageRequest.of(0, 50))
                .stream().map(TransactionView::from).toList();
        return new AccountView(a.getAccountNo(), a.getHolderName(), a.getPhone(), a.getBalance(), list);
    }

    /** Phone + PIN check with lockout after 3 wrong tries. Errors never say which part was wrong. */
    private BankAccount checkPin(String phone, String pin, Instant now) {
        String normalized = normalizePhone(phone);
        BankAccount a = accounts.findByPhone(normalized)
                .filter(x -> x.getType() == BankAccount.Type.CUSTOMER)
                .orElseThrow(() -> ApiException.badRequest("Wrong phone number or PIN"));
        if (a.isLocked(now)) {
            throw new ApiException(HttpStatus.LOCKED, "Too many wrong PINs. This account is locked for a few minutes.");
        }
        if (pin == null || a.getPinHash() == null || !passwordEncoder.matches(pin, a.getPinHash())) {
            int left = a.recordFailedPin(MAX_PIN_ATTEMPTS, now, LOCK_MINUTES);
            throw left == 0
                    ? new ApiException(HttpStatus.LOCKED, "Too many wrong PINs. This account is locked for " + LOCK_MINUTES + " minutes.")
                    : ApiException.badRequest("Wrong phone number or PIN. " + left + " tr" + (left == 1 ? "y" : "ies") + " left.");
        }
        a.recordGoodPin();
        return a;
    }

    /** "09 111 111 111", "+959111111111" and "9111111111" all become "09111111111". */
    static String normalizePhone(String phone) {
        if (phone == null) return "";
        String digits = phone.replaceAll("\\D", "");
        if (digits.startsWith("959")) digits = "0" + digits.substring(2);
        else if (digits.startsWith("9") && !digits.startsWith("09")) digits = "0" + digits;
        return digits;
    }

    /**
     * Moves money between two accounts and writes a statement line for each.
     * Accounts are locked in id order so two transfers can never deadlock each other.
     */
    private BankTransaction moveMoney(BankAccount from, BankAccount to, BigDecimal amount, BankPayment payment,
                                      BankTransaction.Type fromType, String fromText,
                                      BankTransaction.Type toType, String toText) {
        boolean fromFirst = from.getId() < to.getId();
        BankAccount first = accounts.lockById(fromFirst ? from.getId() : to.getId()).orElseThrow();
        BankAccount second = accounts.lockById(fromFirst ? to.getId() : from.getId()).orElseThrow();
        BankAccount src = fromFirst ? first : second;
        BankAccount dst = fromFirst ? second : first;
        if (src.getBalance().compareTo(amount) < 0) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Not enough money in the account");
        }
        src.debit(amount);
        dst.credit(amount);
        BankTransaction out = transactions.save(new BankTransaction(txRef(), src, payment, fromType, amount.negate(), fromText));
        transactions.save(new BankTransaction(txRef(), dst, payment, toType, amount, toText));
        return out;
    }

    private BankPayment lock(String reference) {
        return payments.lockByReference(reference)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Payment not found"));
    }

    private String txRef() {
        String r;
        do {
            r = "TX" + randomCode(10);
        } while (transactions.existsByReference(r));
        return r;
    }

    private String randomCode(int n) {
        StringBuilder sb = new StringBuilder(n);
        for (int i = 0; i < n; i++) sb.append(CHARS.charAt(random.nextInt(CHARS.length())));
        return sb.toString();
    }
}
