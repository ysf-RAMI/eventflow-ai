package com.example.bookingservice.service;

import com.example.bookingservice.domain.Booking;
import com.example.bookingservice.domain.BookingItem;
import com.example.bookingservice.dto.BookingItemRequest;
import com.example.bookingservice.dto.CreateBookingRequest;
import com.example.bookingservice.feign.CatalogServiceRestClient;
import com.example.bookingservice.feign.InventoryServiceRestClient;
import com.example.bookingservice.feign.PaymentServiceRestClient;
import com.example.bookingservice.repository.BookingItemRepository;
import com.example.bookingservice.repository.BookingRepository;
import feign.FeignException;
import feign.Request;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Booking creation rules that need the catalogue: a booking can only be made
 * for a real, upcoming event — and the seats a customer books are recorded
 * with the labels inventory gave them.
 */
class BookingCreationRulesTest {

    private final BookingRepository bookingRepository = mock(BookingRepository.class);
    private final InventoryServiceRestClient inventoryClient = mock(InventoryServiceRestClient.class);
    private final PaymentServiceRestClient paymentClient = mock(PaymentServiceRestClient.class);
    private final BookingItemRepository itemRepository = mock(BookingItemRepository.class);
    private final CatalogServiceRestClient catalogClient = mock(CatalogServiceRestClient.class);
    private final BookingService service = new BookingService(
            bookingRepository, inventoryClient, paymentClient, itemRepository, catalogClient);

    private static FeignException notFound() {
        feign.Response response = feign.Response.builder()
                .status(404)
                .request(Request.create(Request.HttpMethod.GET, "/api/events/x", new HashMap<>(), null, StandardCharsets.UTF_8))
                .build();
        return FeignException.errorStatus("getEvent", response);
    }

    @Test
    void rejectsABookingForAnEventThatHasAlreadyTakenPlace() {
        UUID eventId = UUID.randomUUID();
        when(catalogClient.getEvent(eventId)).thenReturn(new CatalogServiceRestClient.CatalogEvent(
                eventId, "Old show", LocalDateTime.now().minusDays(1), "PUBLISHED"));

        IllegalArgumentException exception = assertThrows(IllegalArgumentException.class, () -> service.createBooking(
                UUID.randomUUID(),
                new CreateBookingRequest(eventId, List.of(new BookingItemRequest(UUID.randomUUID(), 2500L)))));

        assertTrue(exception.getMessage().contains("already taken place"));
        verify(bookingRepository, never()).save(any(Booking.class));
        verify(inventoryClient, never()).holdSeats(any());
    }

    @Test
    void rejectsABookingForAnUnknownEvent() {
        UUID eventId = UUID.randomUUID();
        when(catalogClient.getEvent(eventId)).thenThrow(notFound());

        assertThrows(IllegalArgumentException.class, () -> service.createBooking(
                UUID.randomUUID(),
                new CreateBookingRequest(eventId, List.of(new BookingItemRequest(UUID.randomUUID(), 2500L)))));
        verify(inventoryClient, never()).holdSeats(any());
    }

    @Test
    void recordsTheInventorySeatLabelsOnTheBookingItems() {
        UUID eventId = UUID.randomUUID();
        UUID seatA = UUID.randomUUID();
        UUID seatB = UUID.randomUUID();
        UUID bookingId = UUID.randomUUID();
        when(catalogClient.getEvent(eventId)).thenReturn(new CatalogServiceRestClient.CatalogEvent(
                eventId, "Gala", LocalDateTime.now().plusDays(3), "PUBLISHED"));
        when(inventoryClient.getSeatStatuses(any()))
                .thenReturn(List.of(InventoryServiceRestClient.SeatStatus.AVAILABLE,
                        InventoryServiceRestClient.SeatStatus.AVAILABLE));
        Booking saved = new Booking();
        saved.setId(bookingId);
        saved.setEventId(eventId);
        saved.setCustomerId(UUID.randomUUID());
        when(bookingRepository.save(any(Booking.class))).thenReturn(saved);
        List<BookingItem> persisted = new java.util.ArrayList<>();
        when(itemRepository.save(any(BookingItem.class))).thenAnswer(inv -> {
            BookingItem item = inv.getArgument(0);
            persisted.add(item);
            return item;
        });
        when(itemRepository.findByBookingId(bookingId)).thenAnswer(inv -> new java.util.ArrayList<>(persisted));
        when(inventoryClient.holdSeats(any())).thenReturn(new InventoryServiceRestClient.HoldResponse(
                bookingId, UUID.randomUUID(), Instant.now().plusSeconds(900),
                List.of(new InventoryServiceRestClient.HeldSeat(seatA, "B1", 2500),
                        new InventoryServiceRestClient.HeldSeat(seatB, "C1", 2500))));
        when(paymentClient.simulate(any())).thenReturn(new PaymentServiceRestClient.PaymentResponse(
                UUID.randomUUID(), bookingId, 5000, PaymentServiceRestClient.PaymentStatus.SUCCEEDED, Instant.now()));

        Booking result = service.createBooking(UUID.randomUUID(),
                new CreateBookingRequest(eventId, List.of(
                        new BookingItemRequest(seatA, 2500L), new BookingItemRequest(seatB, 2500L))));

        assertEquals("CONFIRMED", result.getStatus().name());
        // Labels were persisted on the items...
        assertEquals("B1", persisted.get(0).getSeatLabel());
        assertEquals("C1", persisted.get(1).getSeatLabel());
        // ...and returned in the API response.
        assertEquals(2, result.getSeats().size());
        assertTrue(result.getSeats().stream().anyMatch(s -> "B1".equals(s.label())));
        assertTrue(result.getSeats().stream().anyMatch(s -> "C1".equals(s.label())));
    }
}
