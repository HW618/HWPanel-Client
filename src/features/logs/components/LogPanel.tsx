import { Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import type { StatusClass } from '@/core/logs/filter';
import { useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  FilterChipRail,
  LogStreamBox,
  SearchPill,
  Skeleton,
  textStyle,
} from '@/core/ui';

import type { LogViewState } from '../logView';

export type LineCount = 50 | 100 | 500;
export const LINE_COUNT_OPTIONS: readonly LineCount[] = [50, 100, 500];
const STATUS_OPTIONS: readonly StatusClass[] = ['2xx', '3xx', '4xx', '5xx'];

export interface LogPanelProps {
  state: LogViewState;
  lines: string[];
  loadedCount: number;
  total: number | null;
  canLoadOlder: boolean;
  loadingOlder: boolean;
  truncated: boolean;
  keyword: string;
  onKeywordChange: (value: string) => void;
  statusClass: StatusClass | null;
  onStatusClassChange?: (value: StatusClass | null) => void;
  lineCount: LineCount;
  onLineCountChange: (value: LineCount) => void;
  onLoadOlder: () => void;
  onCopy: () => void;
  onRetry: () => void;
  onClearFilters: () => void;
  refreshFailed: boolean;
  testID?: string;
}

function RestrictedState({
  body,
  testID,
  title,
}: {
  body: string;
  testID: string;
  title: string;
}) {
  const theme = useAppTheme();
  return (
    <Card testID={testID}>
      <Text style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}>
        {title}
      </Text>
      <Text
        style={{
          ...textStyle(theme, 'body'),
          color: theme.color['text.muted'],
          marginTop: theme.spacing['2'],
        }}
      >
        {body}
      </Text>
    </Card>
  );
}

/** Shared read-only log viewer for the log centre and site logs. */
export function LogPanel({
  state,
  lines,
  loadedCount,
  total,
  canLoadOlder,
  loadingOlder,
  truncated,
  keyword,
  onKeywordChange,
  statusClass,
  onStatusClassChange,
  lineCount,
  onLineCountChange,
  onLoadOlder,
  onCopy,
  onRetry,
  onClearFilters,
  refreshFailed,
  testID,
}: LogPanelProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const filtered = lines.length === 0 && loadedCount > 0;

  return (
    <View style={{ gap: theme.spacing['3'] }} testID={testID}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing['2'] }}>
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {total == null
            ? t('logs.loaded', { count: loadedCount })
            : t('logs.loadedOfTotal', { loaded: loadedCount, total })}
        </Text>
        <View style={{ flex: 1 }} />
        {LINE_COUNT_OPTIONS.map((option) => (
          <Chip
            key={option}
            label={String(option)}
            onPress={() => onLineCountChange(option)}
            selected={option === lineCount}
            testID={`logs-line-count-${option}`}
          />
        ))}
      </View>

      <SearchPill
        onChangeText={onKeywordChange}
        placeholder={t('logs.keywordPlaceholder')}
        testID="logs-keyword"
        value={keyword}
      />
      <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
        {t('logs.keywordScope')}
      </Text>

      {onStatusClassChange ? (
        <View style={{ gap: theme.spacing['2'] }}>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('logs.statusLabel')}
          </Text>
          <FilterChipRail
            onChange={(value) =>
              onStatusClassChange(value === 'all' ? null : (value as StatusClass))
            }
            options={[
              { label: t('logs.statusAll'), value: 'all' },
              ...STATUS_OPTIONS.map((option) => ({ label: option, value: option })),
            ]}
            testID="logs-status-filter"
            value={statusClass ?? 'all'}
          />
        </View>
      ) : null}

      {refreshFailed ? (
        <Card testID="logs-refresh-failed">
          <Text style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}>
            {t('logs.states.staleTitle')}
          </Text>
          <Text
            style={{
              ...textStyle(theme, 'body'),
              color: theme.color['text.muted'],
              marginTop: theme.spacing['2'],
            }}
          >
            {t('logs.states.staleBody')}
          </Text>
          <Button
            label={t('logs.states.retry')}
            onPress={onRetry}
            style={{ marginTop: theme.spacing['3'] }}
            testID="logs-refresh-failed-retry"
            variant="secondary"
          />
        </Card>
      ) : null}

      {state === 'loading' ? (
        <View style={{ gap: theme.spacing['2'] }} testID="logs-loading">
          <Skeleton height={44} radius={theme.radius.md} />
          <Skeleton height={220} radius={theme.radius.md} />
        </View>
      ) : null}

      {state === 'empty' ? (
        <EmptyState
          actionLabel={t('logs.states.clearFilters')}
          description={t('logs.states.emptyBody')}
          onAction={onClearFilters}
          testID="logs-state-empty"
          title={t('logs.states.emptyTitle')}
        />
      ) : null}

      {state === 'not-collected' ? (
        <RestrictedState
          body={t('logs.states.notCollectedBody')}
          testID="logs-state-not-collected"
          title={t('logs.states.notCollectedTitle')}
        />
      ) : null}

      {state === 'no-permission' ? (
        <RestrictedState
          body={t('logs.states.noPermissionBody')}
          testID="logs-state-no-permission"
          title={t('logs.states.noPermissionTitle')}
        />
      ) : null}

      {state === 'unsupported' ? (
        <RestrictedState
          body={t('logs.states.unsupportedBody')}
          testID="logs-state-unsupported"
          title={t('logs.states.unsupportedTitle')}
        />
      ) : null}

      {state === 'unknown' ? (
        <ErrorState
          actionLabel={t('logs.states.retry')}
          message={t('logs.states.unknownBody')}
          onAction={onRetry}
          testID="logs-state-unknown"
          title={t('logs.states.unknownTitle')}
        />
      ) : null}

      {state === 'ready' && lines.length === 0 && filtered ? (
        <EmptyState
          actionLabel={t('logs.states.clearFilters')}
          description={t('logs.states.filteredEmptyBody')}
          onAction={onClearFilters}
          testID="logs-state-filtered-empty"
          title={t('logs.states.filteredEmptyTitle')}
        />
      ) : null}

      {state === 'ready' ? (
        <>
          {truncated ? (
            <Card testID="logs-truncated">
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.warning'] }}
              >
                {t('logs.truncated')}
              </Text>
            </Card>
          ) : null}
          {canLoadOlder || loadingOlder ? (
            <Button
              fullWidth
              label={loadingOlder ? t('logs.loadingOlder') : t('logs.loadOlder')}
              loading={loadingOlder}
              onPress={onLoadOlder}
              testID="logs-load-older"
              variant="secondary"
            />
          ) : null}
          {lines.length > 0 ? (
            <LogStreamBox
              follow
              height={360}
              labels={{
                copy: t('logs.copy'),
                follow: '',
                searchPlaceholder: t('logs.keywordPlaceholder'),
              }}
              lines={lines}
              onCopy={onCopy}
              search={keyword}
              testID="logs-stream"
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
}
