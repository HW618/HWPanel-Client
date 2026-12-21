import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation/stackScreenOptions';

/** Log centre feature page; site logs live under the website stack. */
export default function LogsLayout() {
  return <Stack screenOptions={useStackScreenOptions()} />;
}
