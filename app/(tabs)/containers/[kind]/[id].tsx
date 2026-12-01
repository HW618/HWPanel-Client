import { useLocalSearchParams } from 'expo-router';

import { ComposeDetailScreen } from '@/features/containers/screens/ComposeDetailScreen';
import { ContainerDetailScreen } from '@/features/containers/screens/ContainerDetailScreen';

export default function ContainerDetailRoute() {
  const params = useLocalSearchParams<{ kind?: string | string[] }>();
  const kind = Array.isArray(params.kind) ? params.kind[0] : params.kind;

  if (kind === 'compose') {
    return <ComposeDetailScreen />;
  }
  return <ContainerDetailScreen />;
}
