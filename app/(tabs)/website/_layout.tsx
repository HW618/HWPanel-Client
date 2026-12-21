import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation/stackScreenOptions';

/** Website feature page: list, detail, create and proxy-rule editor. */
export default function WebsiteLayout() {
  return <Stack screenOptions={useStackScreenOptions()} />;
}
