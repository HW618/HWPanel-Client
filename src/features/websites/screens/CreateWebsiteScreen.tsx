import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  IconButton,
  SelectField,
  Skeleton,
  TextField,
  textStyle,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import type { WebsiteCreateInput } from '../api/types';
import {
  buildUpstream,
  classifyWebsiteWriteMessage,
  issueOf,
  knownDomains,
  normalizeDomain,
  validateCreateWebsite,
  type WebsiteFormField,
  type WebsiteFormIssue,
} from '../formValidation';
import { useWebsites } from '../hooks/useWebsites';
import { useWebsiteWrites } from '../hooks/useWebsiteWrites';
import { useCertificates } from '../hooks/useCertificates';
import { formatSslDate } from '../labels';

type Translate = (key: string, params?: Record<string, string | number>) => string;

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function issueCopy(issue: WebsiteFormIssue | undefined, t: Translate): string | undefined {
  if (issue == null) {
    return undefined;
  }
  switch (issue.code) {
    case 'required':
      switch (issue.field) {
        case 'primaryDomain':
          return t('websites.create.errors.domainRequired');
        case 'upstreamHost':
          return t('websites.create.errors.upstreamHostRequired');
        case 'upstreamPort':
          return t('websites.create.errors.portRange');
        case 'path':
          return t('websites.create.errors.pathRequired');
        case 'upstream':
          return t('websites.create.errors.upstreamRequired');
        default:
          return undefined;
      }
    case 'domainFormat':
      return t('websites.create.errors.domainFormat');
    case 'duplicateDomain':
      return t('websites.create.errors.duplicateDomain', { domain: issue.value ?? '' });
    case 'remarkTooLong':
      return t('websites.create.errors.remarkTooLong');
    case 'portRange':
      return t('websites.create.errors.portRange');
    case 'pathFormat':
      return t('websites.create.errors.pathFormat');
    case 'pathConflict':
      return t('websites.create.errors.pathConflict', { path: issue.value ?? '' });
    case 'upstreamFormat':
      return t('websites.create.errors.upstreamFormat');
    default:
      return undefined;
  }
}

/** R2 — create a reverse-proxy site with validation and a save-before diff. */
export function CreateWebsiteScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const tr = t as unknown as Translate;
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const { list, listQuery } = useWebsites(serverId, focused, false);
  const { certificates } = useCertificates(serverId, focused);
  const { bindCertificate, create, pending } = useWebsiteWrites(serverId);

  const [domain, setDomain] = useState('');
  const [remark, setRemark] = useState('');
  const [protocol, setProtocol] = useState<'http' | 'https'>('http');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('');
  const [certificateId, setCertificateId] = useState('');
  const [certError, setCertError] = useState<string | null>(null);
  const [createdSiteId, setCreatedSiteId] = useState<number | null>(null);
  const [createdUnlocated, setCreatedUnlocated] = useState(false);
  const [issues, setIssues] = useState<WebsiteFormIssue[]>([]);
  const [preview, setPreview] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const input: WebsiteCreateInput = useMemo(
    () => ({
      primaryDomain: normalizeDomain(domain),
      protocol,
      remark: remark.trim(),
      upstreamHost: host.trim(),
      upstreamPort: Number(port),
    }),
    [domain, host, port, protocol, remark],
  );
  const upstream = buildUpstream(protocol, host.trim(), Number(port) || 0);

  const certificateOptions = useMemo(() => {
    const covered = certificates.filter((certificate) =>
      certificate.domains.some(
        (item) => normalizeDomain(item) === input.primaryDomain,
      ),
    );
    return [
      { label: t('websites.create.certificateNone'), value: '' },
      ...covered.map((certificate) => ({
        description: `${certificate.provider} · ${formatSslDate(certificate.expireDate)}`,
        label: certificate.primaryDomain,
        value: String(certificate.id),
      })),
    ];
  }, [certificates, input.primaryDomain, t]);
  const selectedCertificate =
    certificates.find((certificate) => String(certificate.id) === certificateId) ?? null;

  const errorOf = (field: WebsiteFormField) => issueCopy(issueOf(issues, field), tr);

  const openPreview = () => {
    setSubmitError(null);
    setCertError(null);
    const found = validateCreateWebsite(input, knownDomains(list));
    setIssues(found);
    if (found.length > 0) {
      return;
    }
    if (
      selectedCertificate != null &&
      !selectedCertificate.domains.some(
        (item) => normalizeDomain(item) === input.primaryDomain,
      )
    ) {
      setCertError(
        t('websites.create.errors.certificateMismatch', {
          cert: selectedCertificate.primaryDomain,
          domain: input.primaryDomain,
          domains: selectedCertificate.domains.join(', '),
        }),
      );
      return;
    }
    setPreview(true);
  };

  const submit = async () => {
    setSubmitError(null);
    const result = await create(input);
    if (result.ok) {
      setPreview(false);
      if (result.id != null) {
        if (selectedCertificate != null) {
          const bound = await bindCertificate(result.id, selectedCertificate.id);
          if (!bound.ok) {
            setCreatedSiteId(result.id);
            setSubmitError(
              t('websites.create.certBindFailed', {
                message:
                  bound.error instanceof PanelRequestError
                    ? bound.error.panelError.message
                    : t('websites.create.errors.unknown'),
              }),
            );
            return;
          }
        }
        router.replace({
          params: { serverId, siteId: String(result.id) },
          pathname: '/(tabs)/website/[siteId]',
        });
      } else {
        // `POST /websites` succeeded; only the id read-back failed. Never
        // navigate back silently as if nothing happened.
        setCreatedUnlocated(true);
      }
      return;
    }
    const message =
      result.error instanceof PanelRequestError
        ? result.error.panelError.message
        : t('websites.create.errors.unknown');
    switch (result.error instanceof PanelRequestError
      ? classifyWebsiteWriteMessage(message)
      : 'unknown') {
      case 'aliasExists':
        setSubmitError(t('websites.create.errors.aliasExists'));
        break;
      case 'domainInvalid':
        setSubmitError(t('websites.create.errors.domainInvalid'));
        break;
      default:
        setSubmitError(message);
        break;
    }
  };

  const back = () => router.back();

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        keyboardShouldPersistTaps="handled"
        testID="website-create-scroll"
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
            accessibilityLabel={t('websites.create.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={back}
            testID="website-create-back"
          />
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'], flex: 1 }}
          >
            {t('websites.create.title')}
          </Text>
        </View>

        {createdUnlocated ? (
          <Card testID="website-create-unlocated">
            <View style={{ gap: theme.spacing['3'] }}>
              <Text
                style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
              >
                {t('websites.create.partialTitle')}
              </Text>
              <Banner
                message={t('websites.create.createdUnlocated')}
                testID="website-create-unlocated-banner"
                tone="warning"
              />
              <Button
                fullWidth
                label={t('websites.create.goToList')}
                onPress={() => {
                  router.navigate({ pathname: '/(tabs)/website', params: { serverId } });
                }}
                testID="website-create-go-to-list"
              />
            </View>
          </Card>
        ) : createdSiteId != null ? (
          <Card testID="website-create-partial">
            <View style={{ gap: theme.spacing['3'] }}>
              <Text
                style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
              >
                {t('websites.create.partialTitle')}
              </Text>
              <Banner
                message={submitError ?? t('websites.create.errors.unknown')}
                testID="website-create-bind-error"
                tone="danger"
              />
              <Button
                fullWidth
                label={t('websites.create.goToSite')}
                onPress={() => {
                  router.replace({
                    params: { serverId, siteId: String(createdSiteId) },
                    pathname: '/(tabs)/website/[siteId]',
                  });
                }}
                testID="website-create-go-to-site"
              />
            </View>
          </Card>
        ) : listQuery.isLoading && list.length === 0 ? (
          <Skeleton height={320} radius={theme.radius.lg} />
        ) : (
          <Card>
            <View style={{ gap: theme.spacing['4'] }}>
              <TextField
                error={errorOf('primaryDomain')}
                hint={tr('websites.create.domainPlaceholder')}
                label={t('websites.create.domain')}
                onChangeText={setDomain}
                placeholder={tr('websites.create.domainPlaceholder')}
                testID="website-create-domain"
                value={domain}
              />
              <TextField
                error={errorOf('remark')}
                label={t('websites.create.remark')}
                maxLength={30}
                onChangeText={setRemark}
                placeholder={tr('websites.create.remarkPlaceholder')}
                testID="website-create-remark"
                value={remark}
              />
              <SelectField
                disabled
                label={t('websites.create.type')}
                onChange={() => {}}
                options={[
                  {
                    description: tr('websites.create.typeStaticHint'),
                    disabled: true,
                    label: tr('websites.create.typeStatic'),
                    value: 'static',
                  },
                  {
                    label: tr('websites.create.typeProxy'),
                    value: 'proxy',
                  },
                ]}
                testID="website-create-type"
                value="proxy"
              />
              <SelectField
                label={t('websites.create.protocol')}
                onChange={(value) => setProtocol(value === 'https' ? 'https' : 'http')}
                options={[
                  { label: 'http', value: 'http' },
                  { label: 'https', value: 'https' },
                ]}
                testID="website-create-protocol"
                value={protocol}
              />
              <TextField
                error={errorOf('upstreamHost')}
                label={t('websites.create.upstreamHost')}
                onChangeText={setHost}
                placeholder={tr('websites.create.upstreamHostPlaceholder')}
                testID="website-create-host"
                value={host}
              />
              <TextField
                error={errorOf('upstreamPort')}
                keyboardType="number-pad"
                label={t('websites.create.upstreamPort')}
                onChangeText={setPort}
                placeholder={tr('websites.create.upstreamPortPlaceholder')}
                testID="website-create-port"
                value={port}
              />
              <SelectField
                error={certError ?? undefined}
                hint={
                  certificateOptions.length <= 1
                    ? t('websites.create.noCertificate')
                    : t('websites.create.certificateHint')
                }
                label={t('websites.create.certificate')}
                onChange={(value) => {
                  setCertificateId(value);
                  setCertError(null);
                }}
                options={certificateOptions}
                placeholder={t('websites.create.certificateNone')}
                testID="website-create-certificate"
                value={certificateId}
              />
              {submitError ? (
                <Banner
                  message={submitError}
                  testID="website-create-error"
                  tone="danger"
                />
              ) : null}
            </View>
          </Card>
        )}

        {createdSiteId == null && !createdUnlocated ? (
          <Button
            disabled={listQuery.isLoading}
            fullWidth
            label={t('websites.create.primaryAction')}
            loading={pending}
            onPress={openPreview}
            testID="website-create-preview"
          />
        ) : null}
      </ScrollView>

      <BottomSheet
        onClose={() => {
          if (!pending) {
            setPreview(false);
          }
        }}
        testID="website-create-sheet"
        title={t('websites.create.previewTitle')}
        visible={preview}
      >
        <View style={{ gap: theme.spacing['3'] }}>
          <View style={{ gap: theme.spacing['2'] }}>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('websites.create.previewCurrent')}
            </Text>
            <Card padded={false} style={{ padding: theme.spacing['3'] }}>
              <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.subtle'] }}>
                {t('websites.create.currentNotExists')}
              </Text>
            </Card>
          </View>
          <View style={{ gap: theme.spacing['2'] }}>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('websites.create.previewAfter')}
            </Text>
            <Card padded={false} style={{ padding: theme.spacing['3'] }}>
              <View style={{ gap: theme.spacing['2'] }}>
                {[
                  [t('websites.create.rows.domain'), input.primaryDomain],
                  [t('websites.create.rows.upstream'), upstream],
                  [t('websites.create.rows.type'), tr('websites.create.typeProxy')],
                  [t('websites.create.rows.certificate'), selectedCertificate?.primaryDomain ?? t('websites.create.certificateNone')],
                ].map(([label, value]) => (
                  <View
                    key={label}
                    style={{
                      flexDirection: 'row',
                      gap: theme.spacing['3'],
                      justifyContent: 'space-between',
                    }}
                  >
                    <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.muted'] }}>
                      {label}
                    </Text>
                    <Text
                      style={{
                        ...textStyle(theme, 'bodyMedium'),
                        color: theme.color['text.primary'],
                        flexShrink: 1,
                        textAlign: 'right',
                      }}
                    >
                      {value}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>
          </View>
          <Banner message={t('websites.create.effective')} tone="info" />
          {submitError ? <Banner message={submitError} testID="website-create-sheet-error" tone="danger" /> : null}
          <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
            <Button
              disabled={pending}
              label={t('websites.create.cancel')}
              onPress={() => setPreview(false)}
              style={{ flex: 1 }}
              testID="website-create-cancel"
              variant="secondary"
            />
            <Button
              label={t('websites.create.confirm')}
              loading={pending}
              onPress={() => {
                void submit();
              }}
              style={{ flex: 1 }}
              testID="website-create-confirm"
            />
          </View>
        </View>
      </BottomSheet>
    </View>
  );
}
