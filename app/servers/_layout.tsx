import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation/stackScreenOptions';

export default function ServersLayout() {
  return <Stack screenOptions={useStackScreenOptions()} />;
}
