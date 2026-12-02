import { isValidIpOrCidr, parseIpLines } from '../ip';

describe('Fail2ban IP validation', () => {
  it.each([
    '192.0.2.10',
    '0.0.0.0',
    '255.255.255.255',
    '192.0.2.0/24',
    '2001:db8::1',
    '2001:db8::/32',
    '::1',
  ])('accepts %s', (value) => {
    expect(isValidIpOrCidr(value)).toBe(true);
  });

  it.each([
    '',
    '256.0.0.1',
    '192.0.2',
    '192.0.2.1/33',
    'not-an-ip',
    '2001:db8:::1',
    '2001:db8::1/129',
  ])('rejects %s', (value) => {
    expect(isValidIpOrCidr(value)).toBe(false);
  });

  it('deduplicates valid addresses and reports invalid entries', () => {
    expect(parseIpLines('192.0.2.10, 2001:db8::1\n192.0.2.10\nbad')).toEqual({
      invalid: ['bad'],
      ips: ['192.0.2.10', '2001:db8::1'],
    });
  });
});
