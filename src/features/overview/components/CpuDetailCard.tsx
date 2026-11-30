import { Text, View } from 'react-native';

import { formatPercent } from '@/core/format';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Card, textStyle } from '@/core/ui';

export interface CpuDetailCardProps {
  model?: string;
  cores: number;
  logicalCores: number;
  /** Per-logical-core utilisation (0–100), from `cpuDetailedPercent`. */
  perCore: readonly number[];
  testID?: string;
}

/** CPU drill-down: processor identity and per-core load (design 04). */
export function CpuDetailCard({ model, cores, logicalCores, perCore, testID }: CpuDetailCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  return (
    <Card testID={testID}>
      <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
        {t('metrics.tabs.cpu')}
      </Text>
      {model != null && model.length > 0 ? (
        <Text
          style={{
            ...textStyle(theme, 'bodyMedium'),
            color: theme.color['text.primary'],
            marginTop: theme.spacing['2'],
          }}
        >
          {model}
        </Text>
      ) : null}
      <Text
        style={{
          ...textStyle(theme, 'caption'),
          color: theme.color['text.muted'],
          marginTop: theme.spacing['1'],
        }}
      >
        {t('metrics.cpu.cores', { core: cores, logical: logicalCores })}
      </Text>

      {perCore.length > 0 ? (
        <>
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['text.muted'],
              marginTop: theme.spacing['4'],
            }}
          >
            {t('metrics.cpu.perCore')}
          </Text>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: theme.spacing['2'],
              marginTop: theme.spacing['2'],
            }}
          >
            {perCore.map((percent, index) => (
              <View
                key={index}
                style={{
                  backgroundColor: theme.color['bg.surfaceSoft'],
                  borderRadius: theme.radius.sm,
                  minWidth: '30%',
                  paddingHorizontal: theme.spacing['2'],
                  paddingVertical: theme.spacing['2'],
                }}
              >
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
                  {t('metrics.cpu.core', { index: index + 1 })}
                </Text>
                <Text
                  style={{
                    ...textStyle(theme, 'bodyMedium'),
                    color: theme.color['text.primary'],
                    fontVariant: ['tabular-nums'],
                    marginTop: theme.spacing['1'],
                  }}
                >
                  {formatPercent(percent)}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
    </Card>
  );
}
