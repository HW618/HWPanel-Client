import { randomUUID } from 'expo-crypto';

/** Task IDs are generated client-side for install/upgrade (contract §3). */
export function createTaskId(): string {
  return randomUUID();
}
