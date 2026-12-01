import { create } from 'zustand';

import type { CleanRunResult, ToolboxScan } from './api/types';

export type ToolboxStatus = 'idle' | 'scanning' | 'results' | 'cleaning' | 'cleaned';

interface ToolboxState {
  status: ToolboxStatus;
  scan: ToolboxScan | null;
  selectedKeys: string[];
  lastRun: CleanRunResult | null;
  beginScan: () => void;
  failScan: () => void;
  setScan: (scan: ToolboxScan) => void;
  finishClean: (scan: ToolboxScan, result: CleanRunResult) => void;
  toggle: (key: string) => void;
  clearSelected: () => void;
  setStatus: (status: ToolboxStatus) => void;
  setLastRun: (result: CleanRunResult) => void;
}

/** Shared by toolbox → preview → result; deliberately scoped to one cleanup flow. */
export const useToolboxStore = create<ToolboxState>((set) => ({
  beginScan: () => set({ scan: null, selectedKeys: [], status: 'scanning' }),
  failScan: () => set({ scan: null, selectedKeys: [], status: 'idle' }),
  clearSelected: () => set({ selectedKeys: [] }),
  lastRun: null,
  scan: null,
  selectedKeys: [],
  setLastRun: (lastRun) => set({ lastRun }),
  finishClean: (scan, lastRun) =>
    set({ lastRun, scan, selectedKeys: [], status: 'cleaned' }),
  setScan: (scan) => set({ scan, selectedKeys: [], status: 'results' }),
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
