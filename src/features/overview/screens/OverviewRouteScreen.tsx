import { useLocalSearchParams } from 'expo-router';

import { useLayoutPreferencesStore } from '@/core/preferences/layoutPreferences';

import { OverviewAllScreen } from './OverviewAllScreen';
import { OverviewScreen } from './OverviewScreen';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Chooses the saved default while allowing a panel drill-down override. */
export function OverviewRouteScreen() {
  const params = useLocalSearchParams<{ view?: string | string[] }>();
  const savedMode = useLayoutPreferencesStore((state) => state.overviewMode);
  const requestedView = paramOf(params.view);
  const mode = requestedView === 'all' ? 'all' : requestedView === 'single' ? 'single' : savedMode;

  return mode === 'all' ? <OverviewAllScreen /> : <OverviewScreen />;
}
