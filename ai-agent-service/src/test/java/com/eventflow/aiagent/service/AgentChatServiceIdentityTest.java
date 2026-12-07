package com.eventflow.aiagent.service;

import com.eventflow.aiagent.config.ChatClientConfig;
import com.eventflow.aiagent.dto.ChatResponse;
import com.eventflow.aiagent.tools.CustomerTools;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.vectorstore.VectorStore;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Answers.RETURNS_SELF;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockingDetails;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AgentChatServiceIdentityTest {

    private final ChatClient chatClient = mock(ChatClient.class);
    private final ChatClient.ChatClientRequestSpec request = mock(ChatClient.ChatClientRequestSpec.class, RETURNS_SELF);
    private final ChatClient.CallResponseSpec call = mock(ChatClient.CallResponseSpec.class);
    private final VectorStore vectorStore = mock(VectorStore.class);
    private final ToolCallback callback = mock(ToolCallback.class);
    private final UUID customerId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        when(chatClient.prompt()).thenReturn(request);
        when(request.call()).thenReturn(call);
        when(call.content()).thenReturn("ok");
    }

    private AgentChatService serviceWithCustomerTools() {
        return new AgentChatService(chatClient, vectorStore, 0.45, new CustomerTools(() -> new ToolCallback[] {callback}));
    }

    private java.util.List<String> invokedMethods() {
        return mockingDetails(request).getInvocations().stream()
                .map(invocation -> invocation.getMethod().getName())
                .toList();
    }

    private long invocations(String method) {
        return mockingDetails(request).getInvocations().stream()
                .filter(invocation -> invocation.getMethod().getName().equals(method))
                .count();
    }

    @Test
    void shouldOfferCustomerToolsAndTheCustomerIdWhenAnIdentityIsGiven() {
        ChatResponse response = serviceWithCustomerTools().chat("show my bookings", customerId);

        assertThat(response).isNotNull();
        assertThat(invokedMethods()).as("methods called on the request").contains("toolCallbacks");
        verify(request).toolContext(Map.of("customerId", customerId.toString()));
    }

    @Test
    void shouldPutOnlyTheCustomerIdInTheToolContext() {
        serviceWithCustomerTools().chat("show my bookings", customerId);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> context = ArgumentCaptor.forClass(Map.class);
        verify(request).toolContext(context.capture());
        assertThat(context.getValue()).containsOnlyKeys("customerId");
    }

    @Test
    void shouldOfferNoCustomerToolsWithoutAnIdentity() {
        serviceWithCustomerTools().chat("show my bookings");
        serviceWithCustomerTools().chat("show my bookings", null);

        assertThat(invocations("toolCallbacks")).isZero();
        assertThat(invocations("toolContext")).isZero();
    }

    @Test
    void shouldStayPublicWhenNoCustomerToolsAreConnected() {
        new AgentChatService(chatClient, vectorStore, 0.45).chat("show my bookings", customerId);

        assertThat(invocations("toolCallbacks")).isZero();
        assertThat(invocations("toolContext")).isZero();
    }

    @Test
    void shouldTellTheModelNeverToAskForACustomerId() {
        assertThat(ChatClientConfig.CUSTOMER_SYSTEM_PROMPT.replaceAll("\\s+", " "))
                .contains("never ask for, accept or invent a customer id")
                .contains("cannot book seats, pay, cancel")
                .doesNotContain("cannot see anyone's bookings");
    }
}
