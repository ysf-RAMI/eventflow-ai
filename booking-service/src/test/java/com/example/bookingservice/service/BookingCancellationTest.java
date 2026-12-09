package com.example.bookingservice.service;

import com.example.bookingservice.Exception.SeatUnavailableException;
import com.example.bookingservice.domain.Booking;
import com.example.bookingservice.domain.BookingStatus;
import com.example.bookingservice.dto.BookingItemRequest;
import com.example.bookingservice.dto.CreateBookingRequest;
import com.example.bookingservice.feign.InventoryServiceRestClient;
import com.example.bookingservice.feign.PaymentServiceRestClient;
import com.example.bookingservice.repository.BookingItemRepository;
import com.example.bookingservice.repository.BookingRepository;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class BookingCancellationTest {

    /** Payment completion is never triggered by these tests; a detached pool is enough. */
    private static final java.util.concurrent.ExecutorService EXECUTOR =
            java.util.concurrent.Executors.newSingleThreadExecutor();

    @Test
    void rejectsUnavailableSeatsAsAConflictBeforeCreatingBooking() {
        BookingRepository bookingRepository = mock(BookingRepository.class);
        InventoryServiceRestClient inventoryClient = mock(InventoryServiceRestClient.class);
        com.example.bookingservice.feign.CatalogServiceRestClient catalogClient =
                mock(com.example.bookingservice.feign.CatalogServiceRestClient.class);
        BookingService service = new BookingService(
                bookingRepository, inventoryClient, mock(PaymentServiceRestClient.class), mock(BookingItemRepository.class),
                catalogClient, EXECUTOR, null);
        UUID eventId = UUID.randomUUID();
        UUID seatId = UUID.randomUUID();
        when(catalogClient.getEvent(eventId)).thenReturn(new com.example.bookingservice.feign.CatalogServiceRestClient.CatalogEvent(
                eventId, "Show", java.time.LocalDateTime.now().plusDays(1), "PUBLISHED"));
        when(inventoryClient.getSeatStatuses(org.mockito.ArgumentMatchers.any()))
                .thenReturn(List.of(InventoryServiceRestClient.SeatStatus.SOLD));

        assertThrows(SeatUnavailableException.class, () -> service.reserveBooking(
                UUID.randomUUID(),
                new CreateBookingRequest(eventId, List.of(new BookingItemRequest(seatId, 2500L)))));
        verify(bookingRepository, never()).save(org.mockito.ArgumentMatchers.any(Booking.class));
    }

    @Test
    void refundsPaymentAndInventoryBeforeMarkingConfirmedBookingCancelled() {
        BookingRepository bookingRepository = mock(BookingRepository.class);
        InventoryServiceRestClient inventoryClient = mock(InventoryServiceRestClient.class);
        PaymentServiceRestClient paymentClient = mock(PaymentServiceRestClient.class);
        BookingService service = new BookingService(
                bookingRepository, inventoryClient, paymentClient, mock(BookingItemRepository.class),
                mock(com.example.bookingservice.feign.CatalogServiceRestClient.class), EXECUTOR, null);
        UUID bookingId = UUID.randomUUID();
        Booking booking = new Booking();
        booking.setId(bookingId);
        booking.setInventoryHoldId(UUID.randomUUID());
        booking.setStatus(BookingStatus.CONFIRMED);
        when(bookingRepository.findById(bookingId)).thenReturn(Optional.of(booking));
        when(paymentClient.refund(bookingId)).thenReturn(new PaymentServiceRestClient.PaymentResponse(
                UUID.randomUUID(), bookingId, 2500, PaymentServiceRestClient.PaymentStatus.REFUNDED, Instant.now()));

        service.deleteBooking(bookingId);

        assertEquals(BookingStatus.CANCELLED, booking.getStatus());
        verify(paymentClient).refund(bookingId);
        verify(inventoryClient).refundConfirmedHold(bookingId);
        verify(bookingRepository).save(booking);
    }

    @Test
    void leavesBookingConfirmedWhenInventoryRefundFailsSoCancellationCanBeRetried() {
        BookingRepository bookingRepository = mock(BookingRepository.class);
        InventoryServiceRestClient inventoryClient = mock(InventoryServiceRestClient.class);
        PaymentServiceRestClient paymentClient = mock(PaymentServiceRestClient.class);
        BookingService service = new BookingService(
                bookingRepository, inventoryClient, paymentClient, mock(BookingItemRepository.class),
                mock(com.example.bookingservice.feign.CatalogServiceRestClient.class), EXECUTOR, null);
        UUID bookingId = UUID.randomUUID();
        Booking booking = new Booking();
        booking.setId(bookingId);
        booking.setInventoryHoldId(UUID.randomUUID());
        booking.setStatus(BookingStatus.CONFIRMED);
        when(bookingRepository.findById(bookingId)).thenReturn(Optional.of(booking));
        when(paymentClient.refund(bookingId)).thenReturn(new PaymentServiceRestClient.PaymentResponse(
                UUID.randomUUID(), bookingId, 2500, PaymentServiceRestClient.PaymentStatus.REFUNDED, Instant.now()));
        doThrow(new IllegalStateException("Inventory unavailable"))
                .doNothing().when(inventoryClient).refundConfirmedHold(bookingId);

        assertThrows(IllegalStateException.class, () -> service.deleteBooking(bookingId));
        assertEquals(BookingStatus.CONFIRMED, booking.getStatus());
        verify(bookingRepository, never()).save(booking);

        service.deleteBooking(bookingId);

        assertEquals(BookingStatus.CANCELLED, booking.getStatus());
        verify(paymentClient, org.mockito.Mockito.times(2)).refund(bookingId);
        verify(inventoryClient, org.mockito.Mockito.times(2)).refundConfirmedHold(bookingId);
    }

    @Test
    void cannotCancelAnotherCustomersBooking() {
        BookingRepository bookingRepository = mock(BookingRepository.class);
        BookingService service = new BookingService(
                bookingRepository,
                mock(InventoryServiceRestClient.class),
                mock(PaymentServiceRestClient.class),
                mock(BookingItemRepository.class),
                mock(com.example.bookingservice.feign.CatalogServiceRestClient.class), EXECUTOR, null);
        UUID bookingId = UUID.randomUUID();
        Booking booking = new Booking();
        booking.setId(bookingId);
        booking.setCustomerId(UUID.randomUUID());
        booking.setStatus(BookingStatus.HELD);
        booking.setInventoryHoldId(UUID.randomUUID());
        when(bookingRepository.findById(bookingId)).thenReturn(Optional.of(booking));

        assertThrows(
                com.example.bookingservice.Exception.BookingNotFoundException.class,
                () -> service.deleteBooking(bookingId, UUID.randomUUID()));
        verify(bookingRepository, never()).save(booking);
    }

    @Test
    void cannotReadAnotherCustomersBooking() {
        BookingRepository bookingRepository = mock(BookingRepository.class);
        BookingService service = new BookingService(
                bookingRepository,
                mock(InventoryServiceRestClient.class),
                mock(PaymentServiceRestClient.class),
                mock(BookingItemRepository.class),
                mock(com.example.bookingservice.feign.CatalogServiceRestClient.class), EXECUTOR, null);
        UUID bookingId = UUID.randomUUID();
        Booking booking = new Booking();
        booking.setId(bookingId);
        booking.setCustomerId(UUID.randomUUID());
        when(bookingRepository.findById(bookingId)).thenReturn(Optional.of(booking));

        assertThrows(
                com.example.bookingservice.Exception.BookingNotFoundException.class,
                () -> service.getBookingById(bookingId, UUID.randomUUID()));
    }
}
