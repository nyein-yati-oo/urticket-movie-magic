package com.urticket.food;

import java.math.BigDecimal;
import java.util.List;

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

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/food")
public class FoodController {

    public record FoodRequest(@NotBlank @Size(max = 100) String name,
                              @Size(max = 500) String description,
                              @NotBlank @Size(max = 50) String category,
                              @NotNull @DecimalMin("0") BigDecimal price,
                              @Size(max = 500) String image,
                              Boolean available) {
    }

    public record FoodResponse(Long id, String name, String description, String category,
                               BigDecimal price, String image, boolean available) {
        static FoodResponse from(FoodItem f) {
            return new FoodResponse(f.getId(), f.getName(), f.getDescription(), f.getCategory(),
                    f.getPrice(), f.getImage(), f.isAvailable());
        }
    }

    private final FoodItemRepository food;

    public FoodController(FoodItemRepository food) {
        this.food = food;
    }

    /** Customers see available items; admins pass ?all=true to also see hidden ones. */
    @GetMapping
    public List<FoodResponse> list(@RequestParam(defaultValue = "false") boolean all) {
        List<FoodItem> items = all ? food.findAllByOrderByCategoryAscNameAsc()
                : food.findByAvailableTrueOrderByCategoryAscNameAsc();
        return items.stream().map(FoodResponse::from).toList();
    }

    @GetMapping("/{id}")
    public FoodResponse get(@PathVariable Long id) {
        return FoodResponse.from(find(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public FoodResponse create(@Valid @RequestBody FoodRequest req) {
        FoodItem f = new FoodItem();
        apply(req, f);
        return FoodResponse.from(food.save(f));
    }

    @PutMapping("/{id}")
    @Transactional
    public FoodResponse update(@PathVariable Long id, @Valid @RequestBody FoodRequest req) {
        FoodItem f = find(id);
        apply(req, f);
        return FoodResponse.from(f);
    }

    /** Items already in bookings can't be deleted; set available=false instead. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable Long id) {
        food.delete(find(id));
        food.flush();
    }

    private static void apply(FoodRequest req, FoodItem f) {
        f.setName(req.name().trim());
        f.setDescription(req.description());
        f.setCategory(req.category().trim());
        f.setPrice(req.price());
        f.setImage(req.image());
        f.setAvailable(req.available() == null || req.available());
    }

    private FoodItem find(Long id) {
        return food.findById(id).orElseThrow(() -> ApiException.notFound("Food item", id));
    }
}
