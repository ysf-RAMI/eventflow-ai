package com.eventflow.inventory.service;

import com.eventflow.inventory.client.CatalogClient;
import com.eventflow.inventory.domain.Seat;
import com.eventflow.inventory.domain.SeatHold;
import com.eventflow.inventory.domain.SeatStatus;
import com.eventflow.inventory.exception.HoldNotFoundException;
import com.eventflow.inventory.repository.SeatHoldRepository;
import com.eventflow.inventory.repository.SeatRepository;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class SeatHoldRefundTest {

    @Test
    void refundsConfirmedSeatsAndAllowsSafeRetry() {
        UUID bookingId = UUID.randomUUID();
        UUID eventId = UUID.randomUUID();
        Instant now = Instant.now();
        Seat seat = Seat.create(eventId, "A1", "A", 2500);
        seat.hold();
        seat.sell();
        UUID seatId = seat.getId();
        SeatHold hold = SeatHold.create(seatId, bookingId, now.plusSeconds(60), now);
        hold.confirm();

        SeatHoldRepository holdRepository = mock(SeatHoldRepository.class);
        SeatRepository seatRepository = mock(SeatRepository.class);
        SeatHoldService service = new SeatHoldService(
                seatRepository, holdRepository, null, mock(CatalogClient.class), mock(SeatHoldTransactionService.class));
        when(holdRepository.findByBookingIdOrderBySeatIdAsc(bookingId)).thenReturn(List.of(hold));
        when(seatRepository.findAllByIdInForUpdateOrderById(List.of(seatId))).thenReturn(List.of(seat));

        service.refundConfirmed(bookingId);

        assertEquals(SeatStatus.AVAILABLE, seat.getStatus());
        assertEquals(com.eventflow.inventory.domain.HoldStatus.REFUNDED, hold.getStatus());

        service.refundConfirmed(bookingId);

        verify(holdRepository, org.mockito.Mockito.times(2)).findByBookingIdOrderBySeatIdAsc(bookingId);
        verify(seatRepository).findAllByIdInForUpdateOrderById(List.of(seatId));
    }

    @Test
    void missingBookingHoldsAreReportedAsNotFound() {
        SeatHoldRepository holdRepository = mock(SeatHoldRepository.class);
        SeatRepository seatRepository = mock(SeatRepository.class);
        SeatHoldService service = new SeatHoldService(
                seatRepository, holdRepository, null, mock(CatalogClient.class), mock(SeatHoldTransactionService.class));
        UUID bookingId = UUID.randomUUID();
        when(holdRepository.findByBookingIdOrderBySeatIdAsc(bookingId)).thenReturn(List.of());

        assertThrows(HoldNotFoundException.class, () -> service.refundConfirmed(bookingId));

        verifyNoInteractions(seatRepository);
    }
}
