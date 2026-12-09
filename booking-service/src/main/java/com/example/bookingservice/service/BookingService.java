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
import feign.FeignException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class BookingService {

    private final BookingRepository bookingRepository;
    private final InventoryServiceRestClient inventoryServiceRestClient;
    private final PaymentServiceRestClient paymentServiceRestClient;
    private final BookingItemRepository bookingItemRepository;
    private final CatalogServiceRestClient catalogServiceRestClient;

    public BookingService(
            BookingRepository bookingRepository,
            InventoryServiceRestClient inventoryServiceRestClient,
            PaymentServiceRestClient paymentServiceRestClient,
            BookingItemRepository bookingItemRepository,
            CatalogServiceRestClient catalogServiceRestClient
    ) {
        this.bookingRepository = bookingRepository;
        this.paymentServiceRestClient = paymentServiceRestClient;
        this.bookingItemRepository = bookingItemRepository;
        this.inventoryServiceRestClient = inventoryServiceRestClient;
        this.catalogServiceRestClient = catalogServiceRestClient;
    }
    

    @Transactional
    public Booking createBooking(UUID customerId, CreateBookingRequest request) {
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
        CatalogServiceRestClient.CatalogEvent event;
        try {
            event = catalogServiceRestClient.getEvent(request.eventId());
        } catch (FeignException.NotFound exception) {
            throw new IllegalArgumentException("Event not found: " + request.eventId());
        }
        if (event.date() == null || event.date().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("This event has already taken place");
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

        boolean holdActive = true;
        try {
            Booking heldBooking = pendingBooking;
            for (BookingItem item : bookingItems) {
                item.setBookingId(heldBooking.getId());
                bookingItemRepository.save(item);
            }
            PaymentServiceRestClient.SimulatePaymentRequest paymentRequest =
                    new PaymentServiceRestClient.SimulatePaymentRequest(
                            heldBooking.getId(),
                            heldBooking.getTotalCents()
                    );
            PaymentServiceRestClient.PaymentResponse payment =
                    paymentServiceRestClient.simulate(paymentRequest);
            if (payment.status() != PaymentServiceRestClient.PaymentStatus.SUCCEEDED) {
                inventoryServiceRestClient.releaseHold(heldBooking.getId());
                holdActive = false;
                heldBooking.setStatus(BookingStatus.FAILED);
                return withSeats(bookingRepository.save(heldBooking));
            }

            inventoryServiceRestClient.confirmHold(heldBooking.getId());
            holdActive = false;
            heldBooking.setStatus(BookingStatus.CONFIRMED);
            return withSeats(bookingRepository.save(heldBooking));
        } catch (RuntimeException exception) {
            if (holdActive) {
                inventoryServiceRestClient.releaseHold(pendingBooking.getId());
            }
            // G-06: never leave the booking stranded in HELD when the chain aborts.
            pendingBooking.setStatus(BookingStatus.FAILED);
            bookingRepository.save(pendingBooking);
            throw exception;
        }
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
        return booking;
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
        Optional<Booking> result = bookingRepository.findById(bookingId);
        if (result.isEmpty()) {
            throw new BookingNotFoundException("Booking not found: " + bookingId);
        }
        Booking booking = result.get();
        if (customerId != null && !customerId.equals(booking.getCustomerId())) {
            throw new BookingNotFoundException("Booking not found: " + bookingId);
        }
        if (booking.getStatus() == BookingStatus.CANCELLED) {
            return;
        }
        if (booking.getStatus() == BookingStatus.CONFIRMED) {
            PaymentServiceRestClient.PaymentResponse payment = paymentServiceRestClient.refund(booking.getId());
            if (payment.status() != PaymentServiceRestClient.PaymentStatus.REFUNDED) {
                throw new IllegalStateException("Payment service did not confirm the refund");
            }
            inventoryServiceRestClient.refundConfirmedHold(booking.getId());
        } else if (booking.getStatus() == BookingStatus.HELD && booking.getInventoryHoldId() != null) {
            inventoryServiceRestClient.releaseHold(booking.getId());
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
