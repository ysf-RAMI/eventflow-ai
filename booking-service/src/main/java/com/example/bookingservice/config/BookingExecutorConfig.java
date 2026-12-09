package com.example.bookingservice.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Payment simulation runs off the request threads so the reserve→pay flow
 * returns immediately and the client polls for completion.
 */
@Configuration
class BookingExecutorConfig {

    @Bean(name = "bookingPaymentExecutor")
    ExecutorService bookingPaymentExecutor() {
        return Executors.newFixedThreadPool(4, runnable -> {
            Thread thread = new Thread(runnable, "booking-payment");
            thread.setDaemon(true);
            return thread;
        });
    }

    @Bean
    TransactionTemplate transactionTemplate(PlatformTransactionManager transactionManager) {
        return new TransactionTemplate(transactionManager);
    }
}
