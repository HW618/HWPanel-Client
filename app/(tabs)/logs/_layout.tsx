import { Stack } from 'expo-router';

/** Log centre feature page; site logs live under the website stack. */
export default function LogsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
