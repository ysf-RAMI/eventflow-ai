package com.eventflow.aiagent.tools;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "agent.tools")
public record AgentToolsProperties(List<String> publicTools, List<String> customerTools) {
}
