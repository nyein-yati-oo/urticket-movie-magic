package com.urticket.booking;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BookingSeatRepository extends JpaRepository<BookingSeat, Long> {

    @Query("select bs.seatLabel from BookingSeat bs where bs.showtime.id = :showtimeId and bs.active = true")
    List<String> findActiveSeatLabels(@Param("showtimeId") Long showtimeId);

    long countByShowtimeIdAndActiveTrue(Long showtimeId);
}
