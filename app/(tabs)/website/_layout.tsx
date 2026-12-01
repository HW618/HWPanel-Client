import { Stack } from 'expo-router';

/** Standalone read-only website feature page. */
export default function WebsiteLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
