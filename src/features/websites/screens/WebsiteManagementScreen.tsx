import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import {
  BottomSheet,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FeaturePageHeader,
  FilterChipRail,
  SegmentedControl,
  SelectField,
  Skeleton,
  Switch,
  TextField,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import {
  applyWebsiteSsl,
  createWebsite,
  createWebsiteProxy,
  deleteWebsite,
  deleteWebsiteProxy,
  deleteWebsiteSsl,
  fetchAcmeAccounts,
  fetchWebsiteDetail,
  fetchWebsiteGroups,
  fetchWebsiteProxies,
  fetchWebsites,
  fetchWebsiteSslList,
  operateWebsite,
  setWebsiteProxyStatus,
  updateWebsite,
  updateWebsiteProxy,
  updateWebsiteSslAutoRenew,
  uploadWebsiteSsl,
  websiteKeys,
} from '../api/websites';
import type {
  WebsiteManageType,
  WebsiteProxyInput,
  WebsiteProxyRule,
  WebsiteSslSummary,
  WebsiteSummary,
} from '../api/types';

type Tab = 'sites' | 'certificates';
type Sheet = 'create' | 'edit' | 'upload' | null;

interface SiteDraft {
  alias: string;
  domain: string;
  favorite: boolean;
  groupId: number;
  port: string;
  proxy: string;
  remark: string;
  type: WebsiteManageType;
}

const EMPTY_SITE: SiteDraft = {
  alias: '',
  domain: '',
  favorite: false,
  groupId: 0,
  port: '80',
  proxy: 'http://127.0.0.1:8080',
  remark: '',
  type: 'static',
};

interface ProxyDraft {
  enable: boolean;
  match: string;
  modifier: string;
  name: string;
  proxyHost: string;
  proxyPass: string;
}

const EMPTY_PROXY: ProxyDraft = {
  enable: true,
  match: '/',
  modifier: '',
  name: '',
  proxyHost: '$host',
  proxyPass: 'http://127.0.0.1:8080',
};

interface CertificateApplyDraft {
  acmeAccountId: number;
  autoRenew: boolean;
  keyType: string;
  otherDomains: string;
  primaryDomain: string;
}

const EMPTY_APPLY: CertificateApplyDraft = {
  acmeAccountId: 0,
  autoRenew: true,
  keyType: 'EC256',
  otherDomains: '',
  primaryDomain: '',
};

function paramOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

export function WebsiteManagementScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    tab?: string | string[];
  }>();
  const serverId = paramOf(params.serverId);
  const router = useRouter();
  const queryClient = useQueryClient();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();
  const { session, sessionQuery } = useServerSession(serverId);
  const [tab, setTab] = useState<Tab>(
    paramOf(params.tab) === 'certificates' ? 'certificates' : 'sites',
  );
  const [sheet, setSheet] = useState<Sheet>(null);
  const [siteDraft, setSiteDraft] = useState<SiteDraft>({ ...EMPTY_SITE });
  const [selectedSite, setSelectedSite] = useState<WebsiteSummary | null>(null);
  const [certificatePem, setCertificatePem] = useState('');
  const [privateKeyPem, setPrivateKeyPem] = useState('');
  const [certificateDescription, setCertificateDescription] = useState('');
  const [certificateApplyOpen, setCertificateApplyOpen] = useState(false);
  const [applyDraft, setApplyDraft] = useState<CertificateApplyDraft>({ ...EMPTY_APPLY });
  const [proxySite, setProxySite] = useState<WebsiteSummary | null>(null);
  const [proxyMode, setProxyMode] = useState<'list' | 'form'>('list');
  const [proxyDraft, setProxyDraft] = useState<ProxyDraft>({ ...EMPTY_PROXY });
  const [proxyEditing, setProxyEditing] = useState<WebsiteProxyRule | null>(null);
  const [proxySaving, setProxySaving] = useState(false);
  const [proxyBusyName, setProxyBusyName] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useEffect(
    () => () => {
      if (toastTimerRef.current != null) {
        clearTimeout(toastTimerRef.current);
      }
    },
    [],
  );

  const sitesQuery = useQuery({
    enabled: session != null,
    queryFn: () => fetchWebsites(session!),
    queryKey: websiteKeys.list(serverId),
    retry: false,
  });
  const groupsQuery = useQuery({
    enabled: session != null,
    queryFn: () => fetchWebsiteGroups(session!),
    queryKey: websiteKeys.groups(serverId),
    retry: false,
  });
  const certificatesQuery = useQuery({
    enabled: session != null,
    queryFn: () => fetchWebsiteSslList(session!),
    queryKey: websiteKeys.sslList(serverId),
    retry: false,
  });
  const acmeQuery = useQuery({
    enabled: session != null && certificateApplyOpen,
    queryFn: () => fetchAcmeAccounts(session!),
    queryKey: websiteKeys.acme(serverId),
    retry: false,
  });
  const proxiesQuery = useQuery({
    enabled: session != null && proxySite != null,
    queryFn: () => fetchWebsiteProxies(session!, proxySite!.id),
    queryKey: websiteKeys.proxies(serverId, proxySite?.id ?? 0),
    retry: false,
  });

  const groups = useMemo(() => groupsQuery.data ?? [], [groupsQuery.data]);
  const groupOptions = useMemo(
    () => groups.map((group) => ({ label: group.name, value: String(group.id) })),
    [groups],
  );
  const acmeOptions = useMemo(
    () =>
      (acmeQuery.data ?? []).map((account) => ({
        label: account.email.length > 0 ? `${account.email} (${account.type})` : account.type,
        value: String(account.id),
      })),
    [acmeQuery.data],
  );
  const proxyRules = proxiesQuery.data ?? [];

  useEffect(() => {
    const accounts = acmeQuery.data;
    if (!certificateApplyOpen || accounts == null || accounts.length === 0) {
      return;
    }
    setApplyDraft((current) => {
      if (accounts.some((account) => account.id === current.acmeAccountId)) {
        return current;
      }
      const first = accounts[0]!;
      return { ...current, acmeAccountId: first.id, keyType: first.keyType || current.keyType };
    });
  }, [acmeQuery.data, certificateApplyOpen]);
  const defaultGroupId = groups.find((group) => group.isDefault)?.id ?? groups[0]?.id ?? 0;
  const error = sessionQuery.error ?? sitesQuery.error ?? certificatesQuery.error;

  const notify = (message: string, tone: Tone = 'success') => {
    if (toastTimerRef.current != null) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToast(null);
    }, 2500);
  };

  const refreshSites = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: websiteKeys.list(serverId) }),
      queryClient.invalidateQueries({ queryKey: websiteKeys.sslList(serverId) }),
    ]);
  };

  const openCreate = () => {
    setSiteDraft({ ...EMPTY_SITE, groupId: defaultGroupId });
    setSelectedSite(null);
    setErrors({});
    setSheet('create');
  };

  const openEdit = async (site: WebsiteSummary) => {
    if (session == null) {
      return;
    }
    setBusyId(`edit:${site.id}`);
    try {
      const detail = await queryClient.fetchQuery({
        queryFn: () => fetchWebsiteDetail(session, site.id),
        queryKey: websiteKeys.detail(serverId, site.id),
      });
      setSelectedSite(site);
      setSiteDraft({
        alias: detail.alias,
        domain: detail.primaryDomain,
        favorite: detail.favorite,
        groupId: detail.websiteGroupId || defaultGroupId,
        port: '80',
        proxy: '',
        remark: detail.remark,
        type: detail.type === 'proxy' ? 'proxy' : 'static',
      });
      setErrors({});
      setSheet('edit');
    } catch {
      notify(t('websites.manage.operationFailed'), 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const openUpload = () => {
    setCertificatePem('');
    setCertificateDescription('');
    setPrivateKeyPem('');
    setErrors({});
    setSheet('upload');
  };

  const openCertificateApply = () => {
    setApplyDraft({ ...EMPTY_APPLY });
    setErrors({});
    setCertificateApplyOpen(true);
  };

  const saveCertificateApply = async () => {
    if (session == null) {
      return;
    }
    const nextErrors: Record<string, string> = {};
    const primaryDomain = applyDraft.primaryDomain.trim();
    if (primaryDomain.length === 0) {
      nextErrors.primaryDomain = t('websites.manage.errors.primaryDomain');
    }
    if (applyDraft.acmeAccountId <= 0) {
      nextErrors.acme = t('websites.manage.errors.acme');
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    const otherDomains = applyDraft.otherDomains
      .split(/[\n,]+/)
      .map((domain) => domain.trim())
      .filter((domain) => domain.length > 0 && domain !== primaryDomain)
      .join('\n');
    setSaving(true);
    try {
      await applyWebsiteSsl(session, {
        acmeAccountId: applyDraft.acmeAccountId,
        autoRenew: applyDraft.autoRenew,
        keyType: applyDraft.keyType,
        otherDomains,
        primaryDomain,
      });
      setCertificateApplyOpen(false);
      await refreshSites();
      notify(t('websites.manage.certificateQueued'));
    } catch (requestError) {
      setErrors({
        submit:
          requestError instanceof PanelRequestError
            ? requestError.panelError.message
            : t('websites.manage.errors.save'),
      });
    } finally {
      setSaving(false);
    }
  };

  const openProxyRules = (site: WebsiteSummary) => {
    setProxySite(site);
    setProxyMode('list');
    setProxyEditing(null);
    setErrors({});
  };

  const closeProxyRules = () => {
    if (!proxySaving) {
      setProxySite(null);
      setProxyMode('list');
      setProxyEditing(null);
    }
  };

  const openProxyCreate = () => {
    setProxyEditing(null);
    setProxyDraft({ ...EMPTY_PROXY });
    setErrors({});
    setProxyMode('form');
  };

  const openProxyEdit = (rule: WebsiteProxyRule) => {
    setProxyEditing(rule);
    setProxyDraft({
      enable: rule.enable,
      match: rule.match || '/',
      modifier: rule.modifier,
      name: rule.name,
      proxyHost: rule.proxyHost || '$host',
      proxyPass: rule.proxyPass,
    });
    setErrors({});
    setProxyMode('form');
  };

  const refreshProxyRules = async (siteId: number) => {
    await queryClient.invalidateQueries({ queryKey: websiteKeys.proxies(serverId, siteId) });
  };

  const saveProxy = async () => {
    if (session == null || proxySite == null) {
      return;
    }
    const nextErrors: Record<string, string> = {};
    const name = proxyDraft.name.trim();
    const match = proxyDraft.match.trim();
    const proxyPass = proxyDraft.proxyPass.trim();
    if (name.length === 0) {
      nextErrors.proxyName = t('websites.manage.errors.proxyName');
    }
    if (!match.startsWith('/')) {
      nextErrors.proxyPath = t('websites.manage.errors.proxyPath');
    }
    if (!/^https?:\/\/.+/.test(proxyPass)) {
      nextErrors.proxyUpstream = t('websites.manage.errors.proxyUpstream');
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    const editing = proxyEditing != null;
    const input: WebsiteProxyInput = {
      enable: proxyDraft.enable,
      match,
      modifier: proxyDraft.modifier.trim(),
      name,
      proxyHost: proxyDraft.proxyHost.trim() || '$host',
      proxyPass,
      websiteId: proxySite.id,
      // Preserve settings the mobile form does not expose; the update endpoint
      // rewrites the whole location block and would otherwise drop them.
      ...(proxyEditing != null
        ? {
            allowCredentials: proxyEditing.allowCredentials,
            allowHeaders: proxyEditing.allowHeaders,
            allowMethods: proxyEditing.allowMethods,
            allowOrigins: proxyEditing.allowOrigins,
            cache: proxyEditing.cache,
            cacheTime: proxyEditing.cacheTime,
            cacheUnit: proxyEditing.cacheUnit,
            cors: proxyEditing.cors,
            preflight: proxyEditing.preflight,
            proxySSLName: proxyEditing.proxySSLName,
            replaces: proxyEditing.replaces,
            serverCacheTime: proxyEditing.serverCacheTime,
            serverCacheUnit: proxyEditing.serverCacheUnit,
            sni: proxyEditing.sni,
            sslVerify: proxyEditing.sslVerify,
          }
        : {}),
    };
    setProxySaving(true);
    try {
      if (editing) {
        await updateWebsiteProxy(session, input);
      } else {
        await createWebsiteProxy(session, input);
      }
      await refreshProxyRules(proxySite.id);
      setProxyMode('list');
      notify(t(editing ? 'websites.manage.proxyUpdated' : 'websites.manage.proxyCreated'));
    } catch (requestError) {
      setErrors({
        submit:
          requestError instanceof PanelRequestError
            ? requestError.panelError.message
            : t('websites.manage.errors.save'),
      });
    } finally {
      setProxySaving(false);
    }
  };

  const toggleProxy = async (rule: WebsiteProxyRule, enable: boolean) => {
    if (session == null || proxySite == null) {
      return;
    }
    setProxyBusyName(rule.name);
    try {
      await setWebsiteProxyStatus(session, proxySite.id, rule.name, enable);
      await refreshProxyRules(proxySite.id);
      notify(t(enable ? 'websites.manage.proxyEnabled' : 'websites.manage.proxyDisabled'));
    } catch {
      notify(t('websites.manage.operationFailed'), 'danger');
    } finally {
      setProxyBusyName(null);
    }
  };

  const requestDeleteProxy = (rule: WebsiteProxyRule) => {
    if (proxySite == null) {
      return;
    }
    const siteId = proxySite.id;
    void confirm({
      cancelLabel: t('common.cancel'),
      confirmLabel: t('websites.manage.delete'),
      description: t('websites.manage.deleteProxyBody', { name: rule.name }),
      onConfirm: async () => {
        if (session == null) {
          return;
        }
        setProxyBusyName(rule.name);
        try {
          await deleteWebsiteProxy(session, siteId, rule.name);
          await refreshProxyRules(siteId);
          notify(t('websites.manage.deleted'));
        } catch {
          notify(t('websites.manage.operationFailed'), 'danger');
        } finally {
          setProxyBusyName(null);
        }
      },
      title: t('websites.manage.deleteProxyTitle'),
      tone: 'danger',
    });
  };

  const closeSheet = () => {
    if (!saving) {
      setSheet(null);
    }
  };

  const saveSite = async () => {
    if (session == null) {
      return;
    }
    const nextErrors: Record<string, string> = {};
    if (siteDraft.domain.trim().length === 0) {
      nextErrors.domain = t('websites.manage.errors.domain');
    }
    if (sheet === 'create' && siteDraft.alias.trim().length === 0) {
      nextErrors.alias = t('websites.manage.errors.alias');
    }
    if (siteDraft.groupId <= 0) {
      nextErrors.group = t('websites.manage.errors.group');
    }
    if (siteDraft.type === 'proxy' && siteDraft.proxy.trim().length === 0) {
      nextErrors.proxy = t('websites.manage.errors.proxy');
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setSaving(true);
    try {
      if (sheet === 'edit' && selectedSite != null) {
        await updateWebsite(session, {
          favorite: siteDraft.favorite,
          id: selectedSite.id,
          primaryDomain: siteDraft.domain.trim(),
          remark: siteDraft.remark.trim(),
          websiteGroupId: siteDraft.groupId,
        });
        notify(t('websites.manage.updated'));
      } else {
        await createWebsite(session, {
          alias: siteDraft.alias.trim(),
          domain: siteDraft.domain.trim(),
          port: Number(siteDraft.port) || 80,
          proxy: siteDraft.proxy.trim(),
          remark: siteDraft.remark.trim(),
          type: siteDraft.type,
          websiteGroupId: siteDraft.groupId,
        });
        notify(t('websites.manage.created'));
      }
      setSheet(null);
      await refreshSites();
    } catch (requestError) {
      setErrors({
        submit:
          requestError instanceof PanelRequestError
            ? requestError.panelError.message
            : t('websites.manage.errors.save'),
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleSite = async (site: WebsiteSummary) => {
    if (session == null) {
      return;
    }
    const operation = site.status.toLowerCase() === 'running' ? 'stop' : 'start';
    setBusyId(`site:${site.id}`);
    try {
      await operateWebsite(session, site.id, operation);
      await refreshSites();
      notify(t(operation === 'stop' ? 'websites.manage.stopped' : 'websites.manage.started'));
    } catch {
      notify(t('websites.manage.operationFailed'), 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const requestDeleteSite = (site: WebsiteSummary) => {
    void confirm({
      cancelLabel: t('common.cancel'),
      confirmLabel: t('websites.manage.delete'),
      description: t('websites.manage.deleteSiteBody', { name: site.primaryDomain }),
      onConfirm: async () => {
        if (session == null) {
          return;
        }
        setBusyId(`site:${site.id}`);
        try {
          await deleteWebsite(session, site.id);
          await refreshSites();
          notify(t('websites.manage.deleted'));
        } catch {
          notify(t('websites.manage.operationFailed'), 'danger');
        } finally {
          setBusyId(null);
        }
      },
      title: t('websites.manage.deleteSiteTitle'),
      tone: 'danger',
    });
  };

  const requestDeleteCertificate = (certificate: WebsiteSslSummary) => {
    void confirm({
      cancelLabel: t('common.cancel'),
      confirmLabel: t('websites.manage.delete'),
      description: t('websites.manage.deleteCertificateBody', {
        name: certificate.primaryDomain,
      }),
      onConfirm: async () => {
        if (session == null) {
          return;
        }
        setBusyId(`certificate:${certificate.id}`);
        try {
          await deleteWebsiteSsl(session, certificate.id);
          await refreshSites();
          notify(t('websites.manage.deleted'));
        } catch {
          notify(t('websites.manage.operationFailed'), 'danger');
        } finally {
          setBusyId(null);
        }
      },
      title: t('websites.manage.deleteCertificateTitle'),
      tone: 'danger',
    });
  };

  const setAutoRenew = async (certificate: WebsiteSslSummary, autoRenew: boolean) => {
    if (session == null) {
      return;
    }
    setBusyId(`certificate:${certificate.id}`);
    try {
      await updateWebsiteSslAutoRenew(session, certificate, autoRenew);
      await refreshSites();
      notify(t('websites.manage.updated'));
    } catch {
      notify(t('websites.manage.operationFailed'), 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const saveCertificate = async () => {
    if (session == null) {
      return;
    }
    const nextErrors: Record<string, string> = {};
    if (!certificatePem.includes('BEGIN CERTIFICATE')) {
      nextErrors.certificate = t('websites.manage.errors.certificate');
    }
    if (!privateKeyPem.includes('PRIVATE KEY')) {
      nextErrors.privateKey = t('websites.manage.errors.privateKey');
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setSaving(true);
    try {
      await uploadWebsiteSsl(session, {
        certificate: certificatePem.trim(),
        description: certificateDescription.trim(),
        privateKey: privateKeyPem.trim(),
      });
      setSheet(null);
      await refreshSites();
      notify(t('websites.manage.certificateUploaded'));
    } catch (requestError) {
      setErrors({
        submit:
          requestError instanceof PanelRequestError
            ? requestError.panelError.message
            : t('websites.manage.errors.save'),
      });
    } finally {
      setSaving(false);
    }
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
        keyboardShouldPersistTaps="handled"
        testID="website-management-scroll"
      >
        <FeaturePageHeader
          onBack={() => router.back()}
          subtitle={t('websites.manage.subtitle')}
          title={t('websites.manage.title')}
        />
        <SegmentedControl
          onChange={(value) => setTab(value === 'certificates' ? 'certificates' : 'sites')}
          options={[
            { label: t('websites.manage.siteTab'), value: 'sites' },
            { label: t('websites.manage.certificateTab'), value: 'certificates' },
          ]}
          testID="website-management-tabs"
          value={tab}
        />
        {error != null ? (
          <ErrorState
            actionLabel={t('websites.retry')}
            message={
              error instanceof PanelRequestError
                ? error.panelError.message
                : t('websites.manage.errors.load')
            }
            onAction={() => {
              void sitesQuery.refetch();
              void certificatesQuery.refetch();
            }}
            title={t('websites.manage.errors.load')}
          />
        ) : null}

        {tab === 'sites' ? (
          <>
            <Button
              disabled={groups.length === 0}
              label={t('websites.manage.createSite')}
              onPress={openCreate}
              testID="website-create"
            />
            {groupsQuery.isSuccess && groups.length === 0 ? (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('websites.manage.noGroups')}
              </Text>
            ) : null}
            {sitesQuery.isPending ? <Skeleton height={140} radius={theme.radius.lg} /> : null}
            {sitesQuery.isSuccess && (sitesQuery.data ?? []).length === 0 ? (
              <EmptyState
                description={t('websites.manage.emptySites')}
                title={t('websites.manage.noSites')}
              />
            ) : null}
            {(sitesQuery.data ?? []).map((site) => {
              const running = site.status.toLowerCase() === 'running';
              const busy = busyId === `site:${site.id}`;
              const editing = busyId === `edit:${site.id}`;
              return (
                <Card key={site.id} testID={`managed-website-${site.id}`}>
                  <View style={{ gap: theme.spacing['3'] }}>
                    <View style={{ gap: theme.spacing['1'] }}>
                      <Text
                        style={{
                          ...textStyle(theme, 'cardTitle'),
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
                        {site.alias || site.remark || site.type}
                      </Text>
                    </View>
                    <View
                      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing['2'] }}
                    >
                      <Button
                        label={t(running ? 'websites.manage.stop' : 'websites.manage.start')}
                        loading={busy}
                        onPress={() => void toggleSite(site)}
                        testID={`website-toggle-${site.id}`}
                        variant="secondary"
                      />
                      <Button
                        label={t('websites.manage.edit')}
                        loading={editing}
                        onPress={() => void openEdit(site)}
                        testID={`website-edit-${site.id}`}
                        variant="secondary"
                      />
                      <Button
                        label={t('websites.manage.proxyRules')}
                        onPress={() => openProxyRules(site)}
                        testID={`website-proxy-${site.id}`}
                        variant="secondary"
                      />
                      <Button
                        disabled={busy}
                        label={t('websites.manage.delete')}
                        onPress={() => requestDeleteSite(site)}
                        testID={`website-delete-${site.id}`}
                        variant="danger"
                      />
                    </View>
                  </View>
                </Card>
              );
            })}
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing['2'] }}>
              <Button
                label={t('websites.manage.applyCertificate')}
                onPress={openCertificateApply}
                testID="website-certificate-apply"
              />
              <Button
                label={t('websites.manage.uploadCertificate')}
                onPress={openUpload}
                testID="website-certificate-upload"
                variant="secondary"
              />
            </View>
            {certificatesQuery.isPending ? (
              <Skeleton height={140} radius={theme.radius.lg} />
            ) : null}
            {certificatesQuery.isSuccess && (certificatesQuery.data ?? []).length === 0 ? (
              <EmptyState
                description={t('websites.manage.emptyCertificates')}
                title={t('websites.manage.noCertificates')}
              />
            ) : null}
            {(certificatesQuery.data ?? []).map((certificate) => {
              const busy = busyId === `certificate:${certificate.id}`;
              const canAutoRenew = !['dnsManual', 'manual', 'fromMaster'].includes(
                certificate.provider,
              );
              return (
                <Card key={certificate.id} testID={`managed-certificate-${certificate.id}`}>
                  <View style={{ gap: theme.spacing['3'] }}>
                    <View style={{ gap: theme.spacing['1'] }}>
                      <Text
                        style={{
                          ...textStyle(theme, 'cardTitle'),
                          color: theme.color['text.primary'],
                        }}
                      >
                        {certificate.primaryDomain}
                      </Text>
                      <Text
                        style={{
                          ...textStyle(theme, 'caption'),
                          color: theme.color['text.muted'],
                        }}
                      >
                        {t('websites.manage.certificateMeta', {
                          date: certificate.expireDate || '—',
                          provider: certificate.provider || '—',
                        })}
                      </Text>
                    </View>
                    <View
                      style={{
                        alignItems: 'center',
                        flexDirection: 'row',
                        gap: theme.spacing['3'],
                      }}
                    >
                      <Text
                        style={{
                          ...textStyle(theme, 'bodyMedium'),
                          color: theme.color['text.primary'],
                          flex: 1,
                        }}
                      >
                        {t('websites.manage.autoRenew')}
                      </Text>
                      <Switch
                        accessibilityLabel={t('websites.manage.autoRenew')}
                        disabled={busy || !canAutoRenew}
                        onValueChange={(value) => void setAutoRenew(certificate, value)}
                        testID={`certificate-auto-renew-${certificate.id}`}
                        value={certificate.autoRenew}
                      />
                    </View>
                    {!canAutoRenew ? (
                      <Text
                        style={{
                          ...textStyle(theme, 'caption'),
                          color: theme.color['text.muted'],
                        }}
                      >
                        {t('websites.manage.autoRenewUnavailable')}
                      </Text>
                    ) : null}
                    <Button
                      disabled={busy}
                      label={t('websites.manage.delete')}
                      onPress={() => requestDeleteCertificate(certificate)}
                      testID={`certificate-delete-${certificate.id}`}
                      variant="danger"
                    />
                  </View>
                </Card>
              );
            })}
          </>
        )}
        {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
      </ScrollView>

      <BottomSheet
        onClose={closeSheet}
        testID="website-site-sheet"
        title={t(sheet === 'edit' ? 'websites.manage.editSite' : 'websites.manage.createSite')}
        visible={sheet === 'create' || sheet === 'edit'}
      >
        <ScrollView contentContainerStyle={{ gap: theme.spacing['3'] }}>
          {sheet === 'create' ? (
            <FilterChipRail
              onChange={(value) =>
                setSiteDraft((current) => ({ ...current, type: value as WebsiteManageType }))
              }
              options={[
                { label: t('websites.types.static'), value: 'static' },
                { label: t('websites.types.proxy'), value: 'proxy' },
              ]}
              testID="website-create-type"
              value={siteDraft.type}
            />
          ) : null}
          <TextField
            error={errors.domain}
            label={t('websites.manage.domain')}
            onChangeText={(domain) => setSiteDraft((current) => ({ ...current, domain }))}
            placeholder="example.com"
            testID="website-manage-domain"
            value={siteDraft.domain}
          />
          {sheet === 'create' ? (
            <TextField
              error={errors.alias}
              label={t('websites.manage.alias')}
              onChangeText={(alias) => setSiteDraft((current) => ({ ...current, alias }))}
              testID="website-manage-alias"
              value={siteDraft.alias}
            />
          ) : null}
          <SelectField
            error={errors.group}
            label={t('websites.manage.group')}
            onChange={(value) =>
              setSiteDraft((current) => ({ ...current, groupId: Number(value) }))
            }
            options={groupOptions}
            testID="website-manage-group"
            value={siteDraft.groupId > 0 ? String(siteDraft.groupId) : undefined}
          />
          {sheet === 'create' ? (
            <TextField
              hint={t('websites.manage.portHelp')}
              keyboardType="number-pad"
              label={t('websites.manage.port')}
              onChangeText={(port) => setSiteDraft((current) => ({ ...current, port }))}
              testID="website-manage-port"
              value={siteDraft.port}
            />
          ) : null}
          {sheet === 'create' && siteDraft.type === 'proxy' ? (
            <TextField
              error={errors.proxy}
              label={t('websites.manage.proxy')}
              onChangeText={(proxy) => setSiteDraft((current) => ({ ...current, proxy }))}
              testID="website-manage-proxy"
              value={siteDraft.proxy}
            />
          ) : null}
          <TextField
            label={t('websites.manage.remark')}
            multiline
            numberOfLines={3}
            onChangeText={(remark) => setSiteDraft((current) => ({ ...current, remark }))}
            testID="website-manage-remark"
            value={siteDraft.remark}
          />
          {errors.submit ? (
            <Text
              style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
            >
              {errors.submit}
            </Text>
          ) : null}
          <Button
            label={t(sheet === 'edit' ? 'websites.manage.save' : 'websites.manage.create')}
            loading={saving}
            onPress={() => void saveSite()}
            testID="website-manage-save"
          />
        </ScrollView>
      </BottomSheet>

      <BottomSheet
        onClose={closeSheet}
        testID="website-certificate-sheet"
        title={t('websites.manage.uploadCertificate')}
        visible={sheet === 'upload'}
      >
        <ScrollView
          contentContainerStyle={{ gap: theme.spacing['3'] }}
          keyboardShouldPersistTaps="handled"
        >
          <TextField
            error={errors.certificate}
            label={t('websites.manage.certificatePem')}
            multiline
            numberOfLines={6}
            onChangeText={setCertificatePem}
            testID="certificate-pem"
            value={certificatePem}
          />
          <TextField
            error={errors.privateKey}
            label={t('websites.manage.privateKeyPem')}
            multiline
            numberOfLines={6}
            onChangeText={setPrivateKeyPem}
            secureTextEntry
            testID="certificate-private-key"
            value={privateKeyPem}
          />
          <TextField
            label={t('websites.manage.certificateDescription')}
            onChangeText={setCertificateDescription}
            testID="certificate-description"
            value={certificateDescription}
          />
          {errors.submit ? (
            <Text
              style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
            >
              {errors.submit}
            </Text>
          ) : null}
          <Button
            label={t('websites.manage.upload')}
            loading={saving}
            onPress={() => void saveCertificate()}
            testID="certificate-upload-save"
          />
        </ScrollView>
      </BottomSheet>
      <BottomSheet
        onClose={() => {
          if (!saving) {
            setCertificateApplyOpen(false);
          }
        }}
        testID="website-certificate-apply-sheet"
        title={t('websites.manage.applyTitle')}
        visible={certificateApplyOpen}
      >
        <ScrollView
          contentContainerStyle={{ gap: theme.spacing['3'] }}
          keyboardShouldPersistTaps="handled"
        >
          {acmeQuery.isPending ? <Skeleton height={80} radius={theme.radius.md} /> : null}
          {acmeQuery.error != null ? (
            <Text
              style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
            >
              {acmeQuery.error instanceof PanelRequestError
                ? acmeQuery.error.panelError.message
                : t('websites.manage.acmeLoadFailed')}
            </Text>
          ) : null}
          {acmeQuery.isSuccess && acmeOptions.length === 0 ? (
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('websites.manage.noAcme')}
            </Text>
          ) : null}
          <TextField
            error={errors.primaryDomain}
            label={t('websites.manage.primaryDomain')}
            onChangeText={(primaryDomain) =>
              setApplyDraft((current) => ({ ...current, primaryDomain }))
            }
            placeholder="example.com"
            testID="certificate-apply-domain"
            value={applyDraft.primaryDomain}
          />
          <TextField
            hint={t('websites.manage.otherDomainsHelp')}
            label={t('websites.manage.otherDomains')}
            multiline
            numberOfLines={3}
            onChangeText={(otherDomains) =>
              setApplyDraft((current) => ({ ...current, otherDomains }))
            }
            placeholder={'www.example.com\nblog.example.com'}
            testID="certificate-apply-other-domains"
            value={applyDraft.otherDomains}
          />
          <SelectField
            error={errors.acme}
            label={t('websites.manage.acmeAccount')}
            onChange={(value) => {
              const account = (acmeQuery.data ?? []).find((item) => item.id === Number(value));
              setApplyDraft((current) => ({
                ...current,
                acmeAccountId: Number(value),
                keyType: account?.keyType || current.keyType,
              }));
            }}
            options={acmeOptions}
            placeholder={t('websites.manage.acmeAccount')}
            testID="certificate-apply-acme"
            value={applyDraft.acmeAccountId > 0 ? String(applyDraft.acmeAccountId) : undefined}
          />
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('websites.manage.http01Help')}
          </Text>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['3'] }}>
            <Text
              style={{
                ...textStyle(theme, 'bodyMedium'),
                color: theme.color['text.primary'],
                flex: 1,
              }}
            >
              {t('websites.manage.autoRenew')}
            </Text>
            <Switch
              accessibilityLabel={t('websites.manage.autoRenew')}
              onValueChange={(autoRenew) => setApplyDraft((current) => ({ ...current, autoRenew }))}
              testID="certificate-apply-auto-renew"
              value={applyDraft.autoRenew}
            />
          </View>
          {errors.submit ? (
            <Text
              style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
            >
              {errors.submit}
            </Text>
          ) : null}
          <Button
            disabled={acmeQuery.isSuccess && acmeOptions.length === 0}
            label={t('websites.manage.apply')}
            loading={saving}
            onPress={() => void saveCertificateApply()}
            testID="certificate-apply-save"
          />
        </ScrollView>
      </BottomSheet>

      <BottomSheet
        onClose={closeProxyRules}
        testID="website-proxy-sheet"
        title={t('websites.manage.proxyRulesTitle')}
        visible={proxySite != null}
      >
        {proxyMode === 'list' ? (
          <ScrollView contentContainerStyle={{ gap: theme.spacing['3'] }}>
            {proxySite != null ? (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {proxySite.primaryDomain}
              </Text>
            ) : null}
            <Button
              label={t('websites.manage.addProxy')}
              onPress={openProxyCreate}
              testID="proxy-add"
            />
            {proxiesQuery.isPending ? <Skeleton height={120} radius={theme.radius.lg} /> : null}
            {proxiesQuery.error != null ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
              >
                {proxiesQuery.error instanceof PanelRequestError
                  ? proxiesQuery.error.panelError.message
                  : t('websites.manage.proxyLoadFailed')}
              </Text>
            ) : null}
            {proxiesQuery.isSuccess && proxyRules.length === 0 ? (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('websites.manage.noProxyRules')}
              </Text>
            ) : null}
            {proxyRules.map((rule) => {
              const busy = proxyBusyName === rule.name;
              return (
                <Card key={rule.name} testID={`proxy-rule-${rule.name}`}>
                  <View style={{ gap: theme.spacing['2'] }}>
                    <View
                      style={{
                        alignItems: 'center',
                        flexDirection: 'row',
                        gap: theme.spacing['2'],
                      }}
                    >
                      <Text
                        style={{
                          ...textStyle(theme, 'cardTitle'),
                          color: theme.color['text.primary'],
                          flex: 1,
                        }}
                      >
                        {rule.name}
                      </Text>
                      <Switch
                        accessibilityLabel={`${rule.name} ${t('websites.manage.proxyEnable')}`}
                        disabled={busy}
                        onValueChange={(value) => void toggleProxy(rule, value)}
                        testID={`proxy-rule-toggle-${rule.name}`}
                        value={rule.enable}
                      />
                    </View>
                    <Text
                      style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                    >
                      {`${rule.match || '/'} → ${rule.proxyPass}`}
                    </Text>
                    <View
                      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing['2'] }}
                    >
                      <Button
                        disabled={busy || !rule.enable}
                        label={t('websites.manage.edit')}
                        onPress={() => openProxyEdit(rule)}
                        testID={`proxy-rule-edit-${rule.name}`}
                        variant="secondary"
                      />
                      <Button
                        disabled={busy}
                        label={t('websites.manage.delete')}
                        onPress={() => requestDeleteProxy(rule)}
                        testID={`proxy-rule-delete-${rule.name}`}
                        variant="danger"
                      />
                    </View>
                  </View>
                </Card>
              );
            })}
          </ScrollView>
        ) : (
          <ScrollView
            contentContainerStyle={{ gap: theme.spacing['3'] }}
            keyboardShouldPersistTaps="handled"
          >
            <TextField
              editable={proxyEditing == null}
              error={errors.proxyName}
              hint={t('websites.manage.proxyNameHelp')}
              label={t('websites.manage.proxyName')}
              onChangeText={(name) => setProxyDraft((current) => ({ ...current, name }))}
              placeholder="api"
              testID="proxy-form-name"
              value={proxyDraft.name}
            />
            <TextField
              error={errors.proxyPath}
              hint={t('websites.manage.proxyPathHelp')}
              label={t('websites.manage.proxyPath')}
              onChangeText={(match) => setProxyDraft((current) => ({ ...current, match }))}
              placeholder="/"
              testID="proxy-form-match"
              value={proxyDraft.match}
            />
            <TextField
              error={errors.proxyUpstream}
              label={t('websites.manage.proxyUpstream')}
              onChangeText={(proxyPass) => setProxyDraft((current) => ({ ...current, proxyPass }))}
              placeholder="http://127.0.0.1:8080"
              testID="proxy-form-upstream"
              value={proxyDraft.proxyPass}
            />
            <TextField
              hint={t('websites.manage.proxyHostHelp')}
              label={t('websites.manage.proxyHost')}
              onChangeText={(proxyHost) => setProxyDraft((current) => ({ ...current, proxyHost }))}
              placeholder="$host"
              testID="proxy-form-host"
              value={proxyDraft.proxyHost}
            />
            <TextField
              hint={t('websites.manage.proxyModifierHelp')}
              label={t('websites.manage.proxyModifier')}
              onChangeText={(modifier) => setProxyDraft((current) => ({ ...current, modifier }))}
              placeholder="="
              testID="proxy-form-modifier"
              value={proxyDraft.modifier}
            />
            {errors.submit ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
              >
                {errors.submit}
              </Text>
            ) : null}
            <Button
              label={t('websites.manage.save')}
              loading={proxySaving}
              onPress={() => void saveProxy()}
              testID="proxy-save"
            />
            <Button
              disabled={proxySaving}
              label={t('common.cancel')}
              onPress={() => setProxyMode('list')}
              testID="proxy-cancel"
              variant="secondary"
            />
          </ScrollView>
        )}
      </BottomSheet>
    </View>
  );
}
