import { CSRF_COOKIE_NAME } from './api';

/**
 * Per-server Cookie jar. RN's fetch does not persist cookies, so the session
 * mode has to carry them explicitly (`contracts/api/auth.md` §3.2).
 *
 * The jar stays in memory; `PanelSession` / the connection flow serialises its
 * snapshot through `CredentialVault` (SecureStore). One jar per server origin,
 * so Path/Domain attributes do not need a second partition.
 */
export class CookieJar {
  private readonly cookies = new Map<string, string>();

  /**
   * `setCookieHeaders` must contain one entry per Set-Cookie header. Do not
   * split a joined header on commas — `Expires` contains a comma.
   */
  applySetCookieHeaders(setCookieHeaders: readonly string[]): void {
    for (const header of setCookieHeaders) {
      this.applySetCookieHeader(header);
    }
  }

  applySetCookieHeader(header: string): void {
    const parsed = parseSetCookie(header);
    if (parsed == null) {
      return;
    }

    const expiredByMaxAge = parsed.maxAge !== undefined && parsed.maxAge <= 0;
    const expiredByDate = parsed.expiresAt !== undefined && parsed.expiresAt <= Date.now();
    if (expiredByMaxAge || expiredByDate) {
      this.cookies.delete(parsed.name);
      return;
    }

    this.cookies.set(parsed.name, parsed.value);
  }

  get(name: string): string | undefined {
    return this.cookies.get(name);
  }

  get csrfToken(): string | undefined {
    return this.cookies.get(CSRF_COOKIE_NAME);
  }

  isEmpty(): boolean {
    return this.cookies.size === 0;
  }

  /** Value for the `Cookie` request header, or undefined when empty. */
  toCookieHeader(): string | undefined {
    if (this.cookies.size === 0) {
      return undefined;
    }
    return Array.from(this.cookies, ([name, value]) => `${name}=${value}`).join('; ');
  }

  /**
   * Credentials-only serialisation for the encrypted session slot. Never log
   * this value; `CredentialVault` stores it in Keychain/Keystore.
   */
  snapshot(): Record<string, string> {
    return Object.fromEntries(this.cookies);
  }

  static fromSnapshot(value: unknown): CookieJar {
    const jar = new CookieJar();
    if (typeof value !== 'object' || value === null) {
      return jar;
    }
    for (const [name, cookieValue] of Object.entries(value)) {
      if (typeof cookieValue === 'string') {
        jar.cookies.set(name, cookieValue);
      }
    }
    return jar;
  }

  /** Debug-safe copy: names only. Never log values (they are credentials). */
  listCookieNames(): string[] {
    return Array.from(this.cookies.keys());
  }

  clear(): void {
    this.cookies.clear();
  }
}

export interface ParsedSetCookie {
  name: string;
  value: string;
  maxAge?: number;
  expiresAt?: number;
}

export function parseSetCookie(header: string): ParsedSetCookie | null {
  const segments = header.split(';');
  const pair = segments[0]?.trim();
  if (!pair) {
    return null;
  }

  const separatorIndex = pair.indexOf('=');
  if (separatorIndex <= 0) {
    return null;
  }

  const name = pair.slice(0, separatorIndex).trim();
  const value = pair.slice(separatorIndex + 1).trim();
  if (name.length === 0) {
    return null;
  }

  let maxAge: number | undefined;
  let expiresAt: number | undefined;

  for (const rawAttribute of segments.slice(1)) {
    const attribute = rawAttribute.trim();
    const attributeSeparator = attribute.indexOf('=');
    const key = (attributeSeparator === -1 ? attribute : attribute.slice(0, attributeSeparator))
      .trim()
      .toLowerCase();
    const attributeValue =
      attributeSeparator === -1 ? '' : attribute.slice(attributeSeparator + 1).trim();

    if (key === 'max-age') {
      const parsed = Number.parseInt(attributeValue, 10);
      if (Number.isFinite(parsed)) {
        maxAge = parsed;
      }
    } else if (key === 'expires') {
      const parsed = Date.parse(attributeValue);
      if (Number.isFinite(parsed)) {
        expiresAt = parsed;
      }
    }
  }

  return { name, value, maxAge, expiresAt };
}
