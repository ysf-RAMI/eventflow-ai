package com.eventflow.aiagent.tools;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

public final class ToolAllowlist {

    static final Set<String> PROHIBITED = Set.of("paybooking", "confirmpayment", "simulatepayment", "refundbooking");

    private final Set<String> allowed;

    public ToolAllowlist(Collection<String> names) {
        Set<String> normalized = new LinkedHashSet<>();
        for (String name : names == null ? List.<String>of() : names) {
            String key = normalize(name);
            if (key.isEmpty()) {
                continue;
            }
            if (PROHIBITED.contains(key)) {
                throw new IllegalStateException(
                        "Tool '" + name + "' must never be offered to the model (ADR 0008)");
            }
            normalized.add(key);
        }
        this.allowed = Set.copyOf(normalized);
    }

    public boolean allows(String toolName) {
        return toolName != null && allowed.contains(normalize(toolName));
    }

    public int size() {
        return allowed.size();
    }

    private static String normalize(String name) {
        return name == null ? "" : name.trim().toLowerCase(Locale.ROOT).replace("_", "").replace("-", "");
    }
}
