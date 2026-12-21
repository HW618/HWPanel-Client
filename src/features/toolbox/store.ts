import { create } from 'zustand';

import type { CleanRunResult, ToolboxScan } from './api/types';

export type ToolboxStatus = 'idle' | 'scanning' | 'results' | 'cleaning' | 'cleaned';

interface ToolboxState {
  status: ToolboxStatus;
  scan: ToolboxScan | null;
  selectedKeys: string[];
  lastRun: CleanRunResult | null;
  /** Server that owns `scan`, `selectedKeys` and `lastRun`; null when no flow is active. */
  serverId: string | null;
  beginScan: (serverId: string) => void;
  failScan: () => void;
  setScan: (scan: ToolboxScan, serverId: string) => void;
  finishClean: (scan: ToolboxScan, result: CleanRunResult, serverId: string) => void;
  clearScan: () => void;
  toggle: (key: string) => void;
  clearSelected: () => void;
  setStatus: (status: ToolboxStatus) => void;
  setLastRun: (result: CleanRunResult) => void;
}

/**
 * Shared by toolbox → preview → result; deliberately scoped to one cleanup
 * flow on one server. Every mutator records the owning server so a server
 * switch can never render or clean another panel's scan.
 */
export const useToolboxStore = create<ToolboxState>((set) => ({
  beginScan: (serverId) =>
    set({ lastRun: null, scan: null, selectedKeys: [], serverId, status: 'scanning' }),
  clearScan: () => set({ lastRun: null, scan: null, selectedKeys: [], serverId: null, status: 'idle' }),
  clearSelected: () => set({ selectedKeys: [] }),
  failScan: () => set({ scan: null, selectedKeys: [], serverId: null, status: 'idle' }),
  lastRun: null,
  scan: null,
  selectedKeys: [],
  serverId: null,
  setLastRun: (lastRun) => set({ lastRun }),
  finishClean: (scan, lastRun, serverId) =>
    set({ lastRun, scan, selectedKeys: [], serverId, status: 'cleaned' }),
  setScan: (scan, serverId) => set({ scan, selectedKeys: [], serverId, status: 'results' }),
  setStatus: (status) => set({ status }),
  status: 'idle',
  toggle: (key) =>
    set((state) => ({
      selectedKeys: state.selectedKeys.includes(key)
        ? state.selectedKeys.filter((item) => item !== key)
        : [...state.selectedKeys, key],
    })),
}));

export function selectedItemsOf(
  scan: ToolboxScan | null,
  selectedKeys: readonly string[],
) {
  if (scan == null) {
    return [];
  }
  const selected = new Set(selectedKeys);
  return scan.cleanableItems.filter((item) => selected.has(item.key));
}
