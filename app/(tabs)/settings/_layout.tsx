import { Stack } from 'expo-router';

/** Fixed settings tab with the navigation, overview and quick-entry subpages. */
export default function SettingsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
