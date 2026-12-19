package com.urticket.bank;

import java.math.BigDecimal;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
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

    /** Admin list. q must be lower case; "" matches everything. */
    @EntityGraph(attributePaths = "payer")
    @Query("""
            select p from BankPayment p left join p.payer payer
            where (:status is null or p.status = :status)
              and (locate(:q, lower(p.merchantReference)) > 0 or locate(:q, lower(p.reference)) > 0
                or locate(:q, lower(p.description)) > 0 or locate(:q, lower(payer.holderName)) > 0)
            """)
    Page<BankPayment> search(@Param("status") BankPayment.Status status, @Param("q") String q, Pageable page);

    @Query("select coalesce(sum(p.amount), 0) from BankPayment p where p.status = :status")
    BigDecimal sumByStatus(@Param("status") BankPayment.Status status);

    long countByStatus(BankPayment.Status status);
}
