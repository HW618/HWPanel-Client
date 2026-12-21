import { useQueries } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  ErrorState,
  IconButton,
  KeyValueCard,
  Skeleton,
  Timeline,
  Toast,
  textStyle,
  type TimelineItem,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import type { CertificateSummary } from '../api/types';
import { fetchHttpsConfig, websiteKeys } from '../api/websites';
import { RENEW_MAX_POLLS, RENEW_POLL_MS, type RenewPhase } from '../certificateRenewal';
import { useCertificate } from '../hooks/useCertificates';
import { useCertificateRenewal } from '../hooks/useCertificateRenewal';
import { useWebsites } from '../hooks/useWebsites';
import { useWebsiteWrites } from '../hooks/useWebsiteWrites';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function dateOnly(iso: string): string {
  return iso.length >= 10 ? iso.slice(0, 10) : iso;
}

function timelineItems(phase: RenewPhase, t: (key: string) => string): TimelineItem[] {
  const step = (index: number): TimelineItem['state'] => {
    if (phase === 'failed') {
      return index <= 1 ? 'done' : 'error';
    }
    if (phase === 'confirmed') {
      return 'done';
    }
    if (phase === 'accepted') {
      return index === 0 ? 'done' : index === 1 ? 'active' : 'pending';
    }
    if (phase === 'issuing') {
      return index <= 1 ? (index === 1 ? 'active' : 'done') : 'pending';
    }
    if (phase === 'pending') {
      return index <= 1 ? 'done' : index === 2 ? 'active' : 'pending';
    }
    return 'pending';
  };
  return [
    { state: step(0), title: t('websites.certs.stepAccepted') },
    { state: step(1), title: t('websites.certs.stepIssuing') },
    { state: step(2), title: t('websites.certs.stepPending') },
    { state: step(3), title: t('websites.certs.stepConfirmed') },
  ];
}

/** R3 — certificate info plus the accepted → issuing → confirmed state machine. */
export function CertificateDetailScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    certId?: string | string[];
    created?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const tr = t as unknown as (key: string) => string;
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const certId = Number(paramOf(params.certId) ?? '0');
  const created = paramOf(params.created) === '1';
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const { certificate, query } = useCertificate(serverId, certId, focused);
  const renewal = useCertificateRenewal(serverId, certId, certificate?.expireDate ?? '');
  const sites = useWebsites(serverId, focused, false);
  const writes = useWebsiteWrites(serverId);
  const [bindOpen, setBindOpen] = useState(false);
  const [selectedSiteId, setSelectedSiteId] = useState<number | null>(null);
  const [bindError, setBindError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);
  const httpsQueries = useQueries({
    queries: sites.list.map((site) => ({
      enabled: sites.session != null && certificate != null,
      queryFn: () => fetchHttpsConfig(sites.session!, site.id),
      queryKey: websiteKeys.https(serverId, site.id),
      retry: false,
      staleTime: 60_000,
    })),
  });
  /** Sites whose current HTTPS binding points at this certificate. */
  const boundSites = sites.list
    .map((site, index) => ({
      domain: site.primaryDomain,
      id: site.id,
      certificateId: httpsQueries[index]?.data?.certificateId ?? 0,
    }))
    .filter((site) => site.certificateId === certId)
    .map(({ domain, id }) => ({ domain, id }));
  /** Covered sites that are not already bound to this certificate. */
  const candidateSites = useMemo(() => {
    if (certificate == null) {
      return [];
    }
    const covered = new Set(certificate.domains.map((domain) => domain.trim().toLowerCase()));
    return sites.list.filter((site, index) => {
      if (!covered.has(site.primaryDomain.trim().toLowerCase())) {
        return false;
      }
      return (httpsQueries[index]?.data?.certificateId ?? 0) !== certId;
    });
  }, [certId, certificate, httpsQueries, sites.list]);

  useEffect(() => {
    if (toast == null) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const bindToSite = async () => {
    if (selectedSiteId == null) {
      return;
    }
    setBindError(null);
    const result = await writes.bindCertificate(selectedSiteId, certId);
    if (result.ok) {
      setBindOpen(false);
      setSelectedSiteId(null);
      setToast({
        message: result.stale
          ? t('websites.https.staleToast')
          : t('websites.certs.bindSuccess'),
        tone: result.stale ? 'warning' : 'success',
      });
      await Promise.all([sites.refresh(), ...httpsQueries.map((item) => item.refetch())]);
      return;
    }
    setBindError(
      result.error instanceof PanelRequestError
        ? result.error.panelError.message
        : t('websites.certs.bindFailed'),
    );
  };

  const openSite = () => {
    const first = boundSites[0];
    if (first == null) {
      router.back();
      return;
    }
    router.push({
      params: { serverId, siteId: String(first.id) },
      pathname: '/(tabs)/website/[siteId]',
    });
  };

  const status = (certificate?.status ?? '').toLowerCase();
  const issuing = status === 'init' || status === 'applying';
  const [timedOut, setTimedOut] = useState(false);
  const refetch = query.refetch;

  useEffect(() => {
    if (!issuing) {
      setTimedOut(false);
      return;
    }
    const timer = setTimeout(() => setTimedOut(true), RENEW_POLL_MS * RENEW_MAX_POLLS);
    return () => clearTimeout(timer);
  }, [issuing]);

  useEffect(() => {
    if (!issuing || timedOut) {
      return;
    }
    const timer = setInterval(() => {
      void refetch();
    }, RENEW_POLL_MS);
    return () => clearInterval(timer);
  }, [issuing, refetch, timedOut]);

  const issuancePhase: RenewPhase | null =
    certificate == null
      ? null
      : issuing
        ? timedOut
          ? 'pending'
          : status === 'applying'
            ? 'issuing'
            : 'accepted'
        : /fail|error/.test(status)
          ? 'failed'
          : created && status === 'ready'
            ? 'confirmed'
            : null;

  // Depend on the phase only: `confirmed` is terminal, and depending on the
  // whole query result would retrigger on every refetch's status flip.
  useEffect(() => {
    if (renewal.state.phase === 'confirmed') {
      void refetch();
    }
  }, [refetch, renewal.state.phase]);

  const error = query.error;
  const cert: CertificateSummary | null = certificate;

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="cert-detail-scroll"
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
            accessibilityLabel={t('websites.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
            testID="cert-detail-back"
          />
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'], flex: 1 }}
          >
            {t('websites.certs.detailTitle')}
          </Text>
        </View>

        {query.isLoading && cert == null ? <Skeleton height={220} radius={theme.radius.lg} /> : null}

        {error != null && cert == null ? (
          <ErrorState
            actionLabel={t('websites.retry')}
            message={
              error instanceof PanelRequestError
                ? error.panelError.message
                : t('websites.certs.loadFailedBody')
            }
            onAction={() => {
              void query.refetch();
            }}
            title={t('websites.certs.loadFailed')}
          />
        ) : null}

        {query.isSuccess && cert == null ? (
          <ErrorState
            actionLabel={t('websites.back')}
            message={t('websites.certs.missingBody')}
            onAction={() => router.back()}
            title={t('websites.certs.missingTitle')}
          />
        ) : null}

        {cert != null ? (
          <>
            <Card testID="cert-summary">
              <View style={{ gap: theme.spacing['3'] }}>
                <Text
                  numberOfLines={1}
                  style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}
                >
                  {cert.primaryDomain}
                </Text>
                <KeyValueCard
                  rows={[
                    { label: t('websites.certs.provider'), value: cert.provider },
                    {
                      label: t('websites.certs.domains'),
                      value: cert.domains.join(', '),
                    },
                    { label: t('websites.certs.startDate'), value: dateOnly(cert.startDate) },
                    { label: t('websites.certs.expireDate'), value: dateOnly(cert.expireDate) },
                    {
                      label: t('websites.certs.autoRenew'),
                      value: cert.autoRenew
                        ? t('websites.certs.autoRenew')
                        : t('websites.certs.manualRenew'),
                    },
                    {
                      label: t('websites.certs.boundTo'),
                      value:
                        boundSites.length > 0
                          ? boundSites.map((site) => site.domain).join(', ')
                          : t('websites.certs.unbound'),
                    },
                  ]}
                />
              </View>
            </Card>

            {renewal.state.phase === 'idle' && issuancePhase != null ? (
              <Card testID="cert-issue-state">
                <View style={{ gap: theme.spacing['3'] }}>
                  {issuancePhase === 'accepted' || issuancePhase === 'issuing' ? (
                    <Banner message={t('websites.certs.renewAccepted')} tone="info" />
                  ) : null}
                  {issuancePhase === 'pending' ? (
                    <Banner
                      message={t('websites.certs.renewPendingBody')}
                      title={t('websites.certs.renewPendingTitle')}
                      tone="warning"
                    />
                  ) : null}
                  {issuancePhase === 'confirmed' ? (
                    <Banner message={t('websites.certs.renewConfirmed')} tone="success" />
                  ) : null}
                  {issuancePhase === 'failed' ? (
                    <Banner
                      message={
                        cert.message.length > 0
                          ? cert.message
                          : t('websites.certs.renewFailed')
                      }
                      title={t('websites.certs.renewFailed')}
                      tone="danger"
                    />
                  ) : null}
                  <Timeline items={timelineItems(issuancePhase, tr)} testID="cert-issue-timeline" />
                  {issuancePhase === 'pending' ? (
                    <Button
                      label={t('websites.certs.queryAgain')}
                      onPress={() => {
                        setTimedOut(false);
                        void query.refetch();
                      }}
                      testID="cert-issue-refresh"
                      variant="secondary"
                    />
                  ) : null}
                </View>
              </Card>
            ) : null}

            {renewal.state.phase !== 'idle' ? (
              <Card testID="cert-renew-state">
                <View style={{ gap: theme.spacing['3'] }}>
                  {renewal.state.phase === 'accepted' || renewal.state.phase === 'issuing' ? (
                    <Banner message={t('websites.certs.renewAccepted')} tone="info" />
                  ) : null}
                  {renewal.state.phase === 'pending' ? (
                    <Banner
                      message={t('websites.certs.renewPendingBody')}
                      title={t('websites.certs.renewPendingTitle')}
                      tone="warning"
                    />
                  ) : null}
                  {renewal.state.phase === 'confirmed' ? (
                    <Banner message={t('websites.certs.renewConfirmed')} tone="success" />
                  ) : null}
                  {renewal.state.phase === 'failed' ? (
                    <Banner message={t('websites.certs.renewFailed')} tone="danger" />
                  ) : null}
                  <Timeline items={timelineItems(renewal.state.phase, tr)} testID="cert-timeline" />
                  {renewal.state.phase === 'pending' ? (
                    <Button
                      label={t('websites.certs.queryAgain')}
                      onPress={() => {
                        void renewal.refresh();
                      }}
                      testID="cert-renew-refresh"
                      variant="secondary"
                    />
                  ) : null}
                </View>
              </Card>
            ) : null}

            <Button
              disabled={!renewal.canStart}
              fullWidth
              label={t('websites.certs.renew')}
              loading={renewal.submitting}
              onPress={() => {
                void renewal.start();
              }}
              testID="cert-renew"
            />

            <Button
              fullWidth
              label={t('websites.certs.bindToSite')}
              onPress={() => {
                setSelectedSiteId(null);
                setBindError(null);
                setBindOpen(true);
              }}
              testID="cert-bind-site"
              variant="secondary"
            />

            <Button
              fullWidth
              label={t('websites.certs.backToSite')}
              onPress={openSite}
              testID="cert-back-to-site"
              variant="secondary"
            />
          </>
        ) : null}
      </ScrollView>

      <BottomSheet
        onClose={() => {
          if (!writes.pending) {
            setBindOpen(false);
          }
        }}
        testID="cert-bind-sheet"
        title={t('websites.certs.bindTitle')}
        visible={bindOpen}
      >
        <View style={{ gap: theme.spacing['3'] }}>
          {candidateSites.length === 0 ? (
            <Card>
              <View style={{ gap: theme.spacing['2'] }}>
                <Text
                  style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'] }}
                >
                  {t('websites.certs.bindEmptyTitle')}
                </Text>
                <Text
                  style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                >
                  {t('websites.certs.bindEmptyBody')}
                </Text>
              </View>
            </Card>
          ) : (
            candidateSites.map((site) => {
              const selected = selectedSiteId === site.id;
              return (
                <Pressable
                  accessibilityRole="button"
                  key={site.id}
                  onPress={() => setSelectedSiteId(site.id)}
                  style={({ pressed }) => ({ opacity: pressed ? theme.opacity : 1 })}
                  testID={`cert-bind-site-option-${site.id}`}
                >
                  <Card
                    style={{
                      borderColor: selected
                        ? theme.color['brand.primary']
                        : theme.color['border.hairline'],
                    }}
                  >
                    <View style={{ gap: theme.spacing['1'] }}>
                      <Text
                        style={{
                          ...textStyle(theme, 'bodyMedium'),
                          color: theme.color['text.primary'],
                        }}
                      >
                        {site.primaryDomain}
                      </Text>
                      <Text
                        style={{
                          ...textStyle(theme, 'caption'),
                          color: theme.color['text.muted'],
                        }}
                      >
                        {site.status} · {site.sitePath}
                      </Text>
                    </View>
                  </Card>
                </Pressable>
              );
            })
          )}
          <Banner message={t('websites.certs.bindBody')} tone="info" />
          {bindError != null ? (
            <Banner message={bindError} testID="cert-bind-error" tone="danger" />
          ) : null}
          <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
            <Button
              disabled={writes.pending}
              label={t('websites.create.cancel')}
              onPress={() => setBindOpen(false)}
              style={{ flex: 1 }}
              testID="cert-bind-cancel"
              variant="secondary"
            />
            <Button
              disabled={selectedSiteId == null}
              label={t('websites.certs.bindConfirm')}
              loading={writes.pending}
              onPress={() => {
                void bindToSite();
              }}
              style={{ flex: 1 }}
              testID="cert-bind-confirm"
            />
          </View>
        </View>
      </BottomSheet>

      {toast != null ? (
        <Toast message={toast.message} tone={toast.tone} visible testID="cert-detail-toast" />
      ) : null}
    </View>
  );
}
