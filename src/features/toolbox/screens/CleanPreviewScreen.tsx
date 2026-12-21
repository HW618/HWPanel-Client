import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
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
  textStyle,
  useDangerConfirm,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { useServerSession } from '@/features/servers/hooks/useServerSession';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import { cleanToolbox, scanToolbox } from '../api/clean';
import { cleanItemLabel, type ToolboxTranslate } from '../labels';
import { cleanItemNeedsCaution, measureClean, revalidateSelection } from '../scan';
import { selectedItemsOf, useToolboxStore } from '../store';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function CleanPreviewScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const tr = t as unknown as ToolboxTranslate;
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const { session } = useServerSession(serverId);

  const scan = useToolboxStore((state) => state.scan);
  const ownerServerId = useToolboxStore((state) => state.serverId);
  const selectedKeys = useToolboxStore((state) => state.selectedKeys);
  const finishClean = useToolboxStore((state) => state.finishClean);

  const [acknowledged, setAcknowledged] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A scan produced on another panel must never be cleaned from this one.
  const ownedScan = ownerServerId === serverId ? scan : null;
  const selected = selectedItemsOf(ownedScan, selectedKeys);
  const expectedBytes = selected.reduce((sum, item) => sum + item.size, 0);
  const sizeText = formatCleanupSize(expectedBytes);
  const hasCaution = selected.some((item) => cleanItemNeedsCaution(item.type));

  const runClean = useCallback(async () => {
    if (session == null || ownedScan == null || selected.length === 0) {
      return;
    }
    setCleaning(true);
    setError(null);
    try {
      // Rescan first: the panel deletes by name and does not verify identity,
      // so an item whose size changed since the preview is never sent.
      const fresh = await scanToolbox(session);
      const { sent, changed } = revalidateSelection(ownedScan, fresh, selectedKeys);
      if (sent.length > 0) {
        await cleanToolbox(session, sent);
      }
      // `/toolbox/clean` returns null; only a rescan knows what was freed.
      const after = await scanToolbox(session);
      finishClean(after, { ...measureClean(sent, after), changed }, serverId);
      router.replace({ pathname: '/toolbox/clean/result', params: { serverId } });
    } catch {
      setCleaning(false);
      setError(t('toolbox.cleanFailed'));
    }
  }, [finishClean, ownedScan, router, selected.length, selectedKeys, serverId, session, t]);

  const askConfirm = () => {
    void confirm({
      cancelLabel: t('toolbox.cancel'),
      confirmLabel: t('toolbox.confirm'),
      description: t('toolbox.confirmDialogBody', {
        count: selected.length,
        size: sizeText,
      }),
      onConfirm: async () => {
        await runClean();
      },
      title: t('toolbox.confirmDialogTitle'),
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
        accessibilityLabel={t('toolbox.back')}
        icon={
          <ChevronLeftIcon
            color={theme.color['text.primary']}
            size={theme.iconSize.lg}
            strokeWidth={theme.borderWidth.iconStroke}
          />
        }
        onPress={() => router.back()}
        testID="clean-preview-back"
      />
      <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
        {t('toolbox.previewTitle')}
      </Text>
    </View>
  );

  if (selected.length === 0) {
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
          message={t('toolbox.previewMissing')}
          onAction={() => router.back()}
          testID="clean-preview-missing"
          title={t('toolbox.resultEmptyTitle')}
        />
      </View>
    );
  }

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'] + layoutConfig.touchTargetMin * 2,
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="clean-preview-scroll"
      >
        {header}

        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {t('toolbox.previewSubtitle')}
        </Text>

        <Banner message={t('toolbox.impact')} testID="clean-preview-impact" tone="danger" />

        {hasCaution ? (
          <Banner
            message={t('toolbox.impactCaution')}
            testID="clean-preview-caution"
            tone="warning"
          />
        ) : null}

        {error != null ? (
          <Banner message={error} testID="clean-preview-error" tone="danger" />
        ) : null}

        <Card testID="clean-preview-items">
          <View style={{ gap: theme.spacing['2'] }}>
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'space-between',
              }}
            >
              <Text
                style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
              >
                {t('toolbox.previewTotal', {
                  count: selected.length,
                  size: sizeText,
                })}
              </Text>
            </View>
            {selected.map((item, index) => (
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
                testID={`clean-preview-item-${index}`}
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
                <Text
                  style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                >
                  {formatCleanupSize(item.size)}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        <Card testID="clean-preview-acknowledge-card">
          <View style={{ gap: theme.spacing['2'] }}>
            <Checkbox
              checked={acknowledged}
              label={t('toolbox.acknowledge')}
              onChange={setAcknowledged}
              testID="clean-preview-acknowledge"
            />
            <Text
              style={{ ...textStyle(theme, 'caption'), color: theme.color['status.danger'] }}
            >
              {t('toolbox.dangerous')}
            </Text>
          </View>
        </Card>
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
        testID="clean-preview-bottom-bar"
      >
        <View style={{ flex: 1 }}>
          <Button
            disabled={cleaning}
            fullWidth
            label={t('toolbox.cancel')}
            onPress={() => router.back()}
            testID="clean-preview-cancel"
            variant="secondary"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            disabled={!acknowledged || cleaning}
            fullWidth
            label={cleaning ? t('toolbox.cleaning') : t('toolbox.confirm')}
            loading={cleaning}
            onPress={askConfirm}
            testID="clean-preview-confirm"
            variant="danger"
          />
        </View>
      </View>
    </View>
  );
}
