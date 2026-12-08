package com.eventflow.aiagent.service;

import com.eventflow.aiagent.dto.ChatResponse;
import org.junit.jupiter.api.Test;
import org.springframework.ai.document.Document;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AgentChatServiceTest {

    private static Document excerpt(String text, String source, String section) {
        return Document.builder()
                .text(text)
                .metadata(Map.of("source", source, "section", section))
                .build();
    }

    @Test
    void shouldSendTheQuestionUnchangedWhenNoExcerptWasFound() {
        assertEquals("Hello", AgentChatService.withExcerpts("Hello", List.of()));
    }

    @Test
    void shouldNumberTheExcerptsAndKeepTheQuestionLast() {
        String text = AgentChatService.withExcerpts("How long?",
                List.of(excerpt("Alpha", "a.md", "S1"), excerpt("Beta", "b.md", "S2")));

        assertTrue(text.contains("[1] Alpha"), text);
        assertTrue(text.contains("[2] Beta"), text);
        assertTrue(text.endsWith("Customer question: How long?"), text);
    }

    @Test
    void shouldReturnOnlyTheCitedExcerptsInOrderWithoutDuplicates() {
        List<Document> excerpts = List.of(
                excerpt("A", "a.md", "S1"),
                excerpt("B", "b.md", "S2"),
                excerpt("C", "c.md", "S3"));

        List<ChatResponse.Source> sources =
                AgentChatService.citedSources("Yes [3], also [1], and again [3].", excerpts);

        assertEquals(List.of(
                new ChatResponse.Source(1, "a.md", "S1", "/policies/a#s1"),
                new ChatResponse.Source(3, "c.md", "S3", "/policies/c#s3")), sources);
    }

    @Test
    void shouldBuildAUserFacingPolicyUrlFromSourceAndSection() {
        assertEquals(
                "/policies/cancellations-and-refunds#refunds",
                AgentChatService.policyUrl("cancellations-and-refunds.md", "Refunds"));
        assertEquals(
                "/policies/payment-and-confirmation#cancelling-before-payment",
                AgentChatService.policyUrl("payment-and-confirmation.md", "Cancelling before payment"));
        // No ".md" suffix and special characters are handled too.
        assertEquals("/policies/doc#overview", AgentChatService.policyUrl("doc", "Overview!"));
    }

    @Test
    void shouldIgnoreCitationsThatMatchNoExcerpt() {
        List<Document> excerpts = List.of(excerpt("A", "a.md", "S1"));

        assertTrue(AgentChatService.citedSources("See [7] and [0].", excerpts).isEmpty());
    }

    @Test
    void shouldReturnNoSourcesWhenTheReplyCitesNothing() {
        List<Document> excerpts = List.of(excerpt("A", "a.md", "S1"));

        assertTrue(AgentChatService.citedSources("No citation here.", excerpts).isEmpty());
    }
}
