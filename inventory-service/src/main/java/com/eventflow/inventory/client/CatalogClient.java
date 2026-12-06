package com.eventflow.inventory.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.UUID;

@FeignClient(name = "catalog-service", url = "${catalog.base-url}")
public interface CatalogClient {

    @GetMapping("/api/events/{eventId}")
    CatalogEventResponse getEvent(@PathVariable("eventId") UUID eventId);
}