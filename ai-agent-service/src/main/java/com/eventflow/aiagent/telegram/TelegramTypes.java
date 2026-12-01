package com.eventflow.aiagent.telegram;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

public final class TelegramTypes {

    private TelegramTypes() {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record TelegramResponse<T>(boolean ok, T result, String description) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Update(@JsonProperty("update_id") long updateId, Message message) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Message(Chat chat, String text) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Chat(long id, String type) {
    }

    public record SendMessageRequest(@JsonProperty("chat_id") long chatId, String text) {
    }
}
