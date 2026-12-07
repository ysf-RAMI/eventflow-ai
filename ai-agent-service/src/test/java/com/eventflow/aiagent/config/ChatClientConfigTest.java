package com.eventflow.aiagent.config;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ChatClientConfigTest {

    private static final String PROMPT = ChatClientConfig.SYSTEM_PROMPT.replaceAll("\\s+", " ");
    private static final String CUSTOMER_PROMPT = ChatClientConfig.CUSTOMER_SYSTEM_PROMPT.replaceAll("\\s+", " ");

    @Test
    void shouldNotClaimTheAgentHasNoAccessToEventOrSeatData() {
        assertThat(PROMPT).doesNotContain("no access to live event");
        assertThat(PROMPT).contains("look up published events").contains("check which seats");
    }

    @Test
    void shouldStillForbidBookingPayingAndInventingFacts() {
        assertThat(PROMPT)
                .contains("cannot book seats, pay, cancel")
                .contains("Never invent")
                .contains("Never claim to have done an action");
    }

    @Test
    void shouldKeepLongSeatListsShortAndAskForCitations() {
        assertThat(PROMPT).contains("at most ten examples").contains("cite it as [1], [2] or [3]");
    }

    @Test
    void shouldGiveTheSignedInCustomerTheSeatToolsAndTheSameRules() {
        assertThat(CUSTOMER_PROMPT)
                .contains("check which seats")
                .contains("at most ten examples")
                .contains("never ask for, accept or invent a customer id")
                .contains("cannot book seats, pay, cancel");
    }
}
