import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { Button } from './Button';
import { Checkbox } from './Checkbox';
import { AlertIcon } from './icons/AlertIcon';
import { shadowStyle, textStyle } from './style';

export type DangerConfirmTone = 'danger' | 'warning';

export interface DangerConfirmCheckbox {
  key: string;
  label: string;
  /** Required checkboxes gate the confirm button until ticked. */
  required?: boolean;
}

export interface DangerConfirmDialogProps {
  visible: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: DangerConfirmTone;
  checkboxes?: readonly DangerConfirmCheckbox[];
  confirming?: boolean;
  onConfirm: (checked: Record<string, boolean>) => void;
  onCancel: () => void;
  testID?: string;
}

export function DangerConfirmDialog({
  visible,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  checkboxes = [],
  confirming = false,
  onConfirm,
  onCancel,
  testID,
}: DangerConfirmDialogProps) {
  const theme = useAppTheme();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const accent = tone === 'warning' ? theme.color['status.warning'] : theme.color['status.danger'];
  const missingRequired = checkboxes.some(
    (checkbox) => checkbox.required === true && checked[checkbox.key] !== true,
  );

  useEffect(() => {
    if (visible) {
      setChecked({});
    }
  }, [visible, title]);

  return (
    <Modal
      animationType="fade"
      onRequestClose={() => {
        if (!confirming) {
          onCancel();
        }
      }}
      transparent
      visible={visible}
    >
      <View
        accessibilityViewIsModal
        style={{
          flex: 1,
          justifyContent: 'center',
          paddingHorizontal: theme.spacing['6'],
        }}
      >
        <View
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.color['bg.overlay'] }]}
          testID={testID ? `${testID}-overlay` : undefined}
        />
        <View
          style={{
            backgroundColor: theme.color['bg.surface'],
            borderColor: theme.color['border.hairline'],
            borderRadius: theme.radius.xl,
            borderWidth: theme.borderWidth.hairline,
            gap: theme.spacing['3'],
            padding: theme.spacing['6'],
            ...shadowStyle(theme, 'floating'),
          }}
          testID={testID}
        >
          <AlertIcon
            color={accent}
            size={theme.iconSize.lg}
            strokeWidth={theme.borderWidth.iconStroke}
          />
          <Text
            style={{
              ...textStyle(theme, 'sectionTitle'),
              color: theme.color['text.primary'],
            }}
          >
            {title}
          </Text>
          <Text
            style={{
              ...textStyle(theme, 'body'),
              color: theme.color['text.secondary'],
            }}
          >
            {description}
          </Text>
          {checkboxes.map((checkbox) => (
            <Checkbox
              checked={checked[checkbox.key] ?? false}
              key={checkbox.key}
              label={checkbox.label}
              onChange={(next) => {
                setChecked((current) => ({ ...current, [checkbox.key]: next }));
              }}
              testID={testID ? `${testID}-check-${checkbox.key}` : undefined}
            />
          ))}
          <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
            <View style={{ flex: 1 }}>
              <Button
                disabled={confirming}
                fullWidth
                label={cancelLabel}
                onPress={onCancel}
                testID={testID ? `${testID}-cancel` : undefined}
                variant="secondary"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                disabled={missingRequired}
                fullWidth
                label={confirmLabel}
                loading={confirming}
                onPress={() => onConfirm(checked)}
                testID={testID ? `${testID}-confirm` : undefined}
                variant={tone === 'warning' ? 'warning' : 'danger'}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
