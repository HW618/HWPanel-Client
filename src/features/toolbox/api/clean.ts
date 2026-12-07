import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import { buildCleanRequest, normalizeScan } from '../scan';

import { parseCleanData } from './parse';
import type { CleanItem, ToolboxScan } from './types';

async function requestOrThrow<T>(
  session: PanelSession,
  request: Parameters<PanelSession['request']>[0],
): Promise<T> {
  const outcome = await session.request<T>(request);
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return outcome.data;
}

/** Read-only scan; the response is normalised into safe/locked categories. */
export async function scanToolbox(session: PanelSession): Promise<ToolboxScan> {
  return normalizeScan(
    parseCleanData(
      await requestOrThrow(session, { method: 'POST', path: '/toolbox/scan' }),
    ),
  );
}

/**
 * Deletes only whitelisted, already revalidated items. The panel returns null,
 * so callers must rescan to measure what was freed.
 */
export async function cleanToolbox(
  session: PanelSession,
  items: readonly CleanItem[],
): Promise<void> {
  const body = buildCleanRequest(items);
  if (body.length === 0) {
    return;
  }
  await requestOrThrow(session, { body, method: 'POST', path: '/toolbox/clean' });
}
