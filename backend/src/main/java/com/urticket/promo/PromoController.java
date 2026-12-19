package com.urticket.promo;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.urticket.common.ApiException;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Admin-only (everything under /api/admin needs the ADMIN role). */
@RestController
@RequestMapping("/api/admin/promos")
public class PromoController {

    public record PromoRequest(
            @NotBlank @Size(max = 30) @Pattern(regexp = "[A-Za-z0-9_-]+", message = "letters, numbers, - and _ only") String code,
            @Size(max = 200) String description,
            @NotNull PromoCode.Type discountType,
            @NotNull @DecimalMin(value = "0", inclusive = false) BigDecimal discountValue,
            @DecimalMin("0") BigDecimal minTotal,
            @Min(1) Integer maxUses,
            LocalDate validFrom,
            LocalDate validUntil,
            Boolean active) {
    }

    public record PromoResponse(Long id, String code, String description, PromoCode.Type discountType,
                                BigDecimal discountValue, BigDecimal minTotal, Integer maxUses, int usedCount,
                                LocalDate validFrom, LocalDate validUntil, boolean active) {
        static PromoResponse from(PromoCode p) {
            return new PromoResponse(p.getId(), p.getCode(), p.getDescription(), p.getDiscountType(),
                    p.getDiscountValue(), p.getMinTotal(), p.getMaxUses(), p.getUsedCount(),
                    p.getValidFrom(), p.getValidUntil(), p.isActive());
        }
    }

    private final PromoCodeRepository promos;

    public PromoController(PromoCodeRepository promos) {
        this.promos = promos;
    }

    @GetMapping
    public List<PromoResponse> list() {
        return promos.findAllByOrderByIdDesc().stream().map(PromoResponse::from).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public PromoResponse create(@Valid @RequestBody PromoRequest req) {
        if (promos.existsByCodeIgnoreCase(req.code())) {
            throw ApiException.conflict("Promo code " + req.code().toUpperCase() + " already exists");
        }
        PromoCode p = new PromoCode();
        apply(req, p);
        return PromoResponse.from(promos.save(p));
    }

    @PutMapping("/{id}")
    @Transactional
    public PromoResponse update(@PathVariable Long id, @Valid @RequestBody PromoRequest req) {
        PromoCode p = find(id);
        if (!p.getCode().equalsIgnoreCase(req.code()) && promos.existsByCodeIgnoreCase(req.code())) {
            throw ApiException.conflict("Promo code " + req.code().toUpperCase() + " already exists");
        }
        apply(req, p);
        return PromoResponse.from(p);
    }

    /** Deleting is safe: bookings keep the code text, not a link to this row. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable Long id) {
        promos.delete(find(id));
    }

    private static void apply(PromoRequest req, PromoCode p) {
        if (req.discountType() == PromoCode.Type.PERCENT && req.discountValue().compareTo(BigDecimal.valueOf(100)) > 0) {
            throw ApiException.badRequest("A percent discount can't be more than 100");
        }
        if (req.validFrom() != null && req.validUntil() != null && req.validUntil().isBefore(req.validFrom())) {
            throw ApiException.badRequest("validUntil must be on or after validFrom");
        }
        p.setCode(req.code().trim().toUpperCase());
        p.setDescription(req.description());
        p.setDiscountType(req.discountType());
        p.setDiscountValue(req.discountValue());
        p.setMinTotal(req.minTotal() == null ? BigDecimal.ZERO : req.minTotal());
        p.setMaxUses(req.maxUses());
        p.setValidFrom(req.validFrom());
        p.setValidUntil(req.validUntil());
        p.setActive(req.active() == null || req.active());
    }

    private PromoCode find(Long id) {
        return promos.findById(id).orElseThrow(() -> ApiException.notFound("Promo code", id));
    }
}
