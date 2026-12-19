package com.urticket.booking;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BookingRepository extends JpaRepository<Booking, Long> {

    @EntityGraph(attributePaths = {"showtime", "showtime.movie", "showtime.theater", "user"})
    List<Booking> findByUserIdOrderByCreatedAtDesc(Long userId);

    @EntityGraph(attributePaths = {"showtime", "showtime.movie", "showtime.theater", "user"})
    Optional<Booking> findByCode(String code);

    @EntityGraph(attributePaths = {"showtime", "showtime.movie", "showtime.theater", "user"})
    @Query("""
            select b from Booking b
            where (:status is null or b.status = :status)
              and (:showtimeId is null or b.showtime.id = :showtimeId)
            """)
    Page<Booking> search(@Param("status") Booking.Status status,
                         @Param("showtimeId") Long showtimeId,
                         Pageable pageable);

    boolean existsByCode(String code);

    /** Bookings whose seat hold ran out without payment. */
    @Query("""
            select b.code from Booking b
            where b.status = com.urticket.booking.Booking.Status.PENDING_PAYMENT and b.holdExpiresAt < :now
            """)
    List<String> findOverdueCodes(@Param("now") Instant now);

    // ---- loyalty -----------------------------------------------------------------

    @Query("""
            select count(b) from Booking b
            where b.user.id = :userId and b.status = com.urticket.booking.Booking.Status.CONFIRMED
              and b.loyaltyRewardUsed = false and b.showtime.startsAt <= :now
            """)
    long countLoyaltyStamps(@Param("userId") Long userId, @Param("now") java.time.LocalDateTime now);

    @Query("""
            select count(b) from Booking b
            where b.user.id = :userId
              and b.status in (com.urticket.booking.Booking.Status.CONFIRMED, com.urticket.booking.Booking.Status.PENDING_PAYMENT)
              and b.loyaltyRewardUsed = true
            """)
    long countLoyaltyRewardsUsed(@Param("userId") Long userId);

    // ---- reviews: has this user watched this movie? ------------------------------

    @Query("""
            select count(b) > 0 from Booking b
            where b.user.id = :userId and b.showtime.movie.id = :movieId
              and b.status = com.urticket.booking.Booking.Status.CONFIRMED
              and b.showtime.startsAt <= :now
            """)
    boolean hasWatched(@Param("userId") Long userId, @Param("movieId") Long movieId,
                       @Param("now") java.time.LocalDateTime now);

    // ---- dashboard numbers (confirmed bookings only) ------------------------

    @Query("select count(b) from Booking b where b.status = com.urticket.booking.Booking.Status.CONFIRMED")
    long countConfirmed();

    @Query("select coalesce(sum(b.total), 0) from Booking b where b.status = com.urticket.booking.Booking.Status.CONFIRMED")
    BigDecimal confirmedRevenue();

    @Query("select count(bs) from BookingSeat bs where bs.active = true")
    long ticketsSold();

    /** Rows of [day (java.sql.Date), revenue, bookings] since a moment. */
    @Query(value = """
            select cast(created_at as date) as day, sum(total) as revenue, count(*) as bookings
            from booking where status = 'CONFIRMED' and created_at >= :since
            group by 1 order by 1
            """, nativeQuery = true)
    List<Object[]> revenueByDay(@Param("since") Instant since);

    /** Rows of [movieTitle, ticketsSold, revenue], best sellers first. */
    @Query(value = """
            select m.title, count(bs.id) as tickets, sum(bs.price) as revenue
            from booking_seat bs
            join showtime s on s.id = bs.showtime_id
            join movie m on m.id = s.movie_id
            where bs.active
            group by m.title order by tickets desc limit 5
            """, nativeQuery = true)
    List<Object[]> topMovies();
}
