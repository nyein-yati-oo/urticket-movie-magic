package com.urticket.review;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    @EntityGraph(attributePaths = "user")
    List<Review> findByMovieIdOrderByCreatedAtDesc(Long movieId);

    Optional<Review> findByMovieIdAndUserId(Long movieId, Long userId);

    /** Rows of [movieId, average rating, review count] for every reviewed movie. */
    @Query("select r.movie.id, avg(r.rating), count(r) from Review r group by r.movie.id")
    List<Object[]> summaries();
}
