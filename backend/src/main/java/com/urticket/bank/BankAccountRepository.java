package com.urticket.bank;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface BankAccountRepository extends JpaRepository<BankAccount, Long> {

    Optional<BankAccount> findFirstByType(BankAccount.Type type);

    Optional<BankAccount> findByPhoneAndType(String phone, BankAccount.Type type);

    boolean existsByPhone(String phone);

    boolean existsByAccountNo(String accountNo);

    /** Loads and locks in one step, so the balance and PIN counter can't be out of date. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from BankAccount a where a.phone = :phone")
    Optional<BankAccount> lockByPhone(@Param("phone") String phone);
}
