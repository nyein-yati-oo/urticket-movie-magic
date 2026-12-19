package com.urticket.theater;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;

/**
 * A screen with a rectangular seat grid. Rows are lettered A, B, C... (skipping I, like
 * the frontend's booking page). The first premiumRows rows are PREMIUM, the next
 * regularRows are REGULAR, then economyRows ECONOMY, and all remaining rows BASIC.
 */
@Entity
public class Theater {

    public enum Status { ACTIVE, MAINTENANCE, INACTIVE }

    public enum SeatTier { PREMIUM, REGULAR, ECONOMY, BASIC }

    /** A single seat in the layout, e.g. label "C7". */
    public record Seat(String label, String row, int number, SeatTier tier, BigDecimal price) {
    }

    private static final String ROW_LETTERS = "ABCDEFGHJKLMNOPQRSTUVWXYZ"; // no "I"

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;
    @Column(nullable = false)
    private String location;
    @Column(name = "row_count", nullable = false)
    private int rowCount;
    @Column(name = "seats_per_row", nullable = false)
    private int seatsPerRow;
    @Column(name = "premium_rows", nullable = false)
    private int premiumRows;
    @Column(name = "regular_rows", nullable = false)
    private int regularRows;
    @Column(name = "economy_rows", nullable = false)
    private int economyRows;
    @Column(name = "premium_price", nullable = false)
    private BigDecimal premiumPrice;
    @Column(name = "regular_price", nullable = false)
    private BigDecimal regularPrice;
    @Column(name = "economy_price", nullable = false)
    private BigDecimal economyPrice;
    @Column(name = "basic_price", nullable = false)
    private BigDecimal basicPrice;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "theater_facility", joinColumns = @JoinColumn(name = "theater_id"))
    @Column(name = "facility")
    private Set<String> facilities = new LinkedHashSet<>();

    // ---- seat layout logic -------------------------------------------------

    public int capacity() {
        return rowCount * seatsPerRow;
    }

    public SeatTier tierOfRow(int rowIndex) {
        if (rowIndex < premiumRows) return SeatTier.PREMIUM;
        if (rowIndex < premiumRows + regularRows) return SeatTier.REGULAR;
        if (rowIndex < premiumRows + regularRows + economyRows) return SeatTier.ECONOMY;
        return SeatTier.BASIC;
    }

    public BigDecimal priceOf(SeatTier tier) {
        return switch (tier) {
            case PREMIUM -> premiumPrice;
            case REGULAR -> regularPrice;
            case ECONOMY -> economyPrice;
            case BASIC -> basicPrice;
        };
    }

    public List<Seat> seats() {
        List<Seat> seats = new ArrayList<>(capacity());
        for (int r = 0; r < rowCount; r++) {
            String row = String.valueOf(ROW_LETTERS.charAt(r));
            SeatTier tier = tierOfRow(r);
            for (int n = 1; n <= seatsPerRow; n++) {
                seats.add(new Seat(row + n, row, n, tier, priceOf(tier)));
            }
        }
        return seats;
    }

    /** Parses a label like "c12" and returns the seat if it exists in this theater. */
    public Optional<Seat> findSeat(String label) {
        if (label == null || label.length() < 2) return Optional.empty();
        String norm = label.trim().toUpperCase();
        int rowIndex = ROW_LETTERS.indexOf(norm.charAt(0));
        if (rowIndex < 0 || rowIndex >= rowCount) return Optional.empty();
        int number;
        try {
            number = Integer.parseInt(norm.substring(1));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
        if (number < 1 || number > seatsPerRow) return Optional.empty();
        SeatTier tier = tierOfRow(rowIndex);
        String row = String.valueOf(norm.charAt(0));
        return Optional.of(new Seat(row + number, row, number, tier, priceOf(tier)));
    }

    public static int maxRows() {
        return ROW_LETTERS.length();
    }

    // ---- getters / setters -------------------------------------------------

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }
    public int getRowCount() { return rowCount; }
    public void setRowCount(int rowCount) { this.rowCount = rowCount; }
    public int getSeatsPerRow() { return seatsPerRow; }
    public void setSeatsPerRow(int seatsPerRow) { this.seatsPerRow = seatsPerRow; }
    public int getPremiumRows() { return premiumRows; }
    public void setPremiumRows(int premiumRows) { this.premiumRows = premiumRows; }
    public int getRegularRows() { return regularRows; }
    public void setRegularRows(int regularRows) { this.regularRows = regularRows; }
    public int getEconomyRows() { return economyRows; }
    public void setEconomyRows(int economyRows) { this.economyRows = economyRows; }
    public BigDecimal getPremiumPrice() { return premiumPrice; }
    public void setPremiumPrice(BigDecimal premiumPrice) { this.premiumPrice = premiumPrice; }
    public BigDecimal getRegularPrice() { return regularPrice; }
    public void setRegularPrice(BigDecimal regularPrice) { this.regularPrice = regularPrice; }
    public BigDecimal getEconomyPrice() { return economyPrice; }
    public void setEconomyPrice(BigDecimal economyPrice) { this.economyPrice = economyPrice; }
    public BigDecimal getBasicPrice() { return basicPrice; }
    public void setBasicPrice(BigDecimal basicPrice) { this.basicPrice = basicPrice; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public Set<String> getFacilities() { return facilities; }
    public void setFacilities(Set<String> facilities) {
        this.facilities.clear();
        if (facilities != null) this.facilities.addAll(facilities);
    }
}
