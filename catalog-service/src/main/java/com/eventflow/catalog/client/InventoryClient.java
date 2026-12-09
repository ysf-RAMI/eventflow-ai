package com.eventflow.catalog.client;

import com.eventflow.catalog.dto.ProvisionSeatsRequest;
import com.eventflow.catalog.dto.UpdateSeatPricesRequest;
import com.eventflow.catalog.dto.UpdateSeatPricesResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;

import java.util.UUID;

@FeignClient(name = "inventory-service")
public interface InventoryClient {

    @PostMapping("/internal/events/{eventId}/seats")
    void provisionSeats(@PathVariable("eventId") UUID eventId,
                        @RequestBody ProvisionSeatsRequest request);

    @PutMapping("/internal/events/{eventId}/seats/prices")
    UpdateSeatPricesResponse updateSeatPrices(@PathVariable("eventId") UUID eventId,
                                              @RequestBody UpdateSeatPricesRequest request);

    @DeleteMapping("/internal/events/{eventId}/seats")
    void deleteEventSeats(@PathVariable("eventId") UUID eventId);
}