import { getRandomBytes } from 'expo-crypto';
import { cipher, pki, random, util } from 'node-forge';

/**
 * v2.5.1 password transport (verified against a real panel).
 *
 * The login form does not send the password in clear text. The panel hands the
 * client an RSA public key in the `panel_public_key` cookie, and the password
 * field becomes:
 *
 *   base64(RSA-PKCS1-v1_5(nonce)) : base64(iv) : base64(AES-256-CBC(password))
 *
 * `nonce` is 32 lowercase hex characters (16 random bytes). AES uses that
 * nonce as the raw 32-byte key, a fresh 16-byte IV and PKCS#7 padding.
 * When the panel does not issue the key cookie at all (older builds), the
 * upstream web client falls back to the plaintext password, so we do the
 * same. A cookie that is present but malformed must never downgrade to
 * plaintext: encryption failure throws and the caller aborts the login.
 */
export const LOGIN_KEY_COOKIE = 'panel_public_key';

export interface PasswordEncryptionDeps {
  /** Injectable CSPRNG; production uses `expo-crypto`. */
  randomBytes?: (count: number) => Uint8Array;
}

export function encryptLoginPassword(
  password: string,
  publicKeyCookie: string | undefined,
  deps: PasswordEncryptionDeps = {},
): string {
  if (password.length === 0 || publicKeyCookie == null || publicKeyCookie.length === 0) {
    return password;
  }

  try {
    const randomBytes = deps.randomBytes ?? getRandomBytes;
    const pem = decodePublicKeyCookie(publicKeyCookie);
    if (!pem.includes('BEGIN PUBLIC KEY')) {
      throw new Error('malformed panel public key');
    }

    const nonce = toHex(randomBytes(16));
    const iv = binaryString(randomBytes(16));

    // PKCS#1 v1.5 padding is generated from forge's PRNG; feed it platform
    // randomness before every use so it never depends on Math.random.
    // (`collect` is part of the runtime API but missing from @types.)
    (random as unknown as { collect: (bytes: string) => void }).collect(
      binaryString(randomBytes(32)),
    );

    const publicKey = pki.publicKeyFromPem(pem);
    const encryptedNonce = publicKey.encrypt(nonce, 'RSAES-PKCS1-V1_5');

    const aes = cipher.createCipher('AES-CBC', nonce);
    aes.start({ iv });
    aes.update(util.createBuffer(password, 'utf8'));
    if (!aes.finish()) {
      throw new Error('password encryption failed');
    }

    return [
      util.encode64(encryptedNonce),
      util.encode64(iv),
      util.encode64(aes.output.getBytes()),
    ].join(':');
  } catch {
    // Never surface crypto internals, and never fall back to plaintext once
    // the panel issued a key cookie. The caller turns this into an auth error
    // and does not post the login body.
    throw new Error('login password encryption failed');
  }
}

/**
 * The cookie value is URL-encoded base64 of a PEM. `+` is replaced first to
 * match the panel's own client (`decodeURIComponent(v.replace(/\+/g, ' '))`).
 */
function decodePublicKeyCookie(value: string): string {
  const decoded = decodeURIComponent(value.replace(/\+/g, ' '));
  return util.decode64(decoded).replaceAll('"', '');
}

function toHex(bytes: Uint8Array): string {
  let result = '';
  for (const byte of bytes) {
    result += byte.toString(16).padStart(2, '0');
  }
  return result;
}

function binaryString(bytes: Uint8Array): string {
  let result = '';
  for (const byte of bytes) {
    result += String.fromCharCode(byte);
  }
  return result;
}
