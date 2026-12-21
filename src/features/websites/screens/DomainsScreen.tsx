import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Banner,
  Button,
  Card,
  ErrorState,
  IconButton,
  Skeleton,
  TextField,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import type { WebsiteDomainEntry } from '../api/types';
import { websiteKeys } from '../api/websites';
import {
  canDeleteDomain,
  knownDomains,
  normalizeDomain,
  validateDomainAddition,
} from '../formValidation';
import { useHttpsConfig } from '../hooks/useHttpsConfig';
import { useWebsiteDomains } from '../hooks/useWebsiteDomains';
import { useWebsiteWrites } from '../hooks/useWebsiteWrites';
import { useWebsites } from '../hooks/useWebsites';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** R3 — add and remove additional domains with primary/last protection. */
export function DomainsScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    siteId?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();
  const queryClient = useQueryClient();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const siteId = Number(paramOf(params.siteId) ?? '0');
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const { list, refresh: refreshList } = useWebsites(serverId, focused, false);
  const { detail, detailQuery, domains, query, refresh } = useWebsiteDomains(
    serverId,
    siteId,
    focused,
  );
  const { https, query: httpsQuery } = useHttpsConfig(serverId, siteId, focused);
  const { addDomain, pending, removeDomain } = useWebsiteWrites(serverId, siteId);

  const primaryDomain = detail?.primaryDomain ?? '';
  const primaryKnown = primaryDomain.trim().length > 0;
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useEffect(() => {
    if (toast == null) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const existing = useMemo(() => {
    const set = knownDomains(list);
    for (const entry of domains) {
      set.add(normalizeDomain(entry.domain));
    }
    return set;
  }, [domains, list]);

  const coverage = useMemo(() => {
    const covered = new Set(https?.certificate?.domains ?? []);
    return domains.map((entry) => ({
      domain: entry.domain,
      covered: covered.has(normalizeDomain(entry.domain)),
    }));
  }, [domains, https]);

  const add = async () => {
    setActionError(null);
    const issue = validateDomainAddition(draft, existing);
    if (issue != null) {
      setDraftError(
        t(
          issue === 'required'
            ? 'websites.domains.errors.required'
            : issue === 'domainFormat'
              ? 'websites.domains.errors.format'
              : 'websites.domains.errors.duplicate',
          { domain: normalizeDomain(draft) },
        ),
      );
      return;
    }
    setDraftError(null);
    const result = await addDomain(siteId, draft);
    if (result.ok) {
      setDraft('');
      setToast({
        message: result.stale ? t('websites.domains.staleToast') : t('websites.domains.addedToast'),
        tone: result.stale ? 'warning' : 'success',
      });
      await Promise.all([
        refresh(),
        refreshList(),
        queryClient.invalidateQueries({ queryKey: websiteKeys.domains(serverId, siteId) }),
      ]);
      return;
    }
    const message =
      result.error instanceof PanelRequestError
        ? result.error.panelError.message
        : t('websites.create.errors.unknown');
    setDraftError(/already used|已存在/i.test(message)
      ? t('websites.domains.errors.duplicate', { domain: normalizeDomain(draft) })
      : message);
  };

  const askDelete = async (entry: WebsiteDomainEntry) => {
    const result = await confirm({
      cancelLabel: t('websites.create.cancel'),
      confirmLabel: t('websites.domains.deleteConfirm'),
      description: t('websites.domains.deleteBody'),
      title: t('websites.domains.deleteTitle', { domain: entry.domain }),
      tone: 'danger',
    });
    if (result == null) {
      return;
    }
    setActionError(null);
    const removed = await removeDomain(siteId, entry.id);
    if (removed.ok) {
      setToast({
        message: removed.stale
          ? t('websites.domains.staleToast')
          : t('websites.domains.deletedToast'),
        tone: removed.stale ? 'warning' : 'success',
      });
      await Promise.all([
        refresh(),
        refreshList(),
        queryClient.invalidateQueries({ queryKey: websiteKeys.domains(serverId, siteId) }),
      ]);
      return;
    }
    setActionError(
      removed.error instanceof PanelRequestError
        ? removed.error.panelError.message
        : t('websites.create.errors.unknown'),
    );
  };

  const error = query.error;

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
        testID="domains-scroll"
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
            testID="domains-back"
          />
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}
            >
              {t('websites.domains.title')}
            </Text>
            {primaryDomain.length > 0 ? (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {primaryDomain}
              </Text>
            ) : null}
          </View>
        </View>

        {error != null ? (
          <ErrorState
            actionLabel={t('websites.retry')}
            message={
              error instanceof PanelRequestError
                ? error.panelError.message
                : t('websites.domains.loadFailedBody')
            }
            onAction={() => {
              void refresh();
            }}
            title={t('websites.domains.loadFailed')}
          />
        ) : null}

        {query.isLoading && domains.length === 0 ? <Skeleton height={160} radius={theme.radius.lg} /> : null}

        {actionError != null ? (
          <Banner message={actionError} testID="domains-error" tone="danger" />
        ) : null}

        {detailQuery.isError ? (
          <Banner
            message={t('websites.domains.primaryUnknownBody')}
            testID="domains-primary-unknown"
            tone="warning"
          />
        ) : null}

        {domains.map((entry) => {
          // Until the primary domain is known, no row may be deleted: the
          // panel itself does not protect the primary or the last domain.
          const deletable = primaryKnown && canDeleteDomain(entry, domains, primaryDomain);
          return (
            <Card key={entry.id} testID={`domain-row-${entry.id}`}>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  gap: theme.spacing['3'],
                }}
              >
                <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                  <Text
                    numberOfLines={1}
                    style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'] }}
                  >
                    {entry.domain}
                  </Text>
                  <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                    {normalizeDomain(entry.domain) === normalizeDomain(primaryDomain)
                      ? t('websites.domains.primary')
                      : `${entry.port}`}
                  </Text>
                </View>
                {!primaryKnown ? null : deletable ? (
                  <Button
                    label={t('websites.domains.deleteAction')}
                    loading={pending}
                    onPress={() => {
                      void askDelete(entry);
                    }}
                    testID={`domain-delete-${entry.id}`}
                    variant="secondary"
                  />
                ) : (
                  <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                    {normalizeDomain(entry.domain) === normalizeDomain(primaryDomain)
                      ? t('websites.domains.protectedPrimary')
                      : t('websites.domains.protectedLast')}
                  </Text>
                )}
              </View>
            </Card>
          );
        })}

        <Card>
          <View style={{ gap: theme.spacing['3'] }}>
            <Text style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}>
              {t('websites.domains.add')}
            </Text>
            <TextField
              error={draftError ?? undefined}
              label={t('websites.domains.add')}
              onChangeText={setDraft}
              placeholder={t('websites.domains.addPlaceholder')}
              testID="domain-add"
              value={draft}
            />
            <Button
              disabled={pending}
              fullWidth
              label={t('websites.domains.addAction')}
              loading={pending}
              onPress={() => {
                void add();
              }}
              testID="domain-add-submit"
            />
          </View>
        </Card>

        <Card testID="domains-coverage">
          <View style={{ gap: theme.spacing['2'] }}>
            <Text style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}>
              {t('websites.domains.coverageTitle')}
            </Text>
            {coverage.length === 0 || https?.certificate == null ? (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {httpsQuery.isLoading
                  ? t('websites.detail.loadingSsl')
                  : t('websites.domains.coverageEmpty')}
              </Text>
            ) : (
              coverage.map((item) => (
                <View
                  key={item.domain}
                  style={{ flexDirection: 'row', justifyContent: 'space-between' }}
                >
                  <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.primary'] }}>
                    {item.domain}
                  </Text>
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: item.covered
                        ? theme.color['status.successText']
                        : theme.color['status.warningText'],
                    }}
                  >
                    {item.covered ? t('websites.domains.covered') : t('websites.domains.uncovered')}
                  </Text>
                </View>
              ))
            )}
          </View>
        </Card>
      </ScrollView>

      {toast ? (
        <Toast message={toast.message} tone={toast.tone} visible testID="domains-toast" />
      ) : null}
    </View>
  );
}
