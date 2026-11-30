import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Button, Card, Chip, ErrorState, IconButton, Skeleton, textStyle } from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';

import { useAppDetail } from '../hooks/useAppDetail';

function paramOf(value: string | string[] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value;
  return first ?? '';
}

export function AppDetailScreen() {
  const params = useLocalSearchParams<{
    appId?: string | string[];
    description?: string | string[];
    key?: string | string[];
    name?: string | string[];
    serverId?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const serverId = paramOf(params.serverId);
  const key = paramOf(params.key);
  const name = paramOf(params.name);
  const description = paramOf(params.description);
  const appId = Number(paramOf(params.appId));
  const [version, setVersion] = useState('');

  const { detailQuery, sessionQuery, versionsQuery } = useAppDetail(serverId, appId, key, version);
  const versions = useMemo(() => versionsQuery.data ?? [], [versionsQuery.data]);

  useEffect(() => {
    if (version.length === 0 && versions.length > 0) {
      setVersion(versions[0]!);
    }
  }, [version, versions]);

  const detail = detailQuery.data;
  const error = detailQuery.error ?? versionsQuery.error ?? sessionQuery.error;
  const loading = versionsQuery.isPending || (version.length === 0 && versionsQuery.isSuccess);
  const title = name || key;

  const refresh = () => {
    void versionsQuery.refetch();
    void detailQuery.refetch();
  };

  const startInstall = () => {
    if (version.length === 0) {
      return;
    }
    router.push({
      pathname: '/(tabs)/apps/catalog/[appId]/install',
      params: { appId: String(appId), key, name, serverId, version },
    });
  };

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="app-detail-scroll"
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
            accessibilityLabel={t('apps.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.lg}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
            testID="app-detail-back"
          />
          <View style={{ flex: 1 }} />
          <IconButton
            accessibilityLabel={t('apps.refresh')}
            icon={
              <RefreshIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={refresh}
            testID="app-detail-refresh"
          />
        </View>

        <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['3'] }}>
          <View
            style={{
              alignItems: 'center',
              backgroundColor: theme.color['brand.soft'],
              borderRadius: theme.radius.lg,
              height: theme.spacing['8'],
              justifyContent: 'center',
              width: theme.spacing['8'],
            }}
          >
            <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['brand.primary'] }}>
              {(title || key).slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1, gap: theme.spacing['1'] }}>
            <Text
              numberOfLines={2}
              style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}
            >
              {title}
            </Text>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {key}
            </Text>
          </View>
        </View>

        {error != null ? (
          <ErrorState
            actionLabel={t('apps.retry')}
            message={
              error instanceof PanelRequestError ? error.panelError.message : t('apps.detail.error')
            }
            onAction={refresh}
            testID="app-detail-error"
            title={t('apps.detail.error')}
          />
        ) : null}

        {loading && error == null ? (
          <View style={{ gap: theme.spacing['3'] }} testID="app-detail-loading">
            <Skeleton height={80} radius={theme.radius.lg} />
            <Skeleton height={160} radius={theme.radius.lg} />
          </View>
        ) : null}

        {versions.length > 0 ? (
          <Card>
            <Text
              style={{
                ...textStyle(theme, 'cardTitle'),
                color: theme.color['text.primary'],
                marginBottom: theme.spacing['2'],
              }}
            >
              {t('apps.detail.version')}
            </Text>
            <ScrollView
              contentContainerStyle={{ gap: theme.spacing['2'] }}
              horizontal
              showsHorizontalScrollIndicator={false}
              testID="app-version-rail"
            >
              {versions.map((item) => (
                <Chip
                  key={item}
                  label={item}
                  onPress={() => setVersion(item)}
                  selected={item === version}
                  testID={`app-version-${item}`}
                />
              ))}
            </ScrollView>
          </Card>
        ) : null}

        {detail != null ? (
          <Card testID="app-detail-description">
            <Text
              style={{
                ...textStyle(theme, 'cardTitle'),
                color: theme.color['text.primary'],
                marginBottom: theme.spacing['2'],
              }}
            >
              {t('apps.detail.description')}
            </Text>
            <Text
              style={{
                ...textStyle(theme, 'body'),
                color: theme.color['text.secondary'],
              }}
            >
              {description.length > 0 ? description : t('apps.detail.noDescription')}
            </Text>
            {detail.formFields.length > 0 ? (
              <Text
                style={{
                  ...textStyle(theme, 'caption'),
                  color: theme.color['text.muted'],
                  marginTop: theme.spacing['2'],
                }}
              >
                {t('apps.detail.paramCount', { count: detail.formFields.length })}
              </Text>
            ) : null}
          </Card>
        ) : null}
      </ScrollView>

      <View
        style={{
          backgroundColor: theme.color['bg.canvas'],
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          paddingBottom: insets.bottom + theme.spacing['3'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: theme.spacing['3'],
        }}
      >
        <Button
          disabled={version.length === 0 || detailQuery.isError}
          fullWidth
          label={t('apps.detail.install')}
          onPress={startInstall}
          testID="app-detail-install"
        />
      </View>
    </View>
  );
}
