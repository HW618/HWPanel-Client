import { usePreventRemove } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { composeStatus, containerStatus } from '@/core/status';
import { useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  ErrorState,
  FilterChipRail,
  IconButton,
  KeyValueCard,
  LogStreamBox,
  MonospaceCodeEditor,
  SegmentedControl,
  Skeleton,
  StatusChip,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import {
  type ComposeOperation,
  composeKeys,
  fetchComposeYaml,
  operateCompose,
  saveComposeYaml,
} from '../api/compose';
import { validateComposeYaml } from '../compose/validate';
import { useComposeDetail } from '../hooks/useComposeDetail';
import { useComposeLogs } from '../hooks/useComposeLogs';

const COMPOSE_STATUS_KEY = {
  partial: 'status.compose.partial',
  running: 'status.compose.running',
  stopped: 'status.compose.stopped',
} as const;

const CONTAINER_STATUS_KEY = {
  abnormal: 'status.container.abnormal',
  restarting: 'status.container.restarting',
  running: 'status.container.running',
  stopped: 'status.container.stopped',
} as const;

const LINE_COUNTS = [100, 200, 500, 1000] as const;

type Tab = 'services' | 'yaml' | 'logs';
type Pending = ComposeOperation | 'save' | 'saveRebuild';

const TOAST_KEYS = {
  delete: 'containers.compose.toast.deleted',
  rebuild: 'containers.compose.toast.rebuilt',
  restart: 'containers.compose.toast.restarted',
  start: 'containers.compose.toast.started',
  stop: 'containers.compose.toast.stopped',
} as const;

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function fileName(path: string): string {
  return path.split('/').pop() ?? path;
}

export function ComposeDetailScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    id?: string | string[];
    tab?: string | string[];
  }>();
  const router = useRouter();
  const navigation = useNavigation();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();
  const queryClient = useQueryClient();

  const serverId = paramOf(params.serverId) ?? '';
  const name = paramOf(params.id) ?? '';
  const [focused, setFocused] = useState(true);
  const initialTab = paramOf(params.tab);
  const [tab, setTab] = useState<Tab>(
    initialTab === 'logs' ? 'logs' : initialTab === 'yaml' ? 'yaml' : 'services',
  );
  const [selectedPath, setSelectedPath] = useState('');
  const [draft, setDraft] = useState<string | null>(null);
  /** Server copy the current draft is based on; `dirty` compares against it. */
  const [baseline, setBaseline] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [errorBar, setErrorBar] = useState<string | null>(null);
  const [tail, setTail] = useState(200);
  const [follow, setFollow] = useState(false);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const { listQuery, project, session } = useComposeDetail(serverId, name, focused);

  useEffect(() => {
    if (project != null && project.paths.length > 0 && selectedPath.length === 0) {
      setSelectedPath(project.paths[0] ?? '');
    }
  }, [project, selectedPath]);

  const yamlQuery = useQuery({
    queryKey: composeKeys.yaml(serverId, selectedPath),
    queryFn: () => fetchComposeYaml(session!, selectedPath),
    // Do not gate this on the active tab: disabling the query on a tab switch
    // re-enables it with stale data, which triggers an eager re-read that can
    // race the panel's async save write or clobber an unsaved draft.
    enabled: session != null && selectedPath.length > 0,
    retry: false,
    // Re-read the file on mount and after refresh: the panel rewrites YAML
    // outside this screen (save + rebuild), so a cached copy must not survive.
    staleTime: 0,
  });

  useEffect(() => {
    const next = yamlQuery.data;
    if (next == null) {
      return;
    }
    // Adopt the server copy only when there is no draft yet (first load / file
    // switch) or the draft is untouched. A background refetch must never
    // silently overwrite edits.
    if (draft == null || draft === baseline) {
      setDraft(next);
    }
    setBaseline(next);
  }, [baseline, draft, selectedPath, yamlQuery.data]);

  const logs = useComposeLogs(session, selectedPath, {
    enabled: focused && tab === 'logs',
    follow,
    tail,
  });

  const validation = useMemo(
    () => (draft == null ? { errors: [], warnings: [] } : validateComposeYaml(draft)),
    [draft],
  );
  const dirty = draft != null && baseline != null && draft !== baseline;
  const blocked = validation.errors.length > 0;

  const showToast = (message: string, tone: Tone) => setToast({ message, tone });

  const failureMessage = useCallback(
    (error: unknown) =>
      error instanceof PanelRequestError
        ? error.panelError.message
        : t('containers.compose.toast.failed'),
    [t],
  );

  const runOperation = useCallback(
    async (operation: ComposeOperation): Promise<void> => {
      if (session == null || project == null || project.paths.length === 0) {
        return;
      }
      setPending(operation);
      try {
        await operateCompose(session, {
          name: project.name,
          operation,
          path: project.paths.join(','),
          withFile: true,
        });
        setErrorBar(null);
        if (operation === 'delete') {
          router.back();
        } else {
          await listQuery.refetch();
          showToast(t(TOAST_KEYS[operation as keyof typeof TOAST_KEYS]), 'success');
        }
      } catch (error) {
        setErrorBar(failureMessage(error));
      } finally {
        setPending(null);
      }
    },
    [failureMessage, listQuery, project, router, session, t],
  );

  const confirmOperation = (operation: 'start' | 'stop' | 'restart' | 'rebuild' | 'delete') => {
    if (project == null) {
      return;
    }
    const copy = {
      delete: {
        body: t('containers.compose.confirm.deleteBody', {
          count: project.total,
          name: project.name,
        }),
        confirmLabel: t('containers.compose.confirm.delete'),
        title: t('containers.compose.confirm.deleteTitle'),
        tone: 'danger' as const,
      },
      rebuild: {
        body: t('containers.compose.confirm.rebuildBody', { name: project.name }),
        confirmLabel: t('containers.compose.confirm.rebuild'),
        title: t('containers.compose.confirm.rebuildTitle'),
        tone: 'warning' as const,
      },
      restart: {
        body: t('containers.compose.confirm.restartBody', { name: project.name }),
        confirmLabel: t('containers.compose.confirm.restart'),
        title: t('containers.compose.confirm.restartTitle'),
        tone: 'warning' as const,
      },
      start: {
        body: t('containers.compose.confirm.startBody', { name: project.name }),
        confirmLabel: t('containers.compose.confirm.start'),
        title: t('containers.compose.confirm.startTitle'),
        tone: 'warning' as const,
      },
      stop: {
        body: t('containers.compose.confirm.stopBody', { name: project.name }),
        confirmLabel: t('containers.compose.confirm.stop'),
        title: t('containers.compose.confirm.stopTitle'),
        tone: 'warning' as const,
      },
    }[operation];

    void confirm({
      cancelLabel: t('containers.compose.confirm.cancel'),
      confirmLabel: copy.confirmLabel,
      description: copy.body,
      onConfirm: async () => {
        // Errors are surfaced in the inline error bar; throwing here would keep
        // the modal open on top of it.
        await runOperation(operation);
      },
      title: copy.title,
      tone: copy.tone,
    });
  };

  const save = useCallback(
    async (rebuild: boolean) => {
      if (
        session == null ||
        project == null ||
        draft == null ||
        selectedPath.length === 0 ||
        validation.errors.length > 0
      ) {
        return;
      }
      setPending(rebuild ? 'saveRebuild' : 'save');
      try {
        await saveComposeYaml(session, {
          content: draft,
          detailPath: selectedPath,
          env: project.env,
          forcePull: rebuild,
          name: project.name,
          paths: project.paths,
        });
        // `compose/update` writes the file inside an async panel task and runs
        // `compose up` itself (with a fresh pull when rebuilding). Re-reading
        // now would race that write and show the pre-save file, so seed the
        // cache with what we just saved; the next mount/refresh re-reads disk.
        queryClient.setQueryData(composeKeys.yaml(serverId, selectedPath), draft);
        await listQuery.refetch();
        setErrorBar(null);
        showToast(
          rebuild ? t('containers.compose.toast.rebuilt') : t('containers.compose.toast.saved'),
          'success',
        );
      } catch (error) {
        // The panel's validation message is shown verbatim in the error bar;
        // a 2.5s toast would hide it (contract §3).
        setErrorBar(failureMessage(error));
      } finally {
        setPending(null);
      }
    },
    [
      draft,
      failureMessage,
      listQuery,
      project,
      queryClient,
      selectedPath,
      serverId,
      session,
      t,
      validation.errors.length,
    ],
  );

  const confirmSaveAndRebuild = () => {
    if (project == null) {
      return;
    }
    void confirm({
      cancelLabel: t('containers.compose.confirm.cancel'),
      confirmLabel: t('containers.compose.confirm.rebuild'),
      description: t('containers.compose.confirm.rebuildBody', { name: project.name }),
      onConfirm: async () => {
        await save(true);
      },
      title: t('containers.compose.confirm.rebuildTitle'),
      tone: 'warning',
    });
  };

  const confirmDiscard = (action: () => void) => {
    void confirm({
      cancelLabel: t('containers.compose.confirm.cancel'),
      confirmLabel: t('containers.compose.confirm.discard'),
      description: t('containers.compose.confirm.discardBody'),
      onConfirm: () => {
        action();
      },
      title: t('containers.compose.confirm.discardTitle'),
      tone: 'warning',
    });
  };

  // Intercepts the system back gesture / Android back button too, not just the
  // header button, so unsaved YAML is never dropped silently (contract §4.1).
  // A successful delete already removed the project; don't intercept that
  // navigation with the unsaved-YAML prompt while the delete is in flight.
  usePreventRemove(dirty && pending !== 'delete', ({ data }) => {
    confirmDiscard(() => {
      navigation.dispatch(data.action);
    });
  });

  const requestBack = () => {
    router.back();
  };

  /** Header refresh: the YAML tab must re-read the file, not just the list. */
  const refresh = () => {
    if (pending != null) {
      return;
    }
    void listQuery.refetch();
    if (tab !== 'yaml') {
      return;
    }
    // Reload and reset the draft from the result: when the file on disk is
    // unchanged the query data keeps its identity, so the sync effect alone
    // would never clear a discarded draft.
    const reloadYaml = async () => {
      const result = await yamlQuery.refetch();
      const next = result.data ?? yamlQuery.data ?? null;
      setDraft(next);
      setBaseline(next);
    };
    if (dirty) {
      confirmDiscard(() => {
        void reloadYaml();
      });
      return;
    }
    void reloadYaml();
  };

  const requestPath = (next: string) => {
    if (next === selectedPath || pending != null) {
      return;
    }
    const switchPath = () => {
      setSelectedPath(next);
      setDraft(null);
      setBaseline(null);
      setErrorBar(null);
    };
    if (dirty) {
      confirmDiscard(switchPath);
    } else {
      switchPath();
    }
  };

  const copyLogs = async () => {
    try {
      await Clipboard.setStringAsync(logs.lines.join('\n'));
      showToast(t('containers.logs.copied', { count: logs.lines.length }), 'success');
    } catch {
      showToast(t('containers.logs.copyFailed'), 'danger');
    }
  };

  const status = composeStatus(project?.running ?? 0, project?.total ?? 0);
  const back = requestBack;

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['6'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['2'],
        }}
        keyboardShouldPersistTaps="handled"
        testID="compose-detail-scroll"
      >
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['2'],
            minHeight: theme.spacing['8'] + theme.spacing['4'],
          }}
        >
          <IconButton
            accessibilityLabel={t('containers.detail.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={back}
            testID="compose-detail-back"
          />
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'], flex: 1 }}
          >
            {t('containers.compose.detail.title')}
          </Text>
          <IconButton
            accessibilityLabel={t('containers.refresh')}
            icon={
              <RefreshIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={refresh}
            testID="compose-detail-refresh"
          />
        </View>

        {listQuery.error != null && project == null ? (
          <Card>
            <ErrorState
              actionLabel={t('containers.retry')}
              message={
                listQuery.error instanceof PanelRequestError
                  ? listQuery.error.panelError.message
                  : t('containers.compose.error')
              }
              onAction={() => {
                void listQuery.refetch();
              }}
              title={t('containers.compose.error')}
            />
          </Card>
        ) : null}

        {project == null && listQuery.isPending ? (
          <View style={{ gap: theme.spacing.cardGap }} testID="compose-detail-loading">
            <Skeleton height={150} radius={theme.radius.lg} />
            <Skeleton height={150} radius={theme.radius.lg} />
          </View>
        ) : null}

        {project != null ? (
          <>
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
              <StatusChip label={t(COMPOSE_STATUS_KEY[status.labelKey])} tone={status.tone} />
            </View>

            <SegmentedControl
              onChange={(next) =>
                setTab(next === 'yaml' ? 'yaml' : next === 'logs' ? 'logs' : 'services')
              }
              options={[
                { label: t('containers.compose.tabs.services'), value: 'services' },
                { label: t('containers.compose.tabs.yaml'), value: 'yaml' },
                { label: t('containers.compose.tabs.logs'), value: 'logs' },
              ]}
              testID="compose-detail-tabs"
              value={tab}
            />

            {errorBar != null ? (
              <View
                accessibilityRole="alert"
                style={{
                  backgroundColor: theme.color['status.dangerBg'],
                  borderRadius: theme.radius.sm,
                  padding: theme.spacing['2'],
                }}
                testID="compose-error-bar"
              >
                <Text
                  style={{
                    ...textStyle(theme, 'caption'),
                    color: theme.color['status.dangerText'],
                  }}
                >
                  {errorBar}
                </Text>
              </View>
            ) : null}

            {tab === 'services' ? (
              <>
                <KeyValueCard
                  rows={[
                    {
                      label: t('containers.compose.detail.workdir'),
                      mono: true,
                      value: project.workdir || '—',
                    },
                    {
                      label: t('containers.compose.detail.files'),
                      mono: true,
                      value: project.paths.length === 0 ? '—' : project.paths.join('\n'),
                    },
                    ...(project.updatedAt.length > 0
                      ? [{ label: t('containers.detail.createdAt'), value: project.updatedAt }]
                      : []),
                  ]}
                  testID="compose-detail-info"
                />

                <Card>
                  <Text
                    style={{
                      ...textStyle(theme, 'cardTitle'),
                      color: theme.color['text.primary'],
                      marginBottom: theme.spacing['2'],
                    }}
                  >
                    {t('containers.compose.detail.services')}
                  </Text>
                  {project.containers.length === 0 ? (
                    <Text
                      style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                    >
                      {t('containers.compose.detail.emptyServices')}
                    </Text>
                  ) : (
                    project.containers.map((container, index) => {
                      const containerState = containerStatus(container.state);
                      return (
                        <Pressable
                          accessibilityRole="button"
                          key={`${container.name}-${index}`}
                          onPress={() =>
                            router.push({
                              pathname: '/(tabs)/containers/[kind]/[id]',
                              params: {
                                id: container.name,
                                kind: 'container',
                                serverId,
                              },
                            })
                          }
                          style={{
                            alignItems: 'center',
                            borderTopColor: theme.color['border.hairline'],
                            borderTopWidth: index === 0 ? 0 : theme.borderWidth.hairline,
                            flexDirection: 'row',
                            gap: theme.spacing['2'],
                            paddingVertical: theme.spacing['2'],
                          }}
                          testID={`compose-service-${container.name}`}
                        >
                          <Text
                            numberOfLines={1}
                            style={{
                              ...textStyle(theme, 'body'),
                              color: theme.color['text.primary'],
                              flex: 1,
                            }}
                          >
                            {container.name}
                          </Text>
                          <StatusChip
                            label={t(CONTAINER_STATUS_KEY[containerState.labelKey])}
                            tone={containerState.tone}
                          />
                        </Pressable>
                      );
                    })
                  )}
                </Card>

                <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
                  <View style={{ flex: 1 }}>
                    <Button
                      disabled={pending != null}
                      fullWidth
                      label={t('containers.compose.actions.start')}
                      loading={pending === 'start'}
                      onPress={() => confirmOperation('start')}
                      testID="compose-action-start"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      disabled={pending != null}
                      fullWidth
                      label={t('containers.compose.actions.stop')}
                      loading={pending === 'stop'}
                      onPress={() => confirmOperation('stop')}
                      testID="compose-action-stop"
                      variant="secondary"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      disabled={pending != null}
                      fullWidth
                      label={t('containers.compose.actions.restart')}
                      loading={pending === 'restart'}
                      onPress={() => confirmOperation('restart')}
                      testID="compose-action-restart"
                      variant="secondary"
                    />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
                  <View style={{ flex: 1 }}>
                    <Button
                      disabled={pending != null}
                      fullWidth
                      label={t('containers.compose.actions.rebuild')}
                      loading={pending === 'rebuild'}
                      onPress={() => confirmOperation('rebuild')}
                      testID="compose-action-rebuild"
                      variant="warning"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      disabled={pending != null}
                      fullWidth
                      label={t('containers.compose.actions.delete')}
                      onPress={() => confirmOperation('delete')}
                      testID="compose-action-delete"
                      variant="danger"
                    />
                  </View>
                </View>
              </>
            ) : null}

            {tab === 'yaml' ? (
              <>
                {project.paths.length > 1 ? (
                  <FilterChipRail
                    onChange={requestPath}
                    options={project.paths.map((path) => ({
                      label: fileName(path),
                      value: path,
                    }))}
                    testID="compose-yaml-files"
                    value={selectedPath}
                  />
                ) : null}

                {project.paths.length === 0 ? (
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                    testID="compose-yaml-empty"
                  >
                    {t('containers.compose.yaml.empty')}
                  </Text>
                ) : null}

                {/* `isPending` stays true forever while the query is disabled
                    (`enabled: false`); only show the skeleton while fetching. */}
                {yamlQuery.isLoading ? <Skeleton height={300} radius={theme.radius.md} /> : null}

                {yamlQuery.error != null ? (
                  <Card>
                    <ErrorState
                      actionLabel={t('containers.retry')}
                      message={
                        yamlQuery.error instanceof PanelRequestError
                          ? yamlQuery.error.panelError.message
                          : t('containers.compose.yaml.error')
                      }
                      onAction={() => {
                        void yamlQuery.refetch();
                      }}
                      title={t('containers.compose.yaml.error')}
                    />
                  </Card>
                ) : null}

                {draft != null && yamlQuery.error == null ? (
                  <>
                    <MonospaceCodeEditor
                      editable={pending == null}
                      errorLine={validation.errors[0]?.line}
                      minHeight={360}
                      onChangeText={setDraft}
                      testID="compose-yaml-editor"
                      value={draft}
                    />

                    {validation.warnings.length > 0 ? (
                      <View
                        accessibilityRole="alert"
                        style={{
                          backgroundColor: theme.color['status.warningBg'],
                          borderRadius: theme.radius.sm,
                          padding: theme.spacing['2'],
                        }}
                        testID="compose-yaml-warning"
                      >
                        <Text
                          style={{
                            ...textStyle(theme, 'caption'),
                            color: theme.color['status.warningText'],
                          }}
                        >
                          {t('containers.compose.yaml.issues.tab', {
                            line: validation.warnings[0]?.line ?? 1,
                          })}
                        </Text>
                      </View>
                    ) : null}

                    {validation.errors.length > 0 ? (
                      <View
                        accessibilityRole="alert"
                        style={{
                          backgroundColor: theme.color['status.dangerBg'],
                          borderRadius: theme.radius.sm,
                          padding: theme.spacing['2'],
                        }}
                        testID="compose-yaml-issue"
                      >
                        <Text
                          style={{
                            ...textStyle(theme, 'caption'),
                            color: theme.color['status.dangerText'],
                          }}
                        >
                          {t(
                            validation.errors[0]?.kind === 'empty'
                              ? 'containers.compose.yaml.issues.empty'
                              : validation.errors[0]?.kind === 'services'
                                ? 'containers.compose.yaml.issues.services'
                                : 'containers.compose.yaml.issues.syntax',
                            { line: validation.errors[0]?.line ?? 1 },
                          )}
                        </Text>
                      </View>
                    ) : null}

                    {dirty ? (
                      <Text
                        style={{
                          ...textStyle(theme, 'caption'),
                          color: theme.color['status.warningText'],
                        }}
                      >
                        {t('containers.compose.yaml.unsaved')}
                      </Text>
                    ) : null}

                    <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
                      <View style={{ flex: 1 }}>
                        <Button
                          disabled={blocked || !dirty || pending != null}
                          fullWidth
                          label={t('containers.compose.actions.save')}
                          loading={pending === 'save'}
                          onPress={() => {
                            void save(false);
                          }}
                          testID="compose-yaml-save"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Button
                          disabled={blocked || !dirty || pending != null}
                          fullWidth
                          label={t('containers.compose.actions.saveRebuild')}
                          loading={pending === 'saveRebuild'}
                          onPress={confirmSaveAndRebuild}
                          testID="compose-yaml-save-rebuild"
                          variant="warning"
                        />
                      </View>
                    </View>
                  </>
                ) : null}
              </>
            ) : null}

            {tab === 'logs' ? (
              <>
                {logs.error ? (
                  <Card>
                    <ErrorState
                      actionLabel={t('containers.retry')}
                      message={t('containers.logs.failedBody')}
                      onAction={logs.reload}
                      title={t('containers.logs.failed')}
                    />
                  </Card>
                ) : null}
                <LogStreamBox
                  follow={follow}
                  height={480}
                  labels={{
                    copy: t('containers.logs.copy'),
                    follow: t('containers.logs.follow'),
                    searchPlaceholder: t('containers.logs.searchPlaceholder'),
                  }}
                  lineCount={tail}
                  lineCountOptions={LINE_COUNTS}
                  lines={logs.lines}
                  onCopy={() => {
                    void copyLogs();
                  }}
                  onLineCountChange={setTail}
                  onSearchChange={setSearch}
                  onToggleFollow={setFollow}
                  search={search}
                  testID="compose-logs"
                />
                {logs.lines.length === 0 && !logs.error ? (
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                  >
                    {t('containers.logs.empty')}
                  </Text>
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
