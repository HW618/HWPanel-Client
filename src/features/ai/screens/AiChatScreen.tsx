import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Banner, BottomSheet, Button, Card, IconButton, TextField, textStyle } from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { SERVERS_QUERY_KEY, listServers } from '@/features/servers/api/serverRegistry';
import { ServerSwitchPill } from '@/features/servers/components/ServerSwitchPill';
import { SwitchServerSheet } from '@/features/servers/components/SwitchServerSheet';
import { setActiveServerId, useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { McpError, mcpHandshake } from '../api/mcp';
import type { AiToolDefinition } from '../api/types';
import { ChatBubble, type ChatToolCall } from '../components/ChatBubble';
import { AgentError, filterAllowedTools, runReadOnlyAgent } from '../lib/agent';
import {
  loadMcpSettings,
  loadMcpToken,
  loadModelKey,
  loadModelSettings,
  type ModelSettings,
} from '../settings/settings';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  toolCalls: ChatToolCall[];
  sources: string[];
  time: string;
  truncated: boolean;
}

type Config = {
  model: ModelSettings | null;
  apiKey: string;
  mcp: { endpoint: string; token: string; enabled: boolean };
};

const SUGGESTION_KEYS = [
  'ai.suggest.load',
  'ai.suggest.websites',
  'ai.suggest.certificates',
  'ai.suggest.disk',
] as const;

export function AiChatScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const { server, session } = useServerSession(serverId);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });

  const [config, setConfig] = useState<Config | null>(null);
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [consented, setConsented] = useState(false);

  const mcpRef = useRef<{ sessionId: string; tools: AiToolDefinition[] } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Reload on focus so returning from /ai/settings picks up new credentials.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const [model, apiKey, mcp, token] = await Promise.all([
          loadModelSettings(),
          loadModelKey(),
          loadMcpSettings(serverId),
          loadMcpToken(serverId),
        ]);
        if (!active) {
          return;
        }
        // Settings can change while the screen is in the background; drop the
        // cached MCP session so the next question uses the saved endpoint/token.
        mcpRef.current = null;
        setConfig({
          apiKey: apiKey ?? '',
          mcp: {
            enabled: mcp?.enabled === true,
            endpoint: mcp?.endpoint ?? '',
            token: token ?? '',
          },
          model,
        });
      })();
      return () => {
        active = false;
      };
    }, [serverId]),
  );

  // Instance isolation: switching panels clears the conversation and consent.
  useEffect(() => {
    setEntries([]);
    setError(null);
    setWarning(null);
    setConsented(false);
    mcpRef.current = null;
    abortRef.current?.abort();
  }, [serverId]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        abortRef.current?.abort();
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  const runQuestion = useCallback(
    async (text: string) => {
      if (config?.model == null) {
        setError(t('ai.setupBody'));
        return;
      }
      const model = config.model;
      setError(null);
      setWarning(null);
      setSending(true);
      setEntries((current) => [
        ...current,
        {
          id: `u-${Date.now()}`,
          role: 'user',
          sources: [],
          text,
          time: '',
          toolCalls: [],
          truncated: false,
        },
      ]);

      // Claim the abort handle before any network call so Stop/background/
      // instance-switch also cancels the MCP handshake.
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        let mcp:
          | { endpoint: string; token: string; sessionId: string; tools: AiToolDefinition[] }
          | undefined;
        if (config.mcp.enabled && config.mcp.endpoint.length > 0 && config.mcp.token.length > 0) {
          try {
            const cached = mcpRef.current;
            const handshake =
              cached ??
              (await mcpHandshake(config.mcp.endpoint, config.mcp.token, controller.signal));
            mcpRef.current = handshake;
            mcp = {
              endpoint: config.mcp.endpoint,
              sessionId: handshake.sessionId,
              token: config.mcp.token,
              tools: filterAllowedTools(handshake.tools),
            };
          } catch (mcpError) {
            if (controller.signal.aborted) {
              return;
            }
            if (mcpError instanceof McpError && mcpError.kind === 'auth') {
              setError(t('ai.error.mcpAuth'));
              return;
            }
            setWarning(t('ai.error.mcp'));
          }
        }

        if (controller.signal.aborted) {
          return;
        }

        const output = await runReadOnlyAgent({
          apiKey: config.apiKey,
          instance: { id: serverId, name: server?.name ?? '' },
          mcp,
          model,
          question: text,
          signal: controller.signal,
        });
        // Stop / background / instance switch: never append partial output.
        if (controller.signal.aborted) {
          return;
        }
        if (mcp != null) {
          mcpRef.current = { sessionId: output.sessionId, tools: mcp.tools };
        }
        const now = new Date().toLocaleTimeString();
        const sources = output.toolExecutions
          .filter((execution) => execution.state === 'success')
          .map((execution) => t('ai.source', { instance: server?.name ?? '', time: now }));
        setEntries((current) => [
          ...current,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            sources: Array.from(new Set(sources)),
            text: output.text,
            time: now,
            toolCalls: output.toolExecutions.map((execution) => ({
              name: execution.name,
              params: execution.arguments.slice(0, 160),
              state: execution.state,
              stateLabel: execution.state === 'failed' ? t('ai.auditFailed') : t('ai.auditSuccess'),
            })),
            truncated: output.truncated,
          },
        ]);
      } catch (runError) {
        if (controller.signal.aborted) {
          return;
        }
        if (runError instanceof AgentError) {
          if (runError.kind === 'mcp') {
            setError(t('ai.error.mcpAuth'));
          } else {
            const kind = runError.message as
              'auth' | 'rate-limit' | 'network' | 'timeout' | 'bad-response';
            setError(t(`ai.error.${kind}`));
          }
        } else {
          setError(t('ai.error.generic'));
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setSending(false);
      }
    },
    [config, server?.name, serverId, t],
  );

  const submit = (text: string) => {
    const trimmed = text.trim();
    if (trimmed.length === 0 || sending) {
      return;
    }
    // Never ask for egress consent with an empty host/model configuration.
    if (config == null) {
      return;
    }
    if (config.model == null) {
      setError(t('ai.setupBody'));
      return;
    }
    setQuestion('');
    if (!consented) {
      setPending(trimmed);
      setConsentOpen(true);
      return;
    }
    void runQuestion(trimmed);
  };

  const allowOnce = () => {
    setConsentOpen(false);
    setConsented(true);
    const text = pending;
    setPending(null);
    if (text != null) {
      void runQuestion(text);
    }
  };

  const stop = () => {
    abortRef.current?.abort();
    setSending(false);
  };

  const header = (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: theme.spacing['2'],
        minHeight: layoutConfig.touchTargetMin,
      }}
    >
      <IconButton
        accessibilityLabel={t('ai.back')}
        icon={
          <ChevronLeftIcon
            color={theme.color['text.primary']}
            size={theme.iconSize.lg}
            strokeWidth={theme.borderWidth.iconStroke}
          />
        }
        onPress={() => router.back()}
        testID="ai-chat-back"
      />
      <ServerSwitchPill
        name={server?.name ?? ''}
        onPress={() => setSheetOpen(true)}
        online={session != null}
        testID="ai-chat-server-pill"
      />
      <View style={{ flex: 1 }} />
      <Button
        label={t('ai.audit')}
        onPress={() => router.push({ pathname: '/ai/audit', params: { serverId } })}
        testID="ai-chat-audit"
        variant="ghost"
      />
      <Button
        label={t('ai.settings')}
        onPress={() => router.push({ pathname: '/ai/settings', params: { serverId } })}
        testID="ai-chat-settings"
        variant="ghost"
      />
    </View>
  );

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <View
        style={{
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
      >
        {header}
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            justifyContent: 'space-between',
            paddingBottom: theme.spacing['2'],
          }}
        >
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('ai.title')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {config?.model != null
              ? t('ai.modelLine', { model: config.model.modelId })
              : t('ai.mcpOff')}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing['3'],
          paddingBottom: theme.spacing['4'],
          paddingHorizontal: theme.spacing.pageHorizontal,
        }}
        testID="ai-chat-scroll"
      >
        <Banner message={t('ai.readOnly')} testID="ai-read-only" tone="info" />

        {config != null && config.model == null ? (
          <Card testID="ai-setup">
            <View style={{ gap: theme.spacing['3'] }}>
              <Text
                style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
              >
                {t('ai.setupTitle')}
              </Text>
              <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.secondary'] }}>
                {t('ai.setupBody')}
              </Text>
              <Button
                fullWidth
                label={t('ai.setupAction')}
                onPress={() => router.push({ pathname: '/ai/settings', params: { serverId } })}
                testID="ai-setup-action"
              />
            </View>
          </Card>
        ) : null}

        {error != null ? <Banner message={error} testID="ai-chat-error" tone="danger" /> : null}
        {warning != null ? (
          <Banner message={warning} testID="ai-chat-warning" tone="warning" />
        ) : null}

        {entries.length === 0 ? (
          <Card testID="ai-empty">
            <View style={{ gap: theme.spacing['3'] }}>
              <Text
                style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
              >
                {t('ai.emptyTitle')}
              </Text>
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('ai.emptyBody')}
              </Text>
              <View style={{ gap: theme.spacing['2'] }}>
                {SUGGESTION_KEYS.map((key) => (
                  <Button
                    fullWidth
                    key={key}
                    label={t(key)}
                    onPress={() => submit(t(key))}
                    testID={`ai-suggest-${key.split('.').pop()}`}
                    variant="secondary"
                  />
                ))}
              </View>
            </View>
          </Card>
        ) : null}

        {entries.map((entry) => (
          <ChatBubble
            key={entry.id}
            role={entry.role}
            sources={entry.sources}
            text={entry.text}
            time={entry.time}
            toolCalls={entry.toolCalls}
            truncatedLabel={entry.truncated ? t('ai.truncated') : undefined}
            testID={`ai-entry-${entry.id}`}
          />
        ))}

        {sending ? (
          <Text
            style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
            testID="ai-thinking"
          >
            {t('ai.thinking')}
          </Text>
        ) : null}
      </ScrollView>

      <View
        style={{
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          gap: theme.spacing['2'],
          paddingBottom: insets.bottom + theme.spacing['2'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: theme.spacing['2'],
        }}
      >
        <TextField
          label={t('ai.inputLabel')}
          onChangeText={setQuestion}
          placeholder={t('ai.inputPlaceholder')}
          testID="ai-question"
          value={question}
        />
        <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
          {sending ? (
            <View style={{ flex: 1 }}>
              <Button
                fullWidth
                label={t('ai.stop')}
                onPress={stop}
                testID="ai-stop"
                variant="secondary"
              />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <Button
              disabled={sending || question.trim().length === 0}
              fullWidth
              label={t('ai.send')}
              onPress={() => submit(question)}
              testID="ai-send"
            />
          </View>
        </View>
      </View>

      <BottomSheet
        onClose={() => {
          setConsentOpen(false);
          setPending(null);
        }}
        title={t('ai.consentTitle')}
        testID="ai-consent"
        visible={consentOpen}
      >
        <View style={{ gap: theme.spacing['3'], paddingTop: theme.spacing['2'] }}>
          <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.secondary'] }}>
            {t('ai.consentBody', {
              host: hostOf(config?.model?.baseUrl ?? ''),
              model: config?.model?.modelId ?? '',
            })}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('ai.consentScope')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('ai.consentCost')}
          </Text>
          {pending != null ? (
            <Text
              style={{ ...textStyle(theme, 'body'), color: theme.color['text.primary'] }}
              testID="ai-consent-preview"
            >
              {t('ai.consentPreview', { text: pending.slice(0, 160) })}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
            <View style={{ flex: 1 }}>
              <Button
                fullWidth
                label={t('ai.notNow')}
                onPress={() => {
                  setConsentOpen(false);
                  setPending(null);
                }}
                testID="ai-consent-cancel"
                variant="secondary"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                fullWidth
                label={t('ai.allowOnce')}
                onPress={allowOnce}
                testID="ai-consent-allow"
              />
            </View>
          </View>
        </View>
      </BottomSheet>

      <SwitchServerSheet
        currentId={serverId}
        onAdd={() => {
          setSheetOpen(false);
          router.push('/servers/connect');
        }}
        onClose={() => setSheetOpen(false)}
        onSelect={(nextId) => {
          setActiveServerId(nextId);
          setSheetOpen(false);
          router.replace({ pathname: '/ai', params: { serverId: nextId } });
        }}
        onViewAll={() => {
          setSheetOpen(false);
          router.push('/servers');
        }}
        servers={serversQuery.data ?? []}
        visible={sheetOpen}
      />
    </View>
  );
}
