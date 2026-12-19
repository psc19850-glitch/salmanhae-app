// 금고 지기 본체.
// 원칙: 내가 등록한 휴대폰(최대 3대)에서 지문으로 승인했을 때만 Bitwarden 값을 꺼내 채운다.
// 에이전트에게는 상태("filled", "denied" 등)만 돌려주고 값은 절대 돌려주지 않는다.
import { ApprovalDeniedError, ApprovalTimeoutError } from './approvals.js';
import { deriveKey, openSecret, randomBytesB64url, sealSecret, toBuffer, wipe } from './crypto.js';
import { itemMatchesHost, normalizeHost } from './domain.js';

export const STATUS = {
  filled: '채웠음',
  denied: '거절됨',
  timeout: '승인 시간이 지났음',
  no_device: '등록된 기기가 없음',
  not_found: '이 사이트에 저장된 로그인 항목이 없음',
  multiple_matches: '이 사이트에 로그인 항목이 여러 개 있음 (item_name으로 골라 주세요)',
  already_exists: '이 사이트에 이미 로그인 항목이 있음 (fill_login을 쓰세요)',
  no_extension: '채우기 확장이 연결돼 있지 않음',
  tab_mismatch: '지금 탭이 요청한 사이트가 아님',
  no_fields: '채울 입력칸을 찾지 못함',
  busy: '다른 승인이 진행 중',
  error: '오류',
};

export class Keeper {
  constructor({ config, devices, approvals, webauthn, bitwarden, bridge, notify = () => {} }) {
    this.config = config;
    this.devices = devices;
    this.approvals = approvals;
    this.webauthn = webauthn;
    this.bw = bitwarden;
    this.bridge = bridge;
    this.notify = notify;
    this.busy = false;
    // 기기 등록 진행 상태 (한 번에 하나)
    this.enrollment = null;
  }

  // ───────────── 에이전트용 ─────────────

  async fillLogin(site, { itemName } = {}) {
    return this.#withApproval({ action: 'login', site }, async (masterPassword, host) =>
      this.bw.withUnlocked(masterPassword, async (vault) => {
        await vault.sync();
        let items = (await vault.listItemsByUrl(host)).filter(
          (i) => i.type === 1 && itemMatchesHost(i, host),
        );
        if (itemName) items = items.filter((i) => i.name === itemName);
        if (items.length === 0) return { status: 'not_found' };
        if (items.length > 1) return { status: 'multiple_matches', count: items.length };
        const item = items[0];
        const fields = {
          username: item.login.username || '',
          password: item.login.password || '',
        };
        if (item.login.totp) fields.totp = await vault.totp(item.id);
        try {
          return await this.bridge.fill({ host, mode: 'login', fields });
        } finally {
          wipeFields(fields);
        }
      }),
    );
  }

  async fillSignup(site) {
    return this.#withApproval({ action: 'signup', site }, async (masterPassword, host) =>
      this.bw.withUnlocked(masterPassword, async (vault) => {
        await vault.sync();
        const existing = (await vault.listItemsByUrl(host)).filter(
          (i) => i.type === 1 && itemMatchesHost(i, host),
        );
        if (existing.length > 0) return { status: 'already_exists' };

        const identityItem = await vault.findItemByName(this.config.identityItemName);
        const id = identityItem?.type === 4 ? identityItem.identity || {} : {};
        const password = await vault.generatePassword();
        const username = id.email || id.username || '';
        // 채우기 전에 먼저 금고에 저장한다 (채운 뒤 실패해도 비밀번호를 잃지 않게).
        await vault.createItem({
          type: 1,
          name: host,
          notes: '살만해? 금고 지기가 회원가입 때 만든 항목',
          login: { username, password, uris: [{ match: null, uri: `https://${host}` }] },
        });
        const fields = {
          username,
          password,
          email: id.email || '',
          name: [id.lastName, id.firstName].filter(Boolean).join('') || '',
          givenName: id.firstName || '',
          familyName: id.lastName || '',
          phone: id.phone || '',
          postalCode: id.postalCode || '',
          address1: id.address1 || '',
          address2: id.address2 || '',
          city: id.city || '',
          state: id.state || '',
        };
        try {
          return await this.bridge.fill({ host, mode: 'signup', fields });
        } finally {
          wipeFields(fields);
        }
      }),
    );
  }

  listDevices() {
    return this.devices.summary();
  }

  async #withApproval({ action, site }, work) {
    let host;
    try {
      host = normalizeHost(site);
    } catch (e) {
      return { status: 'error', message: e.message };
    }
    if (this.devices.count() === 0) return { status: 'no_device' };
    if (this.busy) return { status: 'busy' };
    this.busy = true;
    const ticket = this.approvals.open({ action, host });
    try {
      this.notify(`${this.config.origin}/approve.html#${ticket.id}`, { action, host });
      let unlocked;
      try {
        unlocked = await ticket.promise;
      } catch (e) {
        if (e instanceof ApprovalTimeoutError) return { status: 'timeout' };
        if (e instanceof ApprovalDeniedError) return { status: 'denied' };
        throw e;
      }
      try {
        return await work(unlocked.masterPassword, host);
      } finally {
        unlocked.masterPassword = null;
      }
    } catch (e) {
      // 메시지에 비밀값이 섞이지 않도록 정해진 문구만 돌려준다.
      return { status: 'error', message: safeMessage(e) };
    } finally {
      this.busy = false;
    }
  }

  // ───────────── 승인 페이지용 ─────────────

  /** 승인 페이지에 보여 줄 내용과 WebAuthn 옵션. */
  async approvalOptions(approvalId) {
    const p = this.approvals.peek(approvalId);
    if (!p) return null;
    const devices = this.devices.list();
    const prfSalts = Object.fromEntries(devices.map((d) => [d.credentialId, { first: d.prfSalt }]));
    const options = await this.webauthn.authenticationOptions({
      challenge: p.challenge,
      devices,
      prfSalts,
    });
    return { what: p.what, options };
  }

  /**
   * 지문 승인 결과 확인. 등록된 기기 + 올바른 서명 + 지문(UV) + 그 기기의 PRF 열쇠로
   * 마스터 비밀번호가 풀릴 때만 승인한다.
   */
  async approve(approvalId, { response, prf }) {
    const p = this.approvals.peek(approvalId);
    if (!p) throw new Error('없거나 끝난 승인 요청입니다');
    const masterPassword = await this.#unlockWithDevice(p.challenge, response, prf);
    this.approvals.settle(approvalId, { masterPassword });
  }

  deny(approvalId) {
    return this.approvals.deny(approvalId);
  }

  async #unlockWithDevice(challenge, response, prf) {
    const device = this.devices.get(response?.id);
    if (!device) throw new Error('등록되지 않은 기기입니다');
    const { newCounter } = await this.webauthn.verifyAuthentication({ response, challenge, device });
    const key = deriveKey(toBuffer(prf), device.prfSalt);
    try {
      const masterPassword = openSecret(device.sealed, key, device.credentialId);
      this.devices.update(device.credentialId, {
        counter: newCounter,
        lastUsedAt: new Date().toISOString(),
      });
      return masterPassword;
    } catch {
      throw new Error('이 기기의 열쇠로 금고를 열 수 없습니다');
    } finally {
      wipe(key);
    }
  }

  // ───────────── 기기 등록·삭제 (사람만, 에이전트 도구 없음) ─────────────

  /** 1단계: 마스터 비밀번호 확인 후 등록 옵션을 만든다. */
  async startEnrollment({ masterPassword, deviceName }) {
    if (this.devices.count() >= this.config.maxDevices) {
      throw new Error(`기기는 최대 ${this.config.maxDevices}대까지만 등록할 수 있습니다`);
    }
    if (!masterPassword) throw new Error('마스터 비밀번호가 필요합니다');
    // 마스터 비밀번호가 맞는지 실제로 금고를 열어 본다 (틀린 값을 잠가 두지 않도록).
    await this.bw.withUnlocked(masterPassword, async () => {});
    const challenge = randomBytesB64url();
    const options = await this.webauthn.registrationOptions({
      challenge,
      existing: this.devices.list(),
      userName: deviceName || '내 휴대폰',
    });
    this.enrollment = {
      step: 'register',
      challenge,
      masterPassword,
      deviceName: (deviceName || '내 휴대폰').slice(0, 40),
      expiresAt: Date.now() + this.config.approvalTimeoutMs,
    };
    return options;
  }

  /** 2단계: 새 패스키 확인 후, PRF 열쇠를 받기 위한 인증 옵션을 만든다. */
  async finishRegistration({ response }) {
    const e = this.#activeEnrollment('register');
    const cred = await this.webauthn.verifyRegistration({ response, challenge: e.challenge });
    e.credential = { ...cred, prfSalt: randomBytesB64url() };
    e.step = 'prf';
    e.challenge = randomBytesB64url();
    return this.webauthn.authenticationOptions({
      challenge: e.challenge,
      devices: [e.credential],
      prfSalts: { [e.credential.credentialId]: { first: e.credential.prfSalt } },
    });
  }

  /** 3단계: 새 기기 지문으로 PRF 열쇠를 받아 마스터 비밀번호를 잠그고 저장한다. */
  async finishEnrollment({ response, prf }) {
    const e = this.#activeEnrollment('prf');
    if (response?.id !== e.credential.credentialId) throw new Error('방금 등록한 기기가 아닙니다');
    if (!prf) {
      this.enrollment = null;
      throw new Error('이 기기는 PRF(지문 열쇠)를 지원하지 않습니다');
    }
    const { newCounter } = await this.webauthn.verifyAuthentication({
      response,
      challenge: e.challenge,
      device: e.credential,
    });
    const key = deriveKey(toBuffer(prf), e.credential.prfSalt);
    try {
      const sealed = sealSecret(e.masterPassword, key, e.credential.credentialId);
      // 같은 PRF로 다시 열리는지 바로 확인
      if (openSecret(sealed, key, e.credential.credentialId) !== e.masterPassword) {
        throw new Error('잠금 확인 실패');
      }
      this.devices.add({
        credentialId: e.credential.credentialId,
        publicKey: e.credential.publicKey,
        counter: newCounter,
        transports: e.credential.transports,
        prfSalt: e.credential.prfSalt,
        sealed,
        name: e.deviceName,
      });
      return this.devices.summary();
    } finally {
      wipe(key);
      this.enrollment = null;
    }
  }

  #activeEnrollment(step) {
    const e = this.enrollment;
    if (!e || e.step !== step) throw new Error('진행 중인 기기 등록이 없습니다');
    if (Date.now() > e.expiresAt) {
      this.enrollment = null;
      throw new Error('기기 등록 시간이 지났습니다. 처음부터 다시 해 주세요');
    }
    return e;
  }

  /** 기기 삭제용 승인 옵션 (남은 등록 기기 중 아무 것으로나 지문 승인). */
  async removalOptions() {
    const challenge = randomBytesB64url();
    this.removal = { challenge, expiresAt: Date.now() + this.config.approvalTimeoutMs };
    const devices = this.devices.list();
    const prfSalts = Object.fromEntries(devices.map((d) => [d.credentialId, { first: d.prfSalt }]));
    return this.webauthn.authenticationOptions({ challenge, devices, prfSalts });
  }

  /** 등록된 기기 지문 승인으로 기기를 지운다 (분실한 폰을 다른 폰으로 지울 때). */
  async removeWithDevice(targetId, { response, prf }) {
    const r = this.removal;
    this.removal = null;
    if (!r || Date.now() > r.expiresAt) throw new Error('삭제 승인 시간이 지났습니다');
    await this.#unlockWithDevice(r.challenge, response, prf);
    this.devices.remove(targetId);
    return this.devices.summary();
  }

  /** 등록된 폰을 모두 잃어버렸을 때: 마스터 비밀번호로 확인하고 지운다. */
  async removeWithMasterPassword(targetId, masterPassword) {
    await this.bw.withUnlocked(masterPassword, async () => {});
    this.devices.remove(targetId);
    return this.devices.summary();
  }
}

function wipeFields(fields) {
  for (const k of Object.keys(fields)) fields[k] = null;
}

function safeMessage(e) {
  const m = String(e?.message || '');
  // Bitwarden 실패 문구 등 알려진 형식만 그대로, 나머지는 일반 문구
  if (/^(bw |Bitwarden|금고|이 기기|등록|승인|사이트)/.test(m)) return m.slice(0, 200);
  return '처리 중 오류가 났습니다';
}

