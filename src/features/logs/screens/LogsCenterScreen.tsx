import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import type { StatusClass } from '@/core/logs/filter';
import { FeatureBackLink } from '@/core/navigation/FeatureBackLink';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Button, Card, FilterChipRail, Toast, textStyle } from '@/core/ui';
import { SERVERS_QUERY_KEY, listServers } from '@/features/servers/api/serverRegistry';
import { ServerSwitchPill } from '@/features/servers/components/ServerSwitchPill';
import { SwitchServerSheet } from '@/features/servers/components/SwitchServerSheet';
import { setActiveServerId, useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { BatchBanSheet } from '@/features/toolbox/fail2ban/components/BatchBanSheet';
import { useWebsites } from '@/features/websites/hooks/useWebsites';

import type { LogSourceId, SiteLogType } from '../api/types';
import { LogPanel, type LineCount } from '../components/LogPanel';
import { filterLoadedLines, useLogCenter, useSiteLogs } from '../hooks/useLogCenter';

const SOURCES = [
  { fieldKey: 'logs.fields.panelOps', id: 'panel-ops', labelKey: 'logs.sources.panelOps' },
  { fieldKey: 'logs.fields.panelLogin', id: 'panel-login', labelKey: 'logs.sources.panelLogin' },
  { fieldKey: 'logs.fields.runtimeCore', id: 'runtime-core', labelKey: 'logs.sources.runtimeCore' },
  {
    fieldKey: 'logs.fields.runtimeAgent',
    id: 'runtime-agent',
    labelKey: 'logs.sources.runtimeAgent',
  },
  { fieldKey: 'logs.fields.host', id: 'host', labelKey: 'logs.sources.host' },
  { fieldKey: 'logs.fields.sshLogin', id: 'ssh-login', labelKey: 'logs.sources.sshLogin' },
  { fieldKey: 'logs.fields.siteErrors', id: 'site-errors', labelKey: 'logs.sources.siteErrors' },
  { fieldKey: 'logs.fields.siteAccess', id: 'site-access', labelKey: 'logs.sources.siteAccess' },
] as const;

type CenterSource = 'panel-ops' | 'panel-login' | 'runtime-core' | 'runtime-agent' | 'host' | 'ssh-login';

function isSiteSource(source: LogSourceId): source is 'site-errors' | 'site-access' {
  return source === 'site-errors' || source === 'site-access';
}

function centerSourceOf(source: LogSourceId): CenterSource {
  return isSiteSource(source) ? 'panel-ops' : source;
}

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Unified log centre: eight sources, never cross-source or cross-instance. */
export function LogsCenterScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[]; source?: string | string[] }>();
  const serverId = useActiveServerId(paramOf(params.serverId));
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const [focused, setFocused] = useState(true);
  const [source, setSource] = useState<LogSourceId>('panel-ops');
  const [selectedSiteId, setSelectedSiteId] = useState<number | null>(null);
  const [lineCount, setLineCount] = useState<LineCount>(50);
  const [keyword, setKeyword] = useState('');
  const [statusClass, setStatusClass] = useState<StatusClass | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'danger' } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const initialSource = paramOf(params.source);
  useEffect(() => {
    const match = SOURCES.find((item) => item.id === initialSource);
    if (match != null) {
      setSource(match.id);
    }
  }, [initialSource]);

  // Instance isolation: switching panels clears filters, picks and loaded lines.
  useEffect(() => {
    setKeyword('');
    setStatusClass(null);
    setSelectedSiteId(null);
    setBatchOpen(false);
  }, [serverId]);

  useEffect(() => {
    if (toast == null) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const isSite = isSiteSource(source);
  const siteLogType: SiteLogType = source === 'site-errors' ? 'error.log' : 'access.log';
  const websites = useWebsites(serverId, focused && isSite, false);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });
  const servers = serversQuery.data ?? [];
  const server = servers.find((item) => item.id === serverId);

  useEffect(() => {
    const first = websites.list[0];
    if (isSite && selectedSiteId == null && first != null) {
      setSelectedSiteId(first.id);
    }
  }, [isSite, selectedSiteId, websites.list]);

  const center = useLogCenter(serverId, centerSourceOf(source), lineCount, focused && !isSite);
  const siteLogs = useSiteLogs(
    serverId,
    selectedSiteId ?? 0,
    siteLogType,
    lineCount,
    focused && isSite,
  );

  const active = isSite ? siteLogs : center;
  const rawLines = isSite ? siteLogs.lines : center.lines;
  const statusFilterVisible = source === 'site-access';
  const filtered = useMemo(
    () => filterLoadedLines(rawLines, keyword, statusFilterVisible ? statusClass : null),
    [keyword, rawLines, statusClass, statusFilterVisible],
  );

  const sourceMeta = SOURCES.find((item) => item.id === source)!;

  const copy = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(filtered.join('\n'));
      setToast({ message: t('logs.copied', { count: filtered.length }), tone: 'success' });
    } catch {
      setToast({ message: t('logs.copyFailed'), tone: 'danger' });
    }
  }, [filtered, t]);

  const clearFilters = useCallback(() => {
    setKeyword('');
    setStatusClass(null);
  }, []);

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + layoutConfig.tabBarHeight + theme.spacing['6'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        keyboardShouldPersistTaps="handled"
        testID="logs-scroll"
      >
        <FeatureBackLink pageId="logs" testID="logs-back-to-overview" />

        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['2'],
            minHeight: layoutConfig.touchTargetMin,
          }}
        >
          <ServerSwitchPill
            name={server?.name ?? t('logs.title')}
            onPress={() => setSheetOpen(true)}
            online
            testID="logs-server-pill"
          />
          <View style={{ flex: 1 }} />
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('logs.title')}
          </Text>
        </View>

        <Card testID="logs-notice">
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('logs.notice')}
          </Text>
        </Card>

        <FilterChipRail
          onChange={(value) => setSource(value as LogSourceId)}
          options={SOURCES.map((item) => ({ label: t(item.labelKey), value: item.id }))}
          testID="logs-source"
          value={source}
        />

        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
          {t(sourceMeta.fieldKey)}
        </Text>

        {isSite ? (
          websites.list.length === 0 ? (
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('logs.siteEmpty')}
            </Text>
          ) : (
            <View style={{ gap: theme.spacing['2'] }}>
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('logs.sitePicker')}
              </Text>
              <FilterChipRail
                onChange={(value) => setSelectedSiteId(Number(value))}
                options={websites.list.map((site) => ({
                  label: site.primaryDomain,
                  value: String(site.id),
                }))}
                testID="logs-site-picker"
                value={selectedSiteId == null ? undefined : String(selectedSiteId)}
              />
            </View>
          )
        ) : null}

        <LogPanel
          canLoadOlder={active.canLoadOlder}
          keyword={keyword}
          lineCount={lineCount}
          lines={filtered}
          loadedCount={rawLines.length}
          loadingOlder={active.loadingOlder}
          onClearFilters={clearFilters}
          onCopy={() => {
            void copy();
          }}
          onKeywordChange={setKeyword}
          onLineCountChange={setLineCount}
          onLoadOlder={() => {
            void active.loadOlder();
          }}
          onRetry={() => {
            void active.refresh();
          }}
          onStatusClassChange={statusFilterVisible ? setStatusClass : undefined}
          refreshFailed={active.refreshFailed}
          state={active.state}
          statusClass={statusClass}
          testID="logs-panel"
          total={isSite ? null : center.total}
          truncated={active.truncated}
        />

        {source === 'ssh-login' && center.sshFailures.length > 0 ? (
          <Card testID="logs-ssh-failures">
            <View style={{ gap: theme.spacing['2'] }}>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                }}
              >
                <Text
                  style={{
                    ...textStyle(theme, 'sectionTitle'),
                    color: theme.color['text.primary'],
                  }}
                >
                  {t('logs.sshFailures.title')}
                </Text>
                <Button
                  label={t('logs.sshFailures.batch')}
                  onPress={() => setBatchOpen(true)}
                  testID="logs-batch-ban"
                  variant="secondary"
                />
              </View>
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('logs.sshFailures.body')}
              </Text>
              {center.sshFailures.map((failure, index) => (
                <View
                  key={failure.address}
                  style={{
                    alignItems: 'center',
                    borderTopColor: theme.color['border.hairline'],
                    borderTopWidth: theme.borderWidth.hairline,
                    flexDirection: 'row',
                    gap: theme.spacing['2'],
                    paddingTop: theme.spacing['2'],
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{ ...textStyle(theme, 'code'), color: theme.color['text.primary'] }}
                    >
                      {failure.address}
                    </Text>
                    <Text
                      style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                    >
                      {t('logs.sshFailures.meta', { date: failure.date, user: failure.user })}
                    </Text>
                  </View>
                  <Button
                    label={t('logs.sshFailures.ban')}
                    onPress={() =>
                      router.push({
                        pathname: '/toolbox/fail2ban',
                        params: { addIp: failure.address, serverId },
                      })
                    }
                    testID={`logs-ban-${index}`}
                    variant="secondary"
                  />
                </View>
              ))}
            </View>
          </Card>
        ) : null}

        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
          {t('logs.scope', {
            count: rawLines.length,
            source: t(sourceMeta.labelKey),
          })}
        </Text>
      </ScrollView>

      <BatchBanSheet
        onClose={() => setBatchOpen(false)}
        serverId={serverId}
        visible={batchOpen}
      />

      <SwitchServerSheet
        currentId={serverId}
        onAdd={() => setSheetOpen(false)}
        onClose={() => setSheetOpen(false)}
        onSelect={(nextId) => {
          setSheetOpen(false);
          setActiveServerId(nextId);
        }}
        onViewAll={() => setSheetOpen(false)}
        servers={servers}
        visible={sheetOpen}
      />

      {toast != null ? <Toast message={toast.message} testID="logs-toast" tone={toast.tone} /> : null}
    </View>
  );
}
