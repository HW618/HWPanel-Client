import { PanelRequestError } from './PanelRequestError';

/**
 * Prefer the classified panel copy (403 / unsupported / network) over a
 * generic "failed" toast, so write errors are never flattened.
 */
export function panelErrorMessage(error: unknown, fallback: string): string {
  return error instanceof PanelRequestError ? error.panelError.message : fallback;
}
