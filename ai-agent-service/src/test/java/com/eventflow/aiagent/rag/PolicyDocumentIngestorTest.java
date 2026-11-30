package com.eventflow.aiagent.rag;

import org.junit.jupiter.api.Test;
import org.springframework.ai.document.Document;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PolicyDocumentIngestorTest {

    private static final String SAMPLE = """
            # Sample policy

            Intro text before any section.

            ## First rule
            Rule one text.

            ## Empty section

            ## Second rule
            Rule two text.
            """;

    @Test
    void shouldCreateOneChunkPerNonEmptySection() {
        List<Document> chunks = PolicyDocumentIngestor.toDocuments("sample.md", SAMPLE);

        List<Object> sections = chunks.stream().map(chunk -> chunk.getMetadata().get("section")).toList();
        assertEquals(List.of("Overview", "First rule", "Second rule"), sections);

        Document first = chunks.get(1);
        assertTrue(first.getText().startsWith("Sample policy - First rule"), first.getText());
        assertTrue(first.getText().contains("Rule one text."));
        assertEquals("sample.md", first.getMetadata().get("source"));
        assertEquals("Sample policy", first.getMetadata().get("title"));
    }

    @Test
    void shouldGiveTheSameIdsEveryTimeAndDifferentIdsWithinAFile() {
        List<String> firstRun = PolicyDocumentIngestor.toDocuments("sample.md", SAMPLE).stream().map(Document::getId).toList();
        List<String> secondRun = PolicyDocumentIngestor.toDocuments("sample.md", SAMPLE).stream().map(Document::getId).toList();

        assertEquals(firstRun, secondRun);
        assertEquals(firstRun.size(), firstRun.stream().distinct().count());
    }

    @Test
    void shouldProduceChunksFromEveryPolicyFile() throws IOException {
        Resource[] files = new PathMatchingResourcePatternResolver().getResources("classpath:policies/*.md");
        assertTrue(files.length > 0, "No policy files found");

        for (Resource file : files) {
            List<Document> chunks = PolicyDocumentIngestor.toDocuments(
                    file.getFilename(), file.getContentAsString(StandardCharsets.UTF_8));
            assertFalse(chunks.isEmpty(), "No chunks from " + file.getFilename());
            for (Document chunk : chunks) {
                assertEquals(file.getFilename(), chunk.getMetadata().get("source"));
                assertNotNull(chunk.getMetadata().get("section"));
            }
        }
    }
}
