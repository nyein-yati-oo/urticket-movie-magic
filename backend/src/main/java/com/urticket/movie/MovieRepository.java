package com.urticket.movie;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MovieRepository extends JpaRepository<Movie, Long> {

    /** Every filter is optional: pass null to skip it. */
    @Query("""
            select m from Movie m
            where (:status is null or m.status = :status)
              and (:genre is null or lower(m.genre) = lower(cast(:genre as string)))
              and (:q is null or lower(m.title) like lower(concat('%', cast(:q as string), '%')))
            order by m.releaseDate desc nulls last, m.title
            """)
    List<Movie> search(@Param("status") Movie.Status status,
                       @Param("genre") String genre,
                       @Param("q") String q);
}
