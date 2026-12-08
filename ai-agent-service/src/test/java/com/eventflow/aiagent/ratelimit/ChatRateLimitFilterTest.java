package com.eventflow.aiagent.ratelimit;

import com.eventflow.aiagent.controller.rest.ChatRestController;
import com.eventflow.aiagent.exception.GlobalExceptionHandler;
import com.eventflow.aiagent.service.AgentChatService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Clock;
import java.time.Duration;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.isNull;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ChatRateLimitFilterTest {

    private static final String BODY = """
            {"message": "Hello"}
            """;

    private MockMvc mockMvc;
    private AgentChatService chatService;

    @BeforeEach
    void setUp() {
        chatService = mock(AgentChatService.class);
        RateLimiter limiter = new RateLimiter(2, Duration.ofMinutes(1), Clock.systemUTC());
        mockMvc = MockMvcBuilders
                .standaloneSetup(new ChatRestController(chatService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .addFilters(new ChatRateLimitFilter(limiter))
                .build();
    }

    private static RequestPostProcessor from(String address) {
        return request -> {
            request.setRemoteAddr(address);
            return request;
        };
    }

    @Test
    void shouldAnswerTooManyRequestsAfterTheLimitWithoutCallingTheModel() throws Exception {
        for (int i = 0; i < 2; i++) {
            mockMvc.perform(post("/api/agent/chat").with(from("10.0.0.1"))
                            .contentType(APPLICATION_JSON).content(BODY))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(post("/api/agent/chat").with(from("10.0.0.1"))
                        .contentType(APPLICATION_JSON).content(BODY))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.status").value(429))
                .andExpect(jsonPath("$.detail")
                        .value("Too many messages, please wait before sending another"));
    }

    @Test
    void shouldNotCallTheServiceForABlockedRequest() throws Exception {
        for (int i = 0; i < 3; i++) {
            mockMvc.perform(post("/api/agent/chat").with(from("10.0.0.1"))
                    .contentType(APPLICATION_JSON).content(BODY));
        }

        // two allowed calls reached the service (guest: null customer id), the third did not
        verify(chatService, org.mockito.Mockito.times(2)).chat(anyString(), isNull());
    }

    @Test
    void shouldLimitEachAddressSeparately() throws Exception {
        for (int i = 0; i < 3; i++) {
            mockMvc.perform(post("/api/agent/chat").with(from("10.0.0.1"))
                    .contentType(APPLICATION_JSON).content(BODY));
        }

        mockMvc.perform(post("/api/agent/chat").with(from("10.0.0.2"))
                        .contentType(APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk());
    }

    @Test
    void shouldIgnoreOtherPaths() throws Exception {
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(get("/api/agent/other").with(from("10.0.0.1")))
                    .andExpect(status().isNotFound());
        }
        verify(chatService, never()).chat(anyString());
    }
}
