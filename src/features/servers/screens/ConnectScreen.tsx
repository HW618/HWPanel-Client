import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';

import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CaptchaChallenge, ConnectTestResult, PasswordLoginResult } from '@/core/auth/types';
import { useTranslation } from '@/core/i18n';
import { clearLogCache } from '@/core/logs/cache';
import {
  normalizeServerInput,
  ServerInputError,
  type ServerInput,
  type ServerInputField,
  type ServerRecord,
} from '@/core/servers';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  IconButton,
  SegmentedControl,
  Skeleton,
  Switch,
  TextField,
  textStyle,
  type Tone,
} from '@/core/ui';

import { assessPanelVersion, buildPanelEndpoint, startConnection } from '../api/connection';
import {
  SERVERS_QUERY_KEY,
  clearDefaultServer,
  createServer,
  getServer,
  loadServerSecrets,
  saveServerSecrets,
  setDefaultServer,
  updateServer,
  updateServerProbe,
  type ServerSecrets,
} from '../api/serverRegistry';
import { ChallengeDialog, type ChallengeMode } from '../components/ChallengeDialog';
import { replaceServerConnection } from '../api/serverConnectionCache';
import { setActiveServerId } from '../hooks/useActiveServerId';

type Action = 'test' | 'save';
type FieldErrors = Partial<Record<ServerInputField | 'apiKey' | 'username' | 'password', string>>;

interface Prepared {
  input: ServerInput;
  effectiveApiKey?: string;
  effectiveLogin?: { username: string; password: string };
  sessionSnapshot?: unknown;
  signature: string;
}

interface Pending {
  action: Action;
  prepared: Prepared;
  attempt: ReturnType<typeof startConnection>;
}

interface Success {
  prepared: Prepared;
  attempt: ReturnType<typeof startConnection>;
  result: ConnectTestResult;
}

interface ChallengeState {
  mode: ChallengeMode;
  challenge?: CaptchaChallenge;
}

function Banner({
  message,
  tone,
  testID,
}: {
  message: string;
  tone: Exclude<Tone, 'brand' | 'neutral'>;
  testID?: string;
}) {
  const theme = useAppTheme();
  const colors =
    tone === 'success'
      ? { bg: theme.color['status.successBg'], text: theme.color['status.successText'] }
      : tone === 'warning'
        ? { bg: theme.color['status.warningBg'], text: theme.color['status.warningText'] }
        : { bg: theme.color['status.dangerBg'], text: theme.color['status.dangerText'] };

  return (
    <View
      style={{
        backgroundColor: colors.bg,
        borderRadius: theme.radius.md,
        paddingHorizontal: theme.spacing['3'],
        paddingVertical: theme.spacing['2'],
      }}
      testID={testID}
    >
      <Text style={{ ...textStyle(theme, 'body'), color: colors.text }}>{message}</Text>
    </View>
  );
}

function isSameSecret(entered: string, stored: string | undefined): boolean {
  return entered.trim().length === 0 && stored != null;
}

export function ConnectScreen() {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const editingId = Array.isArray(params.serverId) ? params.serverId[0] : params.serverId;

  const [loadingExisting, setLoadingExisting] = useState(Boolean(editingId));
  const [stored, setStored] = useState<ServerSecrets>({});
  const [initialAuthMode, setInitialAuthMode] = useState<'api-key' | 'password'>('api-key');

  const [name, setName] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [entrance, setEntrance] = useState('');
  const [authMode, setAuthMode] = useState<'api-key' | 'password'>('api-key');
  const [apiKey, setApiKey] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [allowSelfSigned, setAllowSelfSigned] = useState(false);
  const [setAsDefault, setSetAsDefault] = useState(false);

  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState<Action | null>(null);
  const [banner, setBanner] = useState<{ message: string; tone: 'success' | 'danger' } | null>(
    null,
  );
  const [versionNotice, setVersionNotice] = useState<string | null>(null);
  const [success, setSuccess] = useState<Success | null>(null);

  const [challenge, setChallenge] = useState<ChallengeState | null>(null);
  const [challengeCode, setChallengeCode] = useState('');
  const [challengeError, setChallengeError] = useState<string | undefined>();
  const [challengeLoading, setChallengeLoading] = useState(false);
  const pendingRef = useRef<Pending | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!editingId) {
      return;
    }
    let active = true;
    Promise.all([getServer(editingId), loadServerSecrets(editingId)])
      .then(([record, secrets]) => {
        if (!active) {
          return;
        }
        if (record == null) {
          router.replace('/servers');
          return;
        }
        setStored(secrets);
        setName(record.name);
        setEndpoint(record.endpoint);
        setEntrance(record.entrance ?? '');
        setAuthMode(record.authMode);
        setInitialAuthMode(record.authMode);
        setAllowSelfSigned(record.allowSelfSigned);
        setSetAsDefault(record.isDefault);
        setUsername(secrets.login?.username ?? '');
      })
      .catch(() => {
        if (active) {
          setBanner({ message: t('servers.connect.errors.saveFailed'), tone: 'danger' });
        }
      })
      .finally(() => {
        if (active) {
          setLoadingExisting(false);
        }
      });
    return () => {
      active = false;
    };
  }, [editingId, router, t]);

  const resetFeedback = useCallback(() => {
    setErrors({});
    setBanner(null);
    setVersionNotice(null);
    setSuccess(null);
  }, []);

  const prepare = useCallback((): Prepared | null => {
    const nextErrors: FieldErrors = {};
    let input: ServerInput;
    try {
      const normalized = normalizeServerInput({
        allowSelfSigned,
        authMode,
        endpoint,
        entrance,
        name,
      });
      input = {
        allowSelfSigned: normalized.allowSelfSigned,
        authMode: normalized.authMode,
        endpoint: normalized.endpoint,
        entrance: normalized.entrance,
        name: normalized.name,
      };
    } catch (error) {
      if (error instanceof ServerInputError) {
        nextErrors[error.field] =
          error.field === 'name'
            ? t('servers.connect.errors.nameRequired')
            : error.field === 'endpoint'
              ? t('servers.connect.errors.endpointInvalid')
              : t('servers.connect.errors.entranceInvalid');
      } else {
        nextErrors.endpoint = t('servers.connect.errors.endpointInvalid');
      }
      setErrors(nextErrors);
      return null;
    }

    const sameModeAsStored = initialAuthMode === authMode;
    let effectiveApiKey: string | undefined;
    let effectiveLogin: { username: string; password: string } | undefined;
    let sessionSnapshot: unknown;

    if (authMode === 'api-key') {
      effectiveApiKey =
        apiKey.trim().length > 0 ? apiKey.trim() : sameModeAsStored ? stored.apiKey : undefined;
      if (effectiveApiKey == null) {
        nextErrors.apiKey = t('servers.connect.errors.apiKeyRequired');
        setErrors(nextErrors);
        return null;
      }
    } else {
      const storedLogin = sameModeAsStored ? stored.login : undefined;
      const effectiveUsername =
        username.trim().length > 0 ? username.trim() : (storedLogin?.username ?? '');
      const effectivePassword = password.length > 0 ? password : (storedLogin?.password ?? '');
      if (effectiveUsername.length === 0) {
        nextErrors.username = t('servers.connect.errors.usernameRequired');
      }
      if (effectivePassword.length === 0) {
        nextErrors.password = t('servers.connect.errors.passwordRequired');
      }
      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        return null;
      }
      effectiveLogin = { password: effectivePassword, username: effectiveUsername };
      // A freshly entered secret invalidates the old cookie session.
      const reusedCredentials =
        isSameSecret(username, storedLogin?.username) &&
        isSameSecret(password, storedLogin?.password);
      sessionSnapshot = reusedCredentials ? stored.session : undefined;
    }

    setErrors(nextErrors);
    return {
      effectiveApiKey,
      effectiveLogin,
      input,
      sessionSnapshot,
      signature: [
        input.name,
        input.endpoint,
        input.entrance ?? '',
        input.authMode,
        String(allowSelfSigned),
        effectiveApiKey ?? '',
        effectiveLogin?.username ?? '',
        effectiveLogin?.password ?? '',
      ].join('|'),
    };
  }, [
    allowSelfSigned,
    apiKey,
    authMode,
    endpoint,
    entrance,
    initialAuthMode,
    name,
    password,
    stored,
    t,
    username,
  ]);

  const persist = useCallback(
    async (
      prepared: Prepared,
      attempt: ReturnType<typeof startConnection>,
      result: ConnectTestResult,
    ) => {
      try {
        let record: ServerRecord;
        if (editingId != null) {
          record = await updateServer(editingId, prepared.input);
          if (setAsDefault && !record.isDefault) {
            await setDefaultServer(record.id);
          } else if (!setAsDefault && record.isDefault) {
            await clearDefaultServer(record.id);
          }
        } else {
          record = await createServer(prepared.input, { isDefault: setAsDefault });
        }

        if (prepared.input.authMode === 'api-key' && prepared.effectiveApiKey != null) {
          await saveServerSecrets(record.id, { apiKey: prepared.effectiveApiKey });
        } else if (prepared.effectiveLogin != null) {
          await saveServerSecrets(record.id, {
            login: prepared.effectiveLogin,
            session: attempt.session,
          });
        }

        const updated = await updateServerProbe(record.id, {
          hostname: result.hostname,
          panelVersion: result.panelVersion,
        });
        if (editingId != null) {
          // The endpoint or credentials may have changed, so cached log lines
          // from the previous panel must not outlive the edit.
          await clearLogCache(record.id);
          await replaceServerConnection(queryClient, updated);
        }
        await queryClient.invalidateQueries({ queryKey: SERVERS_QUERY_KEY });
        setActiveServerId(record.id);
        router.dismissTo({ pathname: '/(tabs)/overview', params: { serverId: record.id } });
      } catch {
        setBanner({ message: t('servers.connect.errors.saveFailed'), tone: 'danger' });
      }
    },
    [editingId, queryClient, router, setAsDefault, t],
  );

  const finish = useCallback(
    async (
      action: Action,
      prepared: Prepared,
      attempt: ReturnType<typeof startConnection>,
      result: ConnectTestResult,
    ) => {
      if (!result.ok) {
        setBanner({
          message: t('servers.connect.result.failure', {
            message: result.error?.message ?? t('errors.unknown'),
          }),
          tone: 'danger',
        });
        return;
      }

      setSuccess({ attempt, prepared, result });
      setBanner({ message: t('servers.connect.result.success'), tone: 'success' });

      const assessment = assessPanelVersion(result.panelVersion);
      if (result.panelVersion != null && assessment === 'unverified') {
        setVersionNotice(
          t('servers.connect.result.versionUnverified', { version: result.panelVersion }),
        );
      } else if (result.panelVersion != null && assessment === 'incompatible') {
        setVersionNotice(
          t('servers.connect.result.versionIncompatible', { version: result.panelVersion }),
        );
      } else {
        setVersionNotice(null);
      }

      if (action === 'save') {
        await persist(prepared, attempt, result);
      }
    },
    [persist, t],
  );

  const runLogin = useCallback(
    async (
      action: Action,
      prepared: Prepared,
      attempt: ReturnType<typeof startConnection>,
      captchaCode?: string,
    ) => {
      const result: PasswordLoginResult = await attempt.login({ captchaCode });
      if (result.status === 'captcha') {
        setChallenge({ challenge: result.challenge, mode: 'captcha' });
        setChallengeCode('');
        setChallengeError(undefined);
        return;
      }
      if (result.status === 'mfa') {
        setChallenge({ mode: 'mfa' });
        setChallengeCode('');
        setChallengeError(undefined);
        return;
      }
      if (result.status === 'error') {
        setBanner({
          message: t('servers.connect.result.failure', { message: result.error.message }),
          tone: 'danger',
        });
        return;
      }
      await finish(action, prepared, attempt, result.result);
    },
    [finish, t],
  );

  const start = useCallback(
    async (action: Action) => {
      if (busyRef.current) {
        return;
      }
      const prepared = prepare();
      if (prepared == null) {
        return;
      }

      busyRef.current = true;
      setSubmitting(action);
      setBanner(null);
      setVersionNotice(null);

      try {
        if (action === 'save' && success?.prepared.signature === prepared.signature) {
          await persist(prepared, success.attempt, success.result);
          return;
        }

        const attempt = startConnection({
          apiKey: prepared.effectiveApiKey,
          authMode: prepared.input.authMode,
          endpoint: buildPanelEndpoint(prepared.input),
          password: prepared.effectiveLogin?.password,
          sessionSnapshot: prepared.sessionSnapshot,
          username: prepared.effectiveLogin?.username,
        });
        pendingRef.current = { action, attempt, prepared };

        if (prepared.input.authMode === 'api-key') {
          await finish(action, prepared, attempt, await attempt.testConnection());
        } else {
          await runLogin(action, prepared, attempt);
        }
      } catch {
        setBanner({ message: t('errors.unknown'), tone: 'danger' });
      } finally {
        busyRef.current = false;
        setSubmitting(null);
      }
    },
    [finish, persist, prepare, runLogin, success, t],
  );

  const refreshCaptcha = useCallback(async () => {
    const pending = pendingRef.current;
    if (pending == null || challengeLoading) {
      return;
    }
    setChallengeLoading(true);
    const challenge = await pending.attempt.fetchCaptcha();
    setChallengeLoading(false);
    if (challenge != null) {
      setChallenge({ challenge, mode: 'captcha' });
      setChallengeCode('');
      setChallengeError(undefined);
    }
  }, [challengeLoading]);

  const confirmChallenge = useCallback(async () => {
    const pending = pendingRef.current;
    const current = challenge;
    if (pending == null || current == null || challengeLoading) {
      return;
    }

    if (current.mode === 'captcha' && challengeCode.trim().length === 0) {
      setChallengeError(t('servers.connect.errors.captchaRequired'));
      return;
    }
    if (current.mode === 'mfa' && !/^\d{6}$/.test(challengeCode)) {
      setChallengeError(t('servers.connect.errors.mfaLength'));
      return;
    }

    setChallengeLoading(true);
    setChallengeError(undefined);
    try {
      if (current.mode === 'captcha') {
        const result = await pending.attempt.login({ captchaCode: challengeCode.trim() });
        if (result.status === 'captcha') {
          setChallenge({ challenge: result.challenge, mode: 'captcha' });
          setChallengeCode('');
          setChallengeError(t('servers.connect.errors.captchaInvalid'));
          return;
        }
        if (result.status === 'mfa') {
          setChallenge({ mode: 'mfa' });
          setChallengeCode('');
          return;
        }
        if (result.status === 'error') {
          setChallengeError(result.error.message);
          return;
        }
        setChallenge(null);
        await finish(pending.action, pending.prepared, pending.attempt, result.result);
        return;
      }

      const result = await pending.attempt.submitMfa(challengeCode);
      if (result.status === 'error') {
        setChallengeError(t('servers.connect.errors.mfaInvalid'));
        return;
      }
      if (result.status === 'ok') {
        setChallenge(null);
        await finish(pending.action, pending.prepared, pending.attempt, result.result);
      }
    } finally {
      setChallengeLoading(false);
    }
  }, [challenge, challengeCode, challengeLoading, finish, t]);

  const closeChallenge = () => {
    if (challengeLoading) {
      return;
    }
    setChallenge(null);
    setChallengeCode('');
    setChallengeError(undefined);
  };

  const back = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/servers');
    }
  };

  const successMessage =
    banner?.tone === 'success' && success?.result.ok === true
      ? success.result.panelVersion != null && success.result.hostname != null
        ? t('servers.connect.result.withHost', {
            hostname: success.result.hostname,
            version: success.result.panelVersion,
          })
        : success.result.panelVersion != null
          ? t('servers.connect.result.withVersion', { version: success.result.panelVersion })
          : t('servers.connect.result.success')
      : (banner?.message ?? '');

  if (loadingExisting) {
    return (
      <View
        style={{
          backgroundColor: theme.color['bg.canvas'],
          flex: 1,
          gap: theme.spacing['3'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + layoutConfig.topBarHeight,
        }}
      >
        <Skeleton height={theme.spacing['8']} />
        <Skeleton height={theme.spacing['8'] * 3} radius={theme.radius.lg} />
        <Skeleton height={theme.spacing['8'] * 2} radius={theme.radius.lg} />
      </View>
    );
  }

  const labelFor = (
    field: 'name' | 'endpoint' | 'entrance' | 'apiKey' | 'username' | 'password',
  ) => {
    switch (field) {
      case 'name':
        return t('servers.connect.fields.name');
      case 'endpoint':
        return t('servers.connect.fields.endpoint');
      case 'entrance':
        return t('servers.connect.fields.entrance');
      case 'apiKey':
        return t('servers.connect.fields.apiKey');
      case 'username':
        return t('servers.connect.fields.username');
      case 'password':
        return t('servers.connect.fields.password');
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}
    >
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing['2'],
          minHeight: layoutConfig.topBarHeight,
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top,
        }}
      >
        <IconButton
          accessibilityLabel={t('servers.connect.back')}
          icon={
            <Text
              style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}
            >
              ‹
            </Text>
          }
          onPress={back}
          testID="connect-back"
        />
        <Text
          style={{
            ...textStyle(theme, 'sectionTitle'),
            color: theme.color['text.primary'],
            flex: 1,
          }}
        >
          {editingId != null ? t('servers.connect.titleEdit') : t('servers.connect.titleAdd')}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing['3'],
          paddingBottom: insets.bottom + theme.spacing['8'],
          paddingHorizontal: theme.spacing.pageHorizontal,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <SegmentedControl
          disabled={submitting != null}
          onChange={(value) => {
            setAuthMode(value === 'password' ? 'password' : 'api-key');
            resetFeedback();
          }}
          options={[
            { label: t('servers.connect.mode.apiKey'), value: 'api-key' },
            { label: t('servers.connect.mode.password'), value: 'password' },
          ]}
          testID="auth-mode"
          value={authMode}
        />

        <Card>
          <View style={{ gap: theme.spacing['4'] }}>
            <TextField
              autoCapitalize="words"
              error={errors.name}
              label={labelFor('name')}
              maxLength={32}
              onChangeText={(value) => {
                setName(value);
                resetFeedback();
              }}
              placeholder={t('servers.connect.fields.namePlaceholder')}
              testID="connect-name"
              value={name}
            />
            <TextField
              error={errors.endpoint}
              hint={t('servers.connect.fields.endpointHint')}
              keyboardType="url"
              label={labelFor('endpoint')}
              onChangeText={(value) => {
                setEndpoint(value);
                resetFeedback();
              }}
              placeholder={t('servers.connect.fields.endpointPlaceholder')}
              testID="connect-endpoint"
              value={endpoint}
            />
            <TextField
              error={errors.entrance}
              label={labelFor('entrance')}
              onChangeText={(value) => {
                setEntrance(value);
                resetFeedback();
              }}
              placeholder={t('servers.connect.fields.entrancePlaceholder')}
              testID="connect-entrance"
              value={entrance}
            />
          </View>
        </Card>

        <Card>
          <View style={{ gap: theme.spacing['4'] }}>
            {authMode === 'api-key' ? (
              <TextField
                error={errors.apiKey}
                hint={
                  stored.apiKey != null && initialAuthMode === authMode
                    ? t('servers.connect.fields.apiKeyKeep')
                    : t('servers.connect.fields.apiKeyHint')
                }
                label={labelFor('apiKey')}
                onChangeText={(value) => {
                  setApiKey(value);
                  resetFeedback();
                }}
                placeholder={t('servers.connect.fields.apiKeyPlaceholder')}
                secureTextEntry
                testID="connect-api-key"
                value={apiKey}
              />
            ) : (
              <>
                <TextField
                  error={errors.username}
                  hint={
                    stored.login != null && initialAuthMode === authMode
                      ? t('servers.connect.fields.usernameKeep')
                      : undefined
                  }
                  label={labelFor('username')}
                  onChangeText={(value) => {
                    setUsername(value);
                    resetFeedback();
                  }}
                  placeholder={t('servers.connect.fields.usernamePlaceholder')}
                  testID="connect-username"
                  value={username}
                />
                <TextField
                  error={errors.password}
                  hint={
                    stored.login != null && initialAuthMode === authMode
                      ? t('servers.connect.fields.passwordKeep')
                      : t('servers.connect.fields.passwordHint')
                  }
                  label={labelFor('password')}
                  onChangeText={(value) => {
                    setPassword(value);
                    resetFeedback();
                  }}
                  placeholder={t('servers.connect.fields.passwordPlaceholder')}
                  secureTextEntry
                  testID="connect-password"
                  value={password}
                />
              </>
            )}
          </View>
        </Card>

        <Card>
          <View style={{ gap: theme.spacing['4'] }}>
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: theme.spacing['3'],
              }}
            >
              <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                <Text
                  style={{
                    ...textStyle(theme, 'bodyMedium'),
                    color: theme.color['text.primary'],
                  }}
                >
                  {t('servers.connect.options.allowSelfSigned')}
                </Text>
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {t('servers.connect.options.allowSelfSignedSubtitle')}
                </Text>
              </View>
              <Switch
                accessibilityLabel={t('servers.connect.options.allowSelfSigned')}
                disabled={submitting != null}
                onValueChange={(value) => {
                  setAllowSelfSigned(value);
                  resetFeedback();
                }}
                testID="connect-allow-self-signed"
                value={allowSelfSigned}
              />
            </View>
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: theme.spacing['3'],
              }}
            >
              <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                <Text
                  style={{
                    ...textStyle(theme, 'bodyMedium'),
                    color: theme.color['text.primary'],
                  }}
                >
                  {t('servers.connect.options.setDefault')}
                </Text>
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {t('servers.connect.options.setDefaultSubtitle')}
                </Text>
              </View>
              <Switch
                accessibilityLabel={t('servers.connect.options.setDefault')}
                disabled={submitting != null}
                onValueChange={setSetAsDefault}
                testID="connect-set-default"
                value={setAsDefault}
              />
            </View>
          </View>
        </Card>

        {allowSelfSigned ? (
          <Banner
            message={t('servers.connect.options.allowSelfSignedWarning')}
            testID="self-signed-warning"
            tone="warning"
          />
        ) : null}

        {banner != null ? (
          <Banner message={successMessage} testID="connection-result" tone={banner.tone} />
        ) : null}
        {versionNotice != null ? (
          <Banner message={versionNotice} testID="version-warning" tone="warning" />
        ) : null}

        <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
          <Button
            disabled={submitting != null}
            fullWidth
            label={t('servers.connect.actions.test')}
            loading={submitting === 'test'}
            onPress={() => {
              void start('test');
            }}
            style={{ flex: 1 }}
            testID="connect-test"
            variant="secondary"
          />
          <Button
            disabled={submitting != null}
            fullWidth
            label={t('servers.connect.actions.save')}
            loading={submitting === 'save'}
            onPress={() => {
              void start('save');
            }}
            style={{ flex: 1 }}
            testID="connect-save"
          />
        </View>

        <Text
          style={{
            ...textStyle(theme, 'caption'),
            color: theme.color['text.muted'],
            paddingHorizontal: theme.spacing['1'],
          }}
        >
          {t('servers.connect.security')}
        </Text>
      </ScrollView>

      {challenge != null ? (
        <ChallengeDialog
          challenge={challenge.challenge}
          code={challengeCode}
          error={challengeError}
          loading={challengeLoading}
          mode={challenge.mode}
          onCancel={closeChallenge}
          onChangeCode={setChallengeCode}
          onConfirm={() => {
            void confirmChallenge();
          }}
          onRefreshCaptcha={() => {
            void refreshCaptcha();
          }}
          visible
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}
