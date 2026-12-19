#!/usr/bin/env node
// 금고 지기 실행 진입점.
//   node src/main.js          → 에이전트(Claude Code)용 MCP 서버 + 승인 페이지 서버
//   node src/main.js setup    → 기기 등록 페이지만 열기 (MCP 없이)
// stdout은 MCP 통신용이라 로그는 stderr로만 쓴다.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ApprovalBook } from './approvals.js';
import { Bitwarden, makeRunner } from './bitwarden.js';
import { loadConfig } from './config.js';
import { DeviceStore } from './device-store.js';
import { FillBridge } from './fill-bridge.js';
import { createHttpServer } from './http-server.js';
import { Keeper } from './keeper.js';
import { startMcp } from './mcp.js';
import { makeWebAuthn } from './webauthn.js';

const log = (...a) => console.error('[금고 지기]', ...a);

function openInBrowser(url) {
  // 우리 서버가 만든 주소만 연다 (사용자 입력이 섞이지 않음)
  if (!/^http:\/\/localhost:\d+\/[a-z]+\.html(#[A-Za-z0-9_-]+)?$/.test(url)) return;
  try {
    if (process.platform === 'win32') {
      spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    // 브라우저를 못 열면 주소만 로그로 남긴다
  }
}

function loadBridgeToken(dataDir) {
  const file = path.join(dataDir, 'bridge-token');
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, crypto.randomBytes(32).toString('base64url'), { mode: 0o600 });
  }
  return fs.readFileSync(file, 'utf8').trim();
}

async function main() {
  const mode = process.argv[2] || 'mcp';
  const config = loadConfig();
  const devices = new DeviceStore(config.dataDir, { maxDevices: config.maxDevices });
  const approvals = new ApprovalBook({ timeoutMs: config.approvalTimeoutMs });
  const bridge = new FillBridge({ timeoutMs: config.fillTimeoutMs });
  const keeper = new Keeper({
    config,
    devices,
    approvals,
    webauthn: makeWebAuthn(config),
    bitwarden: new Bitwarden(makeRunner(config.bwPath)),
    bridge,
    notify: (url, { action, host }) => {
      log(`승인 요청: ${action} ${host} → ${url}`);
      openInBrowser(url);
    },
  });
  const http = createHttpServer({ config, keeper, bridge, bridgeToken: loadBridgeToken(config.dataDir) });
  await http.listen();
  log(`승인 페이지 서버: ${config.origin}  (데이터: ${config.dataDir})`);

  if (mode === 'setup') {
    openInBrowser(`${config.origin}/devices.html`);
    log('기기 등록 페이지를 열었습니다. 끝나면 Ctrl+C로 닫으세요.');
    return;
  }
  await startMcp(keeper);
  log('MCP 서버 준비 완료');
}

main().catch((e) => {
  log('시작 실패:', e?.message || e);
  process.exit(1);
});
