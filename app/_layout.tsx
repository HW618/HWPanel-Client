import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/core/i18n';
import { usePollingStore } from '@/core/preferences/preferences';
import { useLayoutPreferencesStore } from '@/core/preferences/layoutPreferences';
import { createAppQueryClient } from '@/core/query/client';
import { ThemeProvider, useAppTheme, useThemeStore } from '@/core/theme';
import { logNativePingOnce } from '@/core/transport/devPing';
import { DangerConfirmProvider } from '@/core/ui/DangerConfirmProvider';

export default function RootLayout() {
  const [queryClient] = useState(() => createAppQueryClient());

  useEffect(() => {
    void logNativePingOnce();
    void useThemeStore.getState().hydrate();
    void usePollingStore.getState().hydrate();
    void useLayoutPreferencesStore.getState().hydrate();
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <DangerConfirmProvider>
              <ThemedStack />
            </DangerConfirmProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function ThemedStack() {
  const theme = useAppTheme();

  return (
    <>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.color['bg.canvas'] },
        }}
      />
    </>
  );
}

const styles = {
  root: { flex: 1 },
} as const;
