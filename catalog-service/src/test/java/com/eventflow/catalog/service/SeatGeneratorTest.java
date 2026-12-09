package com.eventflow.catalog.service;

import com.eventflow.catalog.dto.SeatSpec;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Seat pricing is deterministic and presentable: every price is a round tens
 * figure between 100 and 250, and front rows cost more than back rows.
 */
class SeatGeneratorTest {

    @Test
    void everyPriceIsARoundTierBetweenOneHundredAndTwoHundredFifty() {
        List<SeatSpec> seats = new SeatGenerator().generate(UUID.randomUUID());
        assertTrue(seats.size() >= SeatGenerator.MIN_SEATS);
        for (SeatSpec seat : seats) {
            assertTrue(seat.priceCents() >= 10_000 && seat.priceCents() <= 25_000,
                    "price out of range: " + seat.priceCents());
            assertEquals(0, seat.priceCents() % 5_000, "price not a round tier: " + seat.priceCents());
        }
    }

    @Test
    void frontRowsCostAtLeastAsMuchAsBackRows() {
        List<SeatSpec> seats = new SeatGenerator().generate(UUID.randomUUID());
        for (int i = SeatGenerator.SEATS_PER_ROW; i < seats.size(); i++) {
            long previous = seats.get(i - SeatGenerator.SEATS_PER_ROW).priceCents();
            long current = seats.get(i).priceCents();
            assertTrue(current <= previous, "price increased towards the back at seat " + i);
        }
    }

    @Test
    void firstRowUsesTheTopTier() {
        List<SeatSpec> seats = new SeatGenerator().generate(UUID.randomUUID());
        assertEquals(25_000L, seats.get(0).priceCents());
        assertEquals("A1", seats.get(0).label());
    }

    @Test
    void seatsInTheSameRowShareOnePrice() {
        List<SeatSpec> seats = new SeatGenerator().generate(UUID.randomUUID());
        for (int i = 0; i < SeatGenerator.SEATS_PER_ROW; i++) {
            assertEquals(seats.get(0).priceCents(), seats.get(i).priceCents());
        }
    }
}
