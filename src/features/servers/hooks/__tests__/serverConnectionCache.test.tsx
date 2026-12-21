import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';

import type { ServerRecord } from '@/core/servers/types';
import { replaceServerConnection } from '../../api/serverConnectionCache';
import { getServer } from '../../api/serverRegistry';
import { openServerSessionForRecord } from '../../api/session';
import { useServerSession } from '../useServerSession';

jest.mock('../../api/serverRegistry', () => ({ getServer: jest.fn() }));
jest.mock('../../api/session', () => ({ openServerSessionForRecord: jest.fn() }));

const record: ServerRecord = {
  id: 'panel',
  authMode: 'api-key',
  name: 'panel',
  createdAt: '',
  endpoint: 'https://old.example.com',
  allowSelfSigned: false,
  isDefault: true,
};

it('moves a mounted consumer and its next write to the saved connection', async () => {
  const updated = { ...record, endpoint: 'https://new.example.com' };
  const oldSession = { request: jest.fn().mockResolvedValue('old') };
  const newSession = { request: jest.fn().mockResolvedValue('new') };
  (getServer as jest.Mock).mockResolvedValue(record);
  (openServerSessionForRecord as jest.Mock).mockResolvedValueOnce(oldSession).mockResolvedValue(newSession);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const view = renderHook(
    () => {
      const { session } = useServerSession(record.id);
      const resource = useQuery({
        queryKey: [record.id, 'resource'],
        queryFn: () => session!.request({ method: 'GET', path: '/resource' }),
        enabled: session != null,
        staleTime: Infinity,
      });
      return { data: resource.data, session };
    },
    { wrapper },
  );
  try {
    await waitFor(() => expect(view.result.current.data).toBe('old'));
    await act(() => replaceServerConnection(client, updated));
    await waitFor(() => expect(view.result.current.data).toBe('new'));
    const write = { method: 'POST' as const, path: '/operation' };
    await view.result.current.session!.request(write);
    expect(newSession.request).toHaveBeenCalledWith(write);
    expect(oldSession.request).not.toHaveBeenCalledWith(write);
  } finally {
    view.unmount();
    client.clear();
  }
});

it('does not keep the previous session or its resources when reopening the vault fails', async () => {
  const client = new QueryClient();
  const failure = new Error('vault unavailable');
  (openServerSessionForRecord as jest.Mock).mockRejectedValueOnce(failure);
  client.setQueryData([record.id, 'session'], { endpoint: record.endpoint });
  client.setQueryData([record.id, 'resource'], 'old');
  try {
    await expect(replaceServerConnection(client, record)).rejects.toBe(failure);
    expect(client.getQueryData([record.id, 'session'])).toBeUndefined();
    expect(client.getQueryData([record.id, 'resource'])).toBeUndefined();
  } finally {
    client.clear();
  }
});
