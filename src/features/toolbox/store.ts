import { create } from 'zustand';

import type { CleanRunResult, ToolboxScan } from './api/types';

export type ToolboxStatus = 'idle' | 'scanning' | 'results' | 'cleaning' | 'cleaned';

interface ToolboxState {
  /**
   * Panel that owns every other field. Actions are no-ops when it does not
   * match, so an in-flight scan/clean can never land on another instance.
   */
  serverId: string | null;
  status: ToolboxStatus;
  scan: ToolboxScan | null;
  selectedKeys: string[];
  lastRun: CleanRunResult | null;
  beginScan: (serverId: string) => void;
  failScan: (serverId: string) => void;
  setScan: (serverId: string, scan: ToolboxScan) => void;
  finishClean: (serverId: string, scan: ToolboxScan, result: CleanRunResult) => void;
  toggle: (key: string) => void;
  clearSelected: () => void;
  setStatus: (status: ToolboxStatus) => void;
  setLastRun: (result: CleanRunResult) => void;
}

/** Shared by toolbox → preview → result; deliberately scoped to one cleanup flow. */
export const useToolboxStore = create<ToolboxState>((set) => ({
  serverId: null,
  beginScan: (serverId) => set({ scan: null, selectedKeys: [], serverId, status: 'scanning' }),
  failScan: (serverId) =>
    set((state) =>
      state.serverId === serverId ? { scan: null, selectedKeys: [], status: 'idle' } : state,
    ),
  clearSelected: () => set({ selectedKeys: [] }),
  lastRun: null,
  scan: null,
  selectedKeys: [],
  setLastRun: (lastRun) => set({ lastRun }),
  finishClean: (serverId, scan, lastRun) =>
    set((state) =>
      state.serverId === serverId ? { lastRun, scan, selectedKeys: [], status: 'cleaned' } : state,
    ),
  setScan: (serverId, scan) =>
    set((state) =>
      state.serverId === serverId ? { scan, selectedKeys: [], status: 'results' } : state,
    ),
  setStatus: (status) => set({ status }),
  status: 'idle',
  toggle: (key) =>
    set((state) => ({
      selectedKeys: state.selectedKeys.includes(key)
        ? state.selectedKeys.filter((item) => item !== key)
        : [...state.selectedKeys, key],
    })),
}));

export function selectedItemsOf(scan: ToolboxScan | null, selectedKeys: readonly string[]) {
  if (scan == null) {
    return [];
  }
  const selected = new Set(selectedKeys);
  return scan.cleanableItems.filter((item) => selected.has(item.key));
}
