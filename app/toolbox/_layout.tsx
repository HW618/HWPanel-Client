import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation/stackScreenOptions';

export default function ToolboxLayout() {
  return <Stack screenOptions={useStackScreenOptions()} />;
}
