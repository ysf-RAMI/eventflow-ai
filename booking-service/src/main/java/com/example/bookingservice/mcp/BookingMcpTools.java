package com.example.bookingservice.mcp;

import com.example.bookingservice.Exception.BookingNotFoundException;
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
            description = "Get all bookings of the current customer. The customer is identified by the system")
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
            description = "Get the status and details of a booking"
    )
    public BookingView getBookingStatus(
            @McpToolParam(description = "Booking UUID", required = true) UUID bookingId
    ) {
        try {
            return BookingView.from(bookingService.getBookingById(bookingId));
        } catch (BookingNotFoundException exception) {
            throw new IllegalArgumentException(exception.getMessage());
        }
    }

}
