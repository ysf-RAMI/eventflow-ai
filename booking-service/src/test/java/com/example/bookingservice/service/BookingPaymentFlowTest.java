package com.example.bookingservice.service;

import com.example.bookingservice.Exception.SeatUnavailableException;
import com.example.bookingservice.domain.Booking;
import com.example.bookingservice.domain.BookingStatus;
import com.example.bookingservice.feign.CatalogServiceRestClient;
import com.example.bookingservice.feign.InventoryServiceRestClient;
import com.example.bookingservice.feign.PaymentServiceRestClient;
import com.example.bookingservice.repository.BookingItemRepository;
import com.example.bookingservice.repository.BookingRepository;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Step 2 of checkout: only a HELD booking with a live hold and an upcoming
 * event may enter PROCESSING, exactly once; the simulated payment then either
 * confirms the hold (seats SOLD) or releases it.
 */
class BookingPaymentFlowTest {

    private final BookingRepository bookingRepository = mock(BookingRepository.class);
    private final InventoryServiceRestClient inventoryClient = mock(InventoryServiceRestClient.class);
    private final PaymentServiceRestClient paymentClient = mock(PaymentServiceRestClient.class);
    private final BookingItemRepository itemRepository = mock(BookingItemRepository.class);
    private final CatalogServiceRestClient catalogClient = mock(CatalogServiceRestClient.class);

    /** Runs the payment completion inline so tests are deterministic. */
    private final ExecutorService directExecutor = new java.util.concurrent.AbstractExecutorService() {
        @Override public void execute(Runnable command) { command.run(); }
        @Override public void shutdown() { }
        @Override public java.util.List<Runnable> shutdownNow() { return java.util.List.of(); }
        @Override public boolean isShutdown() { return true; }
        @Override public boolean isTerminated() { return true; }
        @Override public boolean awaitTermination(long timeout, java.util.concurrent.TimeUnit unit) { return true; }
    };

    /** Stub-backed template: runs the callback, no real transaction. */
    private final org.springframework.transaction.support.TransactionTemplate transactionTemplate =
            new org.springframework.transaction.support.TransactionTemplate(stubTransactionManager());

    private final BookingService service = new BookingService(
            bookingRepository, inventoryClient, paymentClient, itemRepository, catalogClient,
            directExecutor, transactionTemplate);

    private static org.springframework.transaction.PlatformTransactionManager stubTransactionManager() {
        return new org.springframework.transaction.PlatformTransactionManager() {
            @Override
            public org.springframework.transaction.TransactionStatus getTransaction(
                    org.springframework.transaction.TransactionDefinition definition) {
                return new org.springframework.transaction.support.SimpleTransactionStatus();
            }
            @Override
            public void commit(org.springframework.transaction.TransactionStatus status) { }
            @Override
            public void rollback(org.springframework.transaction.TransactionStatus status) { }
        };
    }

    private Booking heldBooking(UUID customerId) {
        Booking booking = new Booking();
        booking.setId(UUID.randomUUID());
        booking.setCustomerId(customerId);
        booking.setEventId(UUID.randomUUID());
        booking.setInventoryHoldId(UUID.randomUUID());
        booking.setStatus(BookingStatus.HELD);
        booking.setTotalCents(30000L);
        booking.setHoldExpiresAt(Instant.now().plusSeconds(800));
        return booking;
    }

    private void stubHappyPath(Booking booking) {
        when(bookingRepository.findById(booking.getId())).thenReturn(Optional.of(booking));
        when(bookingRepository.markProcessing(booking.getId())).thenReturn(1);
        when(catalogClient.getEvent(booking.getEventId())).thenReturn(new CatalogServiceRestClient.CatalogEvent(
                booking.getEventId(), "Show", LocalDateTime.now().plusDays(2), "PUBLISHED"));
        when(paymentClient.simulate(any())).thenReturn(new PaymentServiceRestClient.PaymentResponse(
                UUID.randomUUID(), booking.getId(), booking.getTotalCents(),
                PaymentServiceRestClient.PaymentStatus.SUCCEEDED, Instant.now()));
    }

    @Test
    void startPaymentConfirmsTheHoldAndMarksTheBookingConfirmed() {
        Booking booking = heldBooking(UUID.randomUUID());
        stubHappyPath(booking);

        // With the inline executor the payment completes before startPayment returns.
        Booking result = service.startPayment(booking.getId(), booking.getCustomerId());

        assertEquals(BookingStatus.CONFIRMED, result.getStatus());
        verify(paymentClient).simulate(any());
        verify(inventoryClient).confirmHold(booking.getId());
        verify(bookingRepository).save(argThat(b -> b.getStatus() == BookingStatus.CONFIRMED));
    }

    @Test
    void startPaymentIsRejectedWhenTheTransitionWasAlreadyTaken() {
        Booking booking = heldBooking(UUID.randomUUID());
        when(bookingRepository.findById(booking.getId())).thenReturn(Optional.of(booking));
        when(catalogClient.getEvent(booking.getEventId())).thenReturn(new CatalogServiceRestClient.CatalogEvent(
                booking.getEventId(), "Show", LocalDateTime.now().plusDays(2), "PUBLISHED"));
        when(bookingRepository.markProcessing(booking.getId())).thenReturn(0);

        assertThrows(IllegalStateException.class,
                () -> service.startPayment(booking.getId(), booking.getCustomerId()));
        verify(paymentClient, never()).simulate(any());
    }

    @Test
    void startPaymentIsRejectedWhileAPaymentIsAlreadyRunning() {
        Booking booking = heldBooking(UUID.randomUUID());
        booking.setStatus(BookingStatus.PROCESSING);
        when(bookingRepository.findById(booking.getId())).thenReturn(Optional.of(booking));

        assertThrows(IllegalStateException.class,
                () -> service.startPayment(booking.getId(), booking.getCustomerId()));
        verify(paymentClient, never()).simulate(any());
    }

    @Test
    void startPaymentIsRejectedForAnAlreadyConfirmedBooking() {
        Booking booking = heldBooking(UUID.randomUUID());
        booking.setStatus(BookingStatus.CONFIRMED);
        when(bookingRepository.findById(booking.getId())).thenReturn(Optional.of(booking));

        assertThrows(IllegalStateException.class,
                () -> service.startPayment(booking.getId(), booking.getCustomerId()));
        verify(paymentClient, never()).simulate(any());
    }

    @Test
    void anExpiredHoldIsRejectedAndTheBookingExpires() {
        Booking booking = heldBooking(UUID.randomUUID());
        booking.setHoldExpiresAt(Instant.now().minusSeconds(30));
        when(bookingRepository.findById(booking.getId())).thenReturn(Optional.of(booking));

        SeatUnavailableException exception = assertThrows(SeatUnavailableException.class,
                () -> service.startPayment(booking.getId(), booking.getCustomerId()));
        assertTrue(exception.getMessage().contains("expired"));
        verify(inventoryClient).releaseHold(booking.getId());
        assertEquals(BookingStatus.EXPIRED, booking.getStatus());
    }

    @Test
    void paymentForAnEventThatHasEndedIsRejectedAndTheHoldReleased() {
        Booking booking = heldBooking(UUID.randomUUID());
        when(bookingRepository.findById(booking.getId())).thenReturn(Optional.of(booking));
        when(catalogClient.getEvent(booking.getEventId())).thenReturn(new CatalogServiceRestClient.CatalogEvent(
                booking.getEventId(), "Old show", LocalDateTime.now().minusDays(1), "PUBLISHED"));

        IllegalArgumentException exception = assertThrows(IllegalArgumentException.class,
                () -> service.startPayment(booking.getId(), booking.getCustomerId()));
        assertTrue(exception.getMessage().contains("has ended"));
        verify(inventoryClient).releaseHold(booking.getId());
        assertEquals(BookingStatus.EXPIRED, booking.getStatus());
        verify(paymentClient, never()).simulate(any());
    }

    @Test
    void aFailedPaymentReleasesTheHoldAndMarksTheBookingFailed() {
        Booking booking = heldBooking(UUID.randomUUID());
        when(bookingRepository.findById(booking.getId())).thenReturn(Optional.of(booking));
        when(bookingRepository.markProcessing(booking.getId())).thenReturn(1);
        when(catalogClient.getEvent(booking.getEventId())).thenReturn(new CatalogServiceRestClient.CatalogEvent(
                booking.getEventId(), "Show", LocalDateTime.now().plusDays(2), "PUBLISHED"));
        when(paymentClient.simulate(any())).thenReturn(new PaymentServiceRestClient.PaymentResponse(
                UUID.randomUUID(), booking.getId(), booking.getTotalCents(),
                PaymentServiceRestClient.PaymentStatus.FAILED, Instant.now()));

        service.startPayment(booking.getId(), booking.getCustomerId());

        verify(inventoryClient).releaseHold(booking.getId());
        verify(bookingRepository).save(argThat(b -> b.getStatus() == BookingStatus.FAILED));
    }

    @Test
    void anExpiredHoldDuringPaymentMarksTheBookingExpiredWithoutConfirming() {
        Booking booking = heldBooking(UUID.randomUUID());
        when(bookingRepository.findById(booking.getId())).thenReturn(Optional.of(booking));
        when(bookingRepository.markProcessing(booking.getId())).thenReturn(1);
        when(catalogClient.getEvent(booking.getEventId())).thenReturn(new CatalogServiceRestClient.CatalogEvent(
                booking.getEventId(), "Show", LocalDateTime.now().plusDays(2), "PUBLISHED"));
        when(paymentClient.simulate(any())).thenReturn(new PaymentServiceRestClient.PaymentResponse(
                UUID.randomUUID(), booking.getId(), booking.getTotalCents(),
                PaymentServiceRestClient.PaymentStatus.SUCCEEDED, Instant.now()));
        doThrow(new feign.FeignException.NotFound(
                "hold gone", feign.Request.create(feign.Request.HttpMethod.POST, "/x",
                java.util.Collections.emptyMap(), (byte[]) null, null), null, java.util.Collections.emptyMap()))
                .when(inventoryClient).confirmHold(booking.getId());

        service.startPayment(booking.getId(), booking.getCustomerId());

        verify(bookingRepository).save(argThat(b -> b.getStatus() == BookingStatus.EXPIRED));
    }

    private static Booking argThat(java.util.function.Predicate<Booking> predicate) {
        return org.mockito.ArgumentMatchers.argThat(predicate::test);
    }
}
