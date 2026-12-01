import { useCallback, useRef, useState } from 'react';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import type { ProxyRule, WebsiteCreateInput, WebsiteStatusOperation } from '../api/types';
import {
  addWebsiteDomain,
  bindWebsiteCertificate,
  createWebsite,
  deleteWebsiteDomain,
  disableWebsiteHttps,
  fetchHttpsConfig,
  fetchProxyRules,
  fetchWebsiteDetail,
  fetchWebsiteDomainEntries,
  findWebsiteIdByDomain,
  operateWebsite,
  updateProxyRule,
} from '../api/websites';

export type CreateWebsiteResult =
  | { ok: true; id: number | null }
  | { ok: false; error: unknown };

export interface WriteResult {
  ok: boolean;
  error?: unknown;
  /** Written, but the read-back does not yet show the requested value. */
  stale?: boolean;
}

export type UpdateProxyRuleResult = WriteResult;

/**
 * R2/R3 write operations: one in-flight request, Loading state and a mandatory
 * read-back. A panel `200` alone never counts as success.
 */
export function useWebsiteWrites(serverId: string, siteId?: number) {
  const { session } = useServerSession(serverId);
  const [pending, setPending] = useState(false);
  const running = useRef(false);

  const run = useCallback(
    async (task: () => Promise<WriteResult>): Promise<WriteResult> => {
      if (session == null || running.current) {
        return { error: null, ok: false };
      }
      running.current = true;
      setPending(true);
      try {
        return await task();
      } catch (error) {
        return { error, ok: false };
      } finally {
        running.current = false;
        setPending(false);
      }
    },
    [session],
  );

  const create = useCallback(
    async (input: WebsiteCreateInput): Promise<CreateWebsiteResult> => {
      if (session == null || running.current) {
        return { error: null, ok: false };
      }
      running.current = true;
      setPending(true);
      try {
        await createWebsite(session, input);
        const id = await findWebsiteIdByDomain(session, input.primaryDomain);
        return { id, ok: true };
      } catch (error) {
        return { error, ok: false };
      } finally {
        running.current = false;
        setPending(false);
      }
    },
    [session],
  );

  const saveRule = useCallback(
    async (rule: ProxyRule, match: string, upstream: string): Promise<UpdateProxyRuleResult> =>
      run(async () => {
        await updateProxyRule(session!, { match, rule, upstream, websiteId: siteId! });
        const rules = await fetchProxyRules(session!, siteId!);
        const saved = rules.find((item) => item.name === rule.name);
        const stale = saved == null || saved.match !== match || saved.proxyPass !== upstream;
        return { ok: true, stale };
      }),
    [run, session, siteId],
  );

  const operate = useCallback(
    async (id: number, operation: WebsiteStatusOperation): Promise<WriteResult> =>
      run(async () => {
        await operateWebsite(session!, id, operation);
        const detail = await fetchWebsiteDetail(session!, id);
        const expected = operation === 'start' ? 'running' : 'stopped';
        return { ok: true, stale: detail.status.toLowerCase() !== expected };
      }),
    [run, session],
  );

  const addDomain = useCallback(
    async (websiteId: number, domain: string): Promise<WriteResult> =>
      run(async () => {
        await addWebsiteDomain(session!, websiteId, domain);
        const entries = await fetchWebsiteDomainEntries(session!, websiteId);
        const wanted = domain.trim().toLowerCase();
        return {
          ok: true,
          stale: !entries.some((entry) => entry.domain.toLowerCase() === wanted),
        };
      }),
    [run, session],
  );

  const removeDomain = useCallback(
    async (websiteId: number, domainId: number): Promise<WriteResult> =>
      run(async () => {
        await deleteWebsiteDomain(session!, domainId);
        const entries = await fetchWebsiteDomainEntries(session!, websiteId);
        return { ok: true, stale: entries.some((entry) => entry.id === domainId) };
      }),
    [run, session],
  );

  const bindCertificate = useCallback(
    async (websiteId: number, certificateId: number): Promise<WriteResult> =>
      run(async () => {
        await bindWebsiteCertificate(session!, websiteId, certificateId);
        const https = await fetchHttpsConfig(session!, websiteId);
        return {
          ok: true,
          stale: !https.enable || https.certificateId !== certificateId,
        };
      }),
    [run, session],
  );

  const disableHttps = useCallback(
    async (websiteId: number): Promise<WriteResult> =>
      run(async () => {
        await disableWebsiteHttps(session!, websiteId);
        const https = await fetchHttpsConfig(session!, websiteId);
        return { ok: true, stale: https.enable };
      }),
    [run, session],
  );

  return {
    addDomain,
    bindCertificate,
    create,
    disableHttps,
    operate,
    pending,
    removeDomain,
    saveRule,
  };
}
