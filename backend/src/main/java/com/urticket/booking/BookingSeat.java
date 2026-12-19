package com.urticket.booking;

import java.math.BigDecimal;

import com.urticket.showtime.Showtime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * A seat held by a booking. The partial unique index uq_active_seat
 * (showtime_id, seat_label WHERE active) makes double booking impossible at the database level.
 */
@Entity
@Table(name = "booking_seat")
public class BookingSeat {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "booking_id")
    private Booking booking;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "showtime_id")
    private Showtime showtime;

    @Column(name = "seat_label", nullable = false)
    private String seatLabel;

    @Column(nullable = false)
    private String tier;

    @Column(nullable = false)
    private BigDecimal price;

    @Column(nullable = false)
    private boolean active = true;

    protected BookingSeat() {
    }

    BookingSeat(Booking booking, String seatLabel, String tier, BigDecimal price) {
        this.booking = booking;
        this.showtime = booking.getShowtime();
        this.seatLabel = seatLabel;
        this.tier = tier;
        this.price = price;
    }

    void release() {
        active = false;
    }

    public String getSeatLabel() { return seatLabel; }
    public String getTier() { return tier; }
    public BigDecimal getPrice() { return price; }
    public boolean isActive() { return active; }
}
