// i18n-allow-cjk-file -- asserts a non-ASCII password round-trip.
import { constants, createDecipheriv, generateKeyPairSync, privateDecrypt } from 'node:crypto';

import { encryptLoginPassword } from '../passwordEncryption';

/**
 * The real v2.5.1 login encrypts the password twice:
 *   RSA-PKCS1(nonce):AES-256-CBC(password, key=nonce, iv)
 * These tests use the same scheme from the `node:crypto` side to prove the
 * client output is decryptable by a v2.5.1 panel.
 */
function keyPair() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { format: 'pem', type: 'pkcs8' },
    publicKeyEncoding: { format: 'pem', type: 'spki' },
  });
  return { privateKey, publicKey };
}

function cookieValue(pem: string): string {
  return encodeURIComponent(Buffer.from(pem, 'utf8').toString('base64'));
}

function deterministicRandom(): (count: number) => Uint8Array {
  let seed = 0;
  return (count) => {
    const bytes = new Uint8Array(count);
    for (let index = 0; index < count; index += 1) {
      seed = (seed * 31 + 7) % 256;
      bytes[index] = seed;
    }
    return bytes;
  };
}

function decrypt(encrypted: string, privateKey: string): string {
  const [rsa, iv, cipher] = encrypted.split(':');
  expect(rsa).toBeDefined();
  expect(iv).toBeDefined();
  expect(cipher).toBeDefined();

  const nonce = privateDecrypt(
    { key: privateKey, padding: constants.RSA_PKCS1_PADDING },
    Buffer.from(rsa as string, 'base64'),
  ).toString('utf8');
  expect(nonce).toMatch(/^[0-9a-f]{32}$/);

  const decipher = createDecipheriv(
    'aes-256-cbc',
    Buffer.from(nonce, 'utf8'),
    Buffer.from(iv as string, 'base64'),
  );
  return Buffer.concat([
    decipher.update(Buffer.from(cipher as string, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

describe('encryptLoginPassword', () => {
  it('returns the plaintext when the panel did not issue a key cookie', () => {
    expect(encryptLoginPassword('secret', undefined)).toBe('secret');
    expect(encryptLoginPassword('secret', '')).toBe('secret');
  });

  it('produces the RSA+AES envelope the v2.5.1 panel expects', () => {
    const { privateKey, publicKey } = keyPair();

    const encrypted = encryptLoginPassword('pw-S3cret', cookieValue(publicKey), {
      randomBytes: deterministicRandom(),
    });

    expect(encrypted.split(':')).toHaveLength(3);
    expect(encrypted).not.toContain('pw-S3cret');
    expect(decrypt(encrypted, privateKey)).toBe('pw-S3cret');
  });

  it('keeps non-ASCII passwords intact', () => {
    const { privateKey, publicKey } = keyPair();

    const encrypted = encryptLoginPassword('密码 123', cookieValue(publicKey), {
      randomBytes: deterministicRandom(),
    });

    expect(decrypt(encrypted, privateKey)).toBe('密码 123');
  });

  it('throws when the key cookie is malformed instead of downgrading to plaintext', () => {
    expect(() =>
      encryptLoginPassword('secret', 'not-a-pem', { randomBytes: deterministicRandom() }),
    ).toThrow('login password encryption failed');
  });
});
