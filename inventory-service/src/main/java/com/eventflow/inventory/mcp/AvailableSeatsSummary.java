package com.eventflow.inventory.mcp;

import com.eventflow.inventory.dto.SeatResponse;

import java.util.List;

/**
 * Compact view of an event's available seats for the AI agent. Venues can hold
 * hundreds of seats; returning every row pushed each assistant tool hop past
 * the LLM provider's per-minute token ceiling, so the tool reports aggregate
 * numbers plus a bounded sample instead.
 */
public record AvailableSeatsSummary(
        int totalAvailable,
        Long priceCentsMin,
        Long priceCentsMax,
        List<String> sections,
        boolean truncated,
        List<SeatLine> sample) {

    private static final int SAMPLE_SIZE = 20;

    /** One example seat: label, section and unitless price in cents. */
    public record SeatLine(String seatId, String label, String section, long priceCents) {
    }

    public static AvailableSeatsSummary of(List<SeatResponse> seats) {
        if (seats == null || seats.isEmpty()) {
            return new AvailableSeatsSummary(0, null, null, List.of(), false, List.of());
        }
        List<SeatLine> lines = seats.stream()
                .map(seat -> new SeatLine(
                        seat.id() != null ? seat.id().toString() : null,
                        seat.label(),
                        seat.section(),
                        seat.priceCents()))
                .toList();
        List<String> sections = lines.stream()
                .map(SeatLine::section)
                .filter(s -> s != null && !s.isBlank())
                .distinct()
                .sorted()
                .toList();
        Long min = lines.stream().mapToLong(SeatLine::priceCents).min().orElse(-1);
        Long max = lines.stream().mapToLong(SeatLine::priceCents).max().orElse(-1);
        if (min < 0) {
            min = null;
            max = null;
        }
        boolean truncated = lines.size() > SAMPLE_SIZE;
        return new AvailableSeatsSummary(
                lines.size(), min, max, sections, truncated,
                lines.subList(0, Math.min(SAMPLE_SIZE, lines.size())));
    }
}
