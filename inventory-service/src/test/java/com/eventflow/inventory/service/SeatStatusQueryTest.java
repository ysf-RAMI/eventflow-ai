package com.eventflow.inventory.service;

import com.eventflow.inventory.client.CatalogClient;
import com.eventflow.inventory.domain.Seat;
import com.eventflow.inventory.domain.SeatStatus;
import com.eventflow.inventory.dto.StatusRequest;
import com.eventflow.inventory.exception.SeatNotFoundException;
import com.eventflow.inventory.repository.SeatHoldRepository;
import com.eventflow.inventory.repository.SeatRepository;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SeatStatusQueryTest {

    @Test
    void requiresTheRequestedEventAndPreservesSeatRequestOrder() {
        UUID eventId = UUID.randomUUID();
        Seat first = Seat.create(eventId, "A1", "A", 2500);
        Seat second = Seat.create(eventId, "A2", "A", 2500);
        second.hold();
        SeatRepository seatRepository = mock(SeatRepository.class);
        SeatHoldService service = new SeatHoldService(
                seatRepository, mock(SeatHoldRepository.class), null,
                mock(CatalogClient.class), mock(SeatHoldTransactionService.class));
        when(seatRepository.findAllById(Set.of(first.getId(), second.getId())))
                .thenReturn(List.of(second, first));

        List<SeatStatus> result = service.statuses(new StatusRequest(eventId, List.of(first.getId(), second.getId())));

        assertEquals(List.of(SeatStatus.AVAILABLE, SeatStatus.HELD), result);
    }

    @Test
    void rejectsSeatsThatDoNotBelongToTheRequestedEvent() {
        Seat seat = Seat.create(UUID.randomUUID(), "A1", "A", 2500);
        SeatRepository seatRepository = mock(SeatRepository.class);
        SeatHoldService service = new SeatHoldService(
                seatRepository, mock(SeatHoldRepository.class), null,
                mock(CatalogClient.class), mock(SeatHoldTransactionService.class));
        when(seatRepository.findAllById(Set.of(seat.getId()))).thenReturn(List.of(seat));

        assertThrows(SeatNotFoundException.class, () -> service.statuses(
                new StatusRequest(UUID.randomUUID(), List.of(seat.getId()))));
    }
}
