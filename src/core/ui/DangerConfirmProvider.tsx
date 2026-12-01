import { createContext, useCallback, useContext, useState } from 'react';
import type { ReactNode } from 'react';

import {
  DangerConfirmDialog,
  type DangerConfirmCheckbox,
  type DangerConfirmTone,
} from './DangerConfirmDialog';

export interface DangerConfirmRequest {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: DangerConfirmTone;
  checkboxes?: readonly DangerConfirmCheckbox[];
  onConfirm?: (checked: Record<string, boolean>) => void | Promise<void>;
}

export interface DangerConfirmResult {
  checked: Record<string, boolean>;
}

export type DangerConfirmFn = (
  request: DangerConfirmRequest,
) => Promise<DangerConfirmResult | null>;

interface PendingConfirm {
  request: DangerConfirmRequest;
  resolve: (result: DangerConfirmResult | null) => void;
}

const DangerConfirmContext = createContext<DangerConfirmFn | null>(null);

export function DangerConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm[]>([]);
  const [confirming, setConfirming] = useState(false);
  const current = pending[0] ?? null;

  const confirm = useCallback<DangerConfirmFn>(
    (request) =>
      new Promise((resolve) => {
        setPending((queue) => [...queue, { request, resolve }]);
      }),
    [],
  );

  const close = (result: DangerConfirmResult | null) => {
    if (!current) {
      return;
    }
    current.resolve(result);
    setPending((queue) => queue.slice(1));
  };

  const handleConfirm = async (checked: Record<string, boolean>) => {
    if (!current) {
      return;
    }

    setConfirming(true);
    try {
      await current.request.onConfirm?.(checked);
      close({ checked });
    } catch {
      // Keep the dialog open so the caller can surface the failure.
    } finally {
      setConfirming(false);
    }
  };

  return (
    <DangerConfirmContext.Provider value={confirm}>
      {children}
      <DangerConfirmDialog
        cancelLabel={current?.request.cancelLabel ?? ''}
        checkboxes={current?.request.checkboxes}
        confirmLabel={current?.request.confirmLabel ?? ''}
        confirming={confirming}
        description={current?.request.description ?? ''}
        onCancel={() => close(null)}
        onConfirm={(checked) => {
          void handleConfirm(checked);
        }}
        testID="danger-confirm"
        title={current?.request.title ?? ''}
        tone={current?.request.tone}
        visible={current !== null}
      />
    </DangerConfirmContext.Provider>
  );
}

export function useDangerConfirm(): DangerConfirmFn {
  const confirm = useContext(DangerConfirmContext);
  if (!confirm) {
    throw new Error('useDangerConfirm must be used within a DangerConfirmProvider');
  }
  return confirm;
}
