import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  ErrorState,
  FeaturePageHeader,
  MonospaceCodeEditor,
  Skeleton,
  TextField,
  Toast,
  textStyle,
  type Tone,
} from '@/core/ui';

import {
  AI_MCP_QUERY_KEY,
  buildOnePanelMcpConfig,
  formatOnePanelMcpConfig,
  loadOnePanelMcpConnection,
} from '../api/mcp';

function paramOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

export function McpSettingsScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const serverId = paramOf(params.serverId);
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  const connectionQuery = useQuery({
    queryKey: AI_MCP_QUERY_KEY(serverId),
    queryFn: () => loadOnePanelMcpConnection(serverId),
    enabled: serverId.length > 0,
    retry: false,
  });

  const connection = connectionQuery.data;
  const config = useMemo(
    () => (connection == null ? null : buildOnePanelMcpConfig(connection)),
    [connection],
  );
  const maskedConfig = config == null ? '' : formatOnePanelMcpConfig(config, true);

  const copy = async () => {
    if (config == null || config.env.PANEL_ACCESS_TOKEN.length === 0) {
      return;
    }
    await Clipboard.setStringAsync(formatOnePanelMcpConfig(config, false));
    setToast({ message: t('ai.copied'), tone: 'success' });
    setTimeout(() => setToast(null), 2200);
  };

  return (
    <ScrollView
      contentContainerStyle={{
        gap: theme.spacing.cardGap,
        paddingBottom: insets.bottom + theme.spacing['6'],
        paddingHorizontal: theme.spacing.pageHorizontal,
        paddingTop: insets.top + theme.spacing['3'],
      }}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}
      testID="mcp-settings-scroll"
    >
      <FeaturePageHeader
        onBack={() => router.back()}
        subtitle={t('ai.security')}
        title={t('ai.mcpTitle')}
      />
      {connectionQuery.isError ? (
        <ErrorState
          actionLabel={t('logs.reload')}
          message={t('ai.loadFailed')}
          onAction={() => void connectionQuery.refetch()}
          title={t('ai.loadFailed')}
        />
      ) : null}
      {connectionQuery.isPending ? <Skeleton height={320} radius={theme.radius.lg} /> : null}
      {connection != null && config != null ? (
        <>
          <Card>
            <View style={{ gap: theme.spacing['3'] }}>
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['brand.primary'] }}>
                {t('ai.autoFilled')}
              </Text>
              <TextField
                editable={false}
                label={t('ai.mcpName')}
                onChangeText={() => undefined}
                testID="mcp-name"
                value={t('ai.mcpNameValue')}
              />
              <TextField
                editable={false}
                label={t('ai.host')}
                monospace
                onChangeText={() => undefined}
                testID="mcp-host"
                value={connection.host}
              />
              <TextField
                editable={false}
                label={t('ai.command')}
                monospace
                onChangeText={() => undefined}
                testID="mcp-command"
                value={config.command}
              />
              {connection.token != null ? (
                <TextField
                  editable={false}
                  label={t('ai.apiKey')}
                  onChangeText={() => undefined}
                  secureTextEntry
                  testID="mcp-api-key"
                  value={connection.token}
                />
              ) : (
                <Text
                  style={{
                    ...textStyle(theme, 'bodyMedium'),
                    color: theme.color['status.warningText'],
                  }}
                >
                  {t('ai.apiKeyMissing')}
                </Text>
              )}
            </View>
          </Card>
          <Text style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}>
            {t('ai.config')}
          </Text>
          <MonospaceCodeEditor editable={false} testID="mcp-config-preview" value={maskedConfig} />
          <Button
            disabled={connection.token == null}
            label={t('ai.copy')}
            onPress={() => void copy()}
            testID="mcp-copy-config"
          />
        </>
      ) : null}
      <Card>
        <View style={{ gap: theme.spacing['2'] }}>
          <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
            {t('ai.skills')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('ai.skillsBody')}
          </Text>
        </View>
      </Card>
      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </ScrollView>
  );
}
