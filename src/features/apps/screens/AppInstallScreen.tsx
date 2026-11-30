import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  Chip,
  ErrorState,
  IconButton,
  Skeleton,
  TextField,
  textStyle,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';

import { checkAppName, installApp } from '../api/apps';
import { createTaskId } from '../api/taskId';
import type { AppFormField } from '../api/types';
import { useAppDetail } from '../hooks/useAppDetail';

function paramOf(value: string | string[] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value;
  return first ?? '';
}

function defaultNameOf(key: string): string {
  return key
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function AppInstallScreen() {
  const params = useLocalSearchParams<{
    appId?: string | string[];
    key?: string | string[];
    name?: string | string[];
    serverId?: string | string[];
    version?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const serverId = paramOf(params.serverId);
  const key = paramOf(params.key);
  const appName = paramOf(params.name) || key;
  const version = paramOf(params.version);
  const appId = Number(paramOf(params.appId));

  const { detailQuery, session, sessionQuery, versionsQuery } = useAppDetail(
    serverId,
    appId,
    key,
    version,
  );
  const detail = detailQuery.data;

  const [instanceName, setInstanceName] = useState(() => defaultNameOf(key));
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (detail == null) {
      return;
    }
    const initial: Record<string, string> = {};
    for (const field of detail.formFields) {
      initial[field.envKey] = field.defaultValue;
    }
    setValues(initial);
  }, [detail]);

  const error = detailQuery.error ?? versionsQuery.error ?? sessionQuery.error;
  const loading = detailQuery.isPending;

  const title = useMemo(() => t('apps.install.title', { name: appName }), [appName, t]);

  const setValue = (envKey: string, value: string) => {
    setValues((previous) => ({ ...previous, [envKey]: value }));
    setErrors((previous) => {
      if (previous[envKey] == null) {
        return previous;
      }
      const next = { ...previous };
      delete next[envKey];
      return next;
    });
  };

  const validateField = (field: AppFormField, value: string): string | null => {
    if (field.required && value.trim().length === 0) {
      return t('apps.install.required', { label: field.label });
    }
    if (value.trim().length === 0) {
      return null;
    }
    if (field.type === 'number' && !/^\d+$/.test(value.trim())) {
      return t('apps.install.numberInvalid');
    }
    if (field.rule.length > 0) {
      try {
        if (!new RegExp(field.rule).test(value)) {
          return t('apps.install.ruleInvalid');
        }
      } catch {
        // A malformed panel rule must not block installation.
      }
    }
    return null;
  };

  const validate = (): { fields: Record<string, string>; name: string | null } => {
    const next: Record<string, string> = {};
    const trimmed = instanceName.trim();
    let nameError: string | null = null;
    if (trimmed.length === 0) {
      nameError = t('apps.install.nameRequired');
    } else if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(trimmed)) {
      nameError = t('apps.install.nameInvalid');
    }

    for (const field of detail?.formFields ?? []) {
      const message = validateField(field, values[field.envKey] ?? '');
      if (message != null) {
        next[field.envKey] = message;
      }
    }

    return { fields: next, name: nameError };
  };

  const submit = async () => {
    if (session == null || detail == null || submitting) {
      return;
    }
    setFailed(false);
    const checked = validate();
    if (checked.name != null) {
      setErrors((previous) => ({ ...previous, __name: checked.name! }));
      return;
    }
    if (Object.keys(checked.fields).length > 0) {
      setErrors((previous) => ({ ...previous, ...checked.fields }));
      return;
    }

    setSubmitting(true);
    try {
      const name = instanceName.trim();
      const exists = await checkAppName(session, key, name);
      if (exists) {
        setErrors((previous) => ({ ...previous, __name: t('apps.install.nameExists') }));
        return;
      }

      const taskId = createTaskId();
      await installApp(session, {
        appDetailId: detail.id,
        name,
        params: values,
        taskId,
      });
      router.replace({
        pathname: '/(tabs)/apps/tasks/[taskId]',
        params: { appName: name, serverId, taskId },
      });
    } catch {
      setFailed(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        keyboardShouldPersistTaps="handled"
        testID="app-install-scroll"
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
            accessibilityLabel={t('apps.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.lg}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
            testID="app-install-back"
          />
        </View>

        <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
          {title}
        </Text>

        {version.length > 0 ? (
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('apps.install.versionLabel', { version })}
          </Text>
        ) : null}

        {error != null ? (
          <ErrorState
            actionLabel={t('apps.retry')}
            message={
              error instanceof PanelRequestError
                ? error.panelError.message
                : t('apps.install.error')
            }
            onAction={() => {
              void detailQuery.refetch();
              void versionsQuery.refetch();
            }}
            testID="app-install-error"
            title={t('apps.install.error')}
          />
        ) : null}

        {loading && error == null ? (
          <View style={{ gap: theme.spacing['3'] }} testID="app-install-loading">
            <Skeleton height={96} radius={theme.radius.lg} />
            <Skeleton height={200} radius={theme.radius.lg} />
          </View>
        ) : null}

        {detail != null ? (
          <>
            <Card>
              <TextField
                error={errors.__name}
                hint={t('apps.install.nameHint')}
                label={t('apps.install.instanceName')}
                onChangeText={(next) => {
                  setInstanceName(next);
                  setErrors((previous) => {
                    if (previous.__name == null) {
                      return previous;
                    }
                    const copy = { ...previous };
                    delete copy.__name;
                    return copy;
                  });
                }}
                testID="app-install-name"
                value={instanceName}
              />
            </Card>

            {detail.formFields.length > 0 ? (
              <Card testID="app-install-fields">
                <Text
                  style={{
                    ...textStyle(theme, 'cardTitle'),
                    color: theme.color['text.primary'],
                    marginBottom: theme.spacing['3'],
                  }}
                >
                  {t('apps.install.params')}
                </Text>
                <View style={{ gap: theme.spacing['3'] }}>
                  {detail.formFields.map((field) => {
                    const value = values[field.envKey] ?? '';
                    if (field.type === 'select' && field.values != null) {
                      return (
                        <View key={field.envKey} style={{ gap: theme.spacing['2'] }}>
                          <Text
                            style={{
                              ...textStyle(theme, 'caption'),
                              color: theme.color['text.secondary'],
                            }}
                          >
                            {field.label}
                            {field.required ? ' *' : ''}
                          </Text>
                          <View
                            style={{
                              flexDirection: 'row',
                              flexWrap: 'wrap',
                              gap: theme.spacing['2'],
                            }}
                          >
                            {field.values.map((option) => (
                              <Chip
                                key={option.value}
                                label={option.label || option.value}
                                onPress={() => setValue(field.envKey, option.value)}
                                selected={value === option.value}
                                testID={`app-install-field-${field.envKey}-${option.value}`}
                              />
                            ))}
                          </View>
                          {errors[field.envKey] ? (
                            <Text
                              style={{
                                ...textStyle(theme, 'caption'),
                                color: theme.color['status.danger'],
                              }}
                            >
                              {errors[field.envKey]}
                            </Text>
                          ) : null}
                        </View>
                      );
                    }

                    if (field.type === 'switch') {
                      return (
                        <View key={field.envKey} style={{ gap: theme.spacing['2'] }}>
                          <Text
                            style={{
                              ...textStyle(theme, 'caption'),
                              color: theme.color['text.secondary'],
                            }}
                          >
                            {field.label}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
                            <Chip
                              label={t('apps.install.enabled')}
                              onPress={() => setValue(field.envKey, 'true')}
                              selected={value === 'true'}
                              testID={`app-install-field-${field.envKey}-true`}
                            />
                            <Chip
                              label={t('apps.install.disabled')}
                              onPress={() => setValue(field.envKey, 'false')}
                              selected={value === 'false'}
                              testID={`app-install-field-${field.envKey}-false`}
                            />
                          </View>
                        </View>
                      );
                    }

                    return (
                      <TextField
                        error={errors[field.envKey]}
                        keyboardType={field.type === 'number' ? 'number-pad' : 'default'}
                        key={field.envKey}
                        label={`${field.label}${field.required ? ' *' : ''}`}
                        onChangeText={(next) => setValue(field.envKey, next)}
                        placeholder={field.defaultValue}
                        secureTextEntry={field.type === 'password'}
                        testID={`app-install-field-${field.envKey}`}
                        value={value}
                      />
                    );
                  })}
                </View>
              </Card>
            ) : null}

            {failed ? (
              <Text
                style={{
                  ...textStyle(theme, 'caption'),
                  color: theme.color['status.danger'],
                }}
                testID="app-install-submit-error"
              >
                {t('apps.install.failed')}
              </Text>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <View
        style={{
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          paddingBottom: insets.bottom + theme.spacing['3'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: theme.spacing['3'],
        }}
      >
        <Button
          disabled={detail == null}
          fullWidth
          label={submitting ? t('apps.install.submitting') : t('apps.install.submit')}
          loading={submitting}
          onPress={() => {
            void submit();
          }}
          testID="app-install-submit"
        />
      </View>
    </View>
  );
}
