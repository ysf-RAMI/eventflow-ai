package com.example.bookingservice.mcp;

import com.example.bookingservice.Exception.BookingNotFoundException;
import com.example.bookingservice.domain.Booking;
import com.example.bookingservice.service.BookingService;
import org.springframework.ai.mcp.annotation.McpMeta;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

@Component
public class BookingMcpTools {

    private final BookingService bookingService;

    public BookingMcpTools(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @McpTool(
            name = "getMyBookings",
            description = "Get all bookings of the current customer. The customer is identified by the system. totalCents is a unitless amount in cents — no currency exists in this system; do not name one; show prices to the user divided by 100 with two decimals.",
            annotations = @McpTool.McpAnnotations(
                    readOnlyHint = true,
                    destructiveHint = false,
                    idempotentHint = true,
                    openWorldHint = false))
    public List<BookingView> getMyBookings(McpMeta meta) {
        return bookingsOf(CallerIdentity.customerIdFrom(meta.get(CallerIdentity.CUSTOMER_ID_KEY)));
    }

    List<BookingView> bookingsOf(UUID customerId) {
        return bookingService.getBookingsByCustomerId(customerId).stream()
                .map(BookingView::from)
                .toList();
    }

    @McpTool(
            name = "getBookingStatus",
            description = "Get the status and details of one of the current customer's bookings. totalCents is a unitless amount in cents — no currency exists in this system; do not name one; show prices to the user divided by 100 with two decimals.",
            annotations = @McpTool.McpAnnotations(
                    readOnlyHint = true,
                    destructiveHint = false,
                    idempotentHint = true,
                    openWorldHint = false)
    )
    public BookingView getBookingStatus(
            @McpToolParam(description = "Booking UUID", required = true) UUID bookingId,
            McpMeta meta
    ) {
        return bookingFor(bookingId, CallerIdentity.customerIdFrom(meta.get(CallerIdentity.CUSTOMER_ID_KEY)));
    }

    BookingView bookingFor(UUID bookingId, UUID customerId) {
        Booking booking;
        try {
            booking = bookingService.getBookingById(bookingId);
        } catch (BookingNotFoundException exception) {
            throw notFound();
        }
        if (!customerId.equals(booking.getCustomerId())) {
            throw notFound();
        }
        return BookingView.from(booking);
    }

    private static IllegalArgumentException notFound() {
        return new IllegalArgumentException("Booking not found");
    }

}
