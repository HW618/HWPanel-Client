import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation/stackScreenOptions';

export default function AiLayout() {
  return <Stack screenOptions={useStackScreenOptions()} />;
}
