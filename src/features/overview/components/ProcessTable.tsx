import { useMemo, useState } from 'react';
import { Text, View, type DimensionValue } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Button, Card, SearchPill, SegmentedControl, textStyle } from '@/core/ui';

import type { ProcessInfo } from '../api/processStream';

export interface ProcessTableProps {
  rows: readonly ProcessInfo[];
  /** The process WebSocket closed or failed to open. */
  error?: boolean;
  onReload?: () => void;
  testID?: string;
}

type Sort = 'cpu' | 'memory';

/**
 * Full, read-only process list (contracts/api/monitor.md §3.6). The contract
 * exposes no list-level stop, so this table must never grow a kill action.
 */
export function ProcessTable({ rows, error = false, onReload, testID }: ProcessTableProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('cpu');

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matched = rows.filter(
      (row) =>
        needle.length === 0 ||
        row.name.toLowerCase().includes(needle) ||
        String(row.pid).includes(needle),
    );
    return [...matched].sort((a, b) =>
      sort === 'cpu' ? b.cpuPercent - a.cpuPercent : b.memMB - a.memMB,
    );
  }, [query, rows, sort]);

  return (
    <Card testID={testID}>
      <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
          {t('metrics.processes.title')}
        </Text>
        <Text
          style={{
            ...textStyle(theme, 'badge'),
            backgroundColor: theme.color['bg.surfaceSoft'],
            borderRadius: theme.radius.xs,
            color: theme.color['text.muted'],
            overflow: 'hidden',
            paddingHorizontal: theme.spacing['2'],
            paddingVertical: theme.spacing['1'],
          }}
        >
          {t('overview.process.readOnly')}
        </Text>
      </View>

      <Text
        style={{
          ...textStyle(theme, 'caption'),
          color: theme.color['text.subtle'],
          marginTop: theme.spacing['2'],
        }}
      >
        {t('metrics.processes.readOnly')}
      </Text>

      <View style={{ marginTop: theme.spacing['3'] }}>
        <SearchPill
          onChangeText={setQuery}
          placeholder={t('metrics.processes.searchPlaceholder')}
          value={query}
        />
      </View>

      <View style={{ marginTop: theme.spacing['2'] }}>
        <SegmentedControl
          onChange={(value) => setSort(value === 'memory' ? 'memory' : 'cpu')}
          options={[
            { label: t('metrics.processes.sortCpu'), value: 'cpu' },
            { label: t('metrics.processes.sortMemory'), value: 'memory' },
          ]}
          testID="metrics-process-sort"
          value={sort}
        />
      </View>

      {error ? (
        <View
          style={{
            alignItems: 'center',
            gap: theme.spacing['2'],
            paddingVertical: theme.spacing['3'],
          }}
        >
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}>
            {t('metrics.processes.error')}
          </Text>
          {onReload != null ? (
            <Button label={t('metrics.refresh')} onPress={onReload} variant="secondary" />
          ) : null}
        </View>
      ) : null}

      <View style={{ marginTop: theme.spacing['3'] }}>
        <View style={{ flexDirection: 'row', paddingBottom: theme.spacing['2'] }}>
          <ColumnHeader flex={1} label={t('metrics.processes.name')} />
          <ColumnHeader align="right" label={t('metrics.processes.cpu')} width="20%" />
          <ColumnHeader align="right" label={t('metrics.processes.memory')} width="26%" />
        </View>
        {visible.length === 0 && !error ? (
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['text.muted'],
              paddingVertical: theme.spacing['3'],
              textAlign: 'center',
            }}
          >
            {t('metrics.processes.empty')}
          </Text>
        ) : (
          visible.map((row) => (
            <View
              key={`${row.pid}-${row.name}`}
              style={{
                alignItems: 'center',
                borderTopColor: theme.color['border.hairline'],
                borderTopWidth: theme.borderWidth.hairline,
                flexDirection: 'row',
                paddingVertical: theme.spacing['2'],
              }}
              testID="process-row"
            >
              <View style={{ flex: 1, paddingRight: theme.spacing['2'] }}>
                <Text
                  numberOfLines={1}
                  style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'] }}
                  testID="process-row-name"
                >
                  {row.name}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}
                >
                  {row.user != null
                    ? `${t('metrics.processes.pid', { pid: row.pid })} · ${row.user}`
                    : t('metrics.processes.pid', { pid: row.pid })}
                </Text>
              </View>
              <Text
                style={{
                  ...textStyle(theme, 'bodyMedium'),
                  color: theme.color['text.primary'],
                  fontVariant: ['tabular-nums'],
                  textAlign: 'right',
                  width: '20%',
                }}
              >
                {`${row.cpuPercent.toFixed(1)}%`}
              </Text>
              <Text
                style={{
                  ...textStyle(theme, 'bodyMedium'),
                  color: theme.color['text.primary'],
                  fontVariant: ['tabular-nums'],
                  textAlign: 'right',
                  width: '26%',
                }}
              >
                {`${row.memMB.toFixed(1)} MB`}
              </Text>
            </View>
          ))
        )}
      </View>
    </Card>
  );
}

function ColumnHeader({
  label,
  align = 'left',
  width,
  flex,
}: {
  label: string;
  align?: 'left' | 'right';
  width?: DimensionValue;
  flex?: number;
}) {
  const theme = useAppTheme();

  return (
    <Text
      style={{
        ...textStyle(theme, 'caption'),
        color: theme.color['text.muted'],
        textAlign: align,
        ...(width != null ? { width } : {}),
        ...(flex != null ? { flex } : {}),
      }}
    >
      {label}
    </Text>
  );
}
