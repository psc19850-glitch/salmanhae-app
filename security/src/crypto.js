// 마스터 비밀번호를 "휴대폰 지문에서만 나오는 열쇠"로 잠그고 푸는 부분.
// 열쇠 재료는 WebAuthn PRF 확장 결과(32바이트)이며, 등록된 휴대폰의 패스키가
// 지문 확인을 거쳐야만 같은 값을 다시 만들어 낸다.
import crypto from 'node:crypto';

const INFO = Buffer.from('salmanhae-vault-keeper/v1/master-password');
const ALGO = 'aes-256-gcm';

export function randomBytesB64url(n = 32) {
  return crypto.randomBytes(n).toString('base64url');
}

/** PRF 결과(바이트)에서 AES-256 열쇠를 만든다. */
export function deriveKey(prfOutput, deviceSalt) {
  const ikm = toBuffer(prfOutput);
  if (ikm.length < 32) throw new Error('PRF 결과가 너무 짧습니다');
  return Buffer.from(crypto.hkdfSync('sha256', ikm, Buffer.from(deviceSalt, 'base64url'), INFO, 32));
}

/**
 * 마스터 비밀번호를 기기 열쇠로 잠근다. credentialId를 AAD로 묶어서
 * 다른 기기 기록에 옮겨 붙여도 풀리지 않게 한다.
 */
export function sealSecret(secret, key, credentialId) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  cipher.setAAD(Buffer.from(credentialId));
  const ct = Buffer.concat([cipher.update(Buffer.from(secret, 'utf8')), cipher.final()]);
  return {
    v: 1,
    iv: iv.toString('base64url'),
    ct: ct.toString('base64url'),
    tag: cipher.getAuthTag().toString('base64url'),
  };
}

/** 잠금을 푼다. 열쇠가 틀리면(등록 안 된 기기, 지문 없음) 예외가 난다. */
export function openSecret(envelope, key, credentialId) {
  if (!envelope || envelope.v !== 1) throw new Error('알 수 없는 잠금 형식');
  const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(envelope.iv, 'base64url'));
  decipher.setAAD(Buffer.from(credentialId));
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64url'));
  const pt = Buffer.concat([decipher.update(Buffer.from(envelope.ct, 'base64url')), decipher.final()]);
  const out = pt.toString('utf8');
  pt.fill(0);
  return out;
}

export function toBuffer(v) {
  if (Buffer.isBuffer(v)) return v;
  if (v instanceof Uint8Array) return Buffer.from(v);
  if (typeof v === 'string') return Buffer.from(v, 'base64url');
  throw new Error('바이트 형식이 아닙니다');
}

export function wipe(buf) {
  if (buf && typeof buf.fill === 'function') buf.fill(0);
}
