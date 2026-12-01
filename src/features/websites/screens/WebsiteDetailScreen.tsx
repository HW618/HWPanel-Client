import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useTranslation } from '@/core/i18n';
import { sslStatus, websiteStatus } from '@/core/status';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Card,
  ErrorState,
  IconButton,
  KeyValueCard,
  MiniProgressBar,
  Skeleton,
  StatusChip,
  textStyle,
  toneColors,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';

import { isProxyRuleEditable, sortProxyRules } from '../formValidation';
import { formatSslDate, websiteTypeLabel, type WebsiteTranslate } from '../labels';
import { useProxyRules } from '../hooks/useProxyRules';
import { useWebsiteDetail } from '../hooks/useWebsiteDetail';

const SSL_BAR_DAYS = 90;

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** 09c — read-only website detail (no edit, start/stop, delete or renewal). */
export function WebsiteDetailScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    siteId?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const tr = t as unknown as WebsiteTranslate;
  const insets = useSafeAreaInsets();

  const serverId = paramOf(params.serverId) ?? '';
  const siteId = Number(paramOf(params.siteId) ?? '0');
  const [focused, setFocused] = useState(true);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const { detail, detailQuery, domains, hasSsl, listQuery, refresh, ssl, sslQuery, summary } =
    useWebsiteDetail(serverId, siteId, focused);
  const type = detail?.type || summary?.type || '';
  const proxy = useProxyRules(serverId, siteId, focused && type === 'proxy');
  const sortedRules = useMemo(() => sortProxyRules(proxy.rules), [proxy.rules]);

  const back = () => router.back();

  const header = (title: string) => (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: theme.spacing['2'],
        minHeight: layoutConfig.touchTargetMin,
      }}
    >
      <IconButton
        accessibilityLabel={t('websites.back')}
        icon={
          <ChevronLeftIcon
            color={theme.color['text.primary']}
            size={theme.iconSize.md}
            strokeWidth={theme.borderWidth.iconStroke}
          />
        }
        onPress={back}
        testID="website-detail-back"
      />
      <Text
        numberOfLines={1}
        style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'], flex: 1 }}
      >
        {title}
      </Text>
      <IconButton
        accessibilityLabel={t('websites.refresh')}
        icon={
          <RefreshIcon
            color={theme.color['text.primary']}
            size={theme.iconSize.md}
            strokeWidth={theme.borderWidth.iconStroke}
          />
        }
        onPress={() => {
          void refresh();
        }}
        testID="website-detail-refresh"
      />
    </View>
  );

  const gone = listQuery.isSuccess && summary == null && detailQuery.isError;
  const error = detailQuery.error;

  if (gone) {
    return (
      <View
        style={{
          backgroundColor: theme.color['bg.canvas'],
          flex: 1,
          justifyContent: 'center',
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top,
        }}
      >
        <Card>
          <ErrorState
            actionLabel={t('websites.back')}
            message={t('websites.detail.goneBody')}
            onAction={back}
            title={t('websites.detail.goneTitle')}
          />
        </Card>
      </View>
    );
  }

  if (error != null && detail == null) {
    return (
      <View
        style={{
          backgroundColor: theme.color['bg.canvas'],
          flex: 1,
          justifyContent: 'center',
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top,
        }}
      >
        <Card>
          <ErrorState
            actionLabel={t('websites.retry')}
            message={
              error instanceof PanelRequestError
                ? error.panelError.message
                : t('websites.detail.errorBody')
            }
            onAction={() => {
              void refresh();
            }}
            secondaryLabel={t('websites.back')}
            onSecondary={back}
            title={t('websites.detail.errorTitle')}
          />
        </Card>
      </View>
    );
  }

  const domain = detail?.primaryDomain || summary?.primaryDomain || '';
  const title = detail?.alias || summary?.alias || domain || t('websites.title');
  const status = websiteStatus(detail?.status ?? summary?.status ?? '');
  const runtime = detail?.runtimeName || detail?.appName || summary?.runtimeName || '';
  const daysLeft = ssl?.daysLeft ?? summary?.sslDaysLeft ?? null;
  const sslState = sslStatus(daysLeft);
  const sslTone = toneColors(theme, sslState.tone);
  const percent =
    daysLeft == null ? 0 : Math.max(0, Math.min(100, (daysLeft / SSL_BAR_DAYS) * 100));

  const certRows = [
    { label: t('websites.detail.issuer'), value: ssl?.provider ?? '' },
    { label: t('websites.detail.startDate'), value: formatSslDate(ssl?.startDate ?? '') },
    { label: t('websites.detail.expireDate'), value: formatSslDate(ssl?.expireDate ?? '') },
  ].filter((row) => row.value.length > 0);

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['4'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="website-detail-scroll"
      >
        {header(title)}

        {detail == null && summary == null && detailQuery.isLoading ? (
          <View style={{ gap: theme.spacing.cardGap }} testID="website-detail-loading">
            <Skeleton height={120} radius={theme.radius.lg} />
            <Skeleton height={160} radius={theme.radius.lg} />
            <Skeleton height={140} radius={theme.radius.lg} />
          </View>
        ) : null}

        {detail != null || summary != null ? (
          <>
            <Card testID="website-status-card">
              <View style={{ gap: theme.spacing['2'] }}>
                <View
                  style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      ...textStyle(theme, 'cardTitle'),
                      color: theme.color['text.primary'],
                      flex: 1,
                    }}
                  >
                    {domain}
                  </Text>
                  <StatusChip
                    label={t(`status.website.${status.labelKey}`)}
                    testID="website-detail-status"
                    tone={status.tone}
                  />
                </View>
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {websiteTypeLabel(type, tr)}
                  {runtime.length > 0 ? ` · ${runtime}` : ''}
                </Text>
                {detail?.remark != null && detail.remark.length > 0 ? (
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}
                  >
                    {detail.remark}
                  </Text>
                ) : null}
              </View>
            </Card>

            <KeyValueCard
              rows={[
                {
                  label: t('websites.detail.domains'),
                  value:
                    domains.length > 0 ? domains.map((item) => item.domain).join(', ') : domain,
                },
                {
                  label: t('websites.detail.ports'),
                  value: domains.map((item) => String(item.port)).join(', '),
                },
                type === 'proxy'
                  ? { label: t('websites.detail.proxy'), value: detail?.proxy ?? '' }
                  : {
                      label: t('websites.detail.site'),
                      value: detail?.siteDir || detail?.sitePath || summary?.sitePath || '',
                    },
              ].filter((row) => row.value.length > 0)}
              testID="website-info-card"
            />

            {type === 'proxy' ? (
              <Card testID="website-proxy-rules">
                <View style={{ gap: theme.spacing['2'] }}>
                  <Text
                    style={{
                      ...textStyle(theme, 'cardTitle'),
                      color: theme.color['text.primary'],
                    }}
                  >
                    {t('websites.detail.rulesTitle')}
                  </Text>
                  {proxy.query.isLoading && proxy.rules.length === 0 ? (
                    <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                      {t('websites.detail.rulesLoading')}
                    </Text>
                  ) : null}
                  {!proxy.query.isLoading && proxy.rules.length === 0 ? (
                    <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                      {t('websites.detail.rulesEmpty')}
                    </Text>
                  ) : null}
                  {sortedRules.map((rule, index) => (
                    <Pressable
                      accessibilityLabel={`${rule.match} ${rule.proxyPass}`}
                      accessibilityRole="button"
                      key={rule.name}
                      onPress={() =>
                        router.push({
                          params: {
                            ruleIndex: String(index),
                            serverId,
                            siteId: String(siteId),
                          },
                          pathname: '/(tabs)/website/[siteId]/rules/[ruleIndex]',
                        })
                      }
                      style={({ pressed }) => ({
                        alignItems: 'center',
                        borderTopColor: theme.color['border.hairline'],
                        borderTopWidth: index === 0 ? 0 : theme.borderWidth.hairline,
                        flexDirection: 'row',
                        gap: theme.spacing['2'],
                        minHeight: layoutConfig.touchTargetMin,
                        opacity: pressed ? theme.opacity : 1,
                        paddingVertical: theme.spacing['2'],
                      })}
                      testID={`website-proxy-rule-${index}`}
                    >
                      <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                        <Text
                          numberOfLines={1}
                          style={{
                            ...textStyle(theme, 'bodyMedium'),
                            color: theme.color['text.primary'],
                          }}
                        >
                          {rule.match === '/'
                            ? t('websites.detail.ruleDefault')
                            : rule.match}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={{
                            ...textStyle(theme, 'code'),
                            color: theme.color['text.muted'],
                          }}
                        >
                          {rule.proxyPass}
                        </Text>
                      </View>
                      <StatusChip
                        label={
                          isProxyRuleEditable(rule)
                            ? t('websites.detail.ruleEdit')
                            : t('websites.detail.ruleReadonly')
                        }
                        tone={isProxyRuleEditable(rule) ? 'brand' : 'neutral'}
                      />
                    </Pressable>
                  ))}
                </View>
              </Card>
            ) : null}

            <Card testID="website-ssl-card">
              <View style={{ gap: theme.spacing['3'] }}>
                <View
                  style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}
                >
                  <Text
                    style={{
                      ...textStyle(theme, 'cardTitle'),
                      color: theme.color['text.primary'],
                      flex: 1,
                    }}
                  >
                    {t('websites.detail.sslTitle')}
                  </Text>
                  <StatusChip
                    label={
                      daysLeft == null
                        ? t('status.ssl.none')
                        : t(`status.ssl.${sslState.labelKey}`, { days: daysLeft })
                    }
                    testID="website-detail-ssl"
                    tone={sslState.tone}
                  />
                </View>

                {hasSsl ? (
                  <>
                    {daysLeft != null ? (
                      <View style={{ gap: theme.spacing['2'] }}>
                        <MiniProgressBar
                          color={sslTone.foreground}
                          percent={percent}
                          testID="website-ssl-bar"
                        />
                        <Text
                          style={{
                            ...textStyle(theme, 'caption'),
                            color: theme.color['text.muted'],
                          }}
                        >
                          {t('websites.detail.daysLeft', { days: daysLeft })}
                        </Text>
                      </View>
                    ) : null}
                    {certRows.length > 0 ? (
                      <View style={{ gap: theme.spacing['1'] }}>
                        {certRows.map((row) => (
                          <View
                            key={row.label}
                            style={{
                              flexDirection: 'row',
                              gap: theme.spacing['3'],
                              justifyContent: 'space-between',
                            }}
                          >
                            <Text
                              style={{
                                ...textStyle(theme, 'body'),
                                color: theme.color['text.muted'],
                              }}
                            >
                              {row.label}
                            </Text>
                            <Text
                              style={{
                                ...textStyle(theme, 'bodyMedium'),
                                color: theme.color['text.primary'],
                                flexShrink: 1,
                                textAlign: 'right',
                              }}
                            >
                              {row.value}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                    {sslQuery.isLoading && ssl == null ? (
                      <Text
                        style={{
                          ...textStyle(theme, 'caption'),
                          color: theme.color['text.subtle'],
                        }}
                      >
                        {t('websites.detail.loadingSsl')}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.muted'] }}>
                    {t('websites.detail.noSsl')}
                  </Text>
                )}
              </View>
            </Card>

            <Text
              style={{
                ...textStyle(theme, 'caption'),
                color: theme.color['text.subtle'],
                paddingHorizontal: theme.spacing['2'],
              }}
              testID="website-readonly-footnote"
            >
              {t('websites.detail.footnote')}
            </Text>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
