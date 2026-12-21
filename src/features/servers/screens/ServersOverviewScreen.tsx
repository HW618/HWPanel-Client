import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { clearLogCache } from '@/core/logs/cache';
import type { ServerRecord } from '@/core/servers/types';
import { layoutConfig, useAppTheme, useThemeStore } from '@/core/theme';
import {
  BottomSheet,
  Button,
  EmptyState,
  ErrorState,
  IconButton,
  SearchPill,
  Skeleton,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';

import {
  SERVERS_QUERY_KEY,
  clearDefaultServer,
  listServers,
  removeServer,
  setDefaultServer,
} from '../api/serverRegistry';
import { probeServer } from '../api/presence';
import { ServerCard } from '../components/ServerCard';
import { filterServers } from '../filterServers';
import { getActiveServerId, setActiveServerId } from '../hooks/useActiveServerId';
import { useServerPresence } from '../hooks/useServerPresence';

interface ToastState {
  message: string;
  tone: Tone;
}

export function ServersOverviewScreen() {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const confirm = useDangerConfirm();
  const setMode = useThemeStore((state) => state.setMode);

  const [search, setSearch] = useState('');
  const [menuServer, setMenuServer] = useState<ServerRecord | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [focused, setFocused] = useState(false);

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

  const serversQuery = useQuery({
    queryKey: SERVERS_QUERY_KEY,
    queryFn: listServers,
  });
  const servers = useMemo(() => serversQuery.data ?? [], [serversQuery.data]);
  const { presence } = useServerPresence(servers, focused);
  const filtered = useMemo(() => filterServers(servers, search), [search, servers]);

  const onlineCount = servers.filter((server) => presence(server.id).status === 'online').length;
  const offlineCount = servers.length - onlineCount;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: SERVERS_QUERY_KEY });
  const showToast = (message: string, tone: Tone) => setToast({ message, tone });

  const openConnect = () => router.push('/servers/connect');
  const openServer = (server: ServerRecord) => {
    setActiveServerId(server.id);
    router.navigate({ pathname: '/(tabs)/overview', params: { serverId: server.id } });
  };

  const handleSetDefault = async (server: ServerRecord) => {
    setMenuServer(null);
    try {
      if (server.isDefault) {
        await clearDefaultServer(server.id);
      } else {
        await setDefaultServer(server.id);
      }
      await invalidate();
      showToast(
        server.isDefault ? t('servers.toast.defaultCleared') : t('servers.toast.defaultSet'),
        'success',
      );
    } catch {
      showToast(t('servers.toast.actionFailed'), 'danger');
    }
  };

  const handleTest = async (server: ServerRecord) => {
    setMenuServer(null);
    const online = await probeServer(server.endpoint, {
      allowSelfSigned: server.allowSelfSigned,
      entrance: server.entrance,
    });
    showToast(
      online ? t('servers.toast.online') : t('servers.toast.offline'),
      online ? 'success' : 'danger',
    );
  };

  const handleEdit = (server: ServerRecord) => {
    setMenuServer(null);
    router.push({ pathname: '/servers/connect', params: { serverId: server.id } });
  };

  const handleDelete = (server: ServerRecord) => {
    setMenuServer(null);
    void confirm({
      cancelLabel: t('servers.delete.cancel'),
      confirmLabel: t('servers.delete.confirm'),
      description: t('servers.delete.description', {
        endpoint: server.endpoint,
        name: server.name,
      }),
      onConfirm: async () => {
        const wasActive = getActiveServerId() === server.id;
        const fallback =
          servers.find((item) => item.id !== server.id && item.isDefault) ??
          servers.find((item) => item.id !== server.id);
        try {
          await removeServer(server.id);
          await clearLogCache(server.id);
          queryClient.removeQueries({ queryKey: [server.id] });
          if (wasActive && fallback != null) {
            setActiveServerId(fallback.id);
          }
          await invalidate();
        } catch (error) {
          showToast(t('servers.toast.deleteFailed'), 'danger');
          throw error;
        }
      },
      title: t('servers.delete.title'),
      tone: 'danger',
    }).then((result) => {
      if (result) {
        showToast(t('servers.toast.deleted'), 'success');
      }
    });
  };

  const summaryItems = [
    { color: theme.color['text.primary'], label: t('servers.summary.all'), value: servers.length },
    {
      color: theme.color['status.successText'],
      label: t('servers.summary.online'),
      value: onlineCount,
    },
    { color: theme.color['text.muted'], label: t('servers.summary.offline'), value: offlineCount },
  ];

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing['2'],
          justifyContent: 'space-between',
          minHeight: layoutConfig.topBarHeight,
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top,
        }}
      >
        <View>
          <Text
            style={{
              ...textStyle(theme, 'sectionTitle'),
              color: theme.color['text.primary'],
            }}
          >
            {t('app.name')}
          </Text>
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['text.muted'],
            }}
          >
            {t('servers.title')}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: theme.spacing['1'] }}>
          <IconButton
            accessibilityLabel={t('servers.topBar.theme')}
            icon={
              <Text
                style={{
                  ...textStyle(theme, 'sectionTitle'),
                  color: theme.color['text.primary'],
                }}
              >
                ◐
              </Text>
            }
            onPress={() => setMode(theme.mode === 'dark' ? 'light' : 'dark')}
          />
          <IconButton
            accessibilityLabel={t('servers.topBar.add')}
            icon={
              <Text
                style={{
                  ...textStyle(theme, 'sectionTitle'),
                  color: theme.color['brand.primary'],
                }}
              >
                +
              </Text>
            }
            onPress={openConnect}
            testID="add-server"
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing['3'],
          paddingBottom: insets.bottom + theme.spacing['8'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: theme.spacing['2'],
        }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            onRefresh={() => {
              void serversQuery.refetch();
            }}
            refreshing={serversQuery.isRefetching}
            tintColor={theme.color['text.muted']}
          />
        }
      >
        {servers.length > 0 ? (
          <>
            <SearchPill
              onChangeText={setSearch}
              placeholder={t('servers.searchPlaceholder')}
              value={search}
            />
            <View
              style={{
                backgroundColor: theme.color['bg.surfaceSoft'],
                borderRadius: theme.radius.md,
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingHorizontal: theme.spacing['3'],
                paddingVertical: theme.spacing['2'],
              }}
            >
              {summaryItems.map((item) => (
                <View key={item.label} style={{ alignItems: 'center', gap: theme.spacing['1'] }}>
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['text.muted'],
                    }}
                  >
                    {item.label}
                  </Text>
                  <Text
                    style={{
                      ...textStyle(theme, 'bodyMedium'),
                      color: item.color,
                    }}
                  >
                    {item.value}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : null}

        {serversQuery.isPending ? (
          <View style={{ gap: theme.spacing['3'] }}>
            {[0, 1, 2].map((index) => (
              <Skeleton height={theme.spacing['8'] * 3} key={index} radius={theme.radius.lg} />
            ))}
          </View>
        ) : serversQuery.isError ? (
          <ErrorState
            actionLabel={t('servers.error.action')}
            message={t('servers.error.message')}
            onAction={() => {
              void serversQuery.refetch();
            }}
            title={t('servers.error.title')}
          />
        ) : servers.length === 0 ? (
          <EmptyState
            actionLabel={t('servers.empty.action')}
            description={t('servers.empty.description')}
            onAction={openConnect}
            title={t('servers.empty.title')}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            actionLabel={t('servers.noResults.action')}
            description={t('servers.noResults.description')}
            onAction={() => setSearch('')}
            title={t('servers.noResults.title')}
          />
        ) : (
          filtered.map((server) => (
            <ServerCard
              key={server.id}
              onMenu={() => setMenuServer(server)}
              onPress={() => openServer(server)}
              server={server}
              status={presence(server.id).status}
            />
          ))
        )}
      </ScrollView>

      <BottomSheet
        onClose={() => setMenuServer(null)}
        testID="server-menu"
        title={menuServer ? t('servers.menu.title', { name: menuServer.name }) : ''}
        visible={menuServer !== null}
      >
        {menuServer ? (
          <View style={{ gap: theme.spacing['2'] }}>
            <Button
              fullWidth
              label={
                menuServer.isDefault ? t('servers.menu.clearDefault') : t('servers.menu.setDefault')
              }
              onPress={() => {
                void handleSetDefault(menuServer);
              }}
              variant="secondary"
            />
            <Button
              fullWidth
              label={t('servers.menu.test')}
              onPress={() => {
                void handleTest(menuServer);
              }}
              variant="secondary"
            />
            <Button
              fullWidth
              label={t('servers.menu.edit')}
              onPress={() => handleEdit(menuServer)}
              variant="secondary"
            />
            <Button
              fullWidth
              label={t('servers.menu.delete')}
              onPress={() => handleDelete(menuServer)}
              variant="danger"
            />
          </View>
        ) : null}
      </BottomSheet>

      <Toast
        message={toast?.message ?? ''}
        testID="servers-toast"
        tone={toast?.tone}
        visible={toast !== null}
      />
    </View>
  );
}
