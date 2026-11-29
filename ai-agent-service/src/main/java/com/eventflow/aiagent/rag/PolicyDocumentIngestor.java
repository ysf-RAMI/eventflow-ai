package com.eventflow.aiagent.rag;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Loads the policy markdown files from {@code classpath:policies/} into the vector store at startup.
 * Each "## " section becomes one chunk. The table is cleared first, so a restart never duplicates chunks.
 */
@Component
public class PolicyDocumentIngestor implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(PolicyDocumentIngestor.class);

    private final VectorStore vectorStore;
    private final JdbcTemplate jdbcTemplate;
    private final Resource[] policyFiles;

    public PolicyDocumentIngestor(VectorStore vectorStore,
                                  JdbcTemplate jdbcTemplate,
                                  @Value("classpath:policies/*.md") Resource[] policyFiles) {
        this.vectorStore = vectorStore;
        this.jdbcTemplate = jdbcTemplate;
        this.policyFiles = policyFiles;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            log.info("Ingested {} policy chunks", ingest());
        } catch (RuntimeException ex) {
            // The agent can still chat without policy documents, so do not stop the application.
            log.error("Policy ingestion failed: {}", ex.toString());
        }
    }

    /** Replaces the stored policy chunks with the current files. Returns the number of chunks stored. */
    public int ingest() {
        List<Document> documents = new ArrayList<>();
        for (Resource file : policyFiles) {
            documents.addAll(toDocuments(file.getFilename(), read(file)));
        }
        jdbcTemplate.update("DELETE FROM vector_store");
        if (!documents.isEmpty()) {
            vectorStore.add(documents);
        }
        return documents.size();
    }

    static List<Document> toDocuments(String source, String markdown) {
        List<Document> chunks = new ArrayList<>();
        String title = source;
        String section = "Overview";
        StringBuilder body = new StringBuilder();

        for (String line : markdown.split("\\R")) {
            if (line.startsWith("## ")) {
                addChunk(chunks, source, title, section, body);
                section = line.substring(3).trim();
                body.setLength(0);
            } else if (line.startsWith("# ")) {
                title = line.substring(2).trim();
            } else {
                body.append(line).append('\n');
            }
        }
        addChunk(chunks, source, title, section, body);
        return chunks;
    }

    private static void addChunk(List<Document> chunks, String source, String title, String section, StringBuilder body) {
        String text = body.toString().trim();
        if (text.isEmpty()) {
            return;
        }
        // A fixed id per file and position, so the same file always produces the same ids.
        String id = UUID.nameUUIDFromBytes((source + "#" + chunks.size()).getBytes(StandardCharsets.UTF_8)).toString();
        chunks.add(Document.builder()
                .id(id)
                .text(title + " - " + section + "\n" + text)
                .metadata(Map.of("source", source, "title", title, "section", section))
                .build());
    }

    private static String read(Resource file) {
        try {
            return file.getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }
}
