import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import type { CertificateCreateInput } from '../api/types';
import {
  createCertificate,
  fetchAcmeAccounts,
  websiteKeys,
} from '../api/websites';

/** ACME accounts, loaded only while the apply sheet is open. */
export function useAcmeAccounts(serverId: string, enabled = true) {
  const { session } = useServerSession(serverId);
  const query = useQuery({
    enabled: enabled && session != null,
    queryFn: () => fetchAcmeAccounts(session!),
    queryKey: websiteKeys.acmeAccounts(serverId),
    retry: false,
    staleTime: 0,
  });
  return {
    accounts: query.data ?? [],
    error: query.error,
    loading: query.isLoading,
    query,
  };
}

/**
 * R8 certificate apply controller. `submit` returns the created certificate id
 * on acceptance; a non-null id only means "issuance started", never "signed".
 */
export function useCertificateApply(serverId: string) {
  const { session } = useServerSession(serverId);
  const queryClient = useQueryClient();
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);

  const submit = useCallback(
    async (input: CertificateCreateInput): Promise<number | null> => {
      if (session == null || busy.current) {
        return null;
      }
      busy.current = true;
      setSubmitting(true);
      try {
        const id = await createCertificate(session, input);
        await queryClient.invalidateQueries({ queryKey: websiteKeys.certificates(serverId) });
        return id;
      } catch (error) {
        if (error instanceof PanelRequestError) {
          throw error;
        }
        throw new PanelRequestError({
          kind: 'unknown',
          message: error instanceof Error ? error.message : 'certificate create failed',
          retryable: true,
        });
      } finally {
        busy.current = false;
        setSubmitting(false);
      }
    },
    [queryClient, serverId, session],
  );

  return { submit, submitting };
}
