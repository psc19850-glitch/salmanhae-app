#!/usr/bin/env node
// Chrome native messaging 호스트. Chrome이 확장 요청으로 이 프로그램을 실행한다.
// 문서: https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging
// 역할: 금고 지기(localhost)에서 채우기 작업을 받아 확장에 넘기고, 결과를 돌려준다.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.SALMANHAE_PORT || 8765);
const BASE = `http://localhost:${PORT}`;
const dataDir = process.env.SALMANHAE_DATA_DIR
  || (process.platform === 'win32' && process.env.APPDATA
    ? path.join(process.env.APPDATA, 'salmanhae-security')
    : path.join(os.homedir(), '.salmanhae-security'));

function token() {
  try {
    return fs.readFileSync(path.join(dataDir, 'bridge-token'), 'utf8').trim();
  } catch {
    return null;
  }
}

// ── Chrome과의 메시지 (4바이트 길이 + JSON) ──
function send(msg) {
  const body = Buffer.from(JSON.stringify(msg), 'utf8');
  const head = Buffer.alloc(4);
  head.writeUInt32LE(body.length, 0);
  process.stdout.write(Buffer.concat([head, body]));
}

let buf = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  while (buf.length >= 4) {
    const len = buf.readUInt32LE(0);
    if (buf.length < 4 + len) break;
    const msg = JSON.parse(buf.subarray(4, 4 + len).toString('utf8'));
    buf = buf.subarray(4 + len);
    onExtensionMessage(msg).catch(() => {});
  }
});
process.stdin.on('end', () => process.exit(0));

async function onExtensionMessage(msg) {
  if (msg?.type !== 'result') return;
  const t = token();
  if (!t) return;
  await fetch(`${BASE}/bridge/result`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: msg.id, status: msg.status, filled: msg.filled }),
  });
}

async function loop() {
  for (;;) {
    const t = token();
    try {
      if (!t) throw new Error('no token');
      const r = await fetch(`${BASE}/bridge/next`, { headers: { Authorization: `Bearer ${t}` } });
      if (!r.ok) throw new Error(String(r.status));
      const { job } = await r.json();
      if (job) send({ type: 'fill', id: job.id, host: job.host, mode: job.mode, fields: job.fields });
    } catch {
      // 금고 지기가 아직 안 켜져 있으면 잠시 뒤 다시 시도
      await new Promise((res) => setTimeout(res, 3000));
    }
  }
}
loop();
