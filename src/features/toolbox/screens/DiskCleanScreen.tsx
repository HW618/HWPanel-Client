import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCleanupSize } from '@/core/format/bytes';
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
  StatusChip,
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
import { cleanItemLabel, cleanItemTag, type ToolboxTranslate } from '../labels';
import { selectedItemsOf, useToolboxStore } from '../store';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function DiskCleanScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const tr = t as unknown as ToolboxTranslate;
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const { server, session, sessionQuery } = useServerSession(serverId);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });

  const status = useToolboxStore((state) => state.status);
  const scan = useToolboxStore((state) => state.scan);
  const selectedKeys = useToolboxStore((state) => state.selectedKeys);
  const beginScan = useToolboxStore((state) => state.beginScan);
  const failScan = useToolboxStore((state) => state.failScan);
  const setScan = useToolboxStore((state) => state.setScan);
  const clearScan = useToolboxStore((state) => state.clearScan);
  const toggle = useToolboxStore((state) => state.toggle);
  const ownerServerId = useToolboxStore((state) => state.serverId);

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

  // A scan belongs to the panel that produced it; switching panels drops it
  // instead of showing (and later cleaning) the previous panel's items.
  useEffect(() => {
    if (ownerServerId != null && ownerServerId !== serverId) {
      clearScan();
    }
  }, [clearScan, ownerServerId, serverId]);

  const runScan = useCallback(async () => {
    if (session == null) {
      return;
    }
    setError(false);
    beginScan(serverId);
    try {
      setScan(await scanToolbox(session), serverId);
    } catch {
      setError(true);
      failScan();
      setToast({ message: t('toolbox.scanError'), tone: 'danger' });
    }
  }, [beginScan, failScan, serverId, session, setScan, t]);

  const selected = selectedItemsOf(ownerServerId === serverId ? scan : null, selectedKeys);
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

        {category.items.map((item) => {
          const label = cleanItemLabel(item, tr);
          const tag = cleanItemTag(item);
          return locked ? (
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
                {label}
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
                gap: theme.spacing['2'],
                paddingTop: theme.spacing['2'],
              }}
              testID={`toolbox-row-${item.key}`}
            >
              <Checkbox
                checked={selectedKeys.includes(item.key)}
                label={t('toolbox.selectItem', { name: label })}
                onChange={() => toggle(item.key)}
                testID={`toolbox-item-${item.key}`}
              />
              <View style={{ flex: 1 }} />
              {tag != null ? (
                <StatusChip
                  label={t(tag.key)}
                  testID={`toolbox-tag-${item.key}`}
                  tone={tag.tone}
                />
              ) : null}
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {formatCleanupSize(item.size)}
              </Text>
            </View>
          );
        })}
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
            {t('toolbox.cleanTitle')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('toolbox.cleanSubtitle')}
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

        {status === 'idle' && !error ? (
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

        {status === 'scanning' ? (
          <View style={{ gap: theme.spacing['3'] }} testID="toolbox-scanning">
            <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.muted'] }}>
              {t('toolbox.scanning')}
            </Text>
            <Skeleton height={120} radius={theme.radius.lg} />
            <Skeleton height={120} radius={theme.radius.lg} />
          </View>
        ) : null}

        {status === 'results' && scan != null ? (
          <>
            <Card testID="toolbox-summary">
              <View style={{ gap: theme.spacing['1'] }}>
                <Text
                  style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
                  testID="toolbox-summary-text"
                >
                  {t('toolbox.summary', {
                    count: scan.cleanableItems.length,
                    size: formatCleanupSize(scan.cleanableSize),
                  })}
                </Text>
                {scan.cleanableItems.length === 0 ? (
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

            {scan.cleanable.map((category) => renderCategory(category, false))}

            {scan.locked.length > 0 ? (
              <View style={{ gap: theme.spacing['2'] }} testID="toolbox-locked">
                <Text
                  style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}
                >
                  {t('toolbox.locked')}
                </Text>
                <Text
                  style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                >
                  {t('toolbox.lockedNote')}
                </Text>
                {scan.locked.map((category) => renderCategory(category, true))}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {status === 'results' && scan != null ? (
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
          router.replace({ pathname: '/toolbox/disk-clean', params: { serverId: nextId } });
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
