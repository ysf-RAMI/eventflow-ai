package com.eventflow.aiagent.tools;

import org.springframework.ai.tool.ToolCallback;

import java.util.function.Supplier;

public class CustomerTools {

    private final Supplier<ToolCallback[]> callbacks;

    public CustomerTools(Supplier<ToolCallback[]> callbacks) {
        this.callbacks = callbacks;
    }

    public ToolCallback[] callbacks() {
        ToolCallback[] found = callbacks.get();
        return found == null ? new ToolCallback[0] : found;
    }

    public boolean isEmpty() {
        return callbacks().length == 0;
    }
}
