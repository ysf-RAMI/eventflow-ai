package com.eventflow.aiagent.telegram;

import com.eventflow.aiagent.telegram.TelegramTypes.SendMessageRequest;
import com.eventflow.aiagent.telegram.TelegramTypes.TelegramResponse;
import com.eventflow.aiagent.telegram.TelegramTypes.Update;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;


public class TelegramClient {

    private final RestClient restClient;
    private final String token;

    public TelegramClient(RestClient restClient, String token) {
        this.restClient = restClient;
        this.token = token;
    }

    /** Returns updates with {@code update_id >= offset}, waiting up to {@code timeoutSeconds} for new ones. */
    public List<Update> getUpdates(long offset, int timeoutSeconds) {
        TelegramResponse<List<Update>> response;
        try {
            response = restClient.get()
                    .uri("/bot{token}/getUpdates?offset={offset}&timeout={timeout}", token, offset, timeoutSeconds)
                    .retrieve()
                    .body(new ParameterizedTypeReference<TelegramResponse<List<Update>>>() {
                    });
        } catch (RuntimeException ex) {
            throw failure("getUpdates", ex);
        }
        if (response == null || !response.ok()) {
            throw new TelegramApiException("getUpdates was rejected: "
                    + (response == null ? "empty response" : response.description()));
        }
        return response.result() == null ? List.of() : response.result();
    }

    public void sendMessage(long chatId, String text) {
        try {
            restClient.post()
                    .uri("/bot{token}/sendMessage", token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new SendMessageRequest(chatId, text))
                    .retrieve()
                    .toBodilessEntity();
        } catch (RuntimeException ex) {
            throw failure("sendMessage", ex);
        }
    }

    private TelegramApiException failure(String action, RuntimeException ex) {
        String detail = mask(String.valueOf(ex.getMessage()));
        return new TelegramApiException(action + " failed: " + detail);
    }

    /** Replaces the token, both as written and as URL-encoded (the ':' becomes %3A in request URLs). */
    private String mask(String text) {
        return text.replace(token, "***")
                .replace(URLEncoder.encode(token, StandardCharsets.UTF_8), "***");
    }
}
