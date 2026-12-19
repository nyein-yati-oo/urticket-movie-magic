package com.urticket.bank;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface BankPaymentRepository extends JpaRepository<BankPayment, Long> {

    Optional<BankPayment> findByReference(String reference);

    /** Paying, cancelling, expiring and refunding all lock the payment row first. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from BankPayment p where p.reference = :reference")
    Optional<BankPayment> lockByReference(@Param("reference") String reference);
}
