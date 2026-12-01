import { useCallback, useRef, useState } from 'react';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import type { ProxyRule, WebsiteCreateInput } from '../api/types';
import {
  createWebsite,
  fetchProxyRules,
  findWebsiteIdByDomain,
  updateProxyRule,
} from '../api/websites';

export type CreateWebsiteResult =
  | { ok: true; id: number | null }
  | { ok: false; error: unknown };

export interface UpdateProxyRuleResult {
  ok: boolean;
  error?: unknown;
  /** Saved, but the read-back rule no longer matches the submitted values. */
  stale?: boolean;
}

/**
 * Write operations for R2. They use the same guarded pattern as the container
 * screens: one in-flight write, Loading state, and a mandatory read-back.
 */
export function useWebsiteWrites(serverId: string, siteId?: number) {
  const { session } = useServerSession(serverId);
  const [pending, setPending] = useState(false);
  const running = useRef(false);

  const create = useCallback(
    async (input: WebsiteCreateInput): Promise<CreateWebsiteResult> => {
      if (session == null || running.current) {
        return { ok: false, error: null };
      }
      running.current = true;
      setPending(true);
      try {
        await createWebsite(session, input);
        const id = await findWebsiteIdByDomain(session, input.primaryDomain);
        return { ok: true, id };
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
    async (rule: ProxyRule, match: string, upstream: string): Promise<UpdateProxyRuleResult> => {
      if (session == null || siteId == null || running.current) {
        return { error: null, ok: false };
      }
      running.current = true;
      setPending(true);
      try {
        await updateProxyRule(session, { match, rule, upstream, websiteId: siteId });
        const rules = await fetchProxyRules(session, siteId);
        const saved = rules.find((item) => item.name === rule.name);
        const stale = saved == null || saved.match !== match || saved.proxyPass !== upstream;
        return { ok: true, stale };
      } catch (error) {
        return { error, ok: false };
      } finally {
        running.current = false;
        setPending(false);
      }
    },
    [session, siteId],
  );

  return { create, pending, saveRule };
}
