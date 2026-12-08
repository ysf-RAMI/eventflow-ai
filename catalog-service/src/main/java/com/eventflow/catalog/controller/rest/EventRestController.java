package com.eventflow.catalog.controller.rest;

import com.eventflow.catalog.dto.CreateEventRequest;
import com.eventflow.catalog.dto.EventResponse;
import com.eventflow.catalog.dto.UpdateEventRequest;
import com.eventflow.catalog.service.EventService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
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

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/events")
public class EventRestController {

    private final EventService eventService;

    public EventRestController(EventService eventService) {
        this.eventService = eventService;
    }

    // ADMIN. The creator id comes from the authenticated Keycloak subject.
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    public EventResponse create(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CreateEventRequest request) {
        return eventService.create(
                UUID.fromString(java.util.Objects.requireNonNull(jwt.getSubject(), "JWT subject is required")),
                request);
    }

    // CUSTOMER + ADMIN. Published events only.
    @GetMapping
    public List<EventResponse> search(
            @RequestParam(required = false) String q,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime dateFrom,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime dateTo) {
        return eventService.search(q, dateFrom, dateTo);
    }

    // CUSTOMER + ADMIN. Published events only for customers; admins may
    // also fetch drafts (used by the admin workspace previews).
    @GetMapping("/{id}")
    public EventResponse getById(@PathVariable UUID id,
                                 org.springframework.security.core.Authentication authentication) {
        return eventService.getById(id, isAdmin(authentication));
    }

    // ADMIN. Every event regardless of status — powers the admin workspace.
    @GetMapping("/manage")
    @PreAuthorize("hasRole('ADMIN')")
    public List<EventResponse> listAll() {
        return eventService.listAll();
    }

    // ADMIN. Draft events only; published events accept description-only changes.
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public EventResponse update(@PathVariable UUID id, @Valid @RequestBody UpdateEventRequest request) {
        return eventService.update(id, request);
    }

    // ADMIN. Reprices the AVAILABLE seats of an event via the inventory service.
    @PutMapping("/{id}/seat-prices")
    @PreAuthorize("hasRole('ADMIN')")
    public com.eventflow.catalog.dto.UpdateSeatPricesResponse updateSeatPrices(
            @PathVariable UUID id,
            @Valid @RequestBody com.eventflow.catalog.dto.UpdateSeatPricesRequest request) {
        return eventService.updateSeatPrices(id, request);
    }

    // ADMIN. DRAFT -> PUBLISHED.
    @PostMapping("/{id}/publish")
    @PreAuthorize("hasRole('ADMIN')")
    public EventResponse publish(@PathVariable UUID id) {
        return eventService.publish(id);
    }

    // ADMIN. Draft events only.
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        eventService.delete(id);
    }

    // ADMIN. Upload/replace event artwork (PNG/JPEG/WebP, <= 5 MB).
    @PostMapping(value = "/{id}/artwork", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    public EventResponse uploadArtwork(@PathVariable UUID id,
                                       @RequestParam("file") org.springframework.web.multipart.MultipartFile file)
            throws java.io.IOException {
        return eventService.setArtwork(id, file);
    }

    // ADMIN. Removes the event's artwork.
    @DeleteMapping("/{id}/artwork")
    @PreAuthorize("hasRole('ADMIN')")
    public EventResponse removeArtwork(@PathVariable UUID id) {
        return eventService.removeArtwork(id);
    }

    // PUBLIC for published events; drafts require ADMIN (artwork previews).
    // artworkUrl carries a content-version token, so re-uploads get a new URL
    // and stale cached responses are never served.
    @GetMapping("/{id}/artwork")
    public org.springframework.http.ResponseEntity<byte[]> artwork(
            @PathVariable UUID id,
            org.springframework.security.core.Authentication authentication)
            throws java.io.IOException {
        boolean adminView = isAdmin(authentication);
        EventService.Artwork artwork = eventService.artwork(id, adminView);
        if (artwork == null) {
            return org.springframework.http.ResponseEntity.notFound().build();
        }
        return org.springframework.http.ResponseEntity.ok()
                .contentType(org.springframework.http.MediaType.parseMediaType(artwork.contentType()))
                .cacheControl(org.springframework.http.CacheControl.maxAge(java.time.Duration.ofDays(7))
                        .cachePublic())
                .body(artwork.bytes());
    }

    private static boolean isAdmin(org.springframework.security.core.Authentication authentication) {
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }
}