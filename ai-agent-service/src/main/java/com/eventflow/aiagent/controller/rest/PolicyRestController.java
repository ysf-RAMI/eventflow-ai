package com.eventflow.aiagent.controller.rest;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Public policy documents — the exact markdown the RAG pipeline feeds the model.
 * The SPA policy page renders them, so citations from the assistant can link to
 * something the customer can actually read. No authentication: the content is
 * public by design and contains no operational data.
 */
@RestController
@RequestMapping("/api/agent/policies")
public class PolicyRestController {

    private static final Pattern H1 = Pattern.compile("^#\\s+(.+)$", Pattern.MULTILINE);

    private final Map<String, Resource> filesByName;

    public PolicyRestController(@Value("classpath:policies/*.md") Resource[] policyFiles) {
        this.filesByName = Stream.of(policyFiles)
                .collect(Collectors.toUnmodifiableMap(
                        r -> stripMd(r.getFilename()), r -> r, (a, b) -> a));
    }

    /** List of documents with their titles and page paths (no content). */
    @GetMapping
    public List<PolicySummary> list() {
        return filesByName.entrySet().stream()
                .map(e -> new PolicySummary(e.getKey(), title(read(e.getValue())), "/policies/" + e.getKey()))
                .sorted((a, b) -> a.name().compareTo(b.name()))
                .toList();
    }

    /** Raw markdown of one policy document, served as text/markdown. */
    @GetMapping("/{name}")
    public ResponseEntity<String> get(@PathVariable String name) {
        Resource file = filesByName.get(name);
        if (file == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/markdown;charset=UTF-8"))
                .body(read(file));
    }

    private String read(Resource file) {
        try {
            return file.getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    private static String stripMd(String filename) {
        return filename != null && filename.endsWith(".md")
                ? filename.substring(0, filename.length() - 3)
                : String.valueOf(filename);
    }

    private static String title(String markdown) {
        Matcher m = H1.matcher(markdown);
        return m.find() ? m.group(1).trim() : "Policy";
    }

    public record PolicySummary(String name, String title, String url) {
    }

    public record PolicyDocument(String name, String title, String url, String markdown) {
    }
}
