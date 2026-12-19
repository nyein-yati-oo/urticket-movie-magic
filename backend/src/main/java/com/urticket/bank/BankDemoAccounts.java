package com.urticket.bank;

import java.math.BigDecimal;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates the UrTicket merchant account and three demo customer accounts the first time the app runs.
 * All demo PINs are 123456. These are pretend accounts with pretend money.
 */
@Component
@Order(10)
public class BankDemoAccounts implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(BankDemoAccounts.class);
    public static final String DEMO_PIN = "123456";

    private final BankAccountRepository accounts;
    private final BankTransactionRepository transactions;
    private final PasswordEncoder passwordEncoder;

    public BankDemoAccounts(BankAccountRepository accounts, BankTransactionRepository transactions,
                            PasswordEncoder passwordEncoder) {
        this.accounts = accounts;
        this.transactions = transactions;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (accounts.count() > 0) return;
        accounts.save(new BankAccount("1000-0000-0001", null, "UrTicket Cinemas", null, BankAccount.Type.MERCHANT));
        customer("2000-0000-0001", "09111111111", "Aung Aung", "500000");
        customer("2000-0000-0002", "09222222222", "Mya Mya", "10000");    // low balance: test "not enough money"
        customer("2000-0000-0003", "09333333333", "Kyaw Kyaw", "2000000");
        log.info("Created UrBank demo accounts (TEST MODE). Phones 09111111111 / 09222222222 / 09333333333, PIN {}", DEMO_PIN);
    }

    private void customer(String accountNo, String phone, String name, String balance) {
        BankAccount a = new BankAccount(accountNo, phone, name, passwordEncoder.encode(DEMO_PIN), BankAccount.Type.CUSTOMER);
        a.credit(new BigDecimal(balance));
        accounts.save(a);
        transactions.save(new BankTransaction("TXOPEN" + accountNo.substring(10), a, null,
                BankTransaction.Type.TOP_UP, new BigDecimal(balance), "Opening balance (test money)"));
    }
}
