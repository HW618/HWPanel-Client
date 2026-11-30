import type { PanelError } from '@/contracts/errors';

/** Wraps a panel/transport failure so React Query surfaces it as an Error. */
export class PanelRequestError extends Error {
  constructor(readonly panelError: PanelError) {
    super(panelError.message);
    this.name = 'PanelRequestError';
  }
}
