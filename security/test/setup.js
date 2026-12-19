// 테스트 공통 준비: 진짜 WebAuthn 검증 + 가짜 휴대폰 + 가짜 Bitwarden + 가짜 확장.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ApprovalBook } from '../src/approvals.js';
import { loadConfig } from '../src/config.js';
import { DeviceStore } from '../src/device-store.js';
import { FillBridge } from '../src/fill-bridge.js';
import { Keeper } from '../src/keeper.js';
import { makeWebAuthn } from '../src/webauthn.js';
import { FakeBitwarden } from './helpers/fake-bitwarden.js';
import { SoftAuthenticator } from './helpers/soft-authenticator.js';

export const MP = 'correct horse battery staple';

export function makeKit({ items = [], approvalTimeoutMs = 2000, fillTimeoutMs = 500 } = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vk-'));
  const config = {
    ...loadConfig({ SALMANHAE_DATA_DIR: dataDir }),
    approvalTimeoutMs,
    fillTimeoutMs,
  };
  const devices = new DeviceStore(dataDir, { maxDevices: config.maxDevices });
  const approvals = new ApprovalBook({ timeoutMs: approvalTimeoutMs });
  const bridge = new FillBridge({ timeoutMs: fillTimeoutMs });
  const bw = new FakeBitwarden({ masterPassword: MP, items });
  const notified = [];
  const keeper = new Keeper({
    config,
    devices,
    approvals,
    webauthn: makeWebAuthn(config),
    bitwarden: bw,
    bridge,
    notify: (url, what) => notified.push({ url, id: url.split('#')[1], ...what }),
  });
  return { config, devices, approvals, bridge, bw, keeper, notified, dataDir };
}

export function newPhone(config, opts = {}) {
  return new SoftAuthenticator({ origin: config.origin, rpID: config.rpID, ...opts });
}

export async function enroll(keeper, phone, { mp = MP, name = '폰' } = {}) {
  const regOpts = await keeper.startEnrollment({ masterPassword: mp, deviceName: name });
  const authOpts = await keeper.finishRegistration({ response: phone.create(regOpts) });
  return keeper.finishEnrollment(phone.get(authOpts));
}

/** 가짜 확장: 작업을 하나 받아서 채운 척하고, 받은 작업을 기록한다. */
export function fakeExtension(bridge, { status = 'filled', filled = 2 } = {}) {
  const jobs = [];
  let stop = false;
  (async () => {
    while (!stop) {
      const job = await bridge.next(50);
      if (job) {
        jobs.push(structuredClone(job));
        bridge.result(job.id, { status, filled });
      }
    }
  })();
  return { jobs, stop: () => (stop = true) };
}

export const tick = () => new Promise((r) => setTimeout(r, 5));

export async function waitFor(fn, ms = 1000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await tick();
  }
  throw new Error('waitFor timeout');
}
