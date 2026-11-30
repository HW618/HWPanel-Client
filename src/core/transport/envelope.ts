import type { PanelEnvelope } from '@/contracts/envelope';
import type { PanelError } from '@/contracts/errors';
import { createPanelError, errorFromEnvelope, nativeFailure } from '@/core/errors/catalogue';

/**
 * Transport outcome separates the two failure domains:
 * - a body was received (any HTTP status): `envelope` is present and `ok` is
 *   decided by `body.code`, never by the HTTP status;
 * - the network layer failed (connect/TLS/timeout): there is no envelope.
 */
export type TransportOutcome<T> =
  | {
      ok: true;
      status: number;
      envelope: PanelEnvelope<T>;
      data: T;
    }
  | {
      ok: false;
      status: number | null;
      envelope: PanelEnvelope<unknown> | null;
      error: PanelError;
    };

/** Parses the raw response text and then applies envelope semantics. */
export function parsePanelBody<T>(text: string, status: number): TransportOutcome<T> {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return {
      ok: false,
      status,
      envelope: null,
      error: createPanelError({ kind: 'unknown', retryable: false, status }),
    };
  }
  return parsePanelEnvelope<T>(body, status);
}

/**
 * Parses an already-decoded JSON body. The HTTP status is carried only for
 * diagnostics — the panel answers 200 even for 401, and may answer non-200 for
 * a valid success envelope through proxies, so the body is authoritative.
 */
export function parsePanelEnvelope<T>(body: unknown, status: number): TransportOutcome<T> {
  if (!isPanelEnvelope(body)) {
    return {
      ok: false,
      status,
      envelope: null,
      error: createPanelError({ kind: 'unknown', status }),
    };
  }

  if (body.code === 200) {
    return {
      ok: true,
      status,
      envelope: body as PanelEnvelope<T>,
      data: body.data as T,
    };
  }

  return {
    ok: false,
    status,
    envelope: body,
    error: errorFromEnvelope(body, status),
  };
}

/** Network-layer failure: no HTTP body exists. */
export function networkFailure(code: string, message?: string): TransportOutcome<never> {
  return {
    ok: false,
    status: null,
    envelope: null,
    error: nativeFailure(code, message),
  };
}

export function isPanelEnvelope(value: unknown): value is PanelEnvelope<unknown> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.code === 'number' &&
    typeof candidate.message === 'string' &&
    'data' in candidate
  );
}
