package com.eventflow.aiagent.telegram;

import com.eventflow.aiagent.telegram.TelegramTypes.Chat;
import com.eventflow.aiagent.telegram.TelegramTypes.Message;
import com.eventflow.aiagent.telegram.TelegramTypes.Update;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class TelegramPollerTest {

    private TelegramClient client;
    private TelegramUpdateHandler handler;
    private TelegramPoller poller;

    @BeforeEach
    void setUp() {
        client = mock(TelegramClient.class);
        handler = mock(TelegramUpdateHandler.class);
        poller = new TelegramPoller(client, handler,
                new TelegramProperties(true, "123456:TESTTOKEN", "https://api.telegram.org", 25));
    }

    private static Update update(long id) {
        return new Update(id, new Message(new Chat(42, "private"), "hi"));
    }

    @Test
    void shouldMoveTheOffsetPastTheHighestUpdateId() {
        when(client.getUpdates(0, 25)).thenReturn(List.of(update(10), update(12), update(11)));

        assertEquals(13, poller.pollOnce(0));
        verify(handler, times(3)).handle(any());
    }

    @Test
    void shouldKeepTheOffsetWhenThereAreNoUpdates() {
        when(client.getUpdates(5, 25)).thenReturn(List.of());

        assertEquals(5, poller.pollOnce(5));
        verifyNoInteractions(handler);
    }

    @Test
    void shouldHandleTheRemainingUpdatesWhenOneFails() {
        Update bad = update(1);
        Update good = update(2);
        when(client.getUpdates(0, 25)).thenReturn(List.of(bad, good));
        doThrow(new RuntimeException("boom")).when(handler).handle(bad);

        assertEquals(3, poller.pollOnce(0));
        verify(handler).handle(good);
    }
}
