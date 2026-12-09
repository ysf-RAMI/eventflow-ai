package com.eventflow.catalog.service;

import com.eventflow.catalog.dto.SeatSpec;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.UUID;

/**
 * Generates a seat map with deterministic tiered pricing: front rows cost more,
 * every price is a round figure between 100 and 250 (owner-confirmed range, no
 * random cents).
 */
@Component
public class SeatGenerator {

    static final int MIN_SEATS = 70;
    static final int MAX_SEATS = 100;
    static final int SEATS_PER_ROW = 10;
    static final String SECTION = "GENERAL";

    /** priceCents tiers, front rows first; two consecutive rows share a tier. */
    static final long[] TIER_PRICES_CENTS = {25_000, 20_000, 15_000, 10_000};

    public List<SeatSpec> generate(UUID eventId) {
        Random random = new Random(
                eventId.getMostSignificantBits() * 31 + eventId.getLeastSignificantBits());
        int count = MIN_SEATS + random.nextInt(MAX_SEATS - MIN_SEATS + 1);
        List<SeatSpec> seats = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            int rowIndex = i / SEATS_PER_ROW;
            char row = (char) ('A' + rowIndex);
            int number = i % SEATS_PER_ROW + 1;
            int tier = Math.min(rowIndex / 2, TIER_PRICES_CENTS.length - 1);
            seats.add(new SeatSpec(String.valueOf(row) + number, SECTION, TIER_PRICES_CENTS[tier]));
        }
        return seats;
    }
}
