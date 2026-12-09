package com.eventflow.catalog.service;

import com.eventflow.catalog.client.InventoryClient;
import com.eventflow.catalog.domain.Event;
import com.eventflow.catalog.domain.EventStatus;
import com.eventflow.catalog.dto.EventResponse;
import com.eventflow.catalog.exception.EventNotFoundException;
import com.eventflow.catalog.repository.EventRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Artwork access policy + upload/delete lifecycle. Runs without a Spring
 * transaction, so post-commit file cleanup falls back to immediate deletion —
 * which is exactly what these tests assert.
 */
@ExtendWith(MockitoExtension.class)
class EventServiceArtworkTest {

    @Mock
    EventRepository eventRepository;
    @Mock
    SeatGenerator seatGenerator;
    @Mock
    InventoryClient inventoryClient;
    @Mock
    ArtworkStorageService artworkStorage;

    private EventService service;
    private UUID eventId;
    private Event event;

    @BeforeEach
    void setUp() {
        service = new EventService(eventRepository, seatGenerator, inventoryClient, org.mockito.Mockito.mock(com.eventflow.catalog.client.BookingClient.class), artworkStorage);
        eventId = UUID.randomUUID();
        event = Event.create(UUID.randomUUID(), "Show", "desc", LocalDateTime.now().plusDays(1));
    }

    private void givenEvent() {
        when(eventRepository.findById(eventId)).thenReturn(Optional.of(event));
    }

    // ---- publication-aware access (A1) -------------------------------------

    @Test
    void publicCannotReadDraftArtwork() {
        event.setArtworkKey("events/x/abc123.png");
        givenEvent();
        assertThrows(EventNotFoundException.class, () -> service.artwork(eventId, false));
    }

    @Test
    void adminCanReadDraftArtwork() throws Exception {
        event.setArtworkKey("events/x/abc123.png");
        givenEvent();
        when(artworkStorage.load("events/x/abc123.png")).thenReturn(new byte[]{1, 2, 3});
        when(artworkStorage.contentTypeOf("events/x/abc123.png")).thenReturn("image/png");
        EventService.Artwork art = service.artwork(eventId, true);
        assertNotNull(art);
        assertArrayEquals(new byte[]{1, 2, 3}, art.bytes());
    }

    @Test
    void publicCanReadPublishedArtwork() throws Exception {
        event.publish();
        event.setArtworkKey("events/x/abc123.png");
        givenEvent();
        when(artworkStorage.load("events/x/abc123.png")).thenReturn(new byte[]{9});
        when(artworkStorage.contentTypeOf("events/x/abc123.png")).thenReturn("image/png");
        assertNotNull(service.artwork(eventId, false));
    }

    @Test
    void artworkReturnsNullWhenNoKey() throws Exception {
        event.publish();
        givenEvent();
        assertNull(service.artwork(eventId, false));
    }

    @Test
    void artworkReturnsNullWhenFileMissing() throws Exception {
        event.publish();
        event.setArtworkKey("events/x/gone.png");
        givenEvent();
        when(artworkStorage.load("events/x/gone.png")).thenReturn(null);
        assertNull(service.artwork(eventId, false));
    }

    // ---- upload lifecycle (A4) ----------------------------------------------

    @Test
    void setArtworkStoresNewKeyAndCleansPrevious() throws Exception {
        event.setArtworkKey("events/x/old.png");
        givenEvent();
        when(eventRepository.saveAndFlush(any(Event.class))).thenAnswer(inv -> inv.getArgument(0));
        when(artworkStorage.save(eq(eventId), any())).thenReturn("events/x/new.webp");

        MockMultipartFile file = new MockMultipartFile("file", "a.webp", "image/webp", new byte[]{1});
        EventResponse response = service.setArtwork(eventId, file);

        assertEquals("events/x/new.webp", event.getArtworkKey());
        assertEquals("/api/events/" + event.getId() + "/artwork?v=new",
                response.artworkUrl());
        // No transaction active -> cleanup ran immediately.
        verify(artworkStorage).delete("events/x/old.png");
        verify(artworkStorage, never()).delete("events/x/new.webp");
    }

    @Test
    void setArtworkDeletesOrphanWhenPersistenceFails() throws Exception {
        givenEvent();
        when(artworkStorage.save(eq(eventId), any())).thenReturn("events/x/new.png");
        when(eventRepository.saveAndFlush(any(Event.class)))
                .thenThrow(new RuntimeException("db down"));

        MockMultipartFile file = new MockMultipartFile("file", "a.png", "image/png", new byte[]{1});
        assertThrows(RuntimeException.class, () -> service.setArtwork(eventId, file));
        verify(artworkStorage).delete("events/x/new.png");
    }

    @Test
    void setArtworkFirstUploadKeepsNoPrevious() throws Exception {
        givenEvent();
        when(eventRepository.saveAndFlush(any(Event.class))).thenAnswer(inv -> inv.getArgument(0));
        when(artworkStorage.save(eq(eventId), any())).thenReturn("events/x/first.png");

        MockMultipartFile file = new MockMultipartFile("file", "a.png", "image/png", new byte[]{1});
        service.setArtwork(eventId, file);

        verify(artworkStorage, never()).delete(any());
    }

    @Test
    void removeArtworkClearsKeyAndDeletesFile() throws Exception {
        event.setArtworkKey("events/x/old.png");
        givenEvent();
        when(eventRepository.saveAndFlush(any(Event.class))).thenAnswer(inv -> inv.getArgument(0));

        EventResponse response = service.removeArtwork(eventId);

        assertNull(event.getArtworkKey());
        assertNull(response.artworkUrl());
        verify(artworkStorage).delete("events/x/old.png");
    }

    @Test
    void removeArtworkIsIdempotent() throws Exception {
        givenEvent();
        EventResponse response = service.removeArtwork(eventId);
        assertNull(response.artworkUrl());
        verify(artworkStorage, never()).delete(any());
    }

    @Test
    void deleteEventRemovesArtworkFile() throws Exception {
        // DRAFT events are the only deletable ones.
        event.setArtworkKey("events/x/old.png");
        givenEvent();
        service.delete(eventId);
        verify(eventRepository).delete(event);
        verify(artworkStorage).delete("events/x/old.png");
    }

    @Test
    void deleteEventWithoutArtworkSkipsStorage() throws Exception {
        givenEvent();
        service.delete(eventId);
        verify(artworkStorage, never()).delete(any());
    }
}
