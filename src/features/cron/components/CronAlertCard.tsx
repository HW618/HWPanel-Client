import { Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import {
  Card,
  Checkbox,
  FormField,
  SegmentedControl,
  Switch,
  TextField,
  textStyle,
} from '@/core/ui';

import type { CronAlertChannel, CronAlertTriggerMode } from '../api/types';

const ALERT_TYPE_KEYS = {
  bark: 'cron.form.alert.types.bark',
  custom: 'cron.form.alert.types.custom',
  dingTalk: 'cron.form.alert.types.dingTalk',
  email: 'cron.form.alert.types.email',
  feiShu: 'cron.form.alert.types.feiShu',
  sms: 'cron.form.alert.types.sms',
  weCom: 'cron.form.alert.types.weCom',
} as const;

interface CronAlertCardProps {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  triggerMode: CronAlertTriggerMode;
  onTriggerModeChange: (mode: CronAlertTriggerMode) => void;
  channels: readonly CronAlertChannel[];
  channelsLoading: boolean;
  channelsError: boolean;
  selectedIds: readonly string[];
  onToggleChannel: (id: string) => void;
  count: string;
  onCountChange: (value: string) => void;
  disabled?: boolean;
}

/**
 * Cronjob alert settings mirroring 1Panel's official form
 * (`hasAlert` → alertTriggerMode / alertMethod / alertCount). Channels come
 * from `/alert/config/info`; the panel validates entitlement on create.
 */
export function CronAlertCard({
  enabled,
  onEnabledChange,
  triggerMode,
  onTriggerModeChange,
  channels,
  channelsLoading,
  channelsError,
  selectedIds,
  onToggleChannel,
  count,
  onCountChange,
  disabled = false,
}: CronAlertCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  const typeLabel = (type: string): string => {
    const key = ALERT_TYPE_KEYS[type as keyof typeof ALERT_TYPE_KEYS];
    return t(key ?? 'cron.form.alert.types.common');
  };

  const channelLabel = (channel: CronAlertChannel): string =>
    channel.title.trim().length > 0 ? channel.title : typeLabel(channel.type);

  const unavailable = channelsLoading || channelsError || channels.length === 0;

  return (
    <Card testID="task-form-alert">
      <View style={{ gap: theme.spacing['3'] }}>
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['2'],
          }}
        >
          <View style={{ flex: 1, gap: theme.spacing['1'] }}>
            <Text
              style={{
                ...textStyle(theme, 'cardTitle'),
                color: theme.color['text.primary'],
              }}
            >
              {t('cron.form.alert.title')}
            </Text>
            <Text
              style={{
                ...textStyle(theme, 'caption'),
                color: theme.color['text.muted'],
              }}
            >
              {t('cron.form.alert.enableHint')}
            </Text>
          </View>
          <Switch
            accessibilityLabel={t('cron.form.alert.enable')}
            disabled={disabled || (unavailable && !enabled)}
            onValueChange={onEnabledChange}
            testID="task-form-alert-toggle"
            value={enabled}
          />
        </View>

        {channelsError ? (
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['status.danger'],
            }}
            testID="task-form-alert-channels-error"
          >
            {t('cron.form.alert.channelsError')}
          </Text>
        ) : null}

        {!channelsLoading && !channelsError && channels.length === 0 ? (
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['text.muted'],
            }}
            testID="task-form-alert-no-channels"
          >
            {t('cron.form.alert.noChannels')}
          </Text>
        ) : null}

        {enabled ? (
          <>
            <FormField
              label={t('cron.form.alert.triggerMode')}
              testID="task-form-alert-mode"
            >
              <SegmentedControl
                disabled={disabled}
                onChange={(value) => onTriggerModeChange(value as CronAlertTriggerMode)}
                options={[
                  { label: t('cron.form.alert.modes.failed'), value: 'failed' },
                  { label: t('cron.form.alert.modes.success'), value: 'success' },
                  { label: t('cron.form.alert.modes.both'), value: 'both' },
                ]}
                testID="task-form-alert-mode-control"
                value={triggerMode}
              />
            </FormField>

            <FormField
              hint={t('cron.form.alert.methodHint')}
              label={t('cron.form.alert.method')}
              testID="task-form-alert-method"
            >
              <View style={{ gap: theme.spacing['1'] }}>
                {channels.map((channel) => {
                  const id = String(channel.id);
                  return (
                    <Checkbox
                      checked={selectedIds.includes(id)}
                      disabled={disabled}
                      key={id}
                      label={channelLabel(channel)}
                      onChange={() => onToggleChannel(id)}
                      testID={`task-form-alert-channel-${id}`}
                    />
                  );
                })}
              </View>
            </FormField>

            <TextField
              editable={!disabled}
              hint={t('cron.form.alert.countHint')}
              keyboardType="number-pad"
              label={t('cron.form.alert.count')}
              onChangeText={onCountChange}
              testID="task-form-alert-count"
              value={count}
            />
          </>
        ) : null}
      </View>
    </Card>
  );
}
