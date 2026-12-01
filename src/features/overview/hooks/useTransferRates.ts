import { useEffect, useRef, useState } from 'react';

import type { ResourceSnapshot } from '../api/types';
import { ratesFrom, type RateSample, type TransferRates } from '../rates';

const ZERO: TransferRates = { down: 0, read: 0, up: 0, write: 0 };

/** Converts cumulative counters into per-second rates across polls. */
export function useTransferRates(
  serverId: string,
  snapshot: ResourceSnapshot | undefined,
  /** Extra baseline key (e.g. the selected network interface). */
  resetKey = '',
): TransferRates {
  const previous = useRef<RateSample | null>(null);
  const [rates, setRates] = useState<TransferRates>(ZERO);

  useEffect(() => {
    previous.current = null;
    setRates(ZERO);
  }, [serverId, resetKey]);

  useEffect(() => {
    if (snapshot == null) {
      return;
    }
    const current: RateSample = {
      at: Date.now(),
      read: snapshot.io.readBytes,
      recv: snapshot.net.recv,
      sent: snapshot.net.sent,
      write: snapshot.io.writeBytes,
    };
    setRates(ratesFrom(previous.current, current));
    previous.current = current;
  }, [snapshot]);

  return rates;
}
