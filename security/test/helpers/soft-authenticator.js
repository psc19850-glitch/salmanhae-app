// 테스트용 가짜 휴대폰 패스키. 실제 WebAuthn 형식의 등록·인증 응답을 만든다.
import crypto from 'node:crypto';
import { isoCBOR } from '@simplewebauthn/server/helpers';

const b64u = (b) => Buffer.from(b).toString('base64url');
const sha256 = (b) => crypto.createHash('sha256').update(b).digest();

export class SoftAuthenticator {
  constructor({ origin = 'http://localhost:8765', rpID = 'localhost', userVerified = true } = {}) {
    this.origin = origin;
    this.rpID = rpID;
    this.userVerified = userVerified;
    this.credId = crypto.randomBytes(16);
    this.keys = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    this.prfSecret = crypto.randomBytes(32);
    this.counter = 0;
  }

  get id() {
    return b64u(this.credId);
  }

  #flags(extra = 0) {
    return 0x01 | (this.userVerified ? 0x04 : 0) | extra;
  }

  #coseKey() {
    const jwk = this.keys.publicKey.export({ format: 'jwk' });
    return isoCBOR.encode(
      new Map([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(jwk.x, 'base64url')],
        [-3, Buffer.from(jwk.y, 'base64url')],
      ]),
    );
  }

  create(options) {
    const clientDataJSON = Buffer.from(
      JSON.stringify({ type: 'webauthn.create', challenge: options.challenge, origin: this.origin, crossOrigin: false }),
    );
    const idLen = Buffer.alloc(2);
    idLen.writeUInt16BE(this.credId.length);
    const authData = Buffer.concat([
      sha256(this.rpID),
      Buffer.from([this.#flags(0x40)]),
      Buffer.alloc(4),
      Buffer.alloc(16),
      idLen,
      this.credId,
      Buffer.from(this.#coseKey()),
    ]);
    const attestationObject = isoCBOR.encode(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData]]));
    return {
      id: this.id,
      rawId: this.id,
      type: 'public-key',
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64u(clientDataJSON),
        attestationObject: b64u(attestationObject),
        transports: ['hybrid'],
      },
    };
  }

  /** 지문 확인 흉내. PRF 값은 이 기기만 아는 비밀로 salt를 HMAC한 값. */
  get(options, { challenge } = {}) {
    this.counter += 1;
    const clientDataJSON = Buffer.from(
      JSON.stringify({ type: 'webauthn.get', challenge: challenge || options.challenge, origin: this.origin, crossOrigin: false }),
    );
    const cnt = Buffer.alloc(4);
    cnt.writeUInt32BE(this.counter);
    const authData = Buffer.concat([sha256(this.rpID), Buffer.from([this.#flags()]), cnt]);
    const signature = crypto.sign('sha256', Buffer.concat([authData, sha256(clientDataJSON)]), this.keys.privateKey);
    const salt = options.extensions?.prf?.evalByCredential?.[this.id]?.first;
    const prf = salt ? b64u(crypto.createHmac('sha256', this.prfSecret).update(Buffer.from(salt, 'base64url')).digest()) : null;
    return {
      prf,
      response: {
        id: this.id,
        rawId: this.id,
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          clientDataJSON: b64u(clientDataJSON),
          authenticatorData: b64u(authData),
          signature: b64u(signature),
        },
      },
    };
  }
}
