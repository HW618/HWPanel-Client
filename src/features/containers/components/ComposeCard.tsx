import { Pressable, Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { composeStatus } from '@/core/status';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Card, IconButton, StatusChip, textStyle } from '@/core/ui';

import type { ComposeSummary } from '../api/types';
import { MoreDotsIcon } from './MoreDotsIcon';

const STATUS_KEY = {
  partial: 'status.compose.partial',
  running: 'status.compose.running',
  stopped: 'status.compose.stopped',
} as const;

export interface ComposeCardProps {
  project: ComposeSummary;
  pending?: boolean;
  onPress: () => void;
  onOpenActions: () => void;
  testID?: string;
}

export function ComposeCard({
  project,
  pending = false,
  onPress,
  onOpenActions,
  testID,
}: ComposeCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const status = composeStatus(project.running, project.total);

  return (
    <Card padded={false}>
      <View style={{ flexDirection: 'row' }}>
        <Pressable
          accessibilityLabel={project.name}
          accessibilityRole="button"
          onPress={onPress}
          style={{
            flex: 1,
            padding: theme.spacing.cardPadding,
            paddingRight: theme.spacing['1'],
          }}
          testID={testID}
        >
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
            <Text
              numberOfLines={1}
              style={{
                ...textStyle(theme, 'bodyMedium'),
                color: theme.color['text.primary'],
                flex: 1,
              }}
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
        </Pressable>
        <View
          style={{
            alignItems: 'center',
            justifyContent: 'flex-start',
            paddingRight: theme.spacing['1'],
            paddingTop: theme.spacing['1'],
            width: layoutConfig.touchTargetMin,
          }}
        >
          <IconButton
            accessibilityLabel={`${project.name} ${t('containers.actions.menu')}`}
            disabled={pending}
            icon={<MoreDotsIcon color={theme.color['text.muted']} size={theme.iconSize.md} />}
            onPress={onOpenActions}
            testID={testID ? `${testID}-actions` : undefined}
          />
        </View>
      </View>
    </Card>
  );
}
