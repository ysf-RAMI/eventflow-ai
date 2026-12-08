package com.eventflow.catalog.dto;

import com.eventflow.catalog.domain.Event;
import com.eventflow.catalog.domain.EventStatus;

import java.time.LocalDateTime;
import java.util.UUID;

public record EventResponse(
        UUID id,
        UUID createdBy,
        String title,
        String description,
        LocalDateTime date,
        EventStatus status,
        String artworkUrl
) {

    /** Relative API path — clients resolve it against the gateway base URL. */
    public static EventResponse from(Event event) {
        String artworkUrl = event.getArtworkKey() == null
                ? null
                : "/api/events/" + event.getId() + "/artwork?v=" + versionOf(event.getArtworkKey());
        return new EventResponse(
                event.getId(),
                event.getCreatedBy(),
                event.getTitle(),
                event.getDescription(),
                event.getDate(),
                event.getStatus(),
                artworkUrl
        );
    }

    /** Content-version token embedded in artwork URLs for cache busting. */
    private static String versionOf(String key) {
        String name = key.substring(key.lastIndexOf('/') + 1);
        int dot = name.lastIndexOf('.');
        return dot < 0 ? name : name.substring(0, dot);
    }
}
