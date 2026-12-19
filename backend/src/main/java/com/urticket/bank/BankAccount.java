package com.urticket.bank;

import java.math.BigDecimal;
import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** An UrBank account: a customer wallet (phone + PIN) or the cinema's merchant account. */
@Entity
@Table(name = "bank_account")
public class BankAccount {

    public enum Type { CUSTOMER, MERCHANT }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "account_no", nullable = false, unique = true)
    private String accountNo;

    private String phone;

    @Column(name = "holder_name", nullable = false)
    private String holderName;

    @Column(name = "pin_hash")
    private String pinHash;

    @Column(nullable = false)
    private BigDecimal balance = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Type type;

    @Column(name = "failed_pin_attempts", nullable = false)
    private int failedPinAttempts;

    @Column(name = "locked_until")
    private Instant lockedUntil;

    protected BankAccount() {
    }

    public BankAccount(String accountNo, String phone, String holderName, String pinHash, Type type) {
        this.accountNo = accountNo;
        this.phone = phone;
        this.holderName = holderName;
        this.pinHash = pinHash;
        this.type = type;
    }

    public boolean isLocked(Instant now) {
        return lockedUntil != null && now.isBefore(lockedUntil);
    }

    /** Returns how many tries are left; locks the account for `lockMinutes` after `maxAttempts`. */
    int recordFailedPin(int maxAttempts, Instant now, int lockMinutes) {
        failedPinAttempts++;
        if (failedPinAttempts >= maxAttempts) {
            failedPinAttempts = 0;
            lockedUntil = now.plusSeconds(lockMinutes * 60L);
            return 0;
        }
        return maxAttempts - failedPinAttempts;
    }

    void recordGoodPin() {
        failedPinAttempts = 0;
        lockedUntil = null;
    }

    void changePin(String newPinHash) {
        pinHash = newPinHash;
    }

    void debit(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new IllegalStateException("insufficient funds");
        balance = balance.subtract(amount);
    }

    void credit(BigDecimal amount) {
        balance = balance.add(amount);
    }

    public Long getId() { return id; }
    public String getAccountNo() { return accountNo; }
    public String getPhone() { return phone; }
    public String getHolderName() { return holderName; }
    public String getPinHash() { return pinHash; }
    public BigDecimal getBalance() { return balance; }
    public Type getType() { return type; }
    public Instant getLockedUntil() { return lockedUntil; }
}
