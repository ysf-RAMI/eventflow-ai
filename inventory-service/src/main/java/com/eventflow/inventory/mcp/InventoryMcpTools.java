package com.eventflow.inventory.mcp;

import com.eventflow.inventory.domain.SeatStatus;
import com.eventflow.inventory.dto.SeatResponse;
import com.eventflow.inventory.dto.StatusRequest;
import com.eventflow.inventory.exception.SeatNotFoundException;
import com.eventflow.inventory.service.SeatHoldService;
import com.eventflow.inventory.service.SeatService;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

@Component
public class InventoryMcpTools {

    private final SeatService seatService;
    private final SeatHoldService seatHoldService;

    public InventoryMcpTools(SeatService seatService, SeatHoldService seatHoldService) {
        this.seatService = seatService;
        this.seatHoldService = seatHoldService;
    }

    @McpTool(
            name = "getAvailableSeats",
            description = "Get a summary of the currently available seats for an event: total count, unitless price range in cents (no currency exists in this system; do not name one; show prices to the user divided by 100 with two decimals), and up to 8 example seats with id, label, section and price in cents. Use getSeatDetails for any further seat.",
            annotations = @McpTool.McpAnnotations(
                    readOnlyHint = true,
                    destructiveHint = false,
                    idempotentHint = true,
                    openWorldHint = false))
    public AvailableSeatsSummary getAvailableSeats(
            @McpToolParam(description = "Event UUID", required = true) UUID eventId) {
        List<SeatResponse> seats = seatService.getAvailableSeats(eventId);
        return AvailableSeatsSummary.of(seats);
    }

    @McpTool(
            name = "checkSeatAvailability",
            description = "Check the current availability status (AVAILABLE, HELD, or SOLD) for a list of seat IDs in an event.",
            annotations = @McpTool.McpAnnotations(
                    readOnlyHint = true,
                    destructiveHint = false,
                    idempotentHint = true,
                    openWorldHint = false))
    public List<SeatStatus> checkSeatAvailability(
            @McpToolParam(description = "Event UUID", required = true) UUID eventId,
            @McpToolParam(description = "List of seat UUIDs to check", required = true) List<UUID> seatIds) {
        try {
            return seatHoldService.statuses(new StatusRequest(eventId, seatIds));
        } catch (SeatNotFoundException exception) {
            throw new IllegalArgumentException(exception.getMessage());
        }
    }

    @McpTool(
            name = "getSeatDetails",
            description = "Get details (eventId, label, section, priceCents, status) for a single seat by its UUID.",
            annotations = @McpTool.McpAnnotations(
                    readOnlyHint = true,
                    destructiveHint = false,
                    idempotentHint = true,
                    openWorldHint = false))
    public SeatResponse getSeatDetails(
            @McpToolParam(description = "Seat UUID", required = true) UUID seatId) {
        try {
            return seatService.getSeatDetails(seatId);
        } catch (SeatNotFoundException exception) {
            throw new IllegalArgumentException(exception.getMessage());
        }
    }
}