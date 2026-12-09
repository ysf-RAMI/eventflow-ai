package com.example.bookingservice.service;


import com.example.bookingservice.Exception.BookingNotFoundException;
import com.example.bookingservice.Exception.SeatSelectionNotFoundException;
import com.example.bookingservice.Exception.SeatUnavailableException;
import com.example.bookingservice.domain.Booking;
import com.example.bookingservice.domain.BookingItem;
import com.example.bookingservice.domain.BookingStatus;
import com.example.bookingservice.dto.BookingItemRequest;
import com.example.bookingservice.dto.CreateBookingRequest;
import com.example.bookingservice.feign.CatalogServiceRestClient;
import com.example.bookingservice.feign.InventoryServiceRestClient;
import com.example.bookingservice.feign.PaymentServiceRestClient;
import com.example.bookingservice.repository.BookingItemRepository;
import com.example.bookingservice.repository.BookingRepository;
import com.example.bookingservice.security.ServiceTokenHolder;
import feign.FeignException;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ExecutorService;

/**
 * Two-step checkout.
 *
 * Step 1 — reserveBooking: validates the event (never bookable once it has
 * taken place), takes a REAL inventory hold (seats become HELD for other
 * customers), prices everything from inventory's authoritative hold response
 * and returns the HELD booking with holdId, held seats and hold expiry.
 *
 * Step 2 — startPayment: flips the booking to PROCESSING exactly once
 * (optimistic status guard), then runs the simulated payment on a background
 * executor — the HTTP request returns immediately and the client polls the
 * booking until CONFIRMED / FAILED / EXPIRED. On success the hold is
 * confirmed (seats SOLD) and persisted with all seat details; on failure or
 * hold expiry the hold is released and the seats become available again.
 */
@Service
public class BookingService {

    private static final Logger log = LoggerFactory.getLogger(BookingService.class);

    private final BookingRepository bookingRepository;
    private final InventoryServiceRestClient inventoryServiceRestClient;
    private final PaymentServiceRestClient paymentServiceRestClient;
    private final BookingItemRepository bookingItemRepository;
    private final CatalogServiceRestClient catalogServiceRestClient;
    private final ExecutorService paymentExecutor;
    private final TransactionTemplate transactionTemplate;

    public BookingService(
            BookingRepository bookingRepository,
            InventoryServiceRestClient inventoryServiceRestClient,
            PaymentServiceRestClient paymentServiceRestClient,
            BookingItemRepository bookingItemRepository,
            CatalogServiceRestClient catalogServiceRestClient,
            ExecutorService paymentExecutor,
            TransactionTemplate transactionTemplate
    ) {
        this.bookingRepository = bookingRepository;
        this.paymentServiceRestClient = paymentServiceRestClient;
        this.bookingItemRepository = bookingItemRepository;
        this.inventoryServiceRestClient = inventoryServiceRestClient;
        this.catalogServiceRestClient = catalogServiceRestClient;
        this.paymentExecutor = paymentExecutor;
        this.transactionTemplate = transactionTemplate;
    }

    @PreDestroy
    void shutdownExecutor() {
        paymentExecutor.shutdownNow();
    }


    /** Step 1: take a real hold and price it. Returns the HELD booking. */
    @Transactional
    public Booking reserveBooking(UUID customerId, CreateBookingRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("booking request is required");
        }
        if (customerId == null || request.eventId() == null) {
            throw new IllegalArgumentException("customer ID and event ID are required");
        }
        if (request.items() == null || request.items().isEmpty()) {
            throw new IllegalArgumentException("At least one seat is required");
        }

        // Booking rules need the event itself: an event that has already taken
        // place must never be bookable, whatever the seat inventory says.
        CatalogServiceRestClient.CatalogEvent event = loadEvent(request.eventId());
        if (event.date() == null || event.date().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("This event has ended — bookings are closed");
        }

        Booking booking = new Booking();
        booking.setCustomerId(customerId);
        booking.setEventId(request.eventId());
        List<BookingItem> bookingItems = new ArrayList<>();
        List<UUID> seatIds = new ArrayList<>();
        for (BookingItemRequest itemRequest : request.items()) {
            if (itemRequest == null || itemRequest.seatId() == null) {
                throw new IllegalArgumentException("seat ID is required");
            }
            if (seatIds.contains(itemRequest.seatId())) {
                throw new IllegalArgumentException("seat IDs must not be duplicated");
            }
            seatIds.add(itemRequest.seatId());
            BookingItem item = new BookingItem();
            item.setSeatId(itemRequest.seatId());
            bookingItems.add(item);
        }

        InventoryServiceRestClient.StatusRequest statusRequest =
                new InventoryServiceRestClient.StatusRequest(booking.getEventId(), seatIds);
        List<InventoryServiceRestClient.SeatStatus> statuses;
        try {
            statuses = inventoryServiceRestClient.getSeatStatuses(statusRequest);
        } catch (FeignException.NotFound exception) {
            throw new SeatSelectionNotFoundException("One or more selected seats do not belong to this event");
        }
        if (statuses == null || statuses.size() != seatIds.size()) {
            throw new IllegalStateException("Inventory returned an invalid seat status response");
        }
        for (InventoryServiceRestClient.SeatStatus status : statuses) {
            if (status != InventoryServiceRestClient.SeatStatus.AVAILABLE) {
                throw new SeatUnavailableException("One or more selected seats are unavailable");
            }
        }

        Instant expiresAt = Instant.now().plusSeconds(900);
        booking.setStatus(BookingStatus.PENDING);
        booking.setCreatedAt(Instant.now());
        Booking pendingBooking = bookingRepository.save(booking);
        InventoryServiceRestClient.HoldRequest holdRequest =
                new InventoryServiceRestClient.HoldRequest(
                        pendingBooking.getId(),
                        booking.getEventId(),
                        seatIds,
                        expiresAt
                );
        InventoryServiceRestClient.HoldResponse hold;
        try {
            hold = inventoryServiceRestClient.holdSeats(holdRequest);
        } catch (FeignException.Conflict exception) {
            throw new SeatUnavailableException("One or more selected seats became unavailable");
        }
        pendingBooking.setInventoryHoldId(hold.holdId());
        pendingBooking.setHoldExpiresAt(hold.expiresAt());
        pendingBooking.setStatus(BookingStatus.HELD);

        // Authoritative pricing: the total and every item price come from Inventory's hold
        // response, never from the client request body. A tampered priceCents is ignored.
        Map<UUID, Long> authoritativePriceBySeat = new HashMap<>();
        Map<UUID, String> seatLabelBySeat = new HashMap<>();
        if (hold.seats() == null || hold.seats().size() != seatIds.size()) {
            inventoryServiceRestClient.releaseHold(pendingBooking.getId());
            throw new IllegalStateException("Inventory returned an invalid hold response");
        }
        for (InventoryServiceRestClient.HeldSeat heldSeat : hold.seats()) {
            authoritativePriceBySeat.put(heldSeat.seatId(), heldSeat.priceCents());
            seatLabelBySeat.put(heldSeat.seatId(), heldSeat.label());
        }
        long totalCents = 0;
        for (BookingItem item : bookingItems) {
            Long priceCents = authoritativePriceBySeat.get(item.getSeatId());
            if (priceCents == null) {
                inventoryServiceRestClient.releaseHold(pendingBooking.getId());
                throw new IllegalStateException("Inventory did not price seat " + item.getSeatId());
            }
            item.setPriceCents(priceCents);
            item.setSeatLabel(seatLabelBySeat.get(item.getSeatId()));
            totalCents += priceCents;
        }
        pendingBooking.setTotalCents(totalCents);
        bookingRepository.save(pendingBooking);

        for (BookingItem item : bookingItems) {
            item.setBookingId(pendingBooking.getId());
            bookingItemRepository.save(item);
        }
        return withSeats(pendingBooking);
    }

    /**
     * Step 2: start the demo payment for a HELD booking. Idempotent by status:
     * only a HELD booking with a live hold can enter PROCESSING, exactly once.
     * The payment itself runs on a background executor; the client polls
     * {@link #getBookingById} until the status leaves PROCESSING.
     */
    public Booking startPayment(UUID bookingId, UUID customerId) {
        Booking booking = ownedBooking(bookingId, customerId);

        if (booking.getStatus() == BookingStatus.CONFIRMED) {
            throw new IllegalStateException("This booking is already confirmed");
        }
        if (booking.getStatus() == BookingStatus.PROCESSING) {
            throw new IllegalStateException("Payment is already being processed");
        }
        if (booking.getStatus() != BookingStatus.HELD) {
            throw new SeatUnavailableException("This booking can no longer be paid — the seat hold has expired");
        }

        // The hold may have been swept while the customer was reviewing checkout.
        if (booking.getHoldExpiresAt() != null && !booking.getHoldExpiresAt().isAfter(Instant.now())) {
            releaseQuietly(booking);
            booking.setStatus(BookingStatus.EXPIRED);
            bookingRepository.save(booking);
            throw new SeatUnavailableException("Your seat hold has expired — the seats have been released");
        }

        // An event that has taken place between reserve and pay is never confirmable.
        CatalogServiceRestClient.CatalogEvent event = loadEvent(booking.getEventId());
        if (event.date() == null || event.date().isBefore(LocalDateTime.now())) {
            releaseQuietly(booking);
            booking.setStatus(BookingStatus.EXPIRED);
            bookingRepository.save(booking);
            throw new IllegalArgumentException("This event has ended — bookings are closed");
        }

        // Optimistic HELD → PROCESSING transition guards against double confirmation.
        // Runs in its own committed transaction so the background task (submitted
        // right after) always observes the PROCESSING status.
        Integer updated = transactionTemplate.execute(status -> bookingRepository.markProcessing(booking.getId()));
        if (updated == null || updated == 0) {
            throw new IllegalStateException("Payment is already being processed");
        }
        booking.setStatus(BookingStatus.PROCESSING);

        UUID scheduledId = booking.getId();
        String authorization = SecurityContextHolder.getContext().getAuthentication()
                instanceof JwtAuthenticationToken authentication
                ? "Bearer " + authentication.getToken().getTokenValue()
                : null;
        paymentExecutor.submit(() -> {
            // The executor thread has no SecurityContext, so the Feign calls made
            // while the demo payment runs must reuse the caller's token.
            if (authorization != null) {
                ServiceTokenHolder.set(authorization);
            }
            try {
                completePayment(scheduledId);
            } finally {
                ServiceTokenHolder.clear();
            }
        });
        return withSeats(booking);
    }

    /** Background completion: simulate (a few seconds), then confirm the hold or release it. */
    private void completePayment(UUID bookingId) {
        Booking booking = bookingRepository.findById(bookingId).orElse(null);
        if (booking == null || booking.getStatus() != BookingStatus.PROCESSING) {
            return;
        }
        try {
            PaymentServiceRestClient.PaymentResponse payment = paymentServiceRestClient.simulate(
                    new PaymentServiceRestClient.SimulatePaymentRequest(booking.getId(), booking.getTotalCents()));
            if (payment.status() != PaymentServiceRestClient.PaymentStatus.SUCCEEDED) {
                log.warn("Demo payment for booking {} returned {}, releasing the hold", bookingId, payment.status());
                releaseQuietly(booking);
                booking.setStatus(BookingStatus.FAILED);
                bookingRepository.save(booking);
                return;
            }
            try {
                inventoryServiceRestClient.confirmHold(booking.getId());
                booking.setStatus(BookingStatus.CONFIRMED);
                bookingRepository.save(booking);
            } catch (RuntimeException expired) {
                // The hold was swept (or released) while payment was running —
                // the seats are back on sale and the booking can never confirm.
                log.warn("Hold for booking {} no longer confirmable after payment — marking EXPIRED", bookingId, expired);
                booking.setStatus(BookingStatus.EXPIRED);
                bookingRepository.save(booking);
            }
        } catch (RuntimeException failure) {
            log.error("Demo payment for booking {} failed", bookingId, failure);
            Booking reloaded = bookingRepository.findById(bookingId).orElse(null);
            if (reloaded != null && reloaded.getStatus() == BookingStatus.PROCESSING) {
                releaseQuietly(reloaded);
                reloaded.setStatus(BookingStatus.FAILED);
                bookingRepository.save(reloaded);
            }
        }
    }

    private CatalogServiceRestClient.CatalogEvent loadEvent(UUID eventId) {
        try {
            return catalogServiceRestClient.getEvent(eventId);
        } catch (FeignException.NotFound exception) {
            throw new IllegalArgumentException("Event not found: " + eventId);
        }
    }

    /** Release the inventory hold, tolerating an already-released or unknown hold. */
    private void releaseQuietly(Booking booking) {
        if (booking.getInventoryHoldId() == null) {
            return;
        }
        try {
            inventoryServiceRestClient.releaseHold(booking.getId());
        } catch (RuntimeException ignored) {
            // The sweeper may already have expired and released this hold.
        }
    }

    private Booking ownedBooking(UUID bookingId, UUID customerId) {
        if (bookingId == null) {
            throw new IllegalArgumentException("booking ID is required");
        }
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new BookingNotFoundException("Booking not found: " + bookingId));
        if (customerId == null || !customerId.equals(booking.getCustomerId())) {
            throw new BookingNotFoundException("Booking not found: " + bookingId);
        }
        return booking;
    }

    public Booking getBookingById(UUID bookingId) {
        if (bookingId == null) {
            throw new IllegalArgumentException("booking ID is required");
        }
        Optional<Booking> result = bookingRepository.findById(bookingId);
        if (result.isEmpty()) {
            throw new BookingNotFoundException("Booking not found: " + bookingId);
        }
        return withSeats(result.get());
    }

    public Booking getBookingById(UUID bookingId, UUID customerId) {
        Booking booking = getBookingById(bookingId);
        if (customerId == null || !customerId.equals(booking.getCustomerId())) {
            throw new BookingNotFoundException("Booking not found: " + bookingId);
        }
        return withSeats(booking);
    }

    public List<Booking> getBookingsByCustomerId(UUID customerId) {
        if (customerId == null) {
            throw new IllegalArgumentException("customer ID is required");
        }
        List<Booking> bookings = bookingRepository.findByCustomerId(customerId);
        bookings.forEach(this::withSeats);
        return bookings;
    }

    public List<Booking> getBookingsByEventId(UUID eventId) {
        if (eventId == null) {
            throw new IllegalArgumentException("event ID is required");
        }
        List<Booking> bookings = bookingRepository.findByEventId(eventId);
        bookings.forEach(this::withSeats);
        return bookings;
    }

    public Booking updateBooking(Booking booking) {
        if (booking == null) {
            throw new IllegalArgumentException("booking is required");
        }
        return bookingRepository.save(booking);
    }

    @Transactional
    public void deleteBooking(UUID bookingId) {
        deleteBooking(bookingId, null);
    }

    @Transactional
    public void deleteBooking(UUID bookingId, UUID customerId) {
        if (bookingId == null) {
            throw new IllegalArgumentException("booking ID is required");
        }
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new BookingNotFoundException("Booking not found: " + bookingId));
        if (customerId != null && !customerId.equals(booking.getCustomerId())) {
            throw new BookingNotFoundException("Booking not found: " + bookingId);
        }
        if (booking.getStatus() == BookingStatus.CANCELLED) {
            return;
        }
        if (booking.getStatus() == BookingStatus.PROCESSING) {
            throw new IllegalStateException("Payment is in progress — wait for it to finish before cancelling");
        }
        if (booking.getStatus() == BookingStatus.CONFIRMED) {
            PaymentServiceRestClient.PaymentResponse payment = paymentServiceRestClient.refund(booking.getId());
            if (payment.status() != PaymentServiceRestClient.PaymentStatus.REFUNDED) {
                throw new IllegalStateException("Payment service did not confirm the refund");
            }
            inventoryServiceRestClient.refundConfirmedHold(booking.getId());
        } else {
            // HELD, EXPIRED or FAILED: make sure any surviving hold is released.
            releaseQuietly(booking);
        }
        booking.setStatus(BookingStatus.CANCELLED);
        bookingRepository.save(booking);
    }

    public Optional<Booking> findByInventoryHoldId(UUID inventoryHoldId) {
        if (inventoryHoldId == null) {
            throw new IllegalArgumentException("inventory hold ID is required");
        }
        return Optional.ofNullable(bookingRepository.findByInventoryHoldId(inventoryHoldId));
    }

    public List<Booking> getBookings() {
        List<Booking> bookings = bookingRepository.findAll();
        bookings.forEach(this::withSeats);
        return bookings;
    }

    /** Fill the API-visible seat views from booking_item (labels captured at hold time). */
    private Booking withSeats(Booking booking) {
        if (booking.getId() == null) {
            return booking;
        }
        booking.setSeats(bookingItemRepository.findByBookingId(booking.getId()).stream()
                .map(item -> new Booking.SeatView(item.getSeatId(), item.getSeatLabel(), item.getPriceCents()))
                .toList());
        return booking;
    }
}
