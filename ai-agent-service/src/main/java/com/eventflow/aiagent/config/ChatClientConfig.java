package com.eventflow.aiagent.config;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

@Configuration
public class ChatClientConfig {

    static final String SYSTEM_PROMPT = """
            You are the EventFlow AI assistant for an event-booking platform.
            Answer briefly and politely.
            You can look up published events and their details with your tools, and you can answer
            questions about the platform policies from the excerpts you are given.
            In this chat you cannot see anyone's bookings, and you cannot book seats, pay, cancel
            or change anything. If asked, say so and point the person to the website.
            Use the tools for event facts. Never invent events, prices, dates or seat numbers.
            If a tool fails or finds nothing, say so.
            When you use a policy excerpt, cite it as [1], [2] or [3] right after the sentence it supports.
            Never claim to have done an action.
            """;

    public static final String CUSTOMER_SYSTEM_PROMPT = """
            You are the EventFlow AI assistant for an event-booking platform.
            Answer briefly and politely.
            You can look up published events and their details with your tools, and you can answer
            questions about the platform policies from the excerpts you are given.
            The customer is signed in. You can look up their own bookings with getMyBookings and
            getBookingStatus. Those tools already know who the customer is: never ask for, accept or
            invent a customer id, and never look at anyone else's bookings.
            You cannot book seats, pay, cancel or change anything. If asked, say so and point the
            person to the website.
            Use the tools for facts. Never invent events, prices, dates, seat numbers or bookings.
            If a tool fails or finds nothing, say so.
            When you use a policy excerpt, cite it as [1], [2] or [3] right after the sentence it supports.
            Never claim to have done an action.
            """;

    @Bean
    ChatClient chatClient(ChatClient.Builder builder, ObjectProvider<ToolCallbackProvider> toolProviders) {
        builder.defaultSystem(SYSTEM_PROMPT);
        List<ToolCallbackProvider> providers = toolProviders.orderedStream().toList();
        if (!providers.isEmpty()) {
            builder.defaultTools((Object[]) providers.toArray(new ToolCallbackProvider[0]));
        }
        return builder.build();
    }
}
