/** SSH status and service operations (contracts/api/ssh.md). */

export type SshServiceOperation = 'start' | 'stop';

export interface SshStatus {
  autoStart: boolean;
  isExist: boolean;
  isActive: boolean;
  message: string;
  port: string;
  listenAddress: string;
  passwordAuthentication: string;
  pubkeyAuthentication: string;
  permitRootLogin: string;
  useDNS: string;
  currentUser: string;
}
