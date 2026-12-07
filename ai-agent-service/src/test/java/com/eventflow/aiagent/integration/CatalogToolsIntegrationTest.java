package com.eventflow.aiagent.integration;

import io.restassured.RestAssured;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeFalse;

@EnabledIf("serversAreRunning")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class CatalogToolsIntegrationTest {

    private static final String CATALOG_URL = "http://localhost:8081";
    private static final String INVENTORY_URL = "http://localhost:8082";

    @LocalServerPort
    private int port;

    @Autowired
    private ToolCallbackProvider tools;

    static boolean serversAreRunning() {
        return isUp(CATALOG_URL) && isUp(INVENTORY_URL);
    }

    private static boolean isUp(String baseUrl) {
        try {
            return RestAssured.given().baseUri(baseUrl).when().get("/actuator/health").statusCode() == 200;
        } catch (Exception ex) {
            return false;
        }
    }

    @Test
    void shouldExposeOnlyTheFivePublicReadTools() {
        List<String> names = Arrays.stream(tools.getToolCallbacks())
                .map(tool -> tool.getToolDefinition().name())
                .toList();

        assertEquals(5, names.size(), "Unexpected tools: " + names);
        for (String expected : List.of("searchEvents", "getEventDetails",
                "getAvailableSeats", "checkSeatAvailability", "getSeatDetails")) {
            assertTrue(names.stream().anyMatch(name -> name.endsWith(expected)), expected + " missing from " + names);
        }
    }

    @Test
    void shouldAnswerFromCatalogData() {
        List<String> titles = given().baseUri(CATALOG_URL)
                .when().get("/api/events")
                .then().statusCode(200)
                .extract().jsonPath().getList("title");
        assumeFalse(titles.isEmpty(), "Catalog has no published events to ask about");

        String reply = given()
                .port(port)
                .contentType(ContentType.JSON)
                .body(Map.of("message", "List all published events with their titles."))
                .when().post("/api/agent/chat")
                .then().statusCode(200)
                .extract().path("reply");

        assertTrue(reply.contains(titles.get(0)),
                "The reply should mention the Catalog event '" + titles.get(0) + "' but was: " + reply);
    }
}
