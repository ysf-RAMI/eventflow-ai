package com.eventflow.aiagent.tools;

import io.modelcontextprotocol.spec.McpSchema;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.mcp.McpToolFilter;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(AgentToolsProperties.class)
class ToolAllowlistConfig {

    private static final Logger log = LoggerFactory.getLogger(ToolAllowlistConfig.class);

    @Bean
    ToolAllowlist toolAllowlist(AgentToolsProperties properties) {
        ToolAllowlist allowlist = new ToolAllowlist(properties.publicTools());
        log.info("Agent tool allowlist has {} tool(s)", allowlist.size());
        return allowlist;
    }

    @Bean
    McpToolFilter mcpToolFilter(ToolAllowlist allowlist) {
        return (connection, tool) -> {
            boolean allowed = allowlist.allows(tool.name());
            if (!allowed) {
                log.debug("Tool '{}' is not on the allowlist and is hidden from the model", tool.name());
            }
            return allowed;
        };
    }
}
