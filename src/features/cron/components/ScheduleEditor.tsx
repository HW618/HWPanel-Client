import { Text, View } from 'react-native';

import { humanizeCron, type CronTranslate } from '@/core/cron/humanize';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { SelectField, SegmentedControl, TextField, textStyle } from '@/core/ui';

import type { ScheduleDraft, ScheduleMode } from '../schedule';
import { buildScheduleSpec } from '../schedule';

const MODES: ScheduleMode[] = ['hourly', 'daily', 'weekly', 'custom'];

export interface ScheduleEditorProps {
  draft: ScheduleDraft;
  onChange: (draft: ScheduleDraft) => void;
  error?: string | null;
  disabled?: boolean;
  testID?: string;
}

export function scheduleErrorText(
  error: string | null | undefined,
  t: CronTranslate,
): string | null {
  return error == null || error.length === 0 ? null : t(`cron.schedule.errors.${error}`);
}

/** Schedule-only editor: hourly / daily / weekly / raw cron. */
export function ScheduleEditor({
  draft,
  onChange,
  error,
  disabled = false,
  testID = 'schedule-editor',
}: ScheduleEditorProps) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const tr = t as unknown as CronTranslate;
  const built = buildScheduleSpec(draft);
  const human = built.ok ? humanizeCron(built.value, tr) : '';

  const update = (patch: Partial<ScheduleDraft>) => onChange({ ...draft, ...patch });

  return (
    <View style={{ gap: theme.spacing['3'] }} testID={testID}>
      <SegmentedControl
        disabled={disabled}
        onChange={(value) => update({ mode: value as ScheduleMode })}
        options={MODES.map((mode) => ({ label: t(`cron.schedule.modes.${mode}`), value: mode }))}
        testID={`${testID}-modes`}
        value={draft.mode}
      />

      {draft.mode === 'hourly' ? (
        <TextField
          editable={!disabled}
          keyboardType="number-pad"
          label={t('cron.schedule.minute')}
          onChangeText={(minute) => update({ minute })}
          testID={`${testID}-minute`}
          value={draft.minute}
        />
      ) : null}

      {draft.mode === 'daily' || draft.mode === 'weekly' ? (
        <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
          <TextField
            editable={!disabled}
            keyboardType="number-pad"
            label={t('cron.schedule.hour')}
            onChangeText={(hour) => update({ hour })}
            style={{ flex: 1 }}
            testID={`${testID}-hour`}
            value={draft.hour}
          />
          <TextField
            editable={!disabled}
            keyboardType="number-pad"
            label={t('cron.schedule.minute')}
            onChangeText={(minute) => update({ minute })}
            style={{ flex: 1 }}
            testID={`${testID}-minute`}
            value={draft.minute}
          />
        </View>
      ) : null}

      {draft.mode === 'weekly' ? (
        <SelectField
          disabled={disabled}
          label={t('cron.schedule.weekday')}
          onChange={(weekday) => update({ weekday })}
          options={[0, 1, 2, 3, 4, 5, 6].map((day) => ({
            label: tr(`cron.weekdays.${day}`),
            value: String(day),
          }))}
          required
          testID={`${testID}-weekday`}
          value={draft.weekday}
        />
      ) : null}

      {draft.mode === 'custom' ? (
        <TextField
          editable={!disabled}
          label={t('cron.schedule.custom')}
          onChangeText={(custom) => update({ custom })}
          placeholder="0 3 * * *"
          testID={`${testID}-custom`}
          value={draft.custom}
        />
      ) : null}

      {human.length > 0 ? (
        <View style={{ gap: theme.spacing['1'] }} testID={`${testID}-preview`}>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('cron.schedule.proposed')}
          </Text>
          <Text style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'] }}>
            {human}
          </Text>
        </View>
      ) : null}

      {error != null && error.length > 0 ? (
        <Text
          style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
          testID={`${testID}-error`}
        >
          {scheduleErrorText(error, tr)}
        </Text>
      ) : null}
    </View>
  );
}
