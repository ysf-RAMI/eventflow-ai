package com.eventflow.aiagent.telegram;

import com.eventflow.aiagent.telegram.TelegramTypes.Update;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.SmartLifecycle;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(prefix = "telegram", name = "enabled", havingValue = "true")
public class TelegramPoller implements SmartLifecycle {

    private static final Logger log = LoggerFactory.getLogger(TelegramPoller.class);

    private static final long MIN_BACKOFF_MS = 2_000;
    private static final long MAX_BACKOFF_MS = 60_000;

    private final TelegramClient client;
    private final TelegramUpdateHandler handler;
    private final int pollTimeoutSeconds;

    private volatile boolean running;
    private Thread thread;

    public TelegramPoller(TelegramClient client, TelegramUpdateHandler handler, TelegramProperties properties) {
        this.client = client;
        this.handler = handler;
        this.pollTimeoutSeconds = properties.pollTimeoutSeconds();
    }

    @Override
    public void start() {
        running = true;
        thread = new Thread(this::loop, "telegram-poller");
        thread.setDaemon(true);
        thread.start();
        log.info("Telegram polling started");
    }

    @Override
    public void stop() {
        running = false;
        if (thread != null) {
            thread.interrupt();
        }
        log.info("Telegram polling stopped");
    }

    @Override
    public boolean isRunning() {
        return running;
    }

    private void loop() {
        long offset = 0;
        long backoff = MIN_BACKOFF_MS;
        while (running) {
            try {
                offset = pollOnce(offset);
                backoff = MIN_BACKOFF_MS;
            } catch (RuntimeException ex) {
                if (!running) {
                    break;
                }
                log.warn("Telegram polling failed, retrying in {} ms: {}", backoff, ex.getMessage());
                if (!pause(backoff)) {
                    break;
                }
                backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
            }
        }
    }

    /** Fetches and handles one batch of updates. Returns the offset for the next call. */
    long pollOnce(long offset) {
        long next = offset;
        for (Update update : client.getUpdates(offset, pollTimeoutSeconds)) {
            next = Math.max(next, update.updateId() + 1);
            try {
                handler.handle(update);
            } catch (RuntimeException ex) {
                log.warn("Could not handle Telegram update {}: {}", update.updateId(), ex.getMessage());
            }
        }
        return next;
    }

    private boolean pause(long millis) {
        try {
            Thread.sleep(millis);
            return true;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return false;
        }
    }
}
