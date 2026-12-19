package com.urticket.movie;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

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

import com.urticket.common.ApiException;
import com.urticket.movie.MovieDtos.MovieRequest;
import com.urticket.movie.MovieDtos.MovieResponse;
import com.urticket.review.ReviewRepository;

import jakarta.validation.Valid;

/** GET endpoints are public; POST/PUT/DELETE need an ADMIN token (see SecurityConfig). */
@RestController
@RequestMapping("/api/movies")
public class MovieController {

    private record Summary(BigDecimal average, long count) {
    }

    private final MovieRepository movies;
    private final ReviewRepository reviews;

    public MovieController(MovieRepository movies, ReviewRepository reviews) {
        this.movies = movies;
        this.reviews = reviews;
    }

    /** Average audience rating per movie, from one GROUP BY query. */
    private Map<Long, Summary> reviewSummaries() {
        Map<Long, Summary> map = new HashMap<>();
        for (Object[] row : reviews.summaries()) {
            BigDecimal avg = BigDecimal.valueOf(((Number) row[1]).doubleValue()).setScale(1, RoundingMode.HALF_UP);
            map.put((Long) row[0], new Summary(avg, ((Number) row[2]).longValue()));
        }
        return map;
    }

    private MovieResponse withReviews(Movie m, Map<Long, Summary> summaries) {
        Summary s = summaries.get(m.getId());
        return s == null ? MovieResponse.from(m) : MovieResponse.from(m, s.average(), s.count());
    }

    @GetMapping
    public List<MovieResponse> list(@RequestParam(required = false) Movie.Status status,
                                    @RequestParam(required = false) String genre,
                                    @RequestParam(required = false) String q) {
        Map<Long, Summary> summaries = reviewSummaries();
        return movies.search(status, blankToNull(genre), blankToNull(q)).stream()
                .map(m -> withReviews(m, summaries)).toList();
    }

    @GetMapping("/{id}")
    public MovieResponse get(@PathVariable Long id) {
        return withReviews(find(id), reviewSummaries());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public MovieResponse create(@Valid @RequestBody MovieRequest req) {
        Movie m = new Movie();
        req.applyTo(m);
        return MovieResponse.from(movies.save(m));
    }

    @PutMapping("/{id}")
    @Transactional
    public MovieResponse update(@PathVariable Long id, @Valid @RequestBody MovieRequest req) {
        Movie m = find(id);
        req.applyTo(m);
        return MovieResponse.from(m);
    }

    /** Movies with showtimes can't be deleted (foreign key); set status ENDED instead. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable Long id) {
        movies.delete(find(id));
        movies.flush();
    }

    private Movie find(Long id) {
        return movies.findById(id).orElseThrow(() -> ApiException.notFound("Movie", id));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
