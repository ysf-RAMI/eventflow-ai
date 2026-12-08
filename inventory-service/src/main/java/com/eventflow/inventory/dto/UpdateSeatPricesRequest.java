package com.eventflow.inventory.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Admin price update for the AVAILABLE seats of one event. Seats are matched
 * by label; prices are in cents. HELD and SOLD seats are never changed.
 */
public record UpdateSeatPricesRequest(
        @NotNull @Size(min = 1, max = 500) List<SeatPriceUpdate> prices
) {
    public record SeatPriceUpdate(
            @NotBlank @Size(max = 10) String label,
            @NotNull @PositiveOrZero Long priceCents
    ) {
    }
}
