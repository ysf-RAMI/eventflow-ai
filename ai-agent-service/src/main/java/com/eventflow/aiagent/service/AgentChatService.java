package com.eventflow.aiagent.service;

import com.eventflow.aiagent.config.ChatClientConfig;
import com.eventflow.aiagent.dto.ChatResponse;
import com.eventflow.aiagent.exception.AgentUnavailableException;
import com.eventflow.aiagent.tools.CustomerTools;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.document.Document;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class AgentChatService {

    private static final Logger log = LoggerFactory.getLogger(AgentChatService.class);

    private static final int MAX_EXCERPTS = 3;
    private static final Pattern CITATION = Pattern.compile("\\[(\\d{1,2})]");

    static final String CUSTOMER_ID_KEY = "customerId";

    private final ChatClient chatClient;
    private final VectorStore vectorStore;
    private final double similarityThreshold;
    private final CustomerTools customerTools;

    public AgentChatService(ChatClient chatClient, VectorStore vectorStore, double similarityThreshold) {
        this(chatClient, vectorStore, similarityThreshold, new CustomerTools(() -> new ToolCallback[0]));
    }

    @Autowired
    public AgentChatService(ChatClient chatClient,
                            VectorStore vectorStore,
                            @Value("${agent.rag.similarity-threshold:0.45}") double similarityThreshold,
                            CustomerTools customerTools) {
        this.chatClient = chatClient;
        this.vectorStore = vectorStore;
        this.similarityThreshold = similarityThreshold;
        this.customerTools = customerTools;
    }

    public ChatResponse chat(String message) {
        return chat(message, null);
    }

    /**
     * @param customerId the customer verified by the backend, or null. Only a non-null id
     *                   makes the customer tools available, and it travels as call metadata,
     *                   never as text the model can write (ADR 0009).
     */
    public ChatResponse chat(String message, UUID customerId) {
        try {
            List<Document> excerpts = vectorStore.similaritySearch(SearchRequest.builder()
                    .query(message)
                    .topK(MAX_EXCERPTS)
                    .similarityThreshold(similarityThreshold)
                    .build());
            log.info("Policy search found {} excerpts, scores={}",
                    excerpts.size(), excerpts.stream().map(Document::getScore).toList());

            String today = LocalDate.now().toString();
            boolean asCustomer = customerId != null && !customerTools.isEmpty();
            log.info("Chat mode: {} (customerId present: {}, customer tools registered: {})",
                    asCustomer ? "customer" : "guest", customerId != null, customerTools.callbacks().length);
            ChatClient.ChatClientRequestSpec request = chatClient.prompt();
            request = asCustomer
                    ? request.system(s -> s.text(ChatClientConfig.CUSTOMER_SYSTEM_PROMPT).param("today", today))
                    : request.system(s -> s.param("today", today));
            request = request.user(withExcerpts(message, excerpts));
            if (asCustomer) {
                request = request.toolCallbacks(java.util.List.of(customerTools.callbacks()))
                        .toolContext(Map.of(CUSTOMER_ID_KEY, customerId.toString()));
            }
            String content = request.call().content();
            String reply = content == null ? "" : content;
            return new ChatResponse(reply, citedSources(reply, excerpts));
        } catch (RuntimeException ex) {
            log.warn("Chat call failed: {}", ex.toString());
            throw new AgentUnavailableException(ex);
        }
    }

    static String withExcerpts(String message, List<Document> excerpts) {
        if (excerpts.isEmpty()) {
            return message;
        }
        StringBuilder text = new StringBuilder(
                "Policy excerpts. Use them only if the question is about policy, and cite them like [1]:\n");
        for (int i = 0; i < excerpts.size(); i++) {
            text.append('[').append(i + 1).append("] ").append(excerpts.get(i).getText()).append("\n\n");
        }
        return text.append("Customer question: ").append(message).toString();
    }

    static List<ChatResponse.Source> citedSources(String reply, List<Document> excerpts) {
        Set<Integer> numbers = new TreeSet<>();
        Matcher matcher = CITATION.matcher(reply);
        while (matcher.find()) {
            numbers.add(Integer.parseInt(matcher.group(1)));
        }
        List<ChatResponse.Source> sources = new ArrayList<>();
        for (int number : numbers) {
            if (number >= 1 && number <= excerpts.size()) {
                Map<String, Object> metadata = excerpts.get(number - 1).getMetadata();
                String source = String.valueOf(metadata.get("source"));
                String section = String.valueOf(metadata.get("section"));
                sources.add(new ChatResponse.Source(
                        number,
                        source,
                        section,
                        policyUrl(source, section)));
            }
        }
        return sources;
    }

    /**
     * Public, user-facing link for a citation: the SPA policy page with a section
     * anchor, e.g. {@code /policies/cancellations-and-refunds#refunds}.
     */
    static String policyUrl(String source, String section) {
        String doc = source.endsWith(".md") ? source.substring(0, source.length() - 3) : source;
        String slug = section.toLowerCase()
                .replace(' ', '-')
                .replaceAll("[^a-z0-9-]", "");
        return "/policies/" + doc + "#" + slug;
    }
}
