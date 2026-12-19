package com.urticket.admin;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import com.urticket.booking.BookingRepository;
import com.urticket.movie.MovieRepository;
import com.urticket.theater.TheaterRepository;
import com.urticket.user.UserRepository;

/** Numbers for the admin dashboard's stat cards and charts. */
@RestController
public class DashboardController {

    public record DayRevenue(LocalDate day, BigDecimal revenue, long bookings) {
    }

    public record MovieSales(String title, long tickets, BigDecimal revenue) {
    }

    public record DashboardStats(long totalMovies, long totalTheaters, long totalUsers,
                                 long confirmedBookings, long ticketsSold, BigDecimal totalRevenue,
                                 List<DayRevenue> last7Days, List<MovieSales> topMovies) {
    }

    private final BookingRepository bookings;
    private final MovieRepository movies;
    private final TheaterRepository theaters;
    private final UserRepository users;

    public DashboardController(BookingRepository bookings, MovieRepository movies,
                               TheaterRepository theaters, UserRepository users) {
        this.bookings = bookings;
        this.movies = movies;
        this.theaters = theaters;
        this.users = users;
    }

    @GetMapping("/api/admin/stats")
    @Transactional(readOnly = true)
    public DashboardStats stats() {
        Instant since = Instant.now().minus(7, ChronoUnit.DAYS);
        List<DayRevenue> days = bookings.revenueByDay(since).stream()
                .map(r -> new DayRevenue(((java.sql.Date) r[0]).toLocalDate(), (BigDecimal) r[1],
                        ((Number) r[2]).longValue()))
                .toList();
        List<MovieSales> top = bookings.topMovies().stream()
                .map(r -> new MovieSales((String) r[0], ((Number) r[1]).longValue(), (BigDecimal) r[2]))
                .toList();
        return new DashboardStats(movies.count(), theaters.count(), users.count(),
                bookings.countConfirmed(), bookings.ticketsSold(), bookings.confirmedRevenue(), days, top);
    }
}
