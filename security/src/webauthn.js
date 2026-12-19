// WebAuthn(패스키) 확인 부분. 검증은 @simplewebauthn/server 라이브러리를 쓴다.
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';

export function makeWebAuthn(config) {
  const expectedOrigin = config.origin;
  const expectedRPID = config.rpID;

  return {
    async registrationOptions({ challenge, existing, userName }) {
      const opts = await generateRegistrationOptions({
        rpName: config.rpName,
        rpID: expectedRPID,
        userName,
        challenge: Buffer.from(challenge, 'base64url'),
        attestationType: 'none',
        excludeCredentials: existing.map((d) => ({ id: d.credentialId, transports: d.transports })),
        authenticatorSelection: {
          residentKey: 'preferred',
          userVerification: 'required',
        },
        // PRF 사용을 켠다. 실제 열쇠 값은 바로 이어지는 인증 단계에서 받는다.
        extensions: { prf: {} },
      });
      // 휴대폰(다른 기기)으로 확인하도록 브라우저에 힌트를 준다.
      opts.hints = ['hybrid'];
      return opts;
    },

    async verifyRegistration({ response, challenge }) {
      const r = await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin,
        expectedRPID,
        requireUserVerification: true,
      });
      if (!r.verified || !r.registrationInfo) throw new Error('기기 등록 확인에 실패했습니다');
      const { credential } = r.registrationInfo;
      return {
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString('base64url'),
        counter: credential.counter,
        transports: credential.transports || response.response?.transports || [],
      };
    },

    async authenticationOptions({ challenge, devices, prfSalts }) {
      const opts = await generateAuthenticationOptions({
        rpID: expectedRPID,
        challenge: Buffer.from(challenge, 'base64url'),
        userVerification: 'required',
        allowCredentials: devices.map((d) => ({ id: d.credentialId, transports: d.transports })),
      });
      // 기기마다 다른 PRF salt. 브라우저 쪽에서 base64url을 바이트로 바꿔 넣는다.
      opts.extensions = { prf: { evalByCredential: prfSalts } };
      opts.hints = ['hybrid'];
      return opts;
    },

    async verifyAuthentication({ response, challenge, device }) {
      const r = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin,
        expectedRPID,
        requireUserVerification: true,
        credential: {
          id: device.credentialId,
          publicKey: Buffer.from(device.publicKey, 'base64url'),
          counter: device.counter || 0,
          transports: device.transports,
        },
      });
      if (!r.verified) throw new Error('지문 승인 확인에 실패했습니다');
      return { newCounter: r.authenticationInfo.newCounter };
    },
  };
}
