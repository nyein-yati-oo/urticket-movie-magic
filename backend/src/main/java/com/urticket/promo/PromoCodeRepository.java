package com.urticket.promo;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PromoCodeRepository extends JpaRepository<PromoCode, Long> {

    Optional<PromoCode> findByCodeIgnoreCase(String code);

    boolean existsByCodeIgnoreCase(String code);

    List<PromoCode> findAllByOrderByIdDesc();

    /**
     * Counts one use, but only if uses are left. Done in one UPDATE so two people
     * can't both take the last use. Returns 1 if counted, 0 if the code ran out.
     */
    @Modifying
    @Query(value = """
            update promo_code set used_count = used_count + 1
            where id = :id and (max_uses is null or used_count < max_uses)
            """, nativeQuery = true)
    int claimUse(@Param("id") Long id);

    /** Gives a use back when a booking that used the code is cancelled. */
    @Modifying
    @Query(value = "update promo_code set used_count = greatest(used_count - 1, 0) where upper(code) = upper(:code)",
            nativeQuery = true)
    int releaseUse(@Param("code") String code);
}
