package com.eventflow.inventory.dto;

import java.util.List;
import java.util.UUID;

/** Result of an admin price update: how many seats changed, and which labels could not. */
public record UpdateSeatPricesResponse(
        UUID eventId,
        int updated,
        int skipped,
        List<String> unknownLabels
) {
}
