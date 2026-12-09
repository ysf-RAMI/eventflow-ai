package com.example.bookingservice.feign;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Catalog read access for booking rules. The public event endpoint is
 * permit-all, so the forwarded customer token is all the call needs.
 */
@FeignClient(name = "catalog-service")
public interface CatalogServiceRestClient {

    @GetMapping("/api/events/{id}")
    CatalogEvent getEvent(@PathVariable("id") UUID id);

    /** Only the fields booking rules need; unknown JSON fields are ignored. */
    record CatalogEvent(UUID id, String title, LocalDateTime date, String status) {
    }
}
