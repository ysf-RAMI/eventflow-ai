package com.eventflow.aiagent.telegram;

import com.eventflow.aiagent.dto.ChatResponse;
import com.eventflow.aiagent.exception.AgentUnavailableException;
import com.eventflow.aiagent.service.AgentChatService;
import com.eventflow.aiagent.telegram.TelegramTypes.Chat;
import com.eventflow.aiagent.telegram.TelegramTypes.Message;
import com.eventflow.aiagent.telegram.TelegramTypes.Update;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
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
        handler = new TelegramUpdateHandler(telegramClient, chatService);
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
}
