import type { PanelError } from '@/contracts/errors';

/** contracts/api/auth.md §6. Field names are 🟡 until verified on a real panel. */
export interface LoginPolicy {
  captchaEnabled: boolean;
  mfaEnabled: boolean;
}

export interface CaptchaChallenge {
  captchaId: string;
  /** Displayable URI: base64 data URI or absolute URL. */
  image: string;
}

export interface ConnectTestResult {
  ok: boolean;
  panelVersion?: string;
  hostname?: string;
  error?: PanelError;
}

export type PasswordLoginResult =
  | { status: 'ok'; result: ConnectTestResult }
  | { status: 'captcha'; challenge: CaptchaChallenge }
  | { status: 'mfa' }
  | { status: 'error'; error: PanelError };
