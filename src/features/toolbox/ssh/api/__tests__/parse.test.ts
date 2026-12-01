import { parseSshStatus } from '../parse';

describe('parseSshStatus', () => {
  it('coerces only real booleans and keeps raw sshd values', () => {
    const status = parseSshStatus({
      autoStart: true,
      isActive: 'true',
      isExist: 1,
      listenAddress: '0.0.0.0',
      message: '',
      passwordAuthentication: 'no',
      permitRootLogin: 'prohibit-password',
      port: '2222',
      pubkeyAuthentication: 'yes',
      useDNS: 'no',
    });

    expect(status).toEqual({
      autoStart: true,
      currentUser: '',
      isActive: false,
      isExist: false,
      listenAddress: '0.0.0.0',
      message: '',
      passwordAuthentication: 'no',
      permitRootLogin: 'prohibit-password',
      port: '2222',
      pubkeyAuthentication: 'yes',
      useDNS: 'no',
    });
  });

  it('returns safe defaults for a null payload', () => {
    expect(parseSshStatus(null)).toEqual({
      autoStart: false,
      currentUser: '',
      isActive: false,
      isExist: false,
      listenAddress: '',
      message: '',
      passwordAuthentication: '',
      permitRootLogin: '',
      port: '',
      pubkeyAuthentication: '',
      useDNS: '',
    });
  });
});
