import { useQuery } from '@tanstack/react-query';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { fetchRecentSshLogins, fetchSshStatus, sshKeys } from '../api/ssh';

export function useSshStatus(serverId: string, enabled: boolean) {
  const { session } = useServerSession(serverId);
  const ready = enabled && session != null;

  const status = useQuery({
    enabled: ready,
    queryFn: () => {
      if (session == null) {
        throw new Error('session is not ready');
      }
      return fetchSshStatus(session);
    },
    queryKey: sshKeys.status(serverId),
    retry: false,
    staleTime: 15_000,
  });

  const logins = useQuery({
    enabled: ready,
    queryFn: () => {
      if (session == null) {
        throw new Error('session is not ready');
      }
      return fetchRecentSshLogins(session);
    },
    queryKey: sshKeys.logins(serverId),
    retry: false,
    staleTime: 15_000,
  });

  return { logins, status };
}
