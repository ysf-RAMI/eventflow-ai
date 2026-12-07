package com.eventflow.aiagent.tools;

import io.modelcontextprotocol.client.McpSyncClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.mcp.McpToolFilter;
import org.springframework.ai.mcp.SyncMcpToolCallbackProvider;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

@Configuration
class CustomerToolsConfig {

    private static final Logger log = LoggerFactory.getLogger(CustomerToolsConfig.class);

    static McpToolFilter filterFor(ToolAllowlist customerAllowlist) {
        return (connection, tool) -> customerAllowlist.allows(tool.name());
    }

    @Bean
    CustomerTools customerTools(ObjectProvider<List<McpSyncClient>> clients,
                                @Qualifier("customerToolAllowlist") ToolAllowlist customerAllowlist) {
        List<McpSyncClient> connected = clients.getIfAvailable(List::of);
        if (connected.isEmpty() || customerAllowlist.size() == 0) {
            log.info("No customer tools: {} MCP connection(s), {} customer tool(s) allowed",
                    connected.size(), customerAllowlist.size());
            return new CustomerTools(() -> new ToolCallback[0]);
        }
        // Created here, never registered as a bean (see CustomerTools).
        SyncMcpToolCallbackProvider provider =
                new SyncMcpToolCallbackProvider(filterFor(customerAllowlist), connected);
        return new CustomerTools(provider::getToolCallbacks);
    }
}
