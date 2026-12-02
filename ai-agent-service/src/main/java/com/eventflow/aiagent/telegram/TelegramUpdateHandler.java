package com.eventflow.aiagent.telegram;

import com.eventflow.aiagent.exception.AgentUnavailableException;
import com.eventflow.aiagent.ratelimit.RateLimiter;
import com.eventflow.aiagent.service.AgentChatService;
import com.eventflow.aiagent.telegram.TelegramTypes.Message;
import com.eventflow.aiagent.telegram.TelegramTypes.Update;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(prefix = "telegram", name = "enabled", havingValue = "true")
public class TelegramUpdateHandler {

    static final int MAX_QUESTION_LENGTH = 2000;
    static final int TELEGRAM_MAX_LENGTH = 4096;

    static final String WELCOME = "Hello! I am the EventFlow assistant. Ask me about upcoming events, "
            + "or about seat holds, payment, cancellations and refunds.";
    static final String TOO_LONG = "Your message is too long. Please keep it under 2000 characters.";
    static final String UNAVAILABLE = "The assistant is unavailable right now, try again later.";
    static final String RATE_LIMITED_PREFIX = "You are sending messages too fast.";

    private final TelegramClient telegramClient;
    private final AgentChatService chatService;
    private final RateLimiter rateLimiter;

    public TelegramUpdateHandler(TelegramClient telegramClient, AgentChatService chatService,
                                 RateLimiter rateLimiter) {
        this.telegramClient = telegramClient;
        this.chatService = chatService;
        this.rateLimiter = rateLimiter;
    }

    public void handle(Update update) {
        Message message = update.message();
        if (message == null || message.chat() == null || message.text() == null || message.text().isBlank()) {
            return;
        }
        if (!"private".equals(message.chat().type())) {
            return;
        }
        telegramClient.sendMessage(message.chat().id(), answer(message.chat().id(), message.text().trim()));
    }

    String answer(long chatId, String text) {
        if (text.equals("/start") || text.startsWith("/start ")) {
            return WELCOME;
        }
        if (text.length() > MAX_QUESTION_LENGTH) {
            return TOO_LONG;
        }
        RateLimiter.Decision decision = rateLimiter.tryAcquire("telegram:" + chatId);
        if (!decision.allowed()) {
            return RATE_LIMITED_PREFIX + " Please wait " + decision.retryAfterSeconds()
                    + " seconds and try again.";
        }
        try {
            String reply = chatService.chat(text).reply();
            if (reply == null || reply.isBlank()) {
                return UNAVAILABLE;
            }
            return reply.length() > TELEGRAM_MAX_LENGTH
                    ? reply.substring(0, TELEGRAM_MAX_LENGTH - 1) + "…"
                    : reply;
        } catch (AgentUnavailableException ex) {
            return UNAVAILABLE;
        }
    }
}
