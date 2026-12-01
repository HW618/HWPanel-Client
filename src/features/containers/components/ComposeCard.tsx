import { Text, View } from 'react-native';

import { composeStatus } from '@/core/status';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Card, StatusChip, textStyle } from '@/core/ui';

import type { ComposeSummary } from '../api/types';

const STATUS_KEY = {
  partial: 'status.compose.partial',
  running: 'status.compose.running',
  stopped: 'status.compose.stopped',
} as const;

export interface ComposeCardProps {
  project: ComposeSummary;
  onPress: () => void;
  testID?: string;
}

export function ComposeCard({ project, onPress, testID }: ComposeCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const status = composeStatus(project.running, project.total);

  return (
    <Card onPress={onPress} testID={testID}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
        <Text
          numberOfLines={1}
          style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'], flex: 1 }}
        >
          {project.name}
        </Text>
        <StatusChip label={t(STATUS_KEY[status.labelKey])} tone={status.tone} />
      </View>
      <Text
        style={{
          ...textStyle(theme, 'caption'),
          color: theme.color['text.secondary'],
          marginTop: theme.spacing['2'],
        }}
      >
        {t('containers.compose.count', { running: project.running, total: project.total })}
      </Text>
      <Text
        numberOfLines={1}
        style={{
          ...textStyle(theme, 'caption'),
          color: theme.color['text.subtle'],
          marginTop: theme.spacing['1'],
        }}
      >
        {project.workdir}
      </Text>
    </Card>
  );
}
