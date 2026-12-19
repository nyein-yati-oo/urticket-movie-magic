package com.urticket.promo;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.Optional;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "promo_code")
public class PromoCode {

    public enum Type { PERCENT, FIXED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String code;
    private String description;
    @Enumerated(EnumType.STRING)
    @Column(name = "discount_type", nullable = false)
    private Type discountType;
    @Column(name = "discount_value", nullable = false)
    private BigDecimal discountValue;
    @Column(name = "min_total", nullable = false)
    private BigDecimal minTotal = BigDecimal.ZERO;
    @Column(name = "max_uses")
    private Integer maxUses;
    @Column(name = "used_count", nullable = false, insertable = false, updatable = false)
    private int usedCount;
    @Column(name = "valid_from")
    private LocalDate validFrom;
    @Column(name = "valid_until")
    private LocalDate validUntil;
    @Column(nullable = false)
    private boolean active = true;

    /** Why this code can't be used for an order of `subtotal` today, or empty if it can. */
    public Optional<String> problemWith(BigDecimal subtotal, LocalDate today) {
        if (!active) return Optional.of("This promo code is no longer active");
        if (validFrom != null && today.isBefore(validFrom)) return Optional.of("This promo code starts on " + validFrom);
        if (validUntil != null && today.isAfter(validUntil)) return Optional.of("This promo code expired on " + validUntil);
        if (maxUses != null && usedCount >= maxUses) return Optional.of("This promo code has been fully used");
        if (subtotal.compareTo(minTotal) < 0) {
            return Optional.of("This promo code needs an order of at least " + minTotal.setScale(0, RoundingMode.DOWN) + " KS");
        }
        return Optional.empty();
    }

    /** Discount in KS for a subtotal, rounded down to whole kyat and never more than the subtotal. */
    public BigDecimal discountFor(BigDecimal subtotal) {
        BigDecimal d = discountType == Type.PERCENT
                ? subtotal.multiply(discountValue).divide(BigDecimal.valueOf(100), 0, RoundingMode.DOWN)
                : discountValue;
        return d.min(subtotal).max(BigDecimal.ZERO);
    }

    public Long getId() { return id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public Type getDiscountType() { return discountType; }
    public void setDiscountType(Type discountType) { this.discountType = discountType; }
    public BigDecimal getDiscountValue() { return discountValue; }
    public void setDiscountValue(BigDecimal discountValue) { this.discountValue = discountValue; }
    public BigDecimal getMinTotal() { return minTotal; }
    public void setMinTotal(BigDecimal minTotal) { this.minTotal = minTotal; }
    public Integer getMaxUses() { return maxUses; }
    public void setMaxUses(Integer maxUses) { this.maxUses = maxUses; }
    public int getUsedCount() { return usedCount; }
    public LocalDate getValidFrom() { return validFrom; }
    public void setValidFrom(LocalDate validFrom) { this.validFrom = validFrom; }
    public LocalDate getValidUntil() { return validUntil; }
    public void setValidUntil(LocalDate validUntil) { this.validUntil = validUntil; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
}
