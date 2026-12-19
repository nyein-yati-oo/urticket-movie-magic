package com.urticket.food;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface FoodItemRepository extends JpaRepository<FoodItem, Long> {

    List<FoodItem> findAllByOrderByCategoryAscNameAsc();

    List<FoodItem> findByAvailableTrueOrderByCategoryAscNameAsc();
}
