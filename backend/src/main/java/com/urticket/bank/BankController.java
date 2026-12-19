package com.urticket.bank;

import java.math.BigDecimal;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.urticket.bank.UrBankService.AccountView;
import com.urticket.bank.UrBankService.PayResult;
import com.urticket.bank.UrBankService.PaymentView;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * UrBank's own API (TEST MODE). It doesn't use UrTicket logins: customers prove who they are
 * with phone number + PIN, like a mobile-banking app. A payment reference is a long random
 * string, so only someone sent to the pay page can see that payment.
 */
@RestController
@RequestMapping("/api/bank")
public class BankController {

    public record Credentials(@NotBlank String phone,
                              @NotBlank @Pattern(regexp = "\\d{6}", message = "must be 6 digits") String pin) {
    }

    public record TopUpRequest(@NotBlank String phone,
                               @NotBlank @Pattern(regexp = "\\d{6}", message = "must be 6 digits") String pin,
                               @NotNull BigDecimal amount) {
    }

    private final UrBankService bank;

    public BankController(UrBankService bank) {
        this.bank = bank;
    }

    @GetMapping("/payments/{reference}")
    public PaymentView payment(@PathVariable String reference) {
        return bank.view(reference);
    }

    @PostMapping("/payments/{reference}/pay")
    public PayResult pay(@PathVariable String reference, @Valid @RequestBody Credentials c) {
        return bank.pay(reference, c.phone(), c.pin());
    }

    @PostMapping("/payments/{reference}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@PathVariable String reference) {
        bank.cancelByCustomer(reference);
    }

    /** "Log in" to online banking: returns balance and recent transactions. */
    @PostMapping("/account")
    public AccountView account(@Valid @RequestBody Credentials c) {
        return bank.account(c.phone(), c.pin());
    }

    @PostMapping("/account/top-up")
    public AccountView topUp(@Valid @RequestBody TopUpRequest r) {
        return bank.topUp(r.phone(), r.pin(), r.amount());
    }
}
