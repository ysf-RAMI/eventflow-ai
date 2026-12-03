package com.eventflow.aiagent.telegram;

import com.eventflow.aiagent.dto.ChatResponse;
import com.eventflow.aiagent.exception.AgentUnavailableException;
import com.eventflow.aiagent.ratelimit.RateLimiter;
import com.eventflow.aiagent.service.AgentChatService;
import com.eventflow.aiagent.telegram.TelegramTypes.Chat;
import com.eventflow.aiagent.telegram.TelegramTypes.Message;
import com.eventflow.aiagent.telegram.TelegramTypes.Update;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Clock;
import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class TelegramUpdateHandlerTest {

    private TelegramClient telegramClient;
    private AgentChatService chatService;
    private TelegramUpdateHandler handler;

    @BeforeEach
    void setUp() {
        telegramClient = mock(TelegramClient.class);
        chatService = mock(AgentChatService.class);
        handler = handlerWithLimit(100);
    }

    private TelegramUpdateHandler handlerWithLimit(int maxRequests) {
        return new TelegramUpdateHandler(telegramClient, chatService,
                new RateLimiter(maxRequests, Duration.ofMinutes(1), Clock.systemUTC()));
    }

    private static Update privateText(String text) {
        return new Update(1, new Message(new Chat(42, "private"), text));
    }

    @Test
    void shouldAnswerAQuestionInAPrivateChat() {
        when(chatService.chat("What events?")).thenReturn(new ChatResponse("Jazz Night", List.of()));

        handler.handle(privateText("  What events?  "));

        verify(telegramClient).sendMessage(42L, "Jazz Night");
    }

    @Test
    void shouldWelcomeOnStartWithoutCallingTheModel() {
        handler.handle(privateText("/start"));

        verify(telegramClient).sendMessage(42L, TelegramUpdateHandler.WELCOME);
        verifyNoInteractions(chatService);
    }

    @Test
    void shouldIgnoreGroupChats() {
        handler.handle(new Update(1, new Message(new Chat(-100, "group"), "hello")));

        verifyNoInteractions(telegramClient, chatService);
    }

    @Test
    void shouldIgnoreUpdatesWithoutText() {
        handler.handle(new Update(1, null));
        handler.handle(privateText(null));
        handler.handle(privateText("   "));

        verifyNoInteractions(telegramClient, chatService);
    }

    @Test
    void shouldRefuseAMessageThatIsTooLong() {
        handler.handle(privateText("a".repeat(TelegramUpdateHandler.MAX_QUESTION_LENGTH + 1)));

        verify(telegramClient).sendMessage(42L, TelegramUpdateHandler.TOO_LONG);
        verifyNoInteractions(chatService);
    }

    @Test
    void shouldSaySoWhenTheAssistantIsUnavailable() {
        when(chatService.chat("hi")).thenThrow(new AgentUnavailableException(new RuntimeException("down")));

        handler.handle(privateText("hi"));

        verify(telegramClient).sendMessage(42L, TelegramUpdateHandler.UNAVAILABLE);
    }

    @Test
    void shouldShortenAReplyThatExceedsTheTelegramLimit() {
        when(chatService.chat("long")).thenReturn(new ChatResponse("x".repeat(5000), List.of()));

        handler.handle(privateText("long"));

        ArgumentCaptor<String> sent = ArgumentCaptor.forClass(String.class);
        verify(telegramClient).sendMessage(org.mockito.ArgumentMatchers.eq(42L), sent.capture());
        assertEquals(TelegramUpdateHandler.TELEGRAM_MAX_LENGTH, sent.getValue().length());
        assertTrue(sent.getValue().endsWith("…"));
    }

    @Test
    void shouldStopCallingTheModelOnceTheLimitIsReached() {
        handler = handlerWithLimit(2);
        when(chatService.chat("hi")).thenReturn(new ChatResponse("ok", List.of()));

        handler.handle(privateText("hi"));
        handler.handle(privateText("hi"));
        handler.handle(privateText("hi"));

        verify(chatService, times(2)).chat("hi");
        ArgumentCaptor<String> sent = ArgumentCaptor.forClass(String.class);
        verify(telegramClient, times(3)).sendMessage(org.mockito.ArgumentMatchers.eq(42L), sent.capture());
        assertTrue(sent.getAllValues().get(2).startsWith(TelegramUpdateHandler.RATE_LIMITED_PREFIX));
    }

    @Test
    void shouldLimitEachChatSeparately() {
        handler = handlerWithLimit(1);
        when(chatService.chat("hi")).thenReturn(new ChatResponse("ok", List.of()));

        handler.handle(privateText("hi"));
        handler.handle(new Update(2, new Message(new Chat(43, "private"), "hi")));

        verify(telegramClient).sendMessage(42L, "ok");
        verify(telegramClient).sendMessage(43L, "ok");
    }

    @Test
    void shouldNotCountWelcomeMessagesAgainstTheLimit() {
        handler = handlerWithLimit(1);
        when(chatService.chat("hi")).thenReturn(new ChatResponse("ok", List.of()));

        for (int i = 0; i < 5; i++) {
            handler.handle(privateText("/start"));
        }
        handler.handle(privateText("hi"));

        verify(telegramClient).sendMessage(42L, "ok");
    }
}
