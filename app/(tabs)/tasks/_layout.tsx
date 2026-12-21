import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation/stackScreenOptions';

/**
 * Own stack for the Tasks tab. Allowed child routes per
 * contracts/local/routes.md: `[taskId]`, `new`, `[taskId]/schedule`,
 * `[taskId]/edit`, `[taskId]/records/[recordId]`.
 */
export default function TasksLayout() {
  return <Stack screenOptions={useStackScreenOptions()} />;
}
