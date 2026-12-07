import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Banner,
  Card,
  EmptyState,
  IconButton,
  SegmentedControl,
  textStyle,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';

import { listAudit, type AuditRecord } from '../audit';

type Filter = 'all' | 'read' | 'write';

export function AiAuditScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const [filter, setFilter] = useState<Filter>('all');
  const [records, setRecords] = useState<AuditRecord[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void listAudit().then((items) => {
        if (active) {
          setRecords(items);
        }
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const visible = (records ?? []).filter(
    (record) => filter === 'all' || record.kind === filter,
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
        testID="ai-audit-scroll"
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
            accessibilityLabel={t('ai.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.lg}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
            testID="ai-audit-back"
          />
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('ai.auditTitle')}
          </Text>
        </View>

        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {t('ai.auditSubtitle')}
        </Text>

        <Banner message={t('ai.auditNote')} testID="ai-audit-note" tone="info" />

        <SegmentedControl
          onChange={(next) => setFilter(next as Filter)}
          options={[
            { label: t('ai.auditFilters.all'), value: 'all' },
            { label: t('ai.auditFilters.read'), value: 'read' },
            { label: t('ai.auditFilters.write'), value: 'write' },
          ]}
          testID="ai-audit-filter"
          value={filter}
        />

        {visible.length === 0 ? (
          <EmptyState
            description={t('ai.auditNote')}
            testID="ai-audit-empty"
            title={t('ai.auditEmpty')}
          />
        ) : (
          visible.map((record) => (
            <Card key={record.id} testID={`ai-audit-${record.id}`}>
              <View style={{ gap: theme.spacing['1'] }}>
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      ...textStyle(theme, 'bodyMedium'),
                      color: theme.color['text.primary'],
                      flex: 1,
                    }}
                  >
                    {record.tool}
                  </Text>
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color:
                        record.result === 'failed'
                          ? theme.color['status.danger']
                          : theme.color['status.successText'],
                    }}
                  >
                    {record.result === 'failed' ? t('ai.auditFailed') : t('ai.auditSuccess')}
                  </Text>
                </View>
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {record.instanceName} ·{' '}
                  {record.kind === 'write' ? t('ai.auditWrite') : t('ai.auditRead')} ·{' '}
                  {record.confirm === 'user' ? t('ai.auditUser') : t('ai.auditAuto')}
                </Text>
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
                  {record.at}
                </Text>
              </View>
            </Card>
          ))
        )}
      </ScrollView>
    </View>
  );
}
