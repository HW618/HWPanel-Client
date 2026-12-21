import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation/stackScreenOptions';

/** Fixed settings tab with the navigation, overview and quick-entry subpages. */
export default function SettingsLayout() {
  return <Stack screenOptions={useStackScreenOptions()} />;
}
