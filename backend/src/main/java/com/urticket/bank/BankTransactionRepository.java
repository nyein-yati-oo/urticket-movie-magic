package com.urticket.bank;

import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BankTransactionRepository extends JpaRepository<BankTransaction, Long> {

    List<BankTransaction> findByAccountIdOrderByCreatedAtDescIdDesc(Long accountId, Pageable page);

    boolean existsByReference(String reference);

    boolean existsByAccountIdAndRequestId(Long accountId, UUID requestId);
}
