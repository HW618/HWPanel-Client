/**
 * AI connection settings (roadmap M5). Non-secret fields live in SQLite;
 * model keys and MCP tokens live only in SecureStore.
 */

import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';

const MODEL_KEY = 'hwpanel.ai.model';
const MCP_KEY_PREFIX = 'hwpanel.ai.mcp.';

const MODEL_SECRET_KEY = 'hwpanel.ai.modelKey';
const MCP_SECRET_PREFIX = 'hwpanel.ai.mcpToken.';

export interface ModelSettings {
  baseUrl: string;
  modelId: string;
}

export interface McpSettings {
  endpoint: string;
  enabled: boolean;
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export async function loadModelSettings(): Promise<ModelSettings | null> {
  try {
    const raw = await Storage.getItem(MODEL_KEY);
    if (raw == null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    const settings = { baseUrl: textOf(record.baseUrl), modelId: textOf(record.modelId) };
    return settings.baseUrl.length > 0 && settings.modelId.length > 0 ? settings : null;
  } catch {
    return null;
  }
}

export async function saveModelSettings(settings: ModelSettings): Promise<void> {
  await Storage.setItem(MODEL_KEY, JSON.stringify(settings));
}

export async function loadMcpSettings(serverId: string): Promise<McpSettings | null> {
  try {
    const raw = await Storage.getItem(`${MCP_KEY_PREFIX}${serverId}`);
    if (raw == null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    return { enabled: record.enabled === true, endpoint: textOf(record.endpoint) };
  } catch {
    return null;
  }
}

export async function saveMcpSettings(
  serverId: string,
  settings: McpSettings,
): Promise<void> {
  await Storage.setItem(`${MCP_KEY_PREFIX}${serverId}`, JSON.stringify(settings));
}

export async function loadModelKey(): Promise<string | null> {
  return SecureStore.getItemAsync(MODEL_SECRET_KEY);
}

export async function saveModelKey(value: string): Promise<void> {
  if (value.length === 0) {
    await SecureStore.deleteItemAsync(MODEL_SECRET_KEY);
    return;
  }
  await SecureStore.setItemAsync(MODEL_SECRET_KEY, value, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
}

export async function deleteModelKey(): Promise<void> {
  await SecureStore.deleteItemAsync(MODEL_SECRET_KEY);
}

export async function loadMcpToken(serverId: string): Promise<string | null> {
  return SecureStore.getItemAsync(`${MCP_SECRET_PREFIX}${serverId}`);
}

export async function saveMcpToken(serverId: string, value: string): Promise<void> {
  const key = `${MCP_SECRET_PREFIX}${serverId}`;
  if (value.length === 0) {
    await SecureStore.deleteItemAsync(key);
    return;
  }
  await SecureStore.setItemAsync(key, value, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
}

export async function deleteMcpToken(serverId: string): Promise<void> {
  await SecureStore.deleteItemAsync(`${MCP_SECRET_PREFIX}${serverId}`);
}
