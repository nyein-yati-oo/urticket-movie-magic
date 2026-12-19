package com.urticket.theater;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.urticket.common.ApiException;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

@RestController
@RequestMapping("/api/theaters")
public class TheaterController {

    public record Pricing(@NotNull @DecimalMin("0") BigDecimal premium,
                          @NotNull @DecimalMin("0") BigDecimal regular,
                          @NotNull @DecimalMin("0") BigDecimal economy,
                          @NotNull @DecimalMin("0") BigDecimal basic) {
    }

    public record TheaterRequest(@NotBlank String name,
                                 @NotBlank String location,
                                 @NotNull @Min(1) @Max(25) Integer rowCount,
                                 @NotNull @Min(1) @Max(50) Integer seatsPerRow,
                                 @NotNull @Min(0) Integer premiumRows,
                                 @NotNull @Min(0) Integer regularRows,
                                 @NotNull @Min(0) Integer economyRows,
                                 @NotNull @Valid Pricing pricing,
                                 Set<String> facilities,
                                 @NotNull Theater.Status status) {
    }

    public record TheaterResponse(Long id, String name, String location, int rowCount, int seatsPerRow,
                                  int capacity, int premiumRows, int regularRows, int economyRows,
                                  Pricing pricing, Set<String> facilities, Theater.Status status) {
        static TheaterResponse from(Theater t) {
            return new TheaterResponse(t.getId(), t.getName(), t.getLocation(), t.getRowCount(),
                    t.getSeatsPerRow(), t.capacity(), t.getPremiumRows(), t.getRegularRows(), t.getEconomyRows(),
                    new Pricing(t.getPremiumPrice(), t.getRegularPrice(), t.getEconomyPrice(), t.getBasicPrice()),
                    Set.copyOf(t.getFacilities()), t.getStatus());
        }
    }

    private final TheaterRepository theaters;

    public TheaterController(TheaterRepository theaters) {
        this.theaters = theaters;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<TheaterResponse> list() {
        return theaters.findAll().stream().map(TheaterResponse::from).toList();
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public TheaterResponse get(@PathVariable Long id) {
        return TheaterResponse.from(find(id));
    }

    /** Full seat grid with tiers and prices, for the admin seat-pricing page. */
    @GetMapping("/{id}/seats")
    @Transactional(readOnly = true)
    public List<Theater.Seat> seats(@PathVariable Long id) {
        return find(id).seats();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public TheaterResponse create(@Valid @RequestBody TheaterRequest req) {
        Theater t = new Theater();
        apply(req, t);
        return TheaterResponse.from(theaters.save(t));
    }

    @PutMapping("/{id}")
    @Transactional
    public TheaterResponse update(@PathVariable Long id, @Valid @RequestBody TheaterRequest req) {
        Theater t = find(id);
        apply(req, t);
        return TheaterResponse.from(t);
    }

    /** Matches the frontend's TheaterSeatPricingPage: change only the four tier prices. */
    @PutMapping("/{id}/pricing")
    @Transactional
    public TheaterResponse updatePricing(@PathVariable Long id, @Valid @RequestBody Pricing pricing) {
        Theater t = find(id);
        setPricing(t, pricing);
        return TheaterResponse.from(t);
    }

    private void apply(TheaterRequest req, Theater t) {
        if (req.rowCount() > Theater.maxRows()) {
            throw ApiException.badRequest("At most " + Theater.maxRows() + " rows are supported");
        }
        if (req.premiumRows() + req.regularRows() + req.economyRows() > req.rowCount()) {
            throw ApiException.badRequest("premiumRows + regularRows + economyRows cannot exceed rowCount");
        }
        t.setName(req.name().trim());
        t.setLocation(req.location().trim());
        t.setRowCount(req.rowCount());
        t.setSeatsPerRow(req.seatsPerRow());
        t.setPremiumRows(req.premiumRows());
        t.setRegularRows(req.regularRows());
        t.setEconomyRows(req.economyRows());
        setPricing(t, req.pricing());
        t.setFacilities(req.facilities());
        t.setStatus(req.status());
    }

    private static void setPricing(Theater t, Pricing p) {
        t.setPremiumPrice(p.premium());
        t.setRegularPrice(p.regular());
        t.setEconomyPrice(p.economy());
        t.setBasicPrice(p.basic());
    }

    private Theater find(Long id) {
        return theaters.findById(id).orElseThrow(() -> ApiException.notFound("Theater", id));
    }
}
