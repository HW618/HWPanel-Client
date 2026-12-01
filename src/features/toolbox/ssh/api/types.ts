/** SSH read-only status (contracts/api/ssh.md). */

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
