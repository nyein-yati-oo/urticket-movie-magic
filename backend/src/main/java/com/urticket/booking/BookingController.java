package com.urticket.booking;

import java.util.List;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.urticket.booking.BookingDtos.BookingResponse;
import com.urticket.booking.BookingDtos.CreateBookingRequest;
import com.urticket.booking.BookingDtos.QuoteResponse;
import com.urticket.booking.LoyaltyService.LoyaltyStatus;
import com.urticket.user.UserService;

import jakarta.validation.Valid;

@RestController
public class BookingController {

    public record PageResponse<T>(List<T> items, int page, int size, long totalItems, int totalPages) {
    }

    public record CheckInRequest(@jakarta.validation.constraints.NotBlank String code) {
    }

    private final BookingService service;
    private final BookingRepository bookings;
    private final UserService users;
    private final QrCodeService qr;
    private final LoyaltyService loyalty;

    public BookingController(BookingService service, BookingRepository bookings, UserService users,
                             QrCodeService qr, LoyaltyService loyalty) {
        this.service = service;
        this.bookings = bookings;
        this.users = users;
        this.qr = qr;
        this.loyalty = loyalty;
    }

    /** Price preview for the checkout page (nothing is saved). */
    @PostMapping("/api/bookings/quote")
    public QuoteResponse quote(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateBookingRequest req) {
        return service.quote(users.current(jwt), req);
    }

    /** The ticket's QR code as a PNG. Only the booking's owner (or an admin) can get it. */
    @GetMapping(value = "/api/bookings/{code}/qr", produces = MediaType.IMAGE_PNG_VALUE)
    public ResponseEntity<byte[]> qr(@AuthenticationPrincipal Jwt jwt, @PathVariable String code) {
        Booking b = service.getForUser(code, users.current(jwt));
        if (b.getStatus() != Booking.Status.CONFIRMED) {
            throw com.urticket.common.ApiException.conflict("The ticket QR is available once the booking is paid");
        }
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.IMAGE_PNG)
                .body(qr.png(b.getCode(), 320));
    }

    @GetMapping("/api/users/me/loyalty")
    public LoyaltyStatus myLoyalty(@AuthenticationPrincipal Jwt jwt) {
        return loyalty.status(users.current(jwt).getId());
    }

    /** Door staff scan a ticket QR (or type the code) to let the customer in. */
    @PostMapping("/api/admin/check-in")
    @Transactional
    public BookingResponse checkIn(@Valid @RequestBody CheckInRequest req) {
        return BookingResponse.from(service.checkIn(req.code()));
    }

    @PostMapping("/api/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public BookingResponse create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateBookingRequest req) {
        return BookingResponse.from(service.create(users.current(jwt), req));
    }

    @GetMapping("/api/bookings/me")
    @Transactional(readOnly = true)
    public List<BookingResponse> mine(@AuthenticationPrincipal Jwt jwt) {
        Long userId = users.current(jwt).getId();
        return bookings.findByUserIdOrderByCreatedAtDesc(userId).stream().map(BookingResponse::from).toList();
    }

    @GetMapping("/api/bookings/{code}")
    @Transactional(readOnly = true)
    public BookingResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable String code) {
        return BookingResponse.from(service.getForUser(code, users.current(jwt)));
    }

    @PostMapping("/api/bookings/{code}/cancel")
    @Transactional
    public BookingResponse cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable String code) {
        return BookingResponse.from(service.cancel(code, users.current(jwt)));
    }

    /** Admin bookings table, newest first, with optional filters and paging. */
    @GetMapping("/api/admin/bookings")
    @Transactional(readOnly = true)
    public PageResponse<BookingResponse> all(@RequestParam(required = false) Booking.Status status,
                                             @RequestParam(required = false) Long showtimeId,
                                             @RequestParam(defaultValue = "0") int page,
                                             @RequestParam(defaultValue = "20") int size) {
        PageRequest pr = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100),
                Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<Booking> result = bookings.search(status, showtimeId, pr);
        return new PageResponse<>(result.map(BookingResponse::from).getContent(), result.getNumber(),
                result.getSize(), result.getTotalElements(), result.getTotalPages());
    }
}
