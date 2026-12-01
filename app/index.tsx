import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { resolveEntry, type Entry } from '@/core/servers';
import { useAppTheme } from '@/core/theme';
import { listServers } from '@/features/servers/api/serverRegistry';
import { setActiveServerId } from '@/features/servers/hooks/useActiveServerId';

/** Boot entry: resolves AC-01.1 / AC-01.2 / AC-01.3 once per cold start. */
export default function Index() {
  const theme = useAppTheme();
  const [entry, setEntry] = useState<Entry | null>(null);

  useEffect(() => {
    let active = true;
    listServers()
      .then((records) => {
        if (active) {
          const resolved = resolveEntry(records);
          if (resolved.kind === 'dashboard') {
            setActiveServerId(resolved.serverId);
          }
          setEntry(resolved);
        }
      })
      .catch(() => {
        if (active) {
          // A storage failure must not strand the user on the splash screen.
          setEntry({ kind: 'servers-list' });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (!entry) {
    return (
      <View
        style={{
          alignItems: 'center',
          backgroundColor: theme.color['bg.canvas'],
          flex: 1,
          justifyContent: 'center',
        }}
      >
        <ActivityIndicator color={theme.color['brand.primary']} />
      </View>
    );
  }

  if (entry.kind === 'dashboard') {
    return (
      <Redirect href={{ pathname: '/(tabs)/overview', params: { serverId: entry.serverId } }} />
    );
  }

  return <Redirect href="/servers" />;
}
