package com.urticket.bank;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The cinema's view of its UrBank payments (admins only, see SecurityConfig).
 * There is no refund endpoint here on purpose: a refund always goes through cancelling the booking,
 * so the money and the seats can never get out of step.
 */
@RestController
@RequestMapping("/api/admin/bank")
public class AdminBankController {

    /** balance should always equal paid - refunded; the admin page warns if it doesn't. */
    public record Summary(BigDecimal balance, BigDecimal paid, BigDecimal refunded, BigDecimal pending,
                          long paidCount, long refundedCount, long pendingCount) {
    }

    public record PaymentRow(String reference, String bookingCode, String description, BigDecimal amount,
                             BankPayment.Status status, String payerName, String payerAccountNo,
                             Instant createdAt, Instant paidAt, Instant refundedAt) {
        static PaymentRow from(BankPayment p) {
            BankAccount payer = p.getPayer();
            return new PaymentRow(p.getReference(), p.getMerchantReference(), p.getDescription(), p.getAmount(),
                    p.getStatus(), payer == null ? null : payer.getHolderName(),
                    payer == null ? null : payer.getAccountNo(), p.getCreatedAt(), p.getPaidAt(), p.getRefundedAt());
        }
    }

    public record PaymentPage(List<PaymentRow> items, int page, int size, long totalItems, int totalPages) {
    }

    private final BankAccountRepository accounts;
    private final BankPaymentRepository payments;

    public AdminBankController(BankAccountRepository accounts, BankPaymentRepository payments) {
        this.accounts = accounts;
        this.payments = payments;
    }

    /** REPEATABLE_READ: all the numbers come from the same moment, even while customers are paying. */
    @GetMapping("/summary")
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Summary summary() {
        BigDecimal balance = accounts.findFirstByType(BankAccount.Type.MERCHANT)
                .map(BankAccount::getBalance).orElse(BigDecimal.ZERO);
        BigDecimal kept = payments.sumByStatus(BankPayment.Status.SUCCEEDED);
        BigDecimal refunded = payments.sumByStatus(BankPayment.Status.REFUNDED);
        long refundedCount = payments.countByStatus(BankPayment.Status.REFUNDED);
        return new Summary(balance, kept.add(refunded), refunded, payments.sumByStatus(BankPayment.Status.PENDING),
                payments.countByStatus(BankPayment.Status.SUCCEEDED) + refundedCount, refundedCount,
                payments.countByStatus(BankPayment.Status.PENDING));
    }

    /** Newest first. q searches the booking code, payment reference, payer name and description. */
    @GetMapping("/payments")
    @Transactional(readOnly = true)
    public PaymentPage payments(@RequestParam(required = false) BankPayment.Status status,
                                @RequestParam(defaultValue = "") String q,
                                @RequestParam(defaultValue = "0") int page,
                                @RequestParam(defaultValue = "20") int size) {
        PageRequest pr = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100),
                Sort.by(Sort.Direction.DESC, "createdAt", "id"));
        Page<BankPayment> result = payments.search(status, q.trim().toLowerCase(), pr);
        return new PaymentPage(result.map(PaymentRow::from).getContent(), result.getNumber(), result.getSize(),
                result.getTotalElements(), result.getTotalPages());
    }
}
