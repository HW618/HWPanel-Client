import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Banner,
  Button,
  Card,
  ErrorState,
  IconButton,
  Skeleton,
  TextField,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { SERVERS_QUERY_KEY, listServers } from '@/features/servers/api/serverRegistry';
import { ServerSwitchPill } from '@/features/servers/components/ServerSwitchPill';
import { SwitchServerSheet } from '@/features/servers/components/SwitchServerSheet';
import { setActiveServerId, useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { McpError, mcpHandshake } from '../api/mcp';
import { ModelRequestError, chatCompletion } from '../api/model';
import { fetchPanelMcpStatus } from '../api/panelMcp';
import type { AiToolDefinition } from '../api/types';
import {
  deleteModelKey,
  loadMcpSettings,
  loadMcpToken,
  loadModelKey,
  loadModelSettings,
  saveMcpSettings,
  saveMcpToken,
  saveModelKey,
  saveModelSettings,
} from '../settings/settings';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function AiSettingsScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const { server, session } = useServerSession(serverId);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });

  const [loaded, setLoaded] = useState(false);
  const [baseUrl, setBaseUrl] = useState('');
  const [modelId, setModelId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [hasKey, setHasKey] = useState(false);

  const [mcpEndpoint, setMcpEndpoint] = useState('');
  const [mcpToken, setMcpToken] = useState('');
  const [hasToken, setHasToken] = useState(false);
  const [tools, setTools] = useState<AiToolDefinition[] | null>(null);

  const [savingModel, setSavingModel] = useState(false);
  const [savingMcp, setSavingMcp] = useState(false);
  const [testingModel, setTestingModel] = useState(false);
  const [testingMcp, setTestingMcp] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [mcpError, setMcpError] = useState<string | null>(null);
  const [modelOk, setModelOk] = useState<string | null>(null);
  const [mcpOk, setMcpOk] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const providerStatus = useQuery({
    enabled: session != null && server?.authMode !== 'api-key',
    queryFn: () => {
      if (session == null) {
        throw new Error('session is not ready');
      }
      return fetchPanelMcpStatus(session);
    },
    queryKey: [serverId, 'ai', 'mcp', 'status'],
    retry: false,
    staleTime: 15_000,
  });

  useEffect(() => {
    let active = true;
    // Drop the previous panel's connection test results and drafts.
    setTools(null);
    setModelOk(null);
    setMcpOk(null);
    setModelError(null);
    setMcpError(null);
    setApiKey('');
    setMcpToken('');
    void (async () => {
      const [model, key, mcp, token] = await Promise.all([
        loadModelSettings(),
        loadModelKey(),
        loadMcpSettings(serverId),
        loadMcpToken(serverId),
      ]);
      if (!active) {
        return;
      }
      setBaseUrl(model?.baseUrl ?? '');
      setModelId(model?.modelId ?? '');
      setHasKey(key != null && key.length > 0);
      setMcpEndpoint(mcp?.endpoint ?? '');
      setHasToken(token != null && token.length > 0);
      setLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, [serverId]);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const modelErrorText = (error: unknown): string => {
    if (error instanceof ModelRequestError) {
      return t(`ai.error.${error.kind}`);
    }
    return t('ai.error.generic');
  };

  const validateModel = (): boolean => {
    setModelError(null);
    if (!/^https?:\/\//i.test(baseUrl.trim())) {
      setModelError(t('ai.invalidUrl'));
      return false;
    }
    if (modelId.trim().length === 0) {
      setModelError(t('ai.invalidModel'));
      return false;
    }
    return true;
  };

  const saveModel = async () => {
    if (!validateModel()) {
      return;
    }
    setSavingModel(true);
    try {
      await saveModelSettings({ baseUrl: baseUrl.trim(), modelId: modelId.trim() });
      if (apiKey.trim().length > 0) {
        await saveModelKey(apiKey.trim());
        setHasKey(true);
        setApiKey('');
      }
      setToast({ message: t('ai.saved'), tone: 'success' });
    } catch {
      setModelError(t('ai.saveFailed'));
    } finally {
      setSavingModel(false);
    }
  };

  const testModel = async () => {
    if (!validateModel()) {
      return;
    }
    setModelOk(null);
    setTestingModel(true);
    const started = Date.now();
    try {
      const key = apiKey.trim().length > 0 ? apiKey.trim() : ((await loadModelKey()) ?? '');
      await chatCompletion({
        apiKey: key,
        baseUrl: baseUrl.trim(),
        maxTokens: 1,
        messages: [{ content: 'ping', role: 'user' }],
        modelId: modelId.trim(),
        timeoutMs: 15_000,
      });
      setModelOk(t('ai.modelOk', { ms: Date.now() - started }));
    } catch (error) {
      setModelError(modelErrorText(error));
    } finally {
      setTestingModel(false);
    }
  };

  const saveMcp = async () => {
    setMcpError(null);
    if (!/^https?:\/\//i.test(mcpEndpoint.trim())) {
      setMcpError(t('ai.invalidEndpoint'));
      return;
    }
    setSavingMcp(true);
    try {
      await saveMcpSettings(serverId, { enabled: true, endpoint: mcpEndpoint.trim() });
      if (mcpToken.trim().length > 0) {
        await saveMcpToken(serverId, mcpToken.trim());
        setHasToken(true);
        setMcpToken('');
      }
      setToast({ message: t('ai.saved'), tone: 'success' });
    } catch {
      setMcpError(t('ai.saveFailed'));
    } finally {
      setSavingMcp(false);
    }
  };

  const testMcp = async () => {
    setMcpError(null);
    setMcpOk(null);
    if (!/^https?:\/\//i.test(mcpEndpoint.trim())) {
      setMcpError(t('ai.invalidEndpoint'));
      return;
    }
    setTestingMcp(true);
    try {
      const token =
        mcpToken.trim().length > 0 ? mcpToken.trim() : ((await loadMcpToken(serverId)) ?? '');
      const handshake = await mcpHandshake(mcpEndpoint.trim(), token);
      setTools(handshake.tools);
      setMcpOk(
        t('ai.mcpOk', {
          server: handshake.serverName,
          tools: handshake.tools.length,
        }),
      );
    } catch (error) {
      if (error instanceof McpError && error.kind === 'auth') {
        setMcpError(t('ai.error.mcpAuth'));
      } else if (error instanceof McpError && error.kind === 'network') {
        setMcpError(t('ai.error.mcpNetwork'));
      } else {
        setMcpError(t('ai.error.mcpProtocol'));
      }
    } finally {
      setTestingMcp(false);
    }
  };

  const clearKey = () => {
    void confirm({
      cancelLabel: t('ai.cancel'),
      confirmLabel: t('ai.clear'),
      description: t('ai.clearKeyBody'),
      onConfirm: async () => {
        await deleteModelKey();
        setHasKey(false);
        setApiKey('');
        setToast({ message: t('ai.saved'), tone: 'success' });
      },
      title: t('ai.clearKeyTitle'),
      tone: 'danger',
    });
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
        testID="ai-settings-back"
      />
      <ServerSwitchPill
        name={server?.name ?? ''}
        onPress={() => setSheetOpen(true)}
        online={session != null}
        testID="ai-settings-server-pill"
      />
      <View style={{ flex: 1 }} />
    </View>
  );

  if (!loaded) {
    return (
      <View
        style={{
          backgroundColor: theme.color['bg.canvas'],
          flex: 1,
          gap: theme.spacing['3'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="ai-settings-loading"
      >
        {header}
        <Skeleton height={160} radius={theme.radius.lg} />
        <Skeleton height={200} radius={theme.radius.lg} />
      </View>
    );
  }

  const panelStatus = providerStatus.data ?? null;

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        keyboardShouldPersistTaps="handled"
        testID="ai-settings-scroll"
      >
        {header}

        <View style={{ gap: theme.spacing['1'] }}>
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('ai.settingsTitle')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('ai.settingsSubtitle')}
          </Text>
        </View>

        <Banner message={t('ai.boundary')} testID="ai-boundary" tone="info" />

        <Card testID="ai-model-card">
          <View style={{ gap: theme.spacing['3'] }}>
            <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
              {t('ai.modelSection')}
            </Text>
            <TextField
              autoCapitalize="none"
              hint={t('ai.baseUrlHint')}
              label={t('ai.baseUrl')}
              onChangeText={setBaseUrl}
              placeholder="https://api.example.com/v1"
              testID="ai-base-url"
              value={baseUrl}
            />
            <TextField
              label={t('ai.modelId')}
              onChangeText={setModelId}
              placeholder="gpt-4o-mini"
              testID="ai-model-id"
              value={modelId}
            />
            <TextField
              hint={hasKey ? t('ai.apiKeyHint') : undefined}
              label={t('ai.apiKey')}
              onChangeText={setApiKey}
              secureTextEntry
              testID="ai-api-key"
              value={apiKey}
            />
            {modelError != null ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.danger'] }}
                testID="ai-model-error"
              >
                {modelError}
              </Text>
            ) : null}
            {modelOk != null ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.successText'] }}
                testID="ai-model-ok"
              >
                {modelOk}
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
              <View style={{ flex: 1 }}>
                <Button
                  disabled={savingModel}
                  fullWidth
                  label={testingModel ? t('ai.testing') : t('ai.testModel')}
                  loading={testingModel}
                  onPress={() => {
                    void testModel();
                  }}
                  testID="ai-test-model"
                  variant="secondary"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  disabled={testingModel}
                  fullWidth
                  label={t('ai.saveModel')}
                  loading={savingModel}
                  onPress={() => {
                    void saveModel();
                  }}
                  testID="ai-save-model"
                />
              </View>
            </View>
            {hasKey ? (
              <Button
                fullWidth
                label={t('ai.clearKey')}
                onPress={clearKey}
                testID="ai-clear-key"
                variant="ghost"
              />
            ) : null}
          </View>
        </Card>

        <Card testID="ai-mcp-card">
          <View style={{ gap: theme.spacing['3'] }}>
            <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
              {t('ai.mcpSection')}
            </Text>

            {server?.authMode === 'api-key' ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                testID="ai-mcp-session-note"
              >
                {t('ai.mcpSessionOnly')}
              </Text>
            ) : null}

            {providerStatus.isPending && server?.authMode !== 'api-key' ? (
              <Skeleton height={48} radius={theme.radius.sm} />
            ) : null}

            {providerStatus.isError ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                testID="ai-mcp-status-unavailable"
              >
                {t('ai.mcpSessionOnly')}
              </Text>
            ) : null}

            {panelStatus != null ? (
              <View style={{ gap: theme.spacing['1'] }} testID="ai-mcp-status">
                <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.primary'] }}>
                  {t('ai.mcpStatus')} ·{' '}
                  {panelStatus.ready
                    ? t('ai.mcpRunning')
                    : panelStatus.installed
                      ? t('ai.mcpStopped')
                      : t('ai.mcpNotInstalled')}
                </Text>
                {panelStatus.endpoint.length > 0 ? (
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                  >
                    {panelStatus.endpoint}
                  </Text>
                ) : null}
                {panelStatus.reason.length > 0 ? (
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                  >
                    {panelStatus.reason}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <TextField
              autoCapitalize="none"
              hint={t('ai.mcpEndpointHint')}
              label={t('ai.mcpEndpoint')}
              onChangeText={setMcpEndpoint}
              placeholder="http://192.168.1.10:23888/mcp"
              testID="ai-mcp-endpoint"
              value={mcpEndpoint}
            />
            <TextField
              hint={hasToken ? t('ai.mcpTokenHint') : undefined}
              label={t('ai.mcpToken')}
              onChangeText={setMcpToken}
              secureTextEntry
              testID="ai-mcp-token"
              value={mcpToken}
            />

            {mcpError != null ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.danger'] }}
                testID="ai-mcp-error"
              >
                {mcpError}
              </Text>
            ) : null}
            {mcpOk != null ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.successText'] }}
                testID="ai-mcp-ok"
              >
                {mcpOk}
              </Text>
            ) : null}

            {tools != null ? (
              <View style={{ gap: theme.spacing['1'] }} testID="ai-mcp-tools">
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {t('ai.mcpTools')}
                </Text>
                <Text style={{ ...textStyle(theme, 'code'), color: theme.color['text.secondary'] }}>
                  {tools.length > 0 ? tools.map((tool) => tool.name).join('\n') : t('ai.noTools')}
                </Text>
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
              <View style={{ flex: 1 }}>
                <Button
                  disabled={savingMcp}
                  fullWidth
                  label={testingMcp ? t('ai.testing') : t('ai.testMcp')}
                  loading={testingMcp}
                  onPress={() => {
                    void testMcp();
                  }}
                  testID="ai-test-mcp"
                  variant="secondary"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  disabled={testingMcp}
                  fullWidth
                  label={t('ai.saveMcp')}
                  loading={savingMcp}
                  onPress={() => {
                    void saveMcp();
                  }}
                  testID="ai-save-mcp"
                />
              </View>
            </View>
          </View>
        </Card>

        {providerStatus.isError && server?.authMode !== 'api-key' ? (
          <ErrorState
            actionLabel={t('ai.retry')}
            message={t('ai.mcpSessionOnly')}
            onAction={() => {
              void providerStatus.refetch();
            }}
            testID="ai-mcp-error-state"
            title={t('ai.mcpStatus')}
          />
        ) : null}
      </ScrollView>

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
          router.replace({ pathname: '/ai/settings', params: { serverId: nextId } });
        }}
        onViewAll={() => {
          setSheetOpen(false);
          router.push('/servers');
        }}
        servers={serversQuery.data ?? []}
        visible={sheetOpen}
      />

      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
