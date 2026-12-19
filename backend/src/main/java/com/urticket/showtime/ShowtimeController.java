package com.urticket.showtime;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.urticket.booking.BookingSeatRepository;
import com.urticket.common.ApiException;
import com.urticket.movie.Movie;
import com.urticket.movie.MovieRepository;
import com.urticket.theater.Theater;
import com.urticket.theater.TheaterRepository;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

@RestController
@RequestMapping("/api/showtimes")
public class ShowtimeController {

    public record ShowtimeRequest(@NotNull Long movieId,
                                  @NotNull Long theaterId,
                                  @NotNull LocalDateTime startsAt,
                                  @Pattern(regexp = "2D|3D|IMAX|4DX", message = "must be 2D, 3D, IMAX or 4DX")
                                  String format) {
    }

    public record ShowtimeResponse(Long id, Long movieId, String movieTitle, int durationMinutes,
                                   Long theaterId, String theaterName, String location,
                                   LocalDateTime startsAt, String format, Showtime.Status status,
                                   int capacity, int seatsAvailable, BigDecimal minPrice) {
    }

    public enum SeatStatus { AVAILABLE, BOOKED }

    public record SeatView(String label, String row, int number, Theater.SeatTier tier,
                           BigDecimal price, SeatStatus status) {
    }

    public record SeatMap(ShowtimeResponse showtime, int rows, int seatsPerRow, List<SeatView> seats) {
    }

    private final ShowtimeRepository showtimes;
    private final MovieRepository movies;
    private final TheaterRepository theaters;
    private final BookingSeatRepository bookingSeats;

    public ShowtimeController(ShowtimeRepository showtimes, MovieRepository movies,
                              TheaterRepository theaters, BookingSeatRepository bookingSeats) {
        this.showtimes = showtimes;
        this.movies = movies;
        this.theaters = theaters;
        this.bookingSeats = bookingSeats;
    }

    /**
     * Without a date: upcoming showtimes for the next 14 days.
     * With ?date=2026-12-20: that whole day.
     */
    @GetMapping
    @Transactional(readOnly = true)
    public List<ShowtimeResponse> list(@RequestParam(required = false) Long movieId,
                                       @RequestParam(required = false) Long theaterId,
                                       @RequestParam(required = false)
                                       @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                       @RequestParam(defaultValue = "false") boolean includeCancelled) {
        LocalDateTime from = date != null ? date.atStartOfDay() : LocalDateTime.now();
        LocalDateTime to = date != null ? date.plusDays(1).atStartOfDay() : from.plusDays(14);
        return showtimes.search(movieId, theaterId, from, to, includeCancelled).stream()
                .map(this::toResponse).toList();
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ShowtimeResponse get(@PathVariable Long id) {
        return toResponse(find(id));
    }

    /** The seat picker: every seat with tier, price and whether it is already taken. */
    @GetMapping("/{id}/seats")
    @Transactional(readOnly = true)
    public SeatMap seats(@PathVariable Long id) {
        Showtime s = find(id);
        Set<String> booked = Set.copyOf(bookingSeats.findActiveSeatLabels(id));
        Theater t = s.getTheater();
        List<SeatView> seats = t.seats().stream()
                .map(seat -> new SeatView(seat.label(), seat.row(), seat.number(), seat.tier(), seat.price(),
                        booked.contains(seat.label()) ? SeatStatus.BOOKED : SeatStatus.AVAILABLE))
                .toList();
        return new SeatMap(toResponse(s, booked.size()), t.getRowCount(), t.getSeatsPerRow(), seats);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public ShowtimeResponse create(@Valid @RequestBody ShowtimeRequest req) {
        Showtime s = new Showtime();
        apply(req, s);
        return toResponse(showtimes.save(s), 0);
    }

    @PutMapping("/{id}")
    @Transactional
    public ShowtimeResponse update(@PathVariable Long id, @Valid @RequestBody ShowtimeRequest req) {
        Showtime s = find(id);
        if (bookingSeats.countByShowtimeIdAndActiveTrue(id) > 0
                && (!s.getTheater().getId().equals(req.theaterId()) || !s.getMovie().getId().equals(req.movieId()))) {
            throw ApiException.conflict("Showtime has bookings; its movie and theater can't be changed");
        }
        apply(req, s);
        return toResponse(s);
    }

    /** Cancels rather than deletes, so existing bookings keep their history. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void cancel(@PathVariable Long id) {
        find(id).setStatus(Showtime.Status.CANCELLED);
    }

    private void apply(ShowtimeRequest req, Showtime s) {
        Movie movie = movies.findById(req.movieId())
                .orElseThrow(() -> ApiException.notFound("Movie", req.movieId()));
        Theater theater = theaters.findById(req.theaterId())
                .orElseThrow(() -> ApiException.notFound("Theater", req.theaterId()));
        if (theater.getStatus() != Theater.Status.ACTIVE) {
            throw ApiException.badRequest("Theater " + theater.getName() + " is not active");
        }
        String format = req.format() == null ? "2D" : req.format();
        if (!theater.getFacilities().isEmpty() && !theater.getFacilities().contains(format)) {
            throw ApiException.badRequest(theater.getName() + " does not support " + format);
        }
        s.setMovie(movie);
        s.setTheater(theater);
        s.setStartsAt(req.startsAt());
        s.setFormat(format);
        s.setStatus(Showtime.Status.SCHEDULED);
        checkNoOverlap(s);
    }

    /** Two scheduled showtimes in one theater may not overlap (movie length + cleanup). */
    private void checkNoOverlap(Showtime candidate) {
        LocalDateTime start = candidate.getStartsAt();
        LocalDateTime end = candidate.blockedUntil();
        showtimes.findScheduledInTheater(candidate.getTheater().getId(), start.minusHours(12), end)
                .stream()
                .filter(other -> !other.getId().equals(candidate.getId()))
                .filter(other -> other.getStartsAt().isBefore(end) && other.blockedUntil().isAfter(start))
                .findFirst()
                .ifPresent(other -> {
                    throw ApiException.conflict("Overlaps with " + other.getMovie().getTitle()
                            + " at " + other.getStartsAt() + " in this theater");
                });
    }

    private Showtime find(Long id) {
        return showtimes.findById(id).orElseThrow(() -> ApiException.notFound("Showtime", id));
    }

    private ShowtimeResponse toResponse(Showtime s) {
        return toResponse(s, bookingSeats.countByShowtimeIdAndActiveTrue(s.getId()));
    }

    private ShowtimeResponse toResponse(Showtime s, long bookedCount) {
        Theater t = s.getTheater();
        BigDecimal minPrice = t.seats().stream().map(Theater.Seat::price)
                .min(BigDecimal::compareTo).orElse(BigDecimal.ZERO);
        return new ShowtimeResponse(s.getId(), s.getMovie().getId(), s.getMovie().getTitle(),
                s.getMovie().getDurationMinutes(), t.getId(), t.getName(), t.getLocation(),
                s.getStartsAt(), s.getFormat(), s.getStatus(), t.capacity(),
                (int) (t.capacity() - bookedCount), minPrice);
    }
}
