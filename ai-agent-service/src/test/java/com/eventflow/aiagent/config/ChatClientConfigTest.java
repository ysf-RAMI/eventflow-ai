package com.eventflow.aiagent.config;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ChatClientConfigTest {

    @Test
    void shouldNotClaimTheAgentHasNoAccessToEventData() {
        assertThat(ChatClientConfig.SYSTEM_PROMPT).doesNotContain("no access to live event");
        assertThat(ChatClientConfig.SYSTEM_PROMPT).contains("look up published events");
    }

    @Test
    void shouldStillForbidBookingPayingAndInventingFacts() {
        assertThat(ChatClientConfig.SYSTEM_PROMPT)
                .contains("cannot book seats, pay, cancel")
                .contains("Never invent")
                .contains("Never claim to have done an action")
                .contains("cite it as [1], [2] or [3]");
    }
}
