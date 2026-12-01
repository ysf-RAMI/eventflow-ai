package com.eventflow.aiagent.telegram;

import com.eventflow.aiagent.telegram.TelegramTypes.Update;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.http.HttpMethod.GET;
import static org.springframework.http.HttpMethod.POST;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class TelegramClientTest {

    private static final String TOKEN = "123456:TESTTOKEN";
    // Spring encodes the ":" in the token as %3A when it builds the URL
    private static final String ENCODED_TOKEN = "123456%3ATESTTOKEN";

    private MockRestServiceServer server;
    private TelegramClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://api.telegram.org");
        server = MockRestServiceServer.bindTo(builder).build();
        client = new TelegramClient(builder.build(), TOKEN);
    }

    @Test
    void shouldReadUpdatesAndIgnoreUnknownFields() {
        server.expect(requestTo(containsString("/bot" + ENCODED_TOKEN + "/getUpdates")))
                .andExpect(method(GET))
                .andExpect(queryParam("offset", "5"))
                .andExpect(queryParam("timeout", "25"))
                .andRespond(withSuccess("""
                        {"ok":true,"result":[
                          {"update_id":7,"message":{"message_id":1,"date":1,"from":{"id":1},
                           "chat":{"id":42,"type":"private","first_name":"Sam"},"text":"hello"}}
                        ]}
                        """, MediaType.APPLICATION_JSON));

        List<Update> updates = client.getUpdates(5, 25);

        assertEquals(1, updates.size());
        assertEquals(7, updates.get(0).updateId());
        assertEquals(42, updates.get(0).message().chat().id());
        assertEquals("private", updates.get(0).message().chat().type());
        assertEquals("hello", updates.get(0).message().text());
        server.verify();
    }

    @Test
    void shouldFailWhenTelegramRejectsTheRequest() {
        server.expect(requestTo(containsString("/getUpdates")))
                .andRespond(withSuccess("{\"ok\":false,\"description\":\"Unauthorized\"}", MediaType.APPLICATION_JSON));

        TelegramApiException ex = assertThrows(TelegramApiException.class, () -> client.getUpdates(0, 25));

        assertTrue(ex.getMessage().contains("Unauthorized"), ex.getMessage());
    }

    @Test
    void shouldPostTheReplyAsJson() {
        server.expect(requestTo(containsString("/bot" + ENCODED_TOKEN + "/sendMessage")))
                .andExpect(method(POST))
                .andExpect(jsonPath("$.chat_id").value(42))
                .andExpect(jsonPath("$.text").value("Hello there"))
                .andRespond(withSuccess("{\"ok\":true,\"result\":{}}", MediaType.APPLICATION_JSON));

        client.sendMessage(42, "Hello there");

        server.verify();
    }

    @Test
    void shouldNeverPutTheTokenInAnErrorMessage() {
        server.expect(requestTo(containsString("/getUpdates")))
                .andRespond(request -> {
                    throw new IOException("connection reset for " + request.getURI());
                });

        TelegramApiException ex = assertThrows(TelegramApiException.class, () -> client.getUpdates(0, 25));

        assertFalse(ex.getMessage().contains(TOKEN), ex.getMessage());
        assertFalse(ex.getMessage().contains(ENCODED_TOKEN), ex.getMessage());
        assertTrue(ex.getMessage().contains("***"), ex.getMessage());
        assertNull(ex.getCause());
    }
}
