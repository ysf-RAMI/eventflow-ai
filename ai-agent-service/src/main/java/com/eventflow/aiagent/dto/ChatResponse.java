package com.eventflow.aiagent.dto;

import java.util.List;


public record ChatResponse(
        String reply,
        List<Source> sources
) {

    public record Source(int number, String source, String section) {
    }
}
