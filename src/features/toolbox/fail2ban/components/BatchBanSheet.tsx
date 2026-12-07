import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  Checkbox,
  Chip,
  EmptyState,
  ErrorState,
  FilterChipRail,
  Skeleton,
  StatusChip,
  TextField,
  textStyle,
  useDangerConfirm,
} from '@/core/ui';

import { aggregateSshFailures, type BatchCandidate } from '../batch';
import {
  useFail2banBatch,
  useFail2banBatchWrite,
  type BatchWriteResult,
} from '../hooks/useFail2banBatch';
import { isValidIp } from '../ip';

const SCAN_LIMITS = [50, 100, 200, 500] as const;
type ScanLimit = (typeof SCAN_LIMITS)[number];

type TimeWindow = 'all' | '1h' | '24h' | '7d' | '30d';

type TimeWindowLabelKey =
  | 'toolbox.fail2ban.batch.timeAll'
  | 'toolbox.fail2ban.batch.time1h'
  | 'toolbox.fail2ban.batch.time24h'
  | 'toolbox.fail2ban.batch.time7d'
  | 'toolbox.fail2ban.batch.time30d';

const TIME_WINDOWS: readonly {
  labelKey: TimeWindowLabelKey;
  ms: number | null;
  value: TimeWindow;
}[] = [
  { labelKey: 'toolbox.fail2ban.batch.timeAll', ms: null, value: 'all' },
  { labelKey: 'toolbox.fail2ban.batch.time1h', ms: 60 * 60 * 1000, value: '1h' },
  { labelKey: 'toolbox.fail2ban.batch.time24h', ms: 24 * 60 * 60 * 1000, value: '24h' },
  { labelKey: 'toolbox.fail2ban.batch.time7d', ms: 7 * 24 * 60 * 60 * 1000, value: '7d' },
  { labelKey: 'toolbox.fail2ban.batch.time30d', ms: 30 * 24 * 60 * 60 * 1000, value: '30d' },
];

const MAX_BATCH = 100;
const MAX_RENDERED_CANDIDATES = 200;
const MAX_RENDERED_CONFIRM = 20;

type Step = 'filters' | 'confirm' | 'result';

export interface BatchBanSheetProps {
  serverId: string;
  visible: boolean;
  onClose: () => void;
}

export function BatchBanSheet({ serverId, visible, onClose }: BatchBanSheetProps) {
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const confirm = useDangerConfirm();

  const [step, setStep] = useState<Step>('filters');
  const [scanLimit, setScanLimit] = useState<ScanLimit>(50);
  const [window, setWindow] = useState<TimeWindow>('all');
  const [minFailuresText, setMinFailuresText] = useState('1');
  const [excludedUsers, setExcludedUsers] = useState<string[]>([]);
  const [excludedIps, setExcludedIps] = useState<string[]>([]);
  const [userDraft, setUserDraft] = useState('');
  const [ipDraft, setIpDraft] = useState('');
  const [ipError, setIpError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<BatchWriteResult | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const { banned, base, failures, ignore } = useFail2banBatch(serverId, visible, scanLimit);
  const { pending, submit } = useFail2banBatchWrite(serverId);

  useEffect(() => {
    if (!visible) {
      return;
    }
    setStep('filters');
    setScanLimit(50);
    setWindow('all');
    setMinFailuresText('1');
    setExcludedUsers([]);
    setExcludedIps([]);
    setUserDraft('');
    setIpDraft('');
    setIpError(null);
    setSelected(new Set());
    setResult(null);
    setNow(Date.now());
  }, [serverId, visible]);

  useEffect(() => {
    if (visible) {
      setNow(Date.now());
    }
  }, [scanLimit, visible, window]);

  const minFailures = useMemo(() => {
    const parsed = Number.parseInt(minFailuresText, 10);
    return Number.isFinite(parsed) ? Math.min(999, Math.max(1, parsed)) : 1;
  }, [minFailuresText]);

  const windowMs = TIME_WINDOWS.find((item) => item.value === window)?.ms ?? null;
  const listsReady = banned.data != null && ignore.data != null;
  const dataReady = failures.data != null && listsReady;

  const aggregation = useMemo(() => {
    if (!dataReady) {
      return null;
    }
    return aggregateSshFailures(failures.data?.items ?? [], {
      banned: banned.data ?? [],
      excludedIps,
      excludedUsers,
      ignore: ignore.data ?? [],
      minFailures,
      now,
      windowMs,
    });
  }, [
    banned.data,
    dataReady,
    excludedIps,
    excludedUsers,
    failures.data,
    ignore.data,
    minFailures,
    now,
    windowMs,
  ]);

  const candidateMap = useMemo(
    () => new Map((aggregation?.candidates ?? []).map((item) => [item.address, item])),
    [aggregation],
  );
  const effectiveSelected = useMemo(
    () =>
      new Set(
        [...selected].filter((address) => {
          const candidate = candidateMap.get(address);
          return candidate != null && !candidate.disabled;
        }),
      ),
    [candidateMap, selected],
  );
  const selectedCandidates = useMemo(
    () => (aggregation?.candidates ?? []).filter((item) => effectiveSelected.has(item.address)),
    [aggregation, effectiveSelected],
  );
  const selectAllCandidates = useMemo(
    () => (aggregation?.candidates ?? []).filter((item) => item.selectAllEligible),
    [aggregation],
  );
  const autoSkipped = useMemo(
    () =>
      (aggregation?.candidates ?? []).filter(
        (item) =>
          item.disabled || (item.reason === 'private' && !effectiveSelected.has(item.address)),
      ).length,
    [aggregation, effectiveSelected],
  );

  const coverageStart = aggregation?.coverage
    ? Date.parse(aggregation.coverage.fromIso)
    : Number.NaN;
  const coverageIncomplete =
    windowMs != null &&
    (aggregation?.coverage == null ||
      (Number.isFinite(coverageStart) && coverageStart > now - windowMs + 60_000));

  const toggleSelection = (candidate: BatchCandidate, checked: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) {
        if (!next.has(candidate.address) && effectiveSelected.size >= MAX_BATCH) {
          return current;
        }
        next.add(candidate.address);
      } else {
        next.delete(candidate.address);
      }
      return next;
    });
  };

  const toggleUser = (value: string) => {
    setExcludedUsers((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    );
  };

  const toggleIp = (value: string) => {
    setExcludedIps((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    );
  };

  const addUser = () => {
    const value = userDraft.trim();
    if (value.length === 0) {
      return;
    }
    setExcludedUsers((current) => (current.includes(value) ? current : [...current, value]));
    setUserDraft('');
  };

  const addIp = () => {
    const value = ipDraft.trim();
    if (!isValidIp(value)) {
      setIpError(t('toolbox.fail2ban.batch.ipInvalid'));
      return;
    }
    setExcludedIps((current) => (current.includes(value) ? current : [...current, value]));
    setIpDraft('');
    setIpError(null);
  };

  const askDangerConfirm = async () => {
    const addresses = selectedCandidates.map((item) => item.address);
    if (addresses.length === 0 || pending) {
      return;
    }
    const answer = await confirm({
      cancelLabel: t('toolbox.fail2ban.batch.cancel'),
      checkboxes: [
        {
          key: 'ack',
          label: t('toolbox.fail2ban.batch.dangerCheck'),
          required: true,
        },
      ],
      confirmLabel: t('toolbox.fail2ban.batch.dangerConfirm'),
      description: t('toolbox.fail2ban.batch.dangerBody', { count: addresses.length }),
      title: t('toolbox.fail2ban.batch.dangerTitle'),
      tone: 'danger',
    });
    if (answer == null) {
      return;
    }
    const write = await submit(addresses);
    setResult(write);
    setStep('result');
  };

  const close = () => {
    if (!pending) {
      onClose();
    }
  };

  const openFail2ban = () => {
    if (pending) {
      return;
    }
    onClose();
    router.push({ pathname: '/toolbox/fail2ban', params: { serverId } });
  };

  const title =
    step === 'result'
      ? t('toolbox.fail2ban.batch.resultTitle')
      : step === 'confirm'
        ? t('toolbox.fail2ban.batch.confirmTitle')
        : t('toolbox.fail2ban.batch.title');

  const row = (label: string, value: string, testID: string) => (
    <View
      key={testID}
      style={{
        alignItems: 'center',
        borderTopColor: theme.color['border.hairline'],
        borderTopWidth: theme.borderWidth.hairline,
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingTop: theme.spacing['2'],
      }}
      testID={testID}
    >
      <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.secondary'] }}>
        {label}
      </Text>
      <Text
        style={{
          ...textStyle(theme, 'bodyMedium'),
          color: theme.color['text.primary'],
          flexShrink: 1,
          marginLeft: theme.spacing['3'],
          textAlign: 'right',
        }}
      >
        {value}
      </Text>
    </View>
  );

  const chipRow = (
    values: readonly { count: number; value: string }[],
    isExcluded: (value: string) => boolean,
    onToggle: (value: string) => void,
    testIDPrefix: string,
  ) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing['2'] }}>
      {values.map((item) => (
        <Chip
          key={item.value}
          label={`${item.value} (${item.count})`}
          onPress={() => onToggle(item.value)}
          selected={isExcluded(item.value)}
          testID={`${testIDPrefix}-${item.value}`}
        />
      ))}
    </View>
  );

  const candidateRow = (candidate: BatchCandidate) => {
    const checked = effectiveSelected.has(candidate.address);
    const atLimit = !checked && effectiveSelected.size >= MAX_BATCH;
    return (
      <View
        key={candidate.address}
        style={{
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          paddingTop: theme.spacing['2'],
        }}
        testID={`batch-candidate-${candidate.address}`}
      >
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
          <Checkbox
            accessibilityLabel={candidate.address}
            checked={checked}
            disabled={candidate.disabled || atLimit}
            onChange={(next) => toggleSelection(candidate, next)}
            testID={`batch-check-${candidate.address}`}
          />
          <View style={{ flex: 1, gap: theme.spacing['1'] }}>
            <Text
              style={{
                ...textStyle(theme, 'code'),
                color: theme.color['text.primary'],
              }}
            >
              {candidate.address}
            </Text>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('toolbox.fail2ban.batch.candidateMeta', {
                count: candidate.count,
                last: candidate.lastSeenLabel || t('toolbox.fail2ban.none'),
              })}
            </Text>
            {candidate.users.length > 0 ? (
              <Text
                numberOfLines={1}
                style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}
              >
                {t('toolbox.fail2ban.batch.candidateUsers', {
                  users: candidate.users.join(', '),
                })}
              </Text>
            ) : null}
          </View>
          {candidate.reason === 'whitelist' ? (
            <StatusChip
              label={t('toolbox.fail2ban.batch.tagWhitelist')}
              testID={`batch-tag-${candidate.address}`}
              tone="neutral"
            />
          ) : candidate.reason === 'banned' ? (
            <StatusChip
              label={t('toolbox.fail2ban.batch.tagBanned')}
              testID={`batch-tag-${candidate.address}`}
              tone="neutral"
            />
          ) : candidate.reason === 'private' ? (
            <StatusChip
              label={t('toolbox.fail2ban.batch.tagPrivate')}
              testID={`batch-tag-${candidate.address}`}
              tone="warning"
            />
          ) : null}
        </View>
      </View>
    );
  };

  const filtersBody = () => {
    if (
      base.isPending ||
      failures.isPending ||
      (base.data?.isExist && base.data.isActive && (banned.isPending || ignore.isPending))
    ) {
      return (
        <View style={{ gap: theme.spacing['3'] }} testID="batch-loading">
          <Skeleton height={120} radius={theme.radius.lg} />
          <Skeleton height={120} radius={theme.radius.lg} />
        </View>
      );
    }

    if (base.isError || failures.isError || banned.isError || ignore.isError) {
      return (
        <ErrorState
          actionLabel={t('toolbox.fail2ban.batch.retry')}
          message={t('toolbox.fail2ban.batch.loadError')}
          onAction={() => {
            void base.refetch();
            void failures.refetch();
            void banned.refetch();
            void ignore.refetch();
          }}
          testID="batch-error"
          title={t('toolbox.fail2ban.batch.loadError')}
        />
      );
    }

    if (base.data != null && !base.data.isExist) {
      return (
        <View style={{ gap: theme.spacing['3'] }}>
          <Banner
            message={t('toolbox.fail2ban.batch.notInstalledBody')}
            testID="batch-not-installed"
            title={t('toolbox.fail2ban.batch.notInstalled')}
            tone="warning"
          />
          <Button
            fullWidth
            label={t('toolbox.fail2ban.batch.openFail2ban')}
            onPress={openFail2ban}
            testID="batch-open-fail2ban"
            variant="secondary"
          />
        </View>
      );
    }

    if (base.data != null && !base.data.isActive) {
      return (
        <View style={{ gap: theme.spacing['3'] }}>
          <Banner
            message={t('toolbox.fail2ban.batch.notRunningBody')}
            testID="batch-not-running"
            title={t('toolbox.fail2ban.batch.notRunning')}
            tone="warning"
          />
          <Button
            fullWidth
            label={t('toolbox.fail2ban.batch.openFail2ban')}
            onPress={openFail2ban}
            testID="batch-open-fail2ban"
            variant="secondary"
          />
        </View>
      );
    }

    if (aggregation == null) {
      return (
        <View style={{ gap: theme.spacing['3'] }} testID="batch-loading">
          <Skeleton height={120} radius={theme.radius.lg} />
          <Skeleton height={120} radius={theme.radius.lg} />
        </View>
      );
    }

    if (aggregation.scanned === 0) {
      return (
        <EmptyState
          description={t('toolbox.fail2ban.batch.noFailuresBody')}
          testID="batch-empty"
          title={t('toolbox.fail2ban.batch.noFailuresTitle')}
        />
      );
    }

    const visibleCandidates = aggregation.candidates.slice(0, MAX_RENDERED_CANDIDATES);
    const eligibleCount = aggregation.candidates.filter((item) => !item.disabled).length;
    const rest = Math.max(0, selectAllCandidates.length - MAX_BATCH);

    return (
      <View style={{ gap: theme.spacing['4'] }}>
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {t('toolbox.fail2ban.batch.subtitle')}
        </Text>

        <Card testID="batch-scope">
          <View style={{ gap: theme.spacing['2'] }}>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.secondary'] }}>
              {t('toolbox.fail2ban.batch.scanLimit')}
            </Text>
            <FilterChipRail
              onChange={(value) => setScanLimit(Number(value) as ScanLimit)}
              options={SCAN_LIMITS.map((value) => ({
                label: t('toolbox.fail2ban.batch.scanLimitOption', { count: value }),
                value: String(value),
              }))}
              testID="batch-scan-limit"
              value={String(scanLimit)}
            />
            <Text
              style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
              testID="batch-coverage"
            >
              {aggregation.coverage == null
                ? t('toolbox.fail2ban.batch.coverageNone', { count: aggregation.scanned })
                : t('toolbox.fail2ban.batch.coverage', {
                    count: aggregation.scanned,
                    from: aggregation.coverage.from,
                    to: aggregation.coverage.to,
                  })}
            </Text>
            {aggregation.missingTime > 0 ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.warning'] }}
                testID="batch-missing-time"
              >
                {t('toolbox.fail2ban.batch.missingTime', { count: aggregation.missingTime })}
              </Text>
            ) : null}
            {coverageIncomplete && aggregation.coverage != null ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.warning'] }}
                testID="batch-coverage-incomplete"
              >
                {t('toolbox.fail2ban.batch.coverageIncomplete', {
                  from: aggregation.coverage.from,
                  to: aggregation.coverage.to,
                })}
              </Text>
            ) : null}
          </View>
        </Card>

        <View style={{ gap: theme.spacing['2'] }}>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.secondary'] }}>
            {t('toolbox.fail2ban.batch.timeRange')}
          </Text>
          <FilterChipRail
            onChange={(value) => setWindow(value as TimeWindow)}
            options={TIME_WINDOWS.map((item) => ({
              label: t(item.labelKey),
              value: item.value,
            }))}
            testID="batch-time-window"
            value={window}
          />
        </View>

        <TextField
          hint={t('toolbox.fail2ban.batch.minFailuresHint')}
          keyboardType="number-pad"
          label={t('toolbox.fail2ban.batch.minFailures')}
          onChangeText={(value) => setMinFailuresText(value.replace(/\D/g, ''))}
          testID="batch-min-failures"
          value={minFailuresText}
        />

        <View style={{ gap: theme.spacing['2'] }}>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.secondary'] }}>
            {t('toolbox.fail2ban.batch.excludeUsers')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('toolbox.fail2ban.batch.excludeUsersHint')}
          </Text>
          {chipRow(
            aggregation.observedUsers.slice(0, 12),
            (value) => excludedUsers.includes(value),
            toggleUser,
            'batch-exclude-user',
          )}
          <View style={{ alignItems: 'flex-end', flexDirection: 'row', gap: theme.spacing['2'] }}>
            <View style={{ flex: 1 }}>
              <TextField
                label={t('toolbox.fail2ban.batch.manualUser')}
                onChangeText={setUserDraft}
                testID="batch-user-input"
                value={userDraft}
              />
            </View>
            <Button
              label={t('toolbox.fail2ban.batch.add')}
              onPress={addUser}
              testID="batch-user-add"
              variant="secondary"
            />
          </View>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
            {t('toolbox.fail2ban.batch.userWarning')}
          </Text>
        </View>

        <View style={{ gap: theme.spacing['2'] }}>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.secondary'] }}>
            {t('toolbox.fail2ban.batch.excludeIps')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('toolbox.fail2ban.batch.excludeIpsHint')}
          </Text>
          {chipRow(
            aggregation.observedIps.slice(0, 12),
            (value) => excludedIps.includes(value),
            toggleIp,
            'batch-exclude-ip',
          )}
          <View style={{ alignItems: 'flex-end', flexDirection: 'row', gap: theme.spacing['2'] }}>
            <View style={{ flex: 1 }}>
              <TextField
                error={ipError ?? undefined}
                label={t('toolbox.fail2ban.batch.manualIp')}
                onChangeText={(value) => {
                  setIpDraft(value);
                  setIpError(null);
                }}
                testID="batch-ip-input"
                value={ipDraft}
              />
            </View>
            <Button
              label={t('toolbox.fail2ban.batch.add')}
              onPress={addIp}
              testID="batch-ip-add"
              variant="secondary"
            />
          </View>
        </View>

        <View style={{ gap: theme.spacing['2'] }}>
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}
          >
            <Text
              style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}
            >
              {t('toolbox.fail2ban.batch.candidates', {
                count: aggregation.candidates.length,
              })}
            </Text>
            <View style={{ flexDirection: 'row', gap: theme.spacing['1'] }}>
              <Button
                disabled={selectAllCandidates.length === 0 || effectiveSelected.size >= MAX_BATCH}
                label={t('toolbox.fail2ban.batch.selectAll')}
                onPress={() =>
                  setSelected(
                    new Set(selectAllCandidates.slice(0, MAX_BATCH).map((item) => item.address)),
                  )
                }
                testID="batch-select-all"
                variant="ghost"
              />
              <Button
                disabled={effectiveSelected.size === 0}
                label={t('toolbox.fail2ban.batch.clear')}
                onPress={() => setSelected(new Set())}
                testID="batch-clear"
                variant="ghost"
              />
            </View>
          </View>

          {rest > 0 ? (
            <Text
              style={{ ...textStyle(theme, 'caption'), color: theme.color['status.warning'] }}
              testID="batch-limit-hint"
            >
              {t('toolbox.fail2ban.batch.limitHint', { max: MAX_BATCH, rest })}
            </Text>
          ) : null}

          {aggregation.candidates.length === 0 ? (
            <EmptyState
              description={t('toolbox.fail2ban.batch.emptyBody')}
              testID="batch-no-candidates"
              title={t('toolbox.fail2ban.batch.emptyTitle')}
            />
          ) : (
            <Card padded={false} testID="batch-candidates">
              <View style={{ paddingHorizontal: theme.spacing.cardPadding }}>
                {visibleCandidates.map(candidateRow)}
              </View>
            </Card>
          )}

          {aggregation.candidates.length > MAX_RENDERED_CANDIDATES ? (
            <Text
              style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
              testID="batch-more-candidates"
            >
              {t('toolbox.fail2ban.batch.moreCandidates', {
                count: aggregation.candidates.length - MAX_RENDERED_CANDIDATES,
              })}
            </Text>
          ) : null}

          {eligibleCount === 0 && aggregation.candidates.length > 0 ? (
            <Text
              style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
              testID="batch-no-eligible"
            >
              {t('toolbox.fail2ban.batch.noEligible')}
            </Text>
          ) : null}
        </View>
      </View>
    );
  };

  const confirmBody = () => {
    const existingCount = banned.data?.length ?? 0;
    const addresses = selectedCandidates.map((item) => item.address);
    const preflightFailed = banned.data == null || ignore.data == null;
    return (
      <View style={{ gap: theme.spacing['3'] }}>
        {preflightFailed ? (
          <Banner
            message={t('toolbox.fail2ban.batch.preflightFailed')}
            testID="batch-preflight-error"
            tone="danger"
          />
        ) : (
          <Banner
            message={t('toolbox.fail2ban.batch.confirmNote')}
            testID="batch-confirm-note"
            tone="warning"
          />
        )}
        <Card testID="batch-summary">
          <View style={{ gap: theme.spacing['2'] }}>
            {row(
              t('toolbox.fail2ban.batch.summaryAdd'),
              String(addresses.length),
              'batch-summary-add',
            )}
            {row(
              t('toolbox.fail2ban.batch.summaryExisting'),
              String(existingCount),
              'batch-summary-existing',
            )}
            {row(
              t('toolbox.fail2ban.batch.summarySkipped'),
              String(autoSkipped),
              'batch-summary-skipped',
            )}
          </View>
        </Card>

        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.secondary'] }}>
          {t('toolbox.fail2ban.batch.confirmList', { count: addresses.length })}
        </Text>
        <Card testID="batch-confirm-list">
          <View style={{ gap: theme.spacing['1'] }}>
            {addresses.slice(0, MAX_RENDERED_CONFIRM).map((address) => (
              <Text
                key={address}
                style={{ ...textStyle(theme, 'code'), color: theme.color['text.primary'] }}
              >
                {address}
              </Text>
            ))}
            {addresses.length > MAX_RENDERED_CONFIRM ? (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('toolbox.fail2ban.batch.confirmMore', {
                  count: addresses.length - MAX_RENDERED_CONFIRM,
                })}
              </Text>
            ) : null}
          </View>
        </Card>
      </View>
    );
  };

  const resultBody = () => {
    if (result == null) {
      return (
        <Banner
          message={t('toolbox.fail2ban.batch.resultFailedBody')}
          testID="batch-result-failed"
          tone="danger"
        />
      );
    }
    if (!result.ok) {
      return (
        <Banner
          message={t('toolbox.fail2ban.batch.resultFailedBody')}
          testID="batch-result-failed"
          title={t('toolbox.fail2ban.batch.resultFailed')}
          tone="danger"
        />
      );
    }
    return (
      <View style={{ gap: theme.spacing['3'] }}>
        <Banner
          message={
            result.stale
              ? t('toolbox.fail2ban.batch.resultStale')
              : t('toolbox.fail2ban.batch.resultSuccess', { added: result.added ?? 0 })
          }
          testID="batch-result"
          tone={result.stale ? 'warning' : 'success'}
        />
        <Card testID="batch-result-summary">
          <View style={{ gap: theme.spacing['2'] }}>
            {row(
              t('toolbox.fail2ban.batch.summaryAdd'),
              String(result.added ?? 0),
              'batch-result-added',
            )}
            {row(
              t('toolbox.fail2ban.batch.summarySkipped'),
              String(result.skipped ?? 0),
              'batch-result-skipped',
            )}
          </View>
        </Card>
        <Button
          fullWidth
          label={t('toolbox.fail2ban.batch.resultOpen')}
          onPress={openFail2ban}
          testID="batch-open-result"
          variant="secondary"
        />
      </View>
    );
  };

  const footer =
    step === 'filters' ? (
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['3'] }}>
        <View style={{ flex: 1 }}>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('toolbox.fail2ban.batch.selectedCount', {
              count: effectiveSelected.size,
              max: MAX_BATCH,
            })}
          </Text>
        </View>
        <Button
          disabled={effectiveSelected.size === 0 || pending}
          label={t('toolbox.fail2ban.batch.preview', { count: effectiveSelected.size })}
          onPress={() => setStep('confirm')}
          testID="batch-preview"
        />
      </View>
    ) : step === 'confirm' ? (
      <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
        <View style={{ flex: 1 }}>
          <Button
            disabled={pending}
            fullWidth
            label={t('toolbox.fail2ban.batch.back')}
            onPress={() => setStep('filters')}
            testID="batch-back"
            variant="secondary"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            disabled={pending || banned.data == null || ignore.data == null}
            fullWidth
            label={t('toolbox.fail2ban.batch.confirmAction', {
              count: selectedCandidates.length,
            })}
            loading={pending}
            onPress={() => {
              void askDangerConfirm();
            }}
            testID="batch-confirm"
            variant="danger"
          />
        </View>
      </View>
    ) : (
      <Button
        fullWidth
        label={t('toolbox.fail2ban.batch.resultDone')}
        onPress={close}
        testID="batch-done"
      />
    );

  return (
    <BottomSheet
      footer={footer}
      onClose={close}
      scrollable
      testID="batch-ban-sheet"
      title={title}
      visible={visible}
    >
      {step === 'filters' ? filtersBody() : step === 'confirm' ? confirmBody() : resultBody()}
    </BottomSheet>
  );
}
