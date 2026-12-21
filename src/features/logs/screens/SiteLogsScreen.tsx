import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import type { StatusClass } from '@/core/logs/filter';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { EmptyState, SegmentedControl, Toast, textStyle } from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { useWebsites } from '@/features/websites/hooks/useWebsites';

import type { SiteLogType } from '../api/types';
import { LogPanel, type LineCount } from '../components/LogPanel';
import { filterLoadedLines, useSiteLogs } from '../hooks/useLogCenter';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Site error/access logs, fixed to one site and one instance. */
export function SiteLogsScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    siteId?: string | string[];
    logType?: string | string[];
  }>();
  const serverId = useActiveServerId(paramOf(params.serverId));
  const siteId = Number(paramOf(params.siteId) ?? 0);
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const [focused, setFocused] = useState(true);
  const [logType, setLogType] = useState<SiteLogType>(
    paramOf(params.logType) === 'access.log' ? 'access.log' : 'error.log',
  );
  const [lineCount, setLineCount] = useState<LineCount>(100);
  const [keyword, setKeyword] = useState('');
  const [statusClass, setStatusClass] = useState<StatusClass | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'danger' } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const websites = useWebsites(serverId, focused, false);
  const site = websites.list.find((item) => item.id === siteId) ?? null;
  const missing = websites.listQuery.isSuccess && site == null;

  useEffect(() => {
    setKeyword('');
    setStatusClass(null);
  }, [logType, serverId, siteId]);

  useEffect(() => {
    if (toast == null) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const logs = useSiteLogs(serverId, siteId, logType, lineCount, focused && !missing);
  const statusFilterVisible = logType === 'access.log';
  const filtered = useMemo(
    () => filterLoadedLines(logs.lines, keyword, statusFilterVisible ? statusClass : null),
    [keyword, logs.lines, statusClass, statusFilterVisible],
  );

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
          paddingBottom: insets.bottom + layoutConfig.touchTargetMin + theme.spacing['6'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        keyboardShouldPersistTaps="handled"
        testID="site-logs-scroll"
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={({ pressed }) => ({
            alignItems: 'center',
            alignSelf: 'flex-start',
            flexDirection: 'row',
            gap: theme.spacing['1'],
            minHeight: layoutConfig.touchTargetMin,
            opacity: pressed ? theme.opacity : 1,
          })}
          testID="site-logs-back"
        >
          <ChevronLeftIcon
            color={theme.color['brand.primary']}
            size={theme.iconSize.md}
            strokeWidth={theme.borderWidth.iconStroke}
          />
          <Text style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['brand.primary'] }}>
            {t('logs.site.back')}
          </Text>
        </Pressable>

        <View style={{ gap: theme.spacing['1'] }}>
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('logs.site.title')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('logs.site.subtitle', { domain: site?.primaryDomain ?? '' })}
          </Text>
        </View>

        {missing ? (
          <EmptyState
            description={t('logs.site.missingSiteBody')}
            testID="site-logs-missing"
            title={t('logs.site.missingSite')}
          />
        ) : (
          <>
            <SegmentedControl
              onChange={(value) => setLogType(value as SiteLogType)}
              options={[
                { label: t('logs.site.errors'), value: 'error.log' },
                { label: t('logs.site.access'), value: 'access.log' },
              ]}
              testID="site-logs-tabs"
              value={logType}
            />

            {logType === 'error.log' ? (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
                {t('logs.site.errorsNote')}
              </Text>
            ) : null}

            <LogPanel
              canLoadOlder={logs.canLoadOlder}
              keyword={keyword}
              lineCount={lineCount}
              lines={filtered}
              loadedCount={logs.lines.length}
              loadingOlder={logs.loadingOlder}
              onClearFilters={clearFilters}
              onCopy={() => {
                void copy();
              }}
              onKeywordChange={setKeyword}
              onLineCountChange={setLineCount}
              onLoadOlder={() => {
                void logs.loadOlder();
              }}
              onRetry={() => {
                void logs.refresh();
              }}
              onStatusClassChange={statusFilterVisible ? setStatusClass : undefined}
              refreshFailed={logs.refreshFailed}
              state={logs.state}
              statusClass={statusClass}
              testID="site-logs-panel"
              total={null}
              truncated={logs.truncated}
            />
          </>
        )}
      </ScrollView>

      {toast != null ? (
        <Toast message={toast.message} testID="site-logs-toast" tone={toast.tone} />
      ) : null}
    </View>
  );
}
