/**
 * Permission / unsupported classification shared by every roadmap slice
 * (roadmap R1). R0 only defines the shape and copy keys; the transport
 * envelope wiring lands with R1 so 403 is never reported as an expired
 * session.
 */

export type AccessErrorKind = 'permission' | 'unsupported';

export interface AccessCopyKeys {
  titleKey: 'errors.permission.title' | 'errors.unsupported.title';
  messageKey: 'errors.permission.message' | 'errors.unsupported.message';
}

export const ACCESS_COPY: Record<AccessErrorKind, AccessCopyKeys> = {
  permission: {
    messageKey: 'errors.permission.message',
    titleKey: 'errors.permission.title',
  },
  unsupported: {
    messageKey: 'errors.unsupported.message',
    titleKey: 'errors.unsupported.title',
  },
};

export interface AccessSignal {
  /** Envelope `code` (HTTP stays 200). */
  code?: number;
  /** HTTP status, when a proxy supplies one. */
  status?: number;
  message?: string;
}

const UNSUPPORTED_RE =
  /unsupported|not\s+supported|not\s+implemented|version|版本|不支持|未实现/i;
const PERMISSION_RE =
  /permission|forbidden|access\s+denied|denied|unauthori[sz]ed\s+role|无权限|没有权限|权限不足|拒绝访问/i;

/**
 * Classify a panel response as permission / unsupported when it carries a
 * reliable signal, otherwise null (the caller keeps the existing mapping).
 */
export function accessKindOf(signal: AccessSignal): AccessErrorKind | null {
  const message = signal.message ?? '';
  if (UNSUPPORTED_RE.test(message)) {
    return 'unsupported';
  }
  if (PERMISSION_RE.test(message)) {
    return 'permission';
  }
  if (signal.status === 403) {
    return 'permission';
  }
  if (signal.code === 403) {
    return 'permission';
  }
  return null;
}
