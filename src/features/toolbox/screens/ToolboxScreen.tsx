import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Card, FeatureRow, IconButton, textStyle } from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { ServerIcon } from '@/core/ui/icons/ServerIcon';
import { ShieldIcon } from '@/core/ui/icons/ShieldIcon';
import { TrashIcon } from '@/core/ui/icons/TrashIcon';
import { SERVERS_QUERY_KEY, listServers } from '@/features/servers/api/serverRegistry';
import { ServerSwitchPill } from '@/features/servers/components/ServerSwitchPill';
import { SwitchServerSheet } from '@/features/servers/components/SwitchServerSheet';
import { setActiveServerId, useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** M4 hub: cleanup, SSH and Fail2ban share one entry in the feature directory. */
export function ToolboxScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const { server } = useServerSession(serverId);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });
  const [sheetOpen, setSheetOpen] = useState(false);

  const iconProps = {
    color: theme.color['text.secondary'],
    size: theme.iconSize.md,
    strokeWidth: theme.borderWidth.iconStroke,
  };

  const go = (pathname: '/toolbox/disk-clean' | '/toolbox/ssh' | '/toolbox/fail2ban') => {
    router.push({ pathname, params: { serverId } });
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
        testID="toolbox-scroll"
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
            accessibilityLabel={t('toolbox.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.lg}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
            testID="toolbox-back"
          />
          <ServerSwitchPill
            name={server?.name ?? ''}
            onPress={() => setSheetOpen(true)}
            online={serversQuery.error == null}
            testID="toolbox-server-pill"
          />
        </View>

        <View style={{ gap: theme.spacing['1'] }}>
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('toolbox.title')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('toolbox.subtitle')}
          </Text>
        </View>

        <Card testID="toolbox-directory">
          <View>
            <FeatureRow
              description={t('toolbox.hub.diskCleanDesc')}
              icon={<TrashIcon {...iconProps} />}
              onPress={() => go('/toolbox/disk-clean')}
              testID="toolbox-entry-disk-clean"
              title={t('toolbox.hub.diskClean')}
            />
            <View
              style={{
                backgroundColor: theme.color['border.hairline'],
                height: theme.borderWidth.hairline,
              }}
            />
            <FeatureRow
              description={t('toolbox.hub.sshDesc')}
              icon={<ServerIcon {...iconProps} />}
              onPress={() => go('/toolbox/ssh')}
              testID="toolbox-entry-ssh"
              title={t('toolbox.hub.ssh')}
            />
            <View
              style={{
                backgroundColor: theme.color['border.hairline'],
                height: theme.borderWidth.hairline,
              }}
            />
            <FeatureRow
              description={t('toolbox.hub.fail2banDesc')}
              icon={<ShieldIcon {...iconProps} />}
              onPress={() => go('/toolbox/fail2ban')}
              testID="toolbox-entry-fail2ban"
              title={t('toolbox.hub.fail2ban')}
            />
          </View>
        </Card>
      </ScrollView>

      <SwitchServerSheet
        currentId={serverId}
        onAdd={() => {
          setSheetOpen(false);
          router.push('/servers/connect');
        }}
        onClose={() => setSheetOpen(false)}
        onSelect={(nextId) => {
          setActiveServerId(nextId);
          setSheetOpen(false);
          router.replace({ pathname: '/toolbox', params: { serverId: nextId } });
        }}
        onViewAll={() => {
          setSheetOpen(false);
          router.push('/servers');
        }}
        servers={serversQuery.data ?? []}
        visible={sheetOpen}
      />
    </View>
  );
}
