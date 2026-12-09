package com.eventflow.catalog.service;

import com.eventflow.catalog.client.BookingClient;
import com.eventflow.catalog.client.InventoryClient;
import com.eventflow.catalog.domain.Event;
import com.eventflow.catalog.repository.EventRepository;
import feign.FeignException;
import feign.Request;
import feign.RequestTemplate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Deletion rules: drafts always; published events only while every booking is
 * in a seat-releasing terminal state, with the seat map removed from inventory.
 */
@ExtendWith(MockitoExtension.class)
class EventServiceDeletionTest {

    @Mock
    EventRepository eventRepository;
    @Mock
    SeatGenerator seatGenerator;
    @Mock
    InventoryClient inventoryClient;
    @Mock
    BookingClient bookingClient;

    private EventService service;
    private UUID eventId;
    private Event published;

    @BeforeEach
    void setUp() {
        service = new EventService(eventRepository, seatGenerator, inventoryClient, bookingClient,
                new ArtworkStorageService("target/test-artwork-deletion"));
        eventId = UUID.randomUUID();
        published = Event.create(UUID.randomUUID(), "Published show", "desc",
                LocalDateTime.now().plusDays(30));
        published.publish();
    }

    private void givenEvent() {
        when(eventRepository.findById(eventId)).thenReturn(Optional.of(published));
    }

    private void bookings(String... statuses) {
        when(bookingClient.listByEvent(eventId)).thenReturn(
                List.of(statuses).stream()
                        .map(status -> new BookingClient.BookingStatusView(UUID.randomUUID(), status))
                        .toList());
    }

    @Test
    void deletesPublishedEventWithoutBookings() {
        givenEvent();
        bookings();

        service.delete(eventId);

        verify(inventoryClient).deleteEventSeats(eventId);
        verify(eventRepository).delete(published);
    }

    @Test
    void deletesPublishedEventWithOnlyEndedBookings() {
        givenEvent();
        bookings("CANCELLED", "FAILED", "EXPIRED");

        service.delete(eventId);

        verify(inventoryClient).deleteEventSeats(eventId);
        verify(eventRepository).delete(published);
    }

    @Test
    void refusesPublishedEventWithConfirmedBooking() {
        givenEvent();
        bookings("CONFIRMED");

        assertThrows(IllegalStateException.class, () -> service.delete(eventId));

        verify(inventoryClient, never()).deleteEventSeats(any());
        verify(eventRepository, never()).delete(any(Event.class));
    }

    @Test
    void refusesPublishedEventWithHeldBooking() {
        givenEvent();
        bookings("HELD");

        assertThrows(IllegalStateException.class, () -> service.delete(eventId));

        verify(inventoryClient, never()).deleteEventSeats(any());
    }

    @Test
    void refusesWhenBookingsCannotBeVerified() {
        givenEvent();
        when(bookingClient.listByEvent(eventId)).thenThrow(mockFeignError());

        assertThrows(IllegalStateException.class, () -> service.delete(eventId));

        verify(inventoryClient, never()).deleteEventSeats(any());
        verify(eventRepository, never()).delete(any(Event.class));
    }

    private FeignException mockFeignError() {
        Request request = Request.create(Request.HttpMethod.GET, "/api/bookings", Map.of(), null, new RequestTemplate());
        return FeignException.errorStatus("listByEvent",
                feign.Response.builder().request(request).status(503).reason("unavailable").headers(Map.of()).build());
    }
}
