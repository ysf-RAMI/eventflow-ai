package com.eventflow.aiagent.tools;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.mcp.McpToolFilter;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

import java.util.List;

@Configuration
@EnableConfigurationProperties(AgentToolsProperties.class)
class ToolAllowlistConfig {

    private static final Logger log = LoggerFactory.getLogger(ToolAllowlistConfig.class);

    @Bean
    @Primary
    ToolAllowlist toolAllowlist(AgentToolsProperties properties) {
        ToolAllowlist allowlist = new ToolAllowlist(properties.publicTools());
        log.info("Agent public tool allowlist has {} tool(s)", allowlist.size());
        return allowlist;
    }

    @Bean
    ToolAllowlist customerToolAllowlist(AgentToolsProperties properties, ToolAllowlist publicAllowlist) {
        List<String> names = properties.customerTools() == null ? List.of() : properties.customerTools();
        ToolAllowlist allowlist = new ToolAllowlist(names);
        for (String name : names) {
            if (publicAllowlist.allows(name)) {
                throw new IllegalStateException(
                        "Tool '" + name + "' is a customer tool and must not be on the public list (ADR 0009)");
            }
        }
        log.info("Agent customer tool allowlist has {} tool(s)", allowlist.size());
        return allowlist;
    }

    @Bean
    McpToolFilter mcpToolFilter(ToolAllowlist publicAllowlist) {
        return (connection, tool) -> {
            boolean allowed = publicAllowlist.allows(tool.name());
            if (!allowed) {
                log.debug("Tool '{}' is not on the public allowlist and is hidden from the default tools", tool.name());
            }
            return allowed;
        };
    }
}
