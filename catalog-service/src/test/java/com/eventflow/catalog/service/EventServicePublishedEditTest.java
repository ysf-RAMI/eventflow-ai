package com.eventflow.catalog.service;

import com.eventflow.catalog.client.InventoryClient;
import com.eventflow.catalog.domain.Event;
import com.eventflow.catalog.dto.UpdateEventRequest;
import com.eventflow.catalog.dto.UpdateSeatPricesRequest;
import com.eventflow.catalog.dto.UpdateSeatPricesResponse;
import com.eventflow.catalog.repository.EventRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Published-event edit rules: the description stays editable, title and date
 * are fixed, and AVAILABLE seat prices are delegated to the inventory service.
 */
@ExtendWith(MockitoExtension.class)
class EventServicePublishedEditTest {

    @Mock
    EventRepository eventRepository;
    @Mock
    SeatGenerator seatGenerator;
    @Mock
    InventoryClient inventoryClient;
    @Mock
    ArtworkStorageService artworkStorage;

    private EventService service;
    private Event published;
    private UUID eventId;

    @BeforeEach
    void setUp() {
        service = new EventService(eventRepository, seatGenerator, inventoryClient, org.mockito.Mockito.mock(com.eventflow.catalog.client.BookingClient.class), artworkStorage);
        eventId = UUID.randomUUID();
        Event event = Event.create(UUID.randomUUID(), "Show", "desc", LocalDateTime.of(2027, 5, 20, 19, 30));
        event.publish();
        published = event;
    }

    @Test
    void updatesTheDescriptionOfAPublishedEventWhenTitleAndDateAreUnchanged() {
        when(eventRepository.findById(eventId)).thenReturn(Optional.of(published));

        var response = service.update(eventId, new UpdateEventRequest(
                "Show", "Fresh description", LocalDateTime.of(2027, 5, 20, 19, 30)));

        assertEquals("Fresh description", response.description());
        assertEquals("Show", response.title());
    }

    @Test
    void rejectsTitleOrDateChangesOnAPublishedEvent() {
        when(eventRepository.findById(eventId)).thenReturn(Optional.of(published));

        assertThrows(IllegalArgumentException.class, () -> service.update(eventId, new UpdateEventRequest(
                "New title", "Fresh description", LocalDateTime.of(2027, 5, 20, 19, 30))));
        assertThrows(IllegalArgumentException.class, () -> service.update(eventId, new UpdateEventRequest(
                "Show", "Fresh description", LocalDateTime.of(2027, 6, 1, 19, 30))));
        assertEquals("desc", published.getDescription());
    }

    @Test
    void delegatesSeatPriceUpdatesToTheInventoryService() {
        when(eventRepository.findById(eventId)).thenReturn(Optional.of(published));
        UpdateSeatPricesRequest request = new UpdateSeatPricesRequest(List.of(
                new UpdateSeatPricesRequest.SeatPriceUpdate("A1", 15000L)));
        UpdateSeatPricesResponse expected =
                new UpdateSeatPricesResponse(eventId, 1, 0, List.of());
        when(inventoryClient.updateSeatPrices(eq(eventId), any())).thenReturn(expected);

        assertEquals(expected, service.updateSeatPrices(eventId, request));
        verify(inventoryClient).updateSeatPrices(eventId, request);
    }
}
