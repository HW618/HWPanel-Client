import type { SshStatus } from './types';

type UnknownRecord = Record<string, unknown>;

function recordOf(value: unknown): UnknownRecord {
  return typeof value === 'object' && value !== null ? (value as UnknownRecord) : {};
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function parseSshStatus(payload: unknown): SshStatus {
  const data = recordOf(payload);
  return {
    autoStart: data.autoStart === true,
    currentUser: textOf(data.currentUser),
    isActive: data.isActive === true,
    isExist: data.isExist === true,
    listenAddress: textOf(data.listenAddress),
    message: textOf(data.message),
    passwordAuthentication: textOf(data.passwordAuthentication),
    permitRootLogin: textOf(data.permitRootLogin),
    port: textOf(data.port),
    pubkeyAuthentication: textOf(data.pubkeyAuthentication),
    useDNS: textOf(data.useDNS),
  };
}
