import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { compareByteSizes, formatCleanupSize } from '@/core/format/bytes';
import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Banner, Button, Card, ErrorState, IconButton, textStyle } from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { scanToolbox } from '../api/clean';
import type { CleanItem } from '../api/types';
import { cleanItemLabel, type ToolboxTranslate } from '../labels';
import { useToolboxStore } from '../store';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function ItemRows({ items, testIDPrefix }: { items: readonly CleanItem[]; testIDPrefix: string }) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const tr = t as unknown as ToolboxTranslate;
  return (
    <View style={{ gap: theme.spacing['2'] }}>
      {items.map((item, index) => (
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
          testID={`${testIDPrefix}-${index}`}
        >
          <Text
            numberOfLines={1}
            style={{
              ...textStyle(theme, 'body'),
              color: theme.color['text.primary'],
              flex: 1,
            }}
          >
            {cleanItemLabel(item, tr)}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {formatCleanupSize(item.size)}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function CleanResultScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const { session } = useServerSession(serverId);

  const storedLastRun = useToolboxStore((state) => state.lastRun);
  const storedScan = useToolboxStore((state) => state.scan);
  const ownerServerId = useToolboxStore((state) => state.serverId);
  const setScan = useToolboxStore((state) => state.setScan);
  // A result recorded on another panel is not this panel's result.
  const lastRun = ownerServerId === serverId ? storedLastRun : null;
  const scan = ownerServerId === serverId ? storedScan : null;

  const [rescanning, setRescanning] = useState(false);
  const [error, setError] = useState(false);

  const goBackToToolbox = () => {
    router.replace({ pathname: '/toolbox/disk-clean', params: { serverId } });
  };

  const runRescan = async () => {
    if (session == null) {
      return;
    }
    setError(false);
    setRescanning(true);
    try {
      setScan(await scanToolbox(session), serverId);
      router.replace({ pathname: '/toolbox/disk-clean', params: { serverId } });
    } catch {
      setError(true);
      setRescanning(false);
    }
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
        accessibilityLabel={t('toolbox.backToDiskClean')}
        icon={
          <ChevronLeftIcon
            color={theme.color['text.primary']}
            size={theme.iconSize.lg}
            strokeWidth={theme.borderWidth.iconStroke}
          />
        }
        onPress={goBackToToolbox}
        testID="clean-result-back"
      />
      <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
        {t('toolbox.resultTitle')}
      </Text>
    </View>
  );

  if (lastRun == null) {
    return (
      <View
        style={{
          backgroundColor: theme.color['bg.canvas'],
          flex: 1,
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
      >
        {header}
        <ErrorState
          actionLabel={t('toolbox.backToDiskClean')}
          message={t('toolbox.resultEmptyBody')}
          onAction={goBackToToolbox}
          testID="clean-result-missing"
          title={t('toolbox.resultEmptyTitle')}
        />
      </View>
    );
  }

  const comparison = compareByteSizes(lastRun.expectedBytes, lastRun.freedBytes);

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'] + layoutConfig.touchTargetMin,
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="clean-result-scroll"
      >
        {header}

        {error ? (
          <Banner message={t('toolbox.scanError')} testID="clean-result-error" tone="danger" />
        ) : null}

        {comparison.relation === 'less' ? (
          <Banner message={t('toolbox.resultLess')} testID="clean-result-less" tone="warning" />
        ) : null}

        <Card testID="clean-result-summary">
          <View style={{ gap: theme.spacing['3'] }}>
            <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
              <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                <Text
                  style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                >
                  {t('toolbox.resultExpected')}
                </Text>
                <Text
                  style={{ ...textStyle(theme, 'metricLarge'), color: theme.color['text.primary'] }}
                  testID="clean-result-expected"
                >
                  {formatCleanupSize(lastRun.expectedBytes)}
                </Text>
              </View>
              <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                <Text
                  style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                >
                  {t('toolbox.resultActual')}
                </Text>
                <Text
                  style={{ ...textStyle(theme, 'metricLarge'), color: theme.color['text.primary'] }}
                  testID="clean-result-actual"
                >
                  {formatCleanupSize(lastRun.freedBytes)}
                </Text>
              </View>
            </View>

            <View
              style={{
                alignItems: 'center',
                borderTopColor: theme.color['border.hairline'],
                borderTopWidth: theme.borderWidth.hairline,
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingTop: theme.spacing['3'],
              }}
            >
              <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.secondary'] }}>
                {t('toolbox.sent', { count: lastRun.sentCount })}
              </Text>
              <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.muted'] }}>
                {t('toolbox.resultRemaining')} · {formatCleanupSize(scan?.cleanableSize ?? lastRun.remainingBytes)}
              </Text>
            </View>

            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('toolbox.resultNote')}
            </Text>
          </View>
        </Card>

        {lastRun.skipped.length > 0 ? (
          <Card testID="clean-result-skipped">
            <View style={{ gap: theme.spacing['2'] }}>
              <Text
                style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
              >
                {t('toolbox.skipped')}
              </Text>
              <ItemRows items={lastRun.skipped} testIDPrefix="clean-result-skipped-item" />
            </View>
          </Card>
        ) : (
          <Banner message={t('toolbox.skippedNone')} testID="clean-result-skipped-none" tone="success" />
        )}

        {lastRun.changed.length > 0 ? (
          <Card testID="clean-result-changed">
            <View style={{ gap: theme.spacing['2'] }}>
              <Text
                style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
              >
                {t('toolbox.changedTitle')}
              </Text>
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
              >
                {t('toolbox.changed', { count: lastRun.changed.length })}
              </Text>
              <ItemRows items={lastRun.changed} testIDPrefix="clean-result-changed-item" />
            </View>
          </Card>
        ) : null}
      </ScrollView>

      <View
        style={{
          backgroundColor: theme.color['bg.surface'],
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          bottom: 0,
          flexDirection: 'row',
          gap: theme.spacing['3'],
          left: 0,
          paddingBottom: insets.bottom + theme.spacing['3'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: theme.spacing['3'],
          position: 'absolute',
          right: 0,
        }}
        testID="clean-result-bottom-bar"
      >
        <View style={{ flex: 1 }}>
          <Button
            fullWidth
            label={t('toolbox.backToDiskClean')}
            onPress={goBackToToolbox}
            testID="clean-result-done"
            variant="secondary"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            disabled={rescanning}
            fullWidth
            label={t('toolbox.rescan')}
            loading={rescanning}
            onPress={() => {
              void runRescan();
            }}
            testID="clean-result-rescan"
            variant="primary"
          />
        </View>
      </View>
    </View>
  );
}
