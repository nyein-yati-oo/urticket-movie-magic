package com.urticket.showtime;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface ShowtimeRepository extends JpaRepository<Showtime, Long> {

    @Query("""
            select s from Showtime s join fetch s.movie join fetch s.theater
            where (:movieId is null or s.movie.id = :movieId)
              and (:theaterId is null or s.theater.id = :theaterId)
              and s.startsAt >= :from and s.startsAt < :to
              and (:includeCancelled = true or s.status = com.urticket.showtime.Showtime.Status.SCHEDULED)
            order by s.startsAt, s.theater.name
            """)
    List<Showtime> search(@Param("movieId") Long movieId,
                          @Param("theaterId") Long theaterId,
                          @Param("from") LocalDateTime from,
                          @Param("to") LocalDateTime to,
                          @Param("includeCancelled") boolean includeCancelled);

    /** Scheduled showtimes in a theater that start in a window, used for overlap checks. */
    @Query("""
            select s from Showtime s join fetch s.movie
            where s.theater.id = :theaterId and s.status = com.urticket.showtime.Showtime.Status.SCHEDULED
              and s.startsAt >= :from and s.startsAt < :to
            """)
    List<Showtime> findScheduledInTheater(@Param("theaterId") Long theaterId,
                                          @Param("from") LocalDateTime from,
                                          @Param("to") LocalDateTime to);

    /**
     * SELECT ... FOR UPDATE: while one booking transaction holds this row, other bookings
     * for the same showtime wait, so seat checks never race each other.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Showtime s where s.id = :id")
    Optional<Showtime> findByIdForUpdate(@Param("id") Long id);
}
