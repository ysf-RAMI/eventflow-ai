package com.eventflow.catalog.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "events")
public class Event {
    private static final int MAX_TITLE_LENGTH = 200;

    @Id
    private UUID id;

    @Column(name = "created_by", nullable = false)
    private UUID createdBy;

    @Column(nullable = false, length = MAX_TITLE_LENGTH)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "event_date", nullable = false)
    private LocalDateTime date;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EventStatus status;

    /** Object key of the uploaded artwork, or null when only generative art applies. */
    @Column(name = "artwork_key", length = 255)
    private String artworkKey;

    protected Event() {
    }

    public static Event create(UUID createdBy, String title, String description, LocalDateTime date) {
        if (createdBy == null || title == null || title.isBlank() || date == null) {
            throw new IllegalArgumentException("Creator, title and date are required");
        }
        requireFutureDate(date);
        Event event = new Event();
        event.id = UUID.randomUUID();
        event.createdBy = createdBy;
        event.title = title;
        event.description = description;
        event.date = date;
        event.status = EventStatus.DRAFT;
        return event;
    }


    public void update(String title, String description, LocalDateTime date) {
        if (status != EventStatus.DRAFT) {
            throw new IllegalStateException("Only draft events can be updated");
        }
        requireTitleAndDate(title, date);
        requireFutureDate(date);
        this.title = title;
        this.description = description;
        this.date = date;
    }

    /**
     * Published events keep their title, date and seat inventory, but the admin
     * may still correct the description shown to customers.
     */
    public void updatePublishedDescription(String description) {
        if (status != EventStatus.PUBLISHED) {
            throw new IllegalStateException("Only published events use this update path");
        }
        this.description = description;
    }

    public void requireDeletable() {
        if (status != EventStatus.DRAFT) {
            throw new IllegalStateException("Only draft events can be deleted");
        }
    }

    private static void requireTitleAndDate(String title, LocalDateTime date) {
        if (title == null || title.isBlank() || date == null) {
            throw new IllegalArgumentException("Title and date are required");
        }
        if (title.codePointCount(0, title.length())  > MAX_TITLE_LENGTH) {
            throw new IllegalArgumentException("Title must not exceed " + MAX_TITLE_LENGTH + " characters");
        }
    }

    /**
     * Events live on a public catalogue — a date already in the past cannot be
     * created, updated or published (customers must never be able to book it).
     */
    private static void requireFutureDate(LocalDateTime date) {
        if (date != null && date.isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("The event date must be in the future");
        }
    }



    public void publish() {
        if (status != EventStatus.DRAFT) {
            throw new IllegalStateException("Only draft events can be published");
        }
        requireFutureDate(this.date);
        status = EventStatus.PUBLISHED;
    }



    /** Admin-only artwork pointer; safe on any status since it never affects inventory. */
    public void setArtworkKey(String artworkKey) {
        this.artworkKey = artworkKey;
    }

    public UUID getId() { return id; }
    public UUID getCreatedBy() { return createdBy; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public LocalDateTime getDate() { return date; }
    public EventStatus getStatus() { return status; }
    public String getArtworkKey() { return artworkKey; }
}
