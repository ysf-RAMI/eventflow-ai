package com.eventflow.inventory.client;

import java.util.UUID;

public record CatalogEventResponse(
        UUID id,
        String status
) {
}
