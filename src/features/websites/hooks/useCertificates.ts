import { useQuery } from '@tanstack/react-query';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { fetchCertificate, fetchCertificates, websiteKeys } from '../api/websites';

/** Certificate center list (sanitised: no key material). */
export function useCertificates(serverId: string, enabled = true) {
  const { session } = useServerSession(serverId);
  const query = useQuery({
    enabled: enabled && session != null,
    queryFn: () => fetchCertificates(session!),
    queryKey: websiteKeys.certificates(serverId),
    retry: false,
    staleTime: 0,
  });
  return { certificates: query.data ?? [], query };
}

/** One certificate; also the poll target for a renewal or a fresh issuance. */
export function useCertificate(
  serverId: string,
  id: number,
  enabled = true,
  options: { refetchInterval?: number | false } = {},
) {
  const { session } = useServerSession(serverId);
  const query = useQuery({
    enabled: enabled && session != null && id > 0,
    queryFn: () => fetchCertificate(session!, id),
    queryKey: websiteKeys.certificate(serverId, id),
    refetchInterval: options.refetchInterval ?? false,
    retry: false,
    staleTime: 0,
  });
  return { certificate: query.data ?? null, query };
}
