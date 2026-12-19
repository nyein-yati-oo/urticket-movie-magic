package com.urticket.bank;

import java.math.BigDecimal;
import java.time.Instant;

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

/** A payment request from a merchant (UrTicket) that a customer approves with phone + PIN. */
@Entity
@Table(name = "bank_payment")
public class BankPayment {

    public enum Status { PENDING, SUCCEEDED, CANCELLED, EXPIRED, REFUNDED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String reference;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "merchant_account_id")
    private BankAccount merchant;

    /** The merchant's own id for this payment, e.g. the booking code. */
    @Column(name = "merchant_reference", nullable = false)
    private String merchantReference;

    @Column(nullable = false)
    private String description;

    @Column(nullable = false)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status = Status.PENDING;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "payer_account_id")
    private BankAccount payer;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "paid_at")
    private Instant paidAt;

    @Column(name = "refunded_at")
    private Instant refundedAt;

    protected BankPayment() {
    }

    BankPayment(String reference, BankAccount merchant, String merchantReference, String description,
                BigDecimal amount, Instant expiresAt) {
        this.reference = reference;
        this.merchant = merchant;
        this.merchantReference = merchantReference;
        this.description = description;
        this.amount = amount;
        this.expiresAt = expiresAt;
    }

    void markPaid(BankAccount payer, Instant now) {
        this.payer = payer;
        this.status = Status.SUCCEEDED;
        this.paidAt = now;
    }

    void markRefunded(Instant now) {
        this.status = Status.REFUNDED;
        this.refundedAt = now;
    }

    void setStatus(Status status) {
        this.status = status;
    }

    public Long getId() { return id; }
    public String getReference() { return reference; }
    public BankAccount getMerchant() { return merchant; }
    public String getMerchantReference() { return merchantReference; }
    public String getDescription() { return description; }
    public BigDecimal getAmount() { return amount; }
    public Status getStatus() { return status; }
    public BankAccount getPayer() { return payer; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getExpiresAt() { return expiresAt; }
    public Instant getPaidAt() { return paidAt; }
    public Instant getRefundedAt() { return refundedAt; }
}
