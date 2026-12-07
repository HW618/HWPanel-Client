import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
  ErrorState,
  IconButton,
  KeyValueCard,
  Skeleton,
  TextField,
  textStyle,
  Toast,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import {
  classifyWebsiteWriteMessage,
  issueOf,
  isProxyRuleEditable,
  sortProxyRules,
  validateProxyRule,
  type WebsiteFormField,
  type WebsiteFormIssue,
} from '../formValidation';
import { useProxyRules } from '../hooks/useProxyRules';
import { useWebsites } from '../hooks/useWebsites';
import { useWebsiteWrites } from '../hooks/useWebsiteWrites';
import { issueCopy } from './CreateWebsiteScreen';

type Translate = (key: string, params?: Record<string, string | number>) => string;

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** R2 — edit one proxy location, with a save-before diff and read-back. */
export function ProxyRuleScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    siteId?: string | string[];
    ruleIndex?: string | string[];
    ruleName?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const tr = t as unknown as Translate;
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const siteId = Number(paramOf(params.siteId) ?? '0');
  const index = Number(paramOf(params.ruleIndex) ?? '0');
  const wantedName = paramOf(params.ruleName) ?? '';
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const { list } = useWebsites(serverId, focused);
  const { query, refresh, rules } = useProxyRules(serverId, siteId, focused);
  const { pending, saveRule } = useWebsiteWrites(serverId, siteId);
  const sorted = useMemo(() => sortProxyRules(rules), [rules]);
  // `rule.name` is stable across match edits; the sort index is not.
  const rule = useMemo(() => {
    if (wantedName.length > 0) {
      const named = sorted.find((item) => item.name === wantedName);
      if (named != null) {
        return named;
      }
    }
    return Number.isInteger(index) ? sorted[index] : undefined;
  }, [index, sorted, wantedName]);
  const editable = rule != null && isProxyRuleEditable(rule);
  const site = list.find((item) => item.id === siteId);

  const [path, setPath] = useState('');
  const [upstream, setUpstream] = useState('');
  const [issues, setIssues] = useState<WebsiteFormIssue[]>([]);
  const [preview, setPreview] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useEffect(() => {
    if (rule != null) {
      setPath(rule.match);
      setUpstream(rule.proxyPass);
      setIssues([]);
      setSaveError(null);
    }
  }, [rule]);

  useEffect(() => {
    if (toast == null) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const errorOf = (field: WebsiteFormField) => issueCopy(issueOf(issues, field), tr);

  const openPreview = () => {
    if (rule == null) {
      return;
    }
    const found = validateProxyRule(
      { path, upstream },
      sorted.map((item) => item.match),
      rule.match,
    );
    setIssues(found);
    setSaveError(null);
    if (found.length === 0) {
      setPreview(true);
    }
  };

  const submit = async () => {
    if (rule == null) {
      return;
    }
    setSaveError(null);
    const result = await saveRule(rule, path.trim(), upstream.trim());
    if (result.ok) {
      setPreview(false);
      if (result.stale) {
        setToast({ message: t('websites.rule.stale'), tone: 'warning' });
      } else {
        setToast({ message: t('websites.rule.saved'), tone: 'success' });
      }
      await refresh();
      return;
    }
    const message =
      result.error instanceof PanelRequestError
        ? result.error.panelError.message
        : t('websites.create.errors.unknown');
    switch (
      result.error instanceof PanelRequestError ? classifyWebsiteWriteMessage(message) : 'unknown'
    ) {
      case 'ruleConflict':
        setSaveError(t('websites.create.errors.ruleConflict'));
        break;
      default:
        setSaveError(message);
        break;
    }
  };

  const back = () => router.back();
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
        accessibilityLabel={t('websites.rule.back')}
        icon={
          <ChevronLeftIcon
            color={theme.color['text.primary']}
            size={theme.iconSize.md}
            strokeWidth={theme.borderWidth.iconStroke}
          />
        }
        onPress={back}
        testID="proxy-rule-back"
      />
      <Text
        numberOfLines={1}
        style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'], flex: 1 }}
      >
        {t('websites.rule.title')}
      </Text>
      <IconButton
        accessibilityLabel={t('websites.rule.refresh')}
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
        testID="proxy-rule-refresh"
      />
    </View>
  );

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
        testID="proxy-rule-scroll"
      >
        {header}
        {site ? (
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {site.primaryDomain}
          </Text>
        ) : null}

        {query.isLoading && rule == null ? (
          <Skeleton height={240} radius={theme.radius.lg} />
        ) : null}

        {query.isError && rule == null ? (
          <Card>
            <ErrorState
              actionLabel={t('websites.retry')}
              message={
                query.error instanceof PanelRequestError
                  ? query.error.panelError.message
                  : t('websites.rule.loadFailedBody')
              }
              onAction={() => {
                void refresh();
              }}
              title={t('websites.rule.loadFailed')}
            />
          </Card>
        ) : null}

        {query.isSuccess && rule == null ? (
          <Card>
            <ErrorState
              actionLabel={t('websites.rule.back')}
              message={t('websites.rule.missingBody')}
              onAction={back}
              title={t('websites.rule.missingTitle')}
            />
          </Card>
        ) : null}

        {rule != null && !editable ? (
          <>
            <Banner
              message={t('websites.rule.readonlyBody')}
              testID="proxy-rule-readonly"
              title={t('websites.rule.readonlyTitle')}
              tone="warning"
            />
            <KeyValueCard
              rows={[
                { label: t('websites.rule.path'), value: rule.match },
                { label: t('websites.rule.upstream'), value: rule.proxyPass },
              ]}
            />
          </>
        ) : null}

        {rule != null && editable ? (
          <Card>
            <View style={{ gap: theme.spacing['4'] }}>
              <TextField
                error={errorOf('path')}
                hint={t('websites.rule.pathPlaceholder')}
                label={t('websites.rule.path')}
                onChangeText={setPath}
                placeholder={tr('websites.rule.pathPlaceholder')}
                testID="proxy-rule-path"
                value={path}
              />
              <TextField
                error={errorOf('upstream')}
                hint={t('websites.rule.upstreamHint')}
                label={t('websites.rule.upstream')}
                onChangeText={setUpstream}
                placeholder={tr('websites.rule.upstreamPlaceholder')}
                testID="proxy-rule-upstream"
                value={upstream}
              />
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('websites.rule.note')}
              </Text>
              {saveError ? (
                <Banner message={saveError} testID="proxy-rule-error" tone="danger" />
              ) : null}
            </View>
          </Card>
        ) : null}

        {rule != null && editable ? (
          <Button
            fullWidth
            label={t('websites.rule.primaryAction')}
            loading={pending}
            onPress={openPreview}
            testID="proxy-rule-preview"
          />
        ) : null}
      </ScrollView>

      <BottomSheet
        onClose={() => {
          if (!pending) {
            setPreview(false);
          }
        }}
        testID="proxy-rule-sheet"
        title={t('websites.rule.previewTitle')}
        visible={preview}
      >
        <View style={{ gap: theme.spacing['3'] }}>
          <View style={{ gap: theme.spacing['2'] }}>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('websites.create.previewCurrent')}
            </Text>
            <KeyValueCard
              rows={[
                { label: t('websites.rule.path'), value: rule?.match ?? '' },
                { label: t('websites.rule.upstream'), value: rule?.proxyPass ?? '' },
              ]}
            />
          </View>
          <View style={{ gap: theme.spacing['2'] }}>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('websites.rule.previewAfter')}
            </Text>
            <KeyValueCard
              rows={[
                { label: t('websites.rule.path'), value: path.trim() },
                { label: t('websites.rule.upstream'), value: upstream.trim() },
              ]}
              testID="proxy-rule-after"
            />
          </View>
          <Banner message={t('websites.rule.note')} tone="info" />
          {saveError ? (
            <Banner message={saveError} testID="proxy-rule-sheet-error" tone="danger" />
          ) : null}
          <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
            <Button
              disabled={pending}
              label={t('websites.create.cancel')}
              onPress={() => setPreview(false)}
              style={{ flex: 1 }}
              testID="proxy-rule-cancel"
              variant="secondary"
            />
            <Button
              label={t('websites.rule.confirm')}
              loading={pending}
              onPress={() => {
                void submit();
              }}
              style={{ flex: 1 }}
              testID="proxy-rule-confirm"
            />
          </View>
        </View>
      </BottomSheet>

      {toast ? (
        <Toast message={toast.message} tone={toast.tone} visible testID="proxy-rule-toast" />
      ) : null}
    </View>
  );
}
