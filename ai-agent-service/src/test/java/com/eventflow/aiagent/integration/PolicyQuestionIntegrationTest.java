package com.eventflow.aiagent.integration;

import com.eventflow.aiagent.rag.PolicyDocumentIngestor;
import io.restassured.http.ContentType;
import io.restassured.path.json.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Needs the local ai_db, a Groq key and the embedding model (downloaded on first use).
 * The MCP client is off, so Catalog is not needed.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.ai.mcp.client.enabled=false")
class PolicyQuestionIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private PolicyDocumentIngestor ingestor;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private int storedChunks() {
        Integer count = jdbcTemplate.queryForObject("SELECT count(*) FROM vector_store", Integer.class);
        return count == null ? 0 : count;
    }

    @Test
    void shouldStorePolicyChunksAtStartup() {
        assertTrue(storedChunks() > 0, "vector_store should contain the policy chunks");
    }

    @Test
    void shouldNotDuplicateChunksWhenIngestedAgain() {
        int ingested = ingestor.ingest();
        int afterFirst = storedChunks();
        ingestor.ingest();
        int afterSecond = storedChunks();

        assertEquals(ingested, afterFirst);
        assertEquals(afterFirst, afterSecond);
    }

    @Test
    void shouldAnswerAPolicyQuestionAndCiteItsSource() {
        JsonPath body =
                given()
                        .port(port)
                        .contentType(ContentType.JSON)
                        .body(Map.of("message", "How long does a seat hold last?"))
                        .when()
                        .post("/api/agent/chat")
                        .then()
                        .statusCode(200)
                        .extract()
                        .jsonPath();

        String reply = body.getString("reply");
        List<String> sources = body.getList("sources.source");

        assertNotNull(reply);
        assertTrue(reply.contains("10"), "The reply should mention 10 minutes: " + reply);
        assertTrue(sources.contains("seat-holds.md"), "The reply should cite seat-holds.md: " + sources);
    }
}
