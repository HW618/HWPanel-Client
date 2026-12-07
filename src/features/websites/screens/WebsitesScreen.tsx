import { useQueries } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { FeatureBackLink } from '@/core/navigation/FeatureBackLink';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  FilterChipRail,
  IconButton,
  SearchPill,
  Skeleton,
  StatusChip,
  Toast,
  textStyle,
  type Tone,
} from '@/core/ui';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import type { CertificateSummary, WebsiteSummary } from '../api/types';
import { fetchHttpsConfig, websiteKeys } from '../api/websites';
import { CertificateApplySheet } from '../components/CertificateApplySheet';
import { WebsiteCard } from '../components/WebsiteCard';
import { formatSslDate } from '../labels';
import { useCertificates } from '../hooks/useCertificates';
import { useWebsites } from '../hooks/useWebsites';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const FILTER_KEYS = {
  all: 'websites.filters.all',
  running: 'websites.filters.running',
  stopped: 'websites.filters.stopped',
  sslWarning: 'websites.filters.sslWarning',
} as const;

type Filter = keyof typeof FILTER_KEYS;

type Segment = 'sites' | 'certificates';

function CertificateCard({
  boundSites,
  certificate,
  onPress,
}: {
  boundSites: string[];
  certificate: CertificateSummary;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const days = certificate.daysLeft;
  const status = certificate.status.toLowerCase();
  const issued = status === 'ready';
  const label = issued
    ? days == null
      ? t('status.ssl.none')
      : days < 0
        ? t('websites.certs.expired')
        : t('websites.certs.daysLeft', { days })
    : status === 'applying'
      ? t('websites.certs.status.applying')
      : /fail|error/.test(status)
        ? t('websites.certs.status.error')
        : t('websites.certs.status.unknown');
  const tone: 'neutral' | 'danger' | 'warning' | 'success' = issued
    ? days == null
      ? 'neutral'
      : days < 0
        ? 'danger'
        : days <= 30
          ? 'warning'
          : 'success'
    : /fail|error/.test(status)
      ? 'danger'
      : 'warning';

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={`cert-card-${certificate.id}`}
    >
      <Card>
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
              {certificate.primaryDomain}
            </Text>
            <StatusChip label={label} tone={tone} />
          </View>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('websites.certs.domains')}: {certificate.domains.join(', ')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {certificate.provider} · {formatSslDate(certificate.expireDate)}
          </Text>
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}
            testID={`cert-bound-${certificate.id}`}
          >
            {t('websites.certs.boundTo')}：
            {boundSites.length > 0 ? boundSites.join(', ') : t('websites.certs.unbound')}
          </Text>
        </View>
      </Card>
    </Pressable>
  );
}

function matchesFilter(site: WebsiteSummary, filter: Filter): boolean {
  if (filter === 'running') {
    return site.status.toLowerCase() === 'running';
  }
  if (filter === 'stopped') {
    return site.status.toLowerCase() !== 'running';
  }
  if (filter === 'sslWarning') {
    return site.sslDaysLeft != null && site.sslDaysLeft <= 30;
  }
  return true;
}

/** Website list with sites and certificates tabs (R2/R3). */
export function WebsitesScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const [focused, setFocused] = useState(true);
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [segment, setSegment] = useState<Segment>('sites');
  const [refreshing, setRefreshing] = useState(false);
  const [certSearchDraft, setCertSearchDraft] = useState('');
  const [certSearch, setCertSearch] = useState('');
  const [applyOpen, setApplyOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useEffect(() => {
    if (toast == null) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const { list, listQuery, refresh, session } = useWebsites(serverId, focused);
  const certificates = useCertificates(serverId, focused && segment === 'certificates');
  const certificateCount = certificates.certificates.length;
  const httpsQueries = useQueries({
    queries: list.map((site) => ({
      enabled: focused && segment === 'certificates' && session != null && certificateCount > 0,
      queryFn: () => fetchHttpsConfig(session!, site.id),
      queryKey: websiteKeys.https(serverId, site.id),
      retry: false,
      staleTime: 60_000,
    })),
  });
  const boundSitesByCertificate = new Map<number, string[]>();
  list.forEach((site, index) => {
    const certificateId = httpsQueries[index]?.data?.certificateId ?? 0;
    if (certificateId <= 0) {
      return;
    }
    const domains = boundSitesByCertificate.get(certificateId) ?? [];
    if (!domains.includes(site.primaryDomain)) {
      domains.push(site.primaryDomain);
    }
    boundSitesByCertificate.set(certificateId, domains);
  });
  const openCertificate = useCallback(
    (certificateId: number) => {
      router.push({
        params: { certId: String(certificateId), serverId },
        pathname: '/(tabs)/website/certificates/[certId]',
      });
    },
    [router, serverId],
  );
  const openCreate = useCallback(() => {
    router.push({ params: { serverId }, pathname: '/(tabs)/website/new' });
  }, [router, serverId]);

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return list.filter((site) => {
      if (!matchesFilter(site, filter)) {
        return false;
      }
      if (needle.length === 0) {
        return true;
      }
      return (
        site.primaryDomain.toLowerCase().includes(needle) ||
        site.alias.toLowerCase().includes(needle) ||
        site.remark.toLowerCase().includes(needle)
      );
    });
  }, [filter, list, search]);

  const shownCertificates = useMemo(() => {
    const needle = certSearch.trim().toLowerCase();
    if (needle.length === 0) {
      return certificates.certificates;
    }
    return certificates.certificates.filter((certificate) => {
      const haystack = [
        certificate.primaryDomain,
        certificate.provider,
        certificate.description,
        ...certificate.domains,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [certSearch, certificates.certificates]);

  const onCertificateCreated = useCallback(
    (certificateId: number) => {
      setApplyOpen(false);
      setToast({ message: t('websites.certs.applyAccepted'), tone: 'warning' });
      router.push({
        pathname: '/(tabs)/website/certificates/[certId]',
        params: { certId: String(certificateId), created: '1', serverId },
      });
    },
    [router, serverId, t],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        refresh(),
        segment === 'certificates' ? certificates.query.refetch() : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [certificates.query, refresh, segment]);

  const error = listQuery.error;

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom:
            insets.bottom +
            layoutConfig.tabBarHeight +
            layoutConfig.touchTargetMin +
            theme.spacing['6'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            onRefresh={() => {
              void onRefresh();
            }}
            refreshing={refreshing}
            tintColor={theme.color['brand.primary']}
          />
        }
        testID="websites-scroll"
      >
        <FeatureBackLink pageId="website" testID="websites-back-to-overview" />
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['2'],
            minHeight: layoutConfig.touchTargetMin,
          }}
        >
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'], flex: 1 }}
          >
            {t('websites.title')}
          </Text>
          {segment === 'sites' ? (
            <IconButton
              accessibilityLabel={t('websites.createAction')}
              icon={
                <Text
                  style={{
                    color: theme.color['brand.primary'],
                    fontFamily: theme.typography.cardTitle.fontFamily,
                    fontSize: theme.typography.cardTitle.fontSize,
                    fontWeight: theme.typography.cardTitle.fontWeight,
                    lineHeight: theme.typography.cardTitle.lineHeight,
                  }}
                >
                  +
                </Text>
              }
              onPress={openCreate}
              testID="websites-create"
            />
          ) : (
            <IconButton
              accessibilityLabel={t('websites.certs.applyAction')}
              icon={
                <Text
                  style={{
                    color: theme.color['brand.primary'],
                    fontFamily: theme.typography.cardTitle.fontFamily,
                    fontSize: theme.typography.cardTitle.fontSize,
                    fontWeight: theme.typography.cardTitle.fontWeight,
                    lineHeight: theme.typography.cardTitle.lineHeight,
                  }}
                >
                  +
                </Text>
              }
              onPress={() => setApplyOpen(true)}
              testID="certificates-apply-top"
            />
          )}
          <IconButton
            accessibilityLabel={t('websites.refresh')}
            disabled={refreshing}
            icon={
              <RefreshIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => {
              void onRefresh();
            }}
            testID="websites-refresh"
          />
        </View>

        <View
          style={{
            borderBottomColor: theme.color['border.hairline'],
            borderBottomWidth: theme.borderWidth.hairline,
            flexDirection: 'row',
            gap: theme.spacing['5'],
          }}
          testID="websites-tabs"
        >
          {(
            [
              ['sites', t('websites.tabs.sites', { count: list.length })],
              [
                'certificates',
                t('websites.tabs.certificates', { count: certificateCount }),
              ],
            ] as const
          ).map(([value, label]) => {
            const selected = segment === value;
            return (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                key={value}
                onPress={() => setSegment(value)}
                style={{
                  borderBottomColor: selected
                    ? theme.color['brand.primary']
                    : 'transparent',
                  borderBottomWidth: theme.borderWidth.focus,
                  minHeight: layoutConfig.touchTargetMin,
                  paddingVertical: theme.spacing['2'],
                }}
                testID={`websites-tab-${value}`}
              >
                <Text
                  style={{
                    ...textStyle(theme, 'bodyMedium'),
                    color: selected ? theme.color['brand.primary'] : theme.color['text.muted'],
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {segment === 'sites' ? (
          <>
            <Card testID="websites-notice">
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('websites.notice')}
              </Text>
            </Card>

            <SearchPill
              onChangeText={setSearchDraft}
              onSubmitEditing={() => setSearch(searchDraft)}
              placeholder={t('websites.searchPlaceholder')}
              testID="websites-search"
              value={searchDraft}
            />

            <FilterChipRail
              onChange={(value) => setFilter(value as Filter)}
              options={(Object.keys(FILTER_KEYS) as Filter[]).map((value) => ({
                label: t(FILTER_KEYS[value]),
                value,
              }))}
              testID="websites-filter"
              value={filter}
            />

            {error != null ? (
              <ErrorState
                actionLabel={t('websites.retry')}
                message={
                  error instanceof PanelRequestError
                    ? error.panelError.message
                    : t('websites.list.errorBody')
                }
                onAction={() => {
                  void onRefresh();
                }}
                title={t('websites.list.error')}
              />
            ) : null}

            {listQuery.isLoading && list.length === 0 ? (
              <View style={{ gap: theme.spacing.cardGap }} testID="websites-loading">
                <Skeleton height={96} radius={theme.radius.lg} />
                <Skeleton height={96} radius={theme.radius.lg} />
                <Skeleton height={96} radius={theme.radius.lg} />
              </View>
            ) : null}

            {!listQuery.isLoading && error == null && list.length === 0 ? (
              <EmptyState
                actionLabel={t('websites.createAction')}
                description={t('websites.list.emptyBody')}
                onAction={openCreate}
                testID="websites-empty"
                title={t('websites.list.emptyTitle')}
              />
            ) : null}

            {error == null && list.length > 0 && shown.length === 0 ? (
              <EmptyState
                description={t('websites.list.emptyFilterBody')}
                testID="websites-empty-filter"
                title={t('websites.list.emptyFilterTitle')}
              />
            ) : null}

            {shown.map((site) => (
              <WebsiteCard
                key={site.id}
                onPress={() =>
                  router.push({
                    pathname: '/(tabs)/website/[siteId]',
                    params: { serverId, siteId: String(site.id) },
                  })
                }
                site={site}
              />
            ))}
          </>
        ) : (
          <>
            <Card testID="certificates-notice">
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('websites.certs.emptyBody')}
              </Text>
            </Card>

            <SearchPill
              onChangeText={setCertSearchDraft}
              onSubmitEditing={() => setCertSearch(certSearchDraft)}
              placeholder={t('websites.certs.searchPlaceholder')}
              testID="certificates-search"
              value={certSearchDraft}
            />

            {certificates.query.error != null ? (
              <ErrorState
                actionLabel={t('websites.retry')}
                message={
                  certificates.query.error instanceof PanelRequestError
                    ? certificates.query.error.panelError.message
                    : t('websites.certs.loadFailedBody')
                }
                onAction={() => {
                  void certificates.query.refetch();
                }}
                title={t('websites.certs.loadFailed')}
              />
            ) : null}

            {certificates.query.isLoading && certificateCount === 0 ? (
              <View style={{ gap: theme.spacing.cardGap }} testID="certificates-loading">
                <Skeleton height={96} radius={theme.radius.lg} />
                <Skeleton height={96} radius={theme.radius.lg} />
              </View>
            ) : null}

            {!certificates.query.isLoading &&
            certificates.query.error == null &&
            certificateCount === 0 ? (
              <EmptyState
                description={t('websites.certs.emptyBody')}
                testID="certificates-empty"
                title={t('websites.certs.emptyTitle')}
              />
            ) : null}

            {!certificates.query.isLoading &&
            certificates.query.error == null &&
            certificateCount > 0 &&
            shownCertificates.length === 0 ? (
              <EmptyState
                description={t('websites.certs.emptyFilterBody')}
                testID="certificates-empty-filter"
                title={t('websites.certs.emptyFilterTitle')}
              />
            ) : null}

            {shownCertificates.map((certificate) => (
              <CertificateCard
                boundSites={boundSitesByCertificate.get(certificate.id) ?? []}
                certificate={certificate}
                key={certificate.id}
                onPress={() => openCertificate(certificate.id)}
              />
            ))}
          </>
        )}
      </ScrollView>

      <View
        style={{
          backgroundColor: theme.color['bg.canvas'],
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          bottom: insets.bottom + layoutConfig.tabBarHeight,
          left: 0,
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingVertical: theme.spacing['3'],
          position: 'absolute',
          right: 0,
        }}
      >
        {segment === 'sites' ? (
          <Button
            fullWidth
            label={t('websites.createAction')}
            onPress={openCreate}
            testID="websites-create-bottom"
          />
        ) : (
          <Button
            fullWidth
            label={t('websites.certs.applyAction')}
            onPress={() => setApplyOpen(true)}
            testID="certificates-apply-bottom"
            variant="secondary"
          />
        )}
      </View>

      {applyOpen ? (
        <CertificateApplySheet
          onClose={() => setApplyOpen(false)}
          onCreated={onCertificateCreated}
          serverId={serverId}
          visible
        />
      ) : null}

      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
