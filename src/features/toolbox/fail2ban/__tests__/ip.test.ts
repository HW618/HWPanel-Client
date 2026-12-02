import { addIp, isValidIp, removeIp } from '../ip';

describe('isValidIp', () => {
  it.each(['127.0.0.1', '0.0.0.0', '255.255.255.255', '203.0.113.9', ' 10.0.0.2 '])(
    'accepts IPv4 %s',
    (value) => {
      expect(isValidIp(value)).toBe(true);
    },
  );

  it.each(['256.0.0.1', '1.2.3', '1.2.3.4.5', '01.2.3.4', 'example.com', '', '10.0.0.0/8'])(
    'rejects non-IPv4 %s',
    (value) => {
      expect(isValidIp(value)).toBe(false);
    },
  );

  it.each(['::1', '2001:db8::1', '2001:db8:0:0:0:0:0:1', 'fe80::1', '::ffff:192.0.2.1'])(
    'accepts IPv6 %s',
    (value) => {
      expect(isValidIp(value)).toBe(true);
    },
  );

  it.each(['2001:db8::1::2', '2001:db8:0:0:0:0:0', '1:2:3:4:5:6:7:8:9', 'gggg::1', '::1/128'])(
    'rejects invalid IPv6 %s',
    (value) => {
      expect(isValidIp(value)).toBe(false);
    },
  );
});

describe('list helpers', () => {
  it('appends once and keeps the panel order', () => {
    expect(addIp(['203.0.113.9'], '203.0.113.9')).toEqual(['203.0.113.9']);
    expect(addIp(['203.0.113.9'], ' 198.51.100.7 ')).toEqual([
      '203.0.113.9',
      '198.51.100.7',
    ]);
  });

  it('removes one entry without touching CIDR entries', () => {
    expect(removeIp(['127.0.0.0/8', '198.51.100.7'], '198.51.100.7')).toEqual([
      '127.0.0.0/8',
    ]);
  });
});
