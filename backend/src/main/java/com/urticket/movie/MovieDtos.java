package com.urticket.movie;

import java.math.BigDecimal;
import java.time.LocalDate;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class MovieDtos {

    private MovieDtos() {
    }

    public record MovieRequest(
            @NotBlank @Size(max = 200) String title,
            String description,
            @NotNull @Min(1) @Max(600) Integer durationMinutes,
            @Size(max = 100) String genre,
            @DecimalMin("0.0") @DecimalMax("5.0") BigDecimal rating,
            LocalDate releaseDate,
            @Size(max = 200) String director,
            String cast,
            @Size(max = 50) String language,
            @Size(max = 500) String trailerUrl,
            @Size(max = 500) String posterUrl,
            @NotNull Movie.Status status) {

        void applyTo(Movie m) {
            m.setTitle(title.trim());
            m.setDescription(description);
            m.setDurationMinutes(durationMinutes);
            m.setGenre(genre);
            m.setRating(rating);
            m.setReleaseDate(releaseDate);
            m.setDirector(director);
            m.setCast(cast);
            m.setLanguage(language == null || language.isBlank() ? "English" : language);
            m.setTrailerUrl(trailerUrl);
            m.setPosterUrl(posterUrl);
            m.setStatus(status);
        }
    }

    public record MovieResponse(Long id, String title, String description, int durationMinutes, String genre,
                                BigDecimal rating, LocalDate releaseDate, String director, String cast,
                                String language, String trailerUrl, String posterUrl, Movie.Status status,
                                BigDecimal reviewAverage, long reviewCount) {
        public static MovieResponse from(Movie m) {
            return from(m, null, 0);
        }

        public static MovieResponse from(Movie m, BigDecimal reviewAverage, long reviewCount) {
            return new MovieResponse(m.getId(), m.getTitle(), m.getDescription(), m.getDurationMinutes(),
                    m.getGenre(), m.getRating(), m.getReleaseDate(), m.getDirector(), m.getCast(),
                    m.getLanguage(), m.getTrailerUrl(), m.getPosterUrl(), m.getStatus(), reviewAverage, reviewCount);
        }
    }
}
