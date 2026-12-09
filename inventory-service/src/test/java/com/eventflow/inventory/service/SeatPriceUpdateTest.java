package com.eventflow.inventory.service;

import com.eventflow.inventory.domain.Seat;
import com.eventflow.inventory.dto.UpdateSeatPricesRequest;
import com.eventflow.inventory.dto.UpdateSeatPricesResponse;
import com.eventflow.inventory.repository.SeatHoldRepository;
import com.eventflow.inventory.repository.SeatRepository;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SeatPriceUpdateTest {

    @Test
    void repricesOnlyAvailableSeatsAndReportsTheRest() {
        UUID eventId = UUID.randomUUID();
        Seat available = Seat.create(eventId, "A1", "GENERAL", 10000);
        Seat held = Seat.create(eventId, "A2", "GENERAL", 10000);
        held.hold();
        Seat sold = Seat.create(eventId, "A3", "GENERAL", 10000);
        sold.hold();
        sold.sell();

        SeatRepository seatRepository = mock(SeatRepository.class);
        when(seatRepository.findByEventId(eventId)).thenReturn(List.of(available, held, sold));
        SeatService service = new SeatService(seatRepository, mock(SeatHoldRepository.class), mock(org.springframework.transaction.support.TransactionTemplate.class));

        UpdateSeatPricesResponse response = service.updatePrices(eventId, new UpdateSeatPricesRequest(List.of(
                new UpdateSeatPricesRequest.SeatPriceUpdate("A1", 15000L),
                new UpdateSeatPricesRequest.SeatPriceUpdate("A2", 20000L),
                new UpdateSeatPricesRequest.SeatPriceUpdate("A3", 30000L),
                new UpdateSeatPricesRequest.SeatPriceUpdate("Z9", 1000L))));

        assertEquals(1, response.updated());
        assertEquals(15000L, available.getPriceCents());
        // HELD and SOLD keep the price their hold or booking was created with.
        assertEquals(10000L, held.getPriceCents());
        assertEquals(10000L, sold.getPriceCents());
        assertEquals(2, response.skipped());
        assertEquals(List.of("Z9"), response.unknownLabels());
        verify(seatRepository).save(available);
        verify(seatRepository, never()).save(held);
        verify(seatRepository, never()).save(sold);
    }

    @Test
    void rejectsNegativePricesAndUnknownSeatsAreReportedNotFailed() {
        UUID eventId = UUID.randomUUID();
        Seat seat = Seat.create(eventId, "A1", "GENERAL", 10000);
        SeatRepository seatRepository = mock(SeatRepository.class);
        when(seatRepository.findByEventId(eventId)).thenReturn(List.of(seat));
        SeatService service = new SeatService(seatRepository, mock(SeatHoldRepository.class), mock(org.springframework.transaction.support.TransactionTemplate.class));

        assertThrows(IllegalArgumentException.class, () -> seat.reprice(-1L));

        UpdateSeatPricesResponse response = service.updatePrices(eventId, new UpdateSeatPricesRequest(List.of(
                new UpdateSeatPricesRequest.SeatPriceUpdate("NOPE", 1000L))));
        assertEquals(0, response.updated());
        assertEquals(List.of("NOPE"), response.unknownLabels());
        verify(seatRepository, never()).save(any());
    }
}
