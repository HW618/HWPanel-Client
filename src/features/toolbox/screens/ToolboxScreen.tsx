import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCleanupSize } from '@/core/format/bytes';
import { panelErrorMessage } from '@/core/errors/message';
import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Banner,
  Button,
  Card,
  Checkbox,
  ErrorState,
  IconButton,
  Skeleton,
  Toast,
  textStyle,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { ServerSwitchPill } from '@/features/servers/components/ServerSwitchPill';
import { SwitchServerSheet } from '@/features/servers/components/SwitchServerSheet';
import { setActiveServerId, useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { SERVERS_QUERY_KEY, listServers } from '@/features/servers/api/serverRegistry';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { scanToolbox } from '../api/clean';
import type { CleanCategory } from '../api/types';
import { selectedItemsOf, useToolboxStore } from '../store';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function ToolboxScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const { server, session, sessionQuery } = useServerSession(serverId);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });

  const storeServerId = useToolboxStore((state) => state.serverId);
  const status = useToolboxStore((state) => state.status);
  const scan = useToolboxStore((state) => state.scan);
  const selectedKeys = useToolboxStore((state) => state.selectedKeys);
  const beginScan = useToolboxStore((state) => state.beginScan);
  const failScan = useToolboxStore((state) => state.failScan);
  const setScan = useToolboxStore((state) => state.setScan);
  const toggle = useToolboxStore((state) => state.toggle);

  // Only the panel that produced the scan may show or act on it.
  const scoped = storeServerId === serverId;
  const visibleStatus = scoped ? status : 'idle';
  const visibleScan = scoped ? scan : null;
  const visibleSelectedKeys = scoped ? selectedKeys : [];

  const [sheetOpen, setSheetOpen] = useState(false);
  const [error, setError] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const runScan = useCallback(async () => {
    if (session == null) {
      return;
    }
    setError(false);
    beginScan(serverId);
    try {
      setScan(serverId, await scanToolbox(session));
    } catch (error) {
      setError(true);
      failScan(serverId);
      setToast({
        message: panelErrorMessage(error, t('toolbox.scanError')),
        tone: 'danger',
      });
    }
  }, [beginScan, failScan, serverId, session, setScan, t]);

  const selected = selectedItemsOf(visibleScan, visibleSelectedKeys);
  const selectedSize = selected.reduce((sum, item) => sum + item.size, 0);
  const selectedCount = selected.length;

  const openPreview = () => {
    router.push({ pathname: '/toolbox/clean/preview', params: { serverId } });
  };

  const renderCategory = (category: CleanCategory, locked: boolean) => (
    <Card key={category.group} testID={`toolbox-category-${category.group}`}>
      <View style={{ gap: theme.spacing['2'] }}>
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            justifyContent: 'space-between',
          }}
        >
          <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
            {t(`toolbox.groups.${category.group}`)}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {formatCleanupSize(category.size)}
          </Text>
        </View>

        {category.items.map((item) =>
          locked ? (
            <View
              key={item.key}
              style={{
                alignItems: 'center',
                borderTopColor: theme.color['border.hairline'],
                borderTopWidth: theme.borderWidth.hairline,
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingTop: theme.spacing['2'],
              }}
              testID={`toolbox-locked-${category.group}-${item.name}`}
            >
              <Text
                numberOfLines={1}
                style={{
                  ...textStyle(theme, 'body'),
                  color: theme.color['text.subtle'],
                  flex: 1,
                }}
              >
                {item.label}
              </Text>
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
                {formatCleanupSize(item.size)}
              </Text>
            </View>
          ) : (
            <View
              key={item.key}
              style={{
                alignItems: 'center',
                borderTopColor: theme.color['border.hairline'],
                borderTopWidth: theme.borderWidth.hairline,
                flexDirection: 'row',
                paddingTop: theme.spacing['2'],
              }}
            >
              <Checkbox
                checked={visibleSelectedKeys.includes(item.key)}
                label={t('toolbox.selectItem', { name: item.label })}
                onChange={() => toggle(item.key)}
                testID={`toolbox-item-${item.key}`}
              />
              <View style={{ flex: 1 }} />
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {formatCleanupSize(item.size)}
              </Text>
            </View>
          ),
        )}
      </View>
    </Card>
  );

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'] + layoutConfig.touchTargetMin,
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="toolbox-scroll"
      >
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['2'],
            minHeight: layoutConfig.touchTargetMin,
          }}
        >
          <IconButton
            accessibilityLabel={t('toolbox.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.lg}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
            testID="toolbox-back"
          />
          <ServerSwitchPill
            name={server?.name ?? ''}
            onPress={() => setSheetOpen(true)}
            online={sessionQuery.error == null}
            testID="toolbox-server-pill"
          />
          <View style={{ flex: 1 }} />
          <IconButton
            accessibilityLabel={t('toolbox.refresh')}
            disabled={visibleStatus === 'scanning'}
            icon={
              <RefreshIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => {
              void runScan();
            }}
            testID="toolbox-refresh"
          />
        </View>

        <View style={{ gap: theme.spacing['1'] }}>
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('toolbox.title')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('toolbox.subtitle')}
          </Text>
        </View>

        <Banner message={t('toolbox.scanNote')} testID="toolbox-scan-note" tone="info" />

        {error ? (
          <ErrorState
            actionLabel={t('toolbox.retry')}
            message={t('toolbox.scanError')}
            onAction={() => {
              void runScan();
            }}
            testID="toolbox-error"
            title={t('toolbox.scanError')}
          />
        ) : null}

        {visibleStatus === 'idle' && !error ? (
          <Card testID="toolbox-idle">
            <View style={{ gap: theme.spacing['3'] }}>
              <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.secondary'] }}>
                {t('toolbox.scanNote')}
              </Text>
              <Button
                fullWidth
                label={t('toolbox.scan')}
                onPress={() => {
                  void runScan();
                }}
                testID="toolbox-scan"
              />
            </View>
          </Card>
        ) : null}

        {visibleStatus === 'scanning' ? (
          <View style={{ gap: theme.spacing['3'] }} testID="toolbox-scanning">
            <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.muted'] }}>
              {t('toolbox.scanning')}
            </Text>
            <Skeleton height={120} radius={theme.radius.lg} />
            <Skeleton height={120} radius={theme.radius.lg} />
          </View>
        ) : null}

        {visibleStatus === 'results' && visibleScan != null ? (
          <>
            <Card testID="toolbox-summary">
              <View style={{ gap: theme.spacing['1'] }}>
                <Text
                  style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
                  testID="toolbox-summary-text"
                >
                  {t('toolbox.summary', {
                    count: visibleScan.cleanableItems.length,
                    size: formatCleanupSize(visibleScan.cleanableSize),
                  })}
                </Text>
                {visibleScan.cleanableItems.length === 0 ? (
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['text.muted'],
                    }}
                    testID="toolbox-no-cleanable"
                  >
                    {t('toolbox.noCleanable')}
                  </Text>
                ) : null}
              </View>
            </Card>

            {visibleScan.cleanable.map((category) => renderCategory(category, false))}

            {visibleScan.locked.length > 0 ? (
              <View style={{ gap: theme.spacing['2'] }} testID="toolbox-locked">
                <Text
                  style={{
                    ...textStyle(theme, 'sectionTitle'),
                    color: theme.color['text.primary'],
                  }}
                >
                  {t('toolbox.locked')}
                </Text>
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {t('toolbox.lockedNote')}
                </Text>
                {visibleScan.locked.map((category) => renderCategory(category, true))}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {visibleStatus === 'results' && visibleScan != null ? (
        <View
          style={{
            backgroundColor: theme.color['bg.surface'],
            borderTopColor: theme.color['border.hairline'],
            borderTopWidth: theme.borderWidth.hairline,
            bottom: 0,
            gap: theme.spacing['2'],
            left: 0,
            paddingBottom: insets.bottom + theme.spacing['3'],
            paddingHorizontal: theme.spacing.pageHorizontal,
            paddingTop: theme.spacing['3'],
            position: 'absolute',
            right: 0,
          }}
          testID="toolbox-bottom-bar"
        >
          <Button
            disabled={selectedCount === 0}
            fullWidth
            label={t('toolbox.previewWith', {
              count: selectedCount,
              size: formatCleanupSize(selectedSize),
            })}
            onPress={openPreview}
            testID="toolbox-preview"
            variant="primary"
          />
        </View>
      ) : null}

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
          router.replace({ pathname: '/toolbox', params: { serverId: nextId } });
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
