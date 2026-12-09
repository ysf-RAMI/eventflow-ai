package com.eventflow.catalog.service;

import com.eventflow.catalog.client.BookingClient;
import com.eventflow.catalog.client.InventoryClient;
import com.eventflow.catalog.domain.Event;
import com.eventflow.catalog.domain.EventStatus;
import com.eventflow.catalog.dto.CreateEventRequest;
import com.eventflow.catalog.dto.EventResponse;
import com.eventflow.catalog.dto.ProvisionSeatsRequest;
import com.eventflow.catalog.dto.UpdateEventRequest;
import com.eventflow.catalog.exception.EventNotFoundException;
import com.eventflow.catalog.exception.SeatProvisioningException;
import com.eventflow.catalog.repository.EventRepository;
import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class EventService {

    private static final Logger log = LoggerFactory.getLogger(EventService.class);

    private static final LocalDateTime MIN_DATE = LocalDateTime.of(1900, 1, 1, 0, 0);
    private static final LocalDateTime MAX_DATE = LocalDateTime.of(9999, 12, 31, 23, 59);

    private final EventRepository eventRepository;
    private final SeatGenerator seatGenerator;
    private final InventoryClient inventoryClient;
    private final BookingClient bookingClient;
    private final ArtworkStorageService artworkStorage;

    public EventService(EventRepository eventRepository,
                        SeatGenerator seatGenerator,
                        InventoryClient inventoryClient,
                        BookingClient bookingClient,
                        ArtworkStorageService artworkStorage) {
        this.eventRepository = eventRepository;
        this.seatGenerator = seatGenerator;
        this.inventoryClient = inventoryClient;
        this.bookingClient = bookingClient;
        this.artworkStorage = artworkStorage;
    }

    @Transactional
    public EventResponse create(UUID createdBy, CreateEventRequest request) {
        Event event = Event.create(createdBy, request.title(), request.description(), request.date());
        return EventResponse.from(eventRepository.save(event));
    }

    @Transactional
    public EventResponse update(UUID id, UpdateEventRequest request) {
        Event event = findOrThrow(id);
        if (event.getStatus() == EventStatus.PUBLISHED) {
            // Published events keep title and date fixed; only the description may change.
            if (!event.getTitle().equals(request.title()) || !event.getDate().equals(request.date())) {
                throw new IllegalArgumentException(
                        "Only the description of a published event can be changed");
            }
            event.updatePublishedDescription(request.description());
        } else {
            event.update(request.title(), request.description(), request.date());
        }
        return EventResponse.from(event);
    }

    @Transactional
    public EventResponse publish(UUID id) {
        Event event = findOrThrow(id);
        // Throws IllegalStateException unless the event is DRAFT. The change is only saved
        // when the transaction commits, so a provisioning failure below rolls it back.
        event.publish();
        try {
            provisionSeatsWithRetry(id);
        } catch (FeignException ex) {
            log.warn("Seat provisioning failed for event {}: {}", id, ex.getMessage());
            throw new SeatProvisioningException(id, ex);
        }
        return EventResponse.from(event);
    }

    /**
     * Seat provisioning tolerates brief inventory blips: three attempts with a
     * short backoff before the publish rolls back to a retained draft.
     */
    private void provisionSeatsWithRetry(UUID id) {
        RuntimeException last = null;
        for (int attempt = 1; attempt <= 3; attempt++) {
            try {
                inventoryClient.provisionSeats(id, new ProvisionSeatsRequest(seatGenerator.generate(id)));
                return;
            } catch (RuntimeException ex) {
                last = ex;
                log.warn("Seat provisioning attempt {}/3 failed for event {}: {}",
                        attempt, id, ex.getMessage());
                if (attempt < 3) {
                    try {
                        Thread.sleep(500L * attempt);
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        throw new IllegalStateException("Interrupted while provisioning seats", ie);
                    }
                }
            }
        }
        throw last instanceof FeignException fe
                ? fe
                : new IllegalStateException("Seat provisioning failed", last);
    }

    /** Admin price update for AVAILABLE seats; delegated to the inventory service. */
    public com.eventflow.catalog.dto.UpdateSeatPricesResponse updateSeatPrices(
            UUID id, com.eventflow.catalog.dto.UpdateSeatPricesRequest request) {
        findOrThrow(id); // 404 for unknown events before touching inventory
        return inventoryClient.updateSeatPrices(id, request);
    }

    /**
     * Admin deletion. Drafts are always deletable. A published event may only be
     * removed while no booking still claims its seats (only CANCELLED, FAILED or
     * EXPIRED bookings are acceptable — those released their seats already); the
     * seat map is then removed from inventory as part of the same operation.
     */
    @Transactional
    public void delete(UUID id) {
        Event event = findOrThrow(id);
        if (event.getStatus() == EventStatus.PUBLISHED) {
            requireNoActiveBookings(id);
            try {
                inventoryClient.deleteEventSeats(id);
            } catch (FeignException ex) {
                log.warn("Seat-map deletion failed for event {}: {}", id, ex.getMessage());
                throw new IllegalStateException("Inventory refused or could not remove the seat map — event not deleted");
            }
        } else {
            event.requireDeletable();
        }
        String artworkKey = event.getArtworkKey();
        eventRepository.delete(event);
        // Filesystem cleanup only after the delete commits.
        if (artworkKey != null) {
            afterCommit(() -> deleteQuietly(artworkKey));
        }
    }

    /** Deletion of a published event requires booking-service to confirm every booking has ended. */
    private void requireNoActiveBookings(UUID eventId) {
        List<BookingClient.BookingStatusView> bookings;
        try {
            bookings = bookingClient.listByEvent(eventId);
        } catch (FeignException ex) {
            log.warn("Booking lookup failed for event {}: {}", eventId, ex.getMessage());
            throw new IllegalStateException("Cannot verify the event's bookings right now — event not deleted");
        }
        boolean anyActive = bookings.stream().anyMatch(booking ->
                !"CANCELLED".equals(booking.status())
                        && !"FAILED".equals(booking.status())
                        && !"EXPIRED".equals(booking.status()));
        if (anyActive) {
            throw new IllegalStateException("Event has bookings that still claim seats — event not deleted");
        }
    }

    /** Admin upload: stores the new immutable version, then points the event at it. */
    @Transactional
    public EventResponse setArtwork(UUID id, MultipartFile file) throws IOException {
        Event event = findOrThrow(id);
        // Save the new immutable version first; the DB reference updates in this tx.
        String newKey = artworkStorage.save(id, file);
        String previous = event.getArtworkKey();
        try {
            event.setArtworkKey(newKey);
            eventRepository.saveAndFlush(event);
        } catch (RuntimeException ex) {
            // Persistence failed — remove the orphan file immediately.
            deleteQuietly(newKey);
            throw ex;
        }
        // Old artwork file is removed only after this transaction commits;
        // on rollback the newly written file is removed instead.
        String committedNewKey = newKey;
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    if (previous != null && !previous.equals(committedNewKey)) {
                        deleteQuietly(previous);
                    }
                }

                @Override
                public void afterCompletion(int status) {
                    if (status == STATUS_ROLLED_BACK) {
                        deleteQuietly(committedNewKey);
                    }
                }
            });
        } else {
            if (previous != null && !previous.equals(newKey)) {
                deleteQuietly(previous);
            }
        }
        return EventResponse.from(event);
    }

    /** Admin: removes artwork. Safe to call when none is set. */
    @Transactional
    public EventResponse removeArtwork(UUID id) {
        Event event = findOrThrow(id);
        String previous = event.getArtworkKey();
        if (previous == null) {
            return EventResponse.from(event);
        }
        event.setArtworkKey(null);
        eventRepository.saveAndFlush(event);
        afterCommit(() -> deleteQuietly(previous));
        return EventResponse.from(event);
    }

    /**
     * Bytes + content type for stored artwork. Public callers only see
     * artwork of PUBLISHED events; admins may preview drafts.
     */
    public Artwork artwork(UUID id, boolean adminView) throws IOException {
        Event event = findOrThrow(id);
        if (!adminView && event.getStatus() != EventStatus.PUBLISHED) {
            throw new EventNotFoundException(id);
        }
        String key = event.getArtworkKey();
        if (key == null || !ArtworkStorageService.isServableExtension(key)) {
            return null;
        }
        byte[] bytes = artworkStorage.load(key);
        if (bytes == null) {
            return null;
        }
        return new Artwork(bytes, artworkStorage.contentTypeOf(key));
    }

    public record Artwork(byte[] bytes, String contentType) {
    }

    /** Runs {@code action} after the surrounding transaction commits. */
    private static void afterCommit(Runnable action) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            action.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                action.run();
            }
        });
    }

    private void deleteQuietly(String key) {
        try {
            artworkStorage.delete(key);
        } catch (IOException ex) {
            log.warn("Artwork cleanup failed for key {}: {}", key, ex.getMessage());
        }
    }

    public EventResponse getById(UUID id) {
        return getById(id, false);
    }

    /** Admins may view drafts; customers only see published events. */
    public EventResponse getById(UUID id, boolean adminView) {
        Event event = findOrThrow(id);
        if (!adminView && event.getStatus() != EventStatus.PUBLISHED) {
            throw new EventNotFoundException(id);
        }
        return EventResponse.from(event);
    }

    /** Admin-only: every event regardless of status, newest first. */
    public List<EventResponse> listAll() {
        return eventRepository.findAll().stream()
                .sorted((a, b) -> b.getDate().compareTo(a.getDate()))
                .map(EventResponse::from)
                .toList();
    }

    public List<EventResponse> search(String query, LocalDateTime dateFrom, LocalDateTime dateTo) {
        String text = query == null ? "" : query.trim();
        LocalDateTime from = dateFrom != null ? dateFrom : MIN_DATE;
        LocalDateTime to = dateTo != null ? dateTo : MAX_DATE;
        if (from.isAfter(to)) {
            throw new IllegalArgumentException("dateFrom must not be after dateTo");
        }
        return eventRepository
                .findByStatusAndTitleContainingIgnoreCaseAndDateBetweenOrderByDate(
                        EventStatus.PUBLISHED, text, from, to)
                .stream()
                .map(EventResponse::from)
                .toList();
    }

    private Event findOrThrow(UUID id) {
        return eventRepository.findById(id)
                .orElseThrow(() -> new EventNotFoundException(id));
    }
}
