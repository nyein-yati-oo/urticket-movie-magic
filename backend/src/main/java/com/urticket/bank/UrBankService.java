package com.urticket.bank;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;

import com.urticket.common.ApiException;
import com.urticket.config.AppProperties;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;

/**
 * UrBank, a pretend bank in TEST MODE. Customers approve payments with phone number + 6-digit PIN.
 * Money only ever moves inside these tables; nothing touches a real bank.
 */
@Service
public class UrBankService implements PaymentGateway {

    static final int MAX_PIN_ATTEMPTS = 3;
    static final int LOCK_MINUTES = 5;
    static final BigDecimal MAX_AMOUNT = new BigDecimal("1000000");
    private static final int MAX_DESCRIPTION = 200;
    private static final Pattern MYANMAR_MOBILE = Pattern.compile("09\\d{7,9}");
    private static final Pattern EASY_PIN = Pattern.compile("(\\d)\\1{5}|123456|654321");

    private static final String CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private final SecureRandom random = new SecureRandom();

    private final BankAccountRepository accounts;
    private final BankPaymentRepository payments;
    private final BankTransactionRepository transactions;
    private final PasswordEncoder passwordEncoder;
    private final ApplicationEventPublisher events;
    private final EntityManager em;
    private final boolean testMode;

    public UrBankService(BankAccountRepository accounts, BankPaymentRepository payments,
                         BankTransactionRepository transactions, PasswordEncoder passwordEncoder,
                         ApplicationEventPublisher events, EntityManager em,
                         AppProperties props) {
        this.accounts = accounts;
        this.payments = payments;
        this.transactions = transactions;
        this.passwordEncoder = passwordEncoder;
        this.events = events;
        this.em = em;
        this.testMode = props.bank() != null && props.bank().testMode();
    }

    // ---- PaymentGateway (called by the booking code) ------------------------------

    @Override
    @Transactional
    public String createPayment(String merchantReference, BigDecimal amount, String description, Instant expiresAt) {
        BankAccount merchant = accounts.findFirstByType(BankAccount.Type.MERCHANT)
                .orElseThrow(() -> new IllegalStateException("UrBank has no merchant account"));
        String reference = "PAY-" + randomCode(16);
        payments.save(new BankPayment(reference, merchant, merchantReference, clip(description), amount, expiresAt));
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
        try {
            events.publishEvent(new PaymentSucceededEvent(p.getReference(), p.getMerchantReference()));
        } catch (ApiException e) {
            // noRollbackFor is only meant for wrong PINs. Here money has moved, so undo everything.
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
            throw e;
        }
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

    public boolean isTestMode() {
        return testMode;
    }

    /** TEST MODE only: adds pretend money to an account. */
    @Transactional(noRollbackFor = ApiException.class)
    public AccountView topUp(String phone, String pin, BigDecimal amount) {
        if (!testMode) throw new ApiException(HttpStatus.FORBIDDEN, "Test money is turned off");
        checkAmount(amount);
        BankAccount a = checkPin(phone, pin, Instant.now());
        a.credit(amount);
        transactions.save(new BankTransaction(txRef(), a, null, BankTransaction.Type.TOP_UP, amount,
                "Test money top-up"));
        return summary(a);
    }

    /** Opens an empty account. The demo bank can't send an SMS, so the phone number isn't verified. */
    @Transactional
    public AccountView openAccount(String name, String phone, String pin) {
        String normalized = normalizePhone(phone);
        if (!MYANMAR_MOBILE.matcher(normalized).matches()) {
            throw ApiException.badRequest("Enter a Myanmar mobile number, like 09123456789");
        }
        checkNewPin(pin);
        if (accounts.existsByPhone(normalized)) throw phoneTaken();
        String accountNo;
        do {
            accountNo = "2%03d-%04d-%04d".formatted(random.nextInt(1000), random.nextInt(10000), random.nextInt(10000));
        } while (accounts.existsByAccountNo(accountNo));
        try {
            return summary(accounts.saveAndFlush(new BankAccount(accountNo, normalized, name.trim(),
                    passwordEncoder.encode(pin), BankAccount.Type.CUSTOMER)));
        } catch (DataIntegrityViolationException e) { // someone opened it a moment ago
            throw phoneTaken();
        }
    }

    @Transactional(noRollbackFor = ApiException.class)
    public void changePin(String phone, String pin, String newPin) {
        BankAccount a = checkPin(phone, pin, Instant.now());
        if (newPin.equals(pin)) throw ApiException.badRequest("The new PIN must be different from the old one");
        checkNewPin(newPin);
        a.changePin(passwordEncoder.encode(newPin));
    }

    public record RecipientView(String phone, String maskedName) {
    }

    /** Lets the sender check who they are about to pay. The name is partly hidden, e.g. "Kyaw K***". */
    @Transactional(noRollbackFor = ApiException.class)
    public RecipientView recipient(String phone, String pin, String toPhone) {
        BankAccount from = checkPin(phone, pin, Instant.now());
        BankAccount to = findRecipient(from, toPhone);
        return new RecipientView(to.getPhone(), maskName(to.getHolderName()));
    }

    /** Sends money to another UrBank customer. Repeating a requestId changes nothing. */
    @Transactional(noRollbackFor = ApiException.class)
    public AccountView transfer(String phone, String pin, String toPhone, BigDecimal amount, String note, UUID requestId) {
        checkAmount(amount);
        // Lock both accounts in phone order: A->B and B->A at the same moment can't deadlock.
        Stream.of(normalizePhone(phone), normalizePhone(toPhone)).sorted().forEach(accounts::lockByPhone);
        BankAccount from = checkPin(phone, pin, Instant.now());
        BankAccount to = findRecipient(from, toPhone);
        if (transactions.existsByAccountIdAndRequestId(from.getId(), requestId)) return summary(from);
        if (from.getBalance().compareTo(amount) < 0) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Not enough money in this account");
        }
        String suffix = note == null || note.isBlank() ? "" : ": " + note.trim();
        moveMoney(from, to, amount, null,
                BankTransaction.Type.TRANSFER_OUT, "To " + maskName(to.getHolderName()) + " (" + to.getPhone() + ")" + suffix,
                BankTransaction.Type.TRANSFER_IN, "From " + from.getHolderName() + " (" + from.getPhone() + ")" + suffix)
                .setRequestId(requestId);
        return summary(from);
    }

    // ---- helpers -----------------------------------------------------------------------

    private static ApiException phoneTaken() {
        return ApiException.conflict("This phone number already has an UrBank account");
    }

    private static void checkAmount(BigDecimal amount) {
        if (amount == null || amount.signum() <= 0 || amount.compareTo(MAX_AMOUNT) > 0
                || amount.stripTrailingZeros().scale() > 0) {
            throw ApiException.badRequest("Enter a whole amount between 1 and 1,000,000 KS");
        }
    }

    private static void checkNewPin(String pin) {
        if (EASY_PIN.matcher(pin).matches()) {
            throw ApiException.badRequest("This PIN is too easy to guess. Choose another one.");
        }
    }

    private BankAccount findRecipient(BankAccount from, String toPhone) {
        BankAccount to = accounts.findByPhoneAndType(normalizePhone(toPhone), BankAccount.Type.CUSTOMER)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "No UrBank account has this phone number"));
        if (to.getId().equals(from.getId())) throw ApiException.badRequest("You can't send money to yourself");
        return to;
    }

    /** "Kyaw Kyaw" -> "Kyaw K***", "Aung" -> "A***" */
    static String maskName(String name) {
        int last = name.lastIndexOf(' ') + 1;
        return name.substring(0, name.offsetByCodePoints(last, 1)) + "***";
    }

    private static String clip(String text) {
        return text.length() <= MAX_DESCRIPTION ? text : text.substring(0, MAX_DESCRIPTION - 1) + "…";
    }

    private AccountView summary(BankAccount a) {
        List<TransactionView> list = transactions.findByAccountIdOrderByCreatedAtDescIdDesc(a.getId(), PageRequest.of(0, 50))
                .stream().map(TransactionView::from).toList();
        return new AccountView(a.getAccountNo(), a.getHolderName(), a.getPhone(), a.getBalance(), list);
    }

    /**
     * Phone + PIN check with lockout after 3 wrong tries. The account stays locked until the
     * transaction ends, so simultaneous guesses are counted one by one.
     */
    private BankAccount checkPin(String phone, String pin, Instant now) {
        String normalized = normalizePhone(phone);
        BankAccount a = accounts.lockByPhone(normalized)
                .filter(x -> x.getType() == BankAccount.Type.CUSTOMER)
                .orElseThrow(() -> ApiException.badRequest("Wrong phone number or PIN"));
        if (a.isLocked(now)) {
            throw new ApiException(HttpStatus.LOCKED, "Too many wrong PINs. This account is locked for a few minutes.");
        }
        // Demo accounts left over from testing must not work online: everyone knows their PIN.
        boolean publicPin = !testMode && BankDemoAccounts.DEMO_PIN.equals(pin);
        if (pin == null || publicPin || a.getPinHash() == null || !passwordEncoder.matches(pin, a.getPinHash())) {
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
     * Customers are always locked before the merchant (checkPin already holds the payer), so a
     * payment and a refund can never deadlock each other. For transfers, transfer() has already
     * locked both customers.
     * refresh() re-reads each balance after getting the lock. A plain locking query isn't enough:
     * Hibernate would keep the old balance of an account it had already loaded.
     */
    private BankTransaction moveMoney(BankAccount from, BankAccount to, BigDecimal amount, BankPayment payment,
                                      BankTransaction.Type fromType, String fromText,
                                      BankTransaction.Type toType, String toText) {
        boolean fromFirst = to.getType() == BankAccount.Type.MERCHANT;
        em.flush(); // refresh() would otherwise discard unsaved changes such as the PIN counter reset
        em.refresh(fromFirst ? from : to, LockModeType.PESSIMISTIC_WRITE);
        em.refresh(fromFirst ? to : from, LockModeType.PESSIMISTIC_WRITE);
        if (from.getBalance().compareTo(amount) < 0) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Not enough money in the account");
        }
        from.debit(amount);
        to.credit(amount);
        BankTransaction out = transactions.save(new BankTransaction(txRef(), from, payment, fromType, amount.negate(), clip(fromText)));
        transactions.save(new BankTransaction(txRef(), to, payment, toType, amount, clip(toText)));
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
