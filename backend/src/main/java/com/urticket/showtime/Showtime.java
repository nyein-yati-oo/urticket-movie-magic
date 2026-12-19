package com.urticket.showtime;

import java.time.LocalDateTime;

import com.urticket.movie.Movie;
import com.urticket.theater.Theater;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;

/** One screening of a movie in a theater. starts_at is the cinema's local time. */
@Entity
public class Showtime {

    public enum Status { SCHEDULED, CANCELLED }

    /** Minutes the screen needs between showings, for overlap checks. */
    public static final int CLEANUP_MINUTES = 15;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "movie_id")
    private Movie movie;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "theater_id")
    private Theater theater;

    @Column(name = "starts_at", nullable = false)
    private LocalDateTime startsAt;

    @Column(nullable = false)
    private String format;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status = Status.SCHEDULED;

    /** End of the slot including cleanup time. */
    public LocalDateTime blockedUntil() {
        return startsAt.plusMinutes(movie.getDurationMinutes() + CLEANUP_MINUTES);
    }

    public boolean isBookable(LocalDateTime now) {
        return status == Status.SCHEDULED
                && startsAt.isAfter(now)
                && theater.getStatus() == Theater.Status.ACTIVE;
    }

    public Long getId() { return id; }
    public Movie getMovie() { return movie; }
    public void setMovie(Movie movie) { this.movie = movie; }
    public Theater getTheater() { return theater; }
    public void setTheater(Theater theater) { this.theater = theater; }
    public LocalDateTime getStartsAt() { return startsAt; }
    public void setStartsAt(LocalDateTime startsAt) { this.startsAt = startsAt; }
    public String getFormat() { return format; }
    public void setFormat(String format) { this.format = format; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
}
