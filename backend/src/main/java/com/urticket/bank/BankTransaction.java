package com.urticket.bank;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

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
import jakarta.persistence.Table;

/** One line on an account statement. Every money movement writes one per account touched. */
@Entity
@Table(name = "bank_transaction")
public class BankTransaction {

    public enum Type { PAYMENT, RECEIVED, REFUND, TOP_UP, TRANSFER_OUT, TRANSFER_IN }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String reference;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id")
    private BankAccount account;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "payment_id")
    private BankPayment payment;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Type type;

    /** Negative when money leaves the account. */
    @Column(nullable = false)
    private BigDecimal amount;

    @Column(name = "balance_after", nullable = false)
    private BigDecimal balanceAfter;

    @Column(nullable = false)
    private String description;

    /** Set on outgoing transfers, so the same request can't move money twice. */
    @Column(name = "request_id")
    private UUID requestId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    protected BankTransaction() {
    }

    BankTransaction(String reference, BankAccount account, BankPayment payment, Type type, BigDecimal amount,
                    String description) {
        this.reference = reference;
        this.account = account;
        this.payment = payment;
        this.type = type;
        this.amount = amount;
        this.balanceAfter = account.getBalance();
        this.description = description;
    }

    void setRequestId(UUID requestId) {
        this.requestId = requestId;
    }

    public String getReference() { return reference; }
    public Type getType() { return type; }
    public BigDecimal getAmount() { return amount; }
    public BigDecimal getBalanceAfter() { return balanceAfter; }
    public String getDescription() { return description; }
    public Instant getCreatedAt() { return createdAt; }
}
