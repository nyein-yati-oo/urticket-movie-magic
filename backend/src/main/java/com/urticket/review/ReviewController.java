package com.urticket.review;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.urticket.booking.BookingRepository;
import com.urticket.common.ApiException;
import com.urticket.movie.Movie;
import com.urticket.movie.MovieRepository;
import com.urticket.user.User;
import com.urticket.user.UserService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Reviews. Anyone can read them; only people who actually watched the movie
 * (a confirmed booking whose show has started) can write one. One review per person per movie.
 */
@RestController
public class ReviewController {

    public record ReviewRequest(@NotNull @Min(1) @Max(5) Integer rating,
                                @Size(max = 1000) String comment) {
    }

    public record ReviewResponse(Long id, Long authorId, String authorName, int rating, String comment,
                                 Instant createdAt, Instant updatedAt) {
        static ReviewResponse from(Review r) {
            return new ReviewResponse(r.getId(), r.getUser().getId(), r.getUser().getUsername(), r.getRating(),
                    r.getComment(), r.getCreatedAt(), r.getUpdatedAt());
        }
    }

    public record ReviewList(BigDecimal average, int count, List<ReviewResponse> reviews) {
    }

    /** What the logged-in user may do: write a review, or why not. */
    public record MyReviewStatus(boolean canReview, String reason, ReviewResponse myReview) {
    }

    private final ReviewRepository reviews;
    private final MovieRepository movies;
    private final BookingRepository bookings;
    private final UserService users;

    public ReviewController(ReviewRepository reviews, MovieRepository movies, BookingRepository bookings,
                            UserService users) {
        this.reviews = reviews;
        this.movies = movies;
        this.bookings = bookings;
        this.users = users;
    }

    @GetMapping("/api/movies/{movieId}/reviews")
    @Transactional(readOnly = true)
    public ReviewList list(@PathVariable Long movieId) {
        findMovie(movieId);
        List<ReviewResponse> list = reviews.findByMovieIdOrderByCreatedAtDesc(movieId).stream()
                .map(ReviewResponse::from).toList();
        BigDecimal avg = list.isEmpty() ? null : BigDecimal.valueOf(
                list.stream().mapToInt(ReviewResponse::rating).average().orElse(0)).setScale(1, RoundingMode.HALF_UP);
        return new ReviewList(avg, list.size(), list);
    }

    @GetMapping("/api/movies/{movieId}/reviews/me")
    @Transactional(readOnly = true)
    public MyReviewStatus mine(@AuthenticationPrincipal Jwt jwt, @PathVariable Long movieId) {
        findMovie(movieId);
        User user = users.current(jwt);
        ReviewResponse existing = reviews.findByMovieIdAndUserId(movieId, user.getId())
                .map(ReviewResponse::from).orElse(null);
        boolean watched = bookings.hasWatched(user.getId(), movieId, LocalDateTime.now());
        return new MyReviewStatus(watched, watched ? null : "Only people who have watched this movie can review it.", existing);
    }

    /** Creates or updates your review. */
    @PutMapping("/api/movies/{movieId}/reviews/me")
    @Transactional
    public ReviewResponse upsert(@AuthenticationPrincipal Jwt jwt, @PathVariable Long movieId,
                                 @Valid @RequestBody ReviewRequest req) {
        Movie movie = findMovie(movieId);
        User user = users.current(jwt);
        if (!bookings.hasWatched(user.getId(), movieId, LocalDateTime.now())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only people who have watched this movie can review it");
        }
        Review review = reviews.findByMovieIdAndUserId(movieId, user.getId())
                .orElseGet(() -> new Review(movie, user));
        String comment = req.comment() == null || req.comment().isBlank() ? null : req.comment().trim();
        review.edit(req.rating(), comment);
        return ReviewResponse.from(reviews.save(review));
    }

    @DeleteMapping("/api/movies/{movieId}/reviews/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteMine(@AuthenticationPrincipal Jwt jwt, @PathVariable Long movieId) {
        User user = users.current(jwt);
        reviews.findByMovieIdAndUserId(movieId, user.getId()).ifPresent(reviews::delete);
    }

    /** Admins can remove any review (e.g. spam or abuse). */
    @DeleteMapping("/api/admin/reviews/{reviewId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void adminDelete(@PathVariable Long reviewId) {
        reviews.delete(reviews.findById(reviewId).orElseThrow(() -> ApiException.notFound("Review", reviewId)));
    }

    private Movie findMovie(Long id) {
        return movies.findById(id).orElseThrow(() -> ApiException.notFound("Movie", id));
    }
}
