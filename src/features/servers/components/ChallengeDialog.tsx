import { Image, Modal, Pressable, Text, View } from 'react-native';

import type { CaptchaChallenge } from '@/core/auth/types';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Button, TextField, textStyle } from '@/core/ui';

export type ChallengeMode = 'captcha' | 'mfa';

export interface ChallengeDialogProps {
  visible: boolean;
  mode: ChallengeMode;
  challenge?: CaptchaChallenge;
  code: string;
  onChangeCode: (value: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  onRefreshCaptcha?: () => void;
  loading?: boolean;
  error?: string;
  testID?: string;
}

/** Centered captcha / MFA challenge; never renders credentials in logs. */
export function ChallengeDialog({
  visible,
  mode,
  challenge,
  code,
  onChangeCode,
  onConfirm,
  onCancel,
  onRefreshCaptcha,
  loading = false,
  error,
  testID = 'challenge-dialog',
}: ChallengeDialogProps) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const captcha = mode === 'captcha';
  const confirmLabel = captcha
    ? t('servers.connect.captcha.confirm')
    : t('servers.connect.mfa.confirm');

  return (
    <Modal
      animationType="fade"
      onRequestClose={() => {
        if (!loading) {
          onCancel();
        }
      }}
      transparent
      visible={visible}
    >
      <View
        accessibilityViewIsModal
        style={{
          alignItems: 'center',
          backgroundColor: theme.color['bg.overlay'],
          flex: 1,
          justifyContent: 'center',
          padding: theme.spacing.pageHorizontal,
        }}
        testID={`${testID}-overlay`}
      >
        <View
          style={{
            backgroundColor: theme.color['bg.surface'],
            borderColor: theme.color['border.hairline'],
            borderRadius: theme.radius.lg,
            borderWidth: theme.borderWidth.hairline,
            gap: theme.spacing['4'],
            padding: theme.spacing.cardPadding,
            width: '100%',
          }}
        >
          <View style={{ gap: theme.spacing['2'] }}>
            <Text
              style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}
            >
              {captcha ? t('servers.connect.captcha.title') : t('servers.connect.mfa.title')}
            </Text>
            {captcha ? null : (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('servers.connect.mfa.description')}
              </Text>
            )}
          </View>

          {captcha ? (
            <Pressable
              accessibilityLabel={t('servers.connect.captcha.refresh')}
              accessibilityRole="button"
              disabled={loading}
              onPress={onRefreshCaptcha}
              style={{
                alignItems: 'center',
                backgroundColor: theme.color['bg.surfaceSoft'],
                borderRadius: theme.radius.md,
                height: theme.spacing['8'] * 3,
                justifyContent: 'center',
                overflow: 'hidden',
              }}
              testID={`${testID}-captcha-image`}
            >
              {challenge ? (
                <Image
                  resizeMode="contain"
                  source={{ uri: challenge.image }}
                  style={{ height: '100%', width: '100%' }}
                />
              ) : null}
            </Pressable>
          ) : null}

          <TextField
            error={error}
            keyboardType={captcha ? 'default' : 'number-pad'}
            label={captcha ? t('servers.connect.captcha.title') : t('servers.connect.mfa.title')}
            maxLength={6}
            monospace={!captcha}
            onChangeText={onChangeCode}
            placeholder={
              captcha
                ? t('servers.connect.captcha.placeholder')
                : t('servers.connect.mfa.placeholder')
            }
            testID={`${testID}-code`}
            value={code}
          />

          <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
            <Button
              disabled={loading}
              fullWidth
              label={
                captcha ? t('servers.connect.captcha.cancel') : t('servers.connect.mfa.cancel')
              }
              onPress={onCancel}
              style={{ flex: 1 }}
              testID={`${testID}-cancel`}
              variant="secondary"
            />
            <Button
              fullWidth
              label={confirmLabel}
              loading={loading}
              onPress={onConfirm}
              style={{ flex: 1 }}
              testID={`${testID}-confirm`}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
