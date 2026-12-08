package com.eventflow.aiagent.dto;

import java.util.List;


public record ChatResponse(
        String reply,
        List<Source> sources
) {

    /**
     * One cited policy excerpt. {@code url} is a public, user-facing link to the
     * policy page ({@code /policies/<doc>#<section>}) so customers can verify the
     * answer themselves; {@code source} stays the internal document name.
     */
    public record Source(int number, String source, String section, String url) {
    }
}
