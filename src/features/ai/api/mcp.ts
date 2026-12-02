import { getServer, loadServerSecrets } from '@/features/servers/api/serverRegistry';

export const AI_MCP_QUERY_KEY = (serverId: string) => [serverId, 'ai', '1panel-mcp'] as const;

export interface OnePanelMcpConnection {
  host: string;
  token: string | null;
}

export interface OnePanelMcpConfig {
  command: string;
  env: {
    PANEL_ACCESS_TOKEN: string;
    PANEL_HOST: string;
  };
}

/** Reads existing credentials from the vault. The token is never persisted here. */
export async function loadOnePanelMcpConnection(
  serverId: string,
): Promise<OnePanelMcpConnection | null> {
  const [server, secrets] = await Promise.all([getServer(serverId), loadServerSecrets(serverId)]);
  if (server == null) {
    return null;
  }
  return {
    host: server.endpoint,
    token: secrets.apiKey ?? null,
  };
}

export function buildOnePanelMcpConfig(
  connection: OnePanelMcpConnection,
  token = connection.token ?? '',
): OnePanelMcpConfig {
  return {
    command: 'mcp-1panel',
    env: {
      PANEL_ACCESS_TOKEN: token,
      PANEL_HOST: connection.host,
    },
  };
}

export function formatOnePanelMcpConfig(config: OnePanelMcpConfig, masked: boolean): string {
  return JSON.stringify(
    {
      mcpServers: {
        '1panel-mcp': {
          command: config.command,
          env: {
            PANEL_ACCESS_TOKEN: masked ? '••••••••••••••••' : config.env.PANEL_ACCESS_TOKEN,
            PANEL_HOST: config.env.PANEL_HOST,
          },
        },
      },
    },
    null,
    2,
  );
}
