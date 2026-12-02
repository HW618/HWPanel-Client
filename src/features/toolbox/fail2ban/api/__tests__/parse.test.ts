import { parseFail2banBase, parseFail2banList } from '../parse';

describe('parseFail2banBase', () => {
  it('reads the verified base payload', () => {
    expect(
      parseFail2banBase({
        banAction: 'iptables-allports',
        banTime: '600',
        findTime: '300',
        isActive: true,
        isEnable: true,
        isExist: true,
        logPath: '/var/log/auth.log',
        maxRetry: 5,
        port: 22,
        version: '1.0.2',
      }),
    ).toEqual({
      banAction: 'iptables-allports',
      banTime: '600',
      findTime: '300',
      isActive: true,
      isEnable: true,
      isExist: true,
      logPath: '/var/log/auth.log',
      maxRetry: 5,
      port: 22,
      version: '1.0.2',
    });
  });

  it('treats a missing payload as not installed', () => {
    expect(parseFail2banBase(null)).toEqual({
      banAction: '',
      banTime: '',
      findTime: '',
      isActive: false,
      isEnable: false,
      isExist: false,
      logPath: '',
      maxRetry: 0,
      port: 0,
      version: '',
    });
  });
});

describe('parseFail2banList', () => {
  it('turns null into an empty list', () => {
    expect(parseFail2banList(null)).toEqual([]);
  });

  it('keeps CIDR entries and drops duplicates and blanks', () => {
    expect(parseFail2banList(['127.0.0.0/8', ' 198.51.100.7 ', '198.51.100.7', '', 4])).toEqual([
      '127.0.0.0/8',
      '198.51.100.7',
    ]);
  });
});
