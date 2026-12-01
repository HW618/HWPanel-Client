import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';

import { getActiveServerId, setActiveServerId, useActiveServerId } from '../useActiveServerId';

jest.mock('../../api/serverRegistry', () => ({
  SERVERS_QUERY_KEY: ['servers', 'list'],
  listServers: async () => [],
}));

it('keeps all tab roots on the selected panel even when their stacks retain older params', () => {
  const client = new QueryClient();
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const first = renderHook(() => useActiveServerId('a'), { wrapper });
  expect(first.result.current).toBe('a');
  act(() => setActiveServerId('b'));
  expect(first.result.current).toBe('b');
  const restored = renderHook(() => useActiveServerId('a'), { wrapper });
  expect(restored.result.current).toBe('b');
  expect(getActiveServerId()).toBe('b');
  first.unmount();
  restored.unmount();
  client.clear();
});
