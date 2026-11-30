import type { CaptchaChallenge, LoginPolicy } from './types';

/**
 * Response-shape adapters for login fields. Canonical v2.5.1 names were
 * verified against a real panel; the aliases only keep older builds or
 * variants from breaking, and stay contained in this file.
 */

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function booleanField(source: Record<string, unknown>, keys: readonly string[]): boolean {
  for (const key of keys) {
    if (typeof source[key] === 'boolean') {
      return source[key];
    }
  }
  return false;
}

function stringField(source: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return undefined;
}

/** Verified on v2.5.1: `needCaptcha` is the canonical name. */
export function parseLoginPolicy(data: unknown): LoginPolicy {
  const source = record(data);
  if (source == null) {
    return { captchaEnabled: false, mfaEnabled: false };
  }
  return {
    captchaEnabled: booleanField(source, ['needCaptcha', 'captchaEnabled', 'enableCaptcha']),
    mfaEnabled: booleanField(source, ['mfaEnabled', 'enableMFA', 'enableMfa']),
  };
}

/** Verified on v2.5.1: `{captchaID, imagePath}` and `imagePath` is a data URI. */
export function parseCaptchaChallenge(data: unknown): CaptchaChallenge | null {
  const source = record(data);
  if (source == null) {
    return null;
  }

  const captchaId = stringField(source, ['captchaID', 'captchaId', 'captcha_id', 'id']);
  const rawImage = stringField(source, ['image', 'imagePath', 'captcha', 'img', 'captchaImage']);
  if (captchaId == null || rawImage == null) {
    return null;
  }

  const image =
    rawImage.startsWith('data:') || /^https?:\/\//i.test(rawImage)
      ? rawImage
      : `data:image/png;base64,${rawImage}`;

  return { captchaId, image };
}

/** U4: `systemVersion` on POST /settings/search; probing is best-effort. */
export function parsePanelVersion(data: unknown): string | undefined {
  const source = record(data);
  if (source == null) {
    return undefined;
  }
  return stringField(source, ['systemVersion']);
}

export function parseHostname(data: unknown): string | undefined {
  const source = record(data);
  if (source == null) {
    return undefined;
  }
  return stringField(source, ['hostname', 'hostName']);
}
