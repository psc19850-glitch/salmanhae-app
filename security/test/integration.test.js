// 승인 페이지 서버, 확장 연결(native host), 에이전트 도구(MCP)를 실제로 띄워 보는 테스트.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ApprovalBook } from '../src/approvals.js';
import { loadConfig } from '../src/config.js';
import { DeviceStore } from '../src/device-store.js';
import { FillBridge } from '../src/fill-bridge.js';
import { createHttpServer } from '../src/http-server.js';
import { Keeper } from '../src/keeper.js';
import { buildMcpServer } from '../src/mcp.js';
import { makeWebAuthn } from '../src/webauthn.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FakeBitwarden } from './helpers/fake-bitwarden.js';
import { SoftAuthenticator } from './helpers/soft-authenticator.js';
import { MP, waitFor } from './setup.js';

const port = 20000 + Math.floor(Math.random() * 20000);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vk-int-'));
const env = { SALMANHAE_DATA_DIR: dataDir, SALMANHAE_PORT: String(port) };
const config = { ...loadConfig(env), approvalTimeoutMs: 5000, fillTimeoutMs: 5000 };
const token = crypto.randomBytes(16).toString('base64url');
fs.writeFileSync(path.join(dataDir, 'bridge-token'), token);
const bridge = new FillBridge({ timeoutMs: config.fillTimeoutMs });
const notified = [];
const bw = new FakeBitwarden({
  masterPassword: MP,
  items: [{ id: 'i1', type: 1, name: 'ex', login: { username: 'me', password: 'pw-123', uris: [{ uri: 'https://example.com' }] } }],
});
const keeper = new Keeper({
  config,
  devices: new DeviceStore(dataDir),
  approvals: new ApprovalBook({ timeoutMs: config.approvalTimeoutMs }),
  webauthn: makeWebAuthn(config),
  bitwarden: bw,
  bridge,
  notify: (url) => notified.push(url.split('#')[1]),
});
const http = createHttpServer({ config, keeper, bridge, bridgeToken: token });
const phone = new SoftAuthenticator({ origin: config.origin, rpID: config.rpID });
const base = `http://127.0.0.1:${port}`;

const post = (p, body, headers = {}) =>
  fetch(base + p, {
    method: 'POST',
    headers: { Host: `localhost:${port}`, Origin: config.origin, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

before(async () => {
  await http.listen();
});
after(async () => {
  await http.close();
});

test('다른 Host·Origin에서 온 요청은 막는다', async () => {
  // fetch는 Host 헤더를 바꿀 수 없어서 http 모듈로 직접 보낸다
  const raw = (headers) =>
    new Promise((resolve) => {
      import('node:http').then(({ request }) => {
        const req = request({ host: '127.0.0.1', port, path: '/api/devices/list', method: 'POST', headers }, (res) => resolve(res.statusCode));
        req.end('{}');
      });
    });
  assert.equal(await raw({ Host: `evil.com:${port}`, Origin: config.origin }), 421);
  assert.equal(await raw({ Host: `localhost:${port}`, Origin: 'https://evil.com' }), 403);
  assert.equal(await raw({ Host: `localhost:${port}`, Origin: config.origin }), 200);
  assert.equal(await raw({ Host: `localhost:${port}` }), 403);
});

test('승인 페이지 API로 기기 등록 (최초 1회 마스터 비밀번호)', async () => {
  const send = (p, b) => new Promise((resolve, reject) => {
    import('node:http').then(({ request }) => {
      const data = JSON.stringify(b);
      const req = request({ host: '127.0.0.1', port, path: p, method: 'POST', headers: { Host: `localhost:${port}`, Origin: config.origin, 'Content-Type': 'application/json' } }, (res) => {
        const c = [];
        res.on('data', (d) => c.push(d));
        res.on('end', () => {
          const j = JSON.parse(Buffer.concat(c).toString());
          res.statusCode === 200 ? resolve(j) : reject(new Error(j.error));
        });
      });
      req.end(data);
    });
  });
  const s1 = await send('/api/devices/enroll/start', { masterPassword: MP, deviceName: '테스트 폰' });
  const s2 = await send('/api/devices/enroll/register', { response: phone.create(s1.options) });
  const s3 = await send('/api/devices/enroll/finish', phone.get(s2.options));
  assert.equal(s3.devices.length, 1);
  assert.equal(s3.devices[0].name, '테스트 폰');
  globalThis.__send = send;
});

test('확장 연결 API는 토큰이 없으면 막는다', async () => {
  const { request } = await import('node:http');
  const code = await new Promise((resolve) => {
    request({ host: '127.0.0.1', port, path: '/bridge/next', headers: { Host: `localhost:${port}` } }, (res) => resolve(res.statusCode)).end();
  });
  assert.equal(code, 403);
});

test('전체 흐름: 에이전트 도구 → 지문 승인 → native host → 확장 채움 → 상태만 반환', async () => {
  // 1) Chrome 대신 native host를 직접 띄우고, 확장처럼 메시지를 주고받는다
  const host = spawn(process.execPath, [path.resolve('native-host/host.js')], {
    env: { ...process.env, ...env },
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const fromHost = [];
  let buf = Buffer.alloc(0);
  host.stdout.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 4 && buf.length >= 4 + buf.readUInt32LE(0)) {
      const len = buf.readUInt32LE(0);
      const msg = JSON.parse(buf.subarray(4, 4 + len).toString());
      buf = buf.subarray(4 + len);
      fromHost.push(msg);
      // 확장 역할: 채웠다고 답한다
      const body = Buffer.from(JSON.stringify({ type: 'result', id: msg.id, status: 'filled', filled: 2 }));
      const head = Buffer.alloc(4);
      head.writeUInt32LE(body.length);
      host.stdin.write(Buffer.concat([head, body]));
    }
  });

  // 2) 에이전트 쪽: MCP 클라이언트로 도구 호출
  const server = buildMcpServer(keeper);
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(ct);
  const tools = (await client.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(tools, ['fill_login', 'fill_signup', 'list_devices']);

  const call = client.callTool({ name: 'fill_login', arguments: { site: 'example.com' } });

  // 3) 사람 쪽: 승인 페이지에서 휴대폰 지문
  const id = await waitFor(() => notified.at(-1), 3000);
  const { options, what } = await globalThis.__send('/api/approval/options', { id });
  assert.deepEqual(what, { action: 'login', host: 'example.com' });
  await globalThis.__send('/api/approval/verify', { id, ...phone.get(options) });

  const res = await call;
  host.kill();
  const text = res.content[0].text;
  assert.deepEqual(JSON.parse(text), { status: 'filled', meaning: '채웠음', filled_fields: 2 });
  assert.ok(!text.includes('pw-123'));
  assert.equal(fromHost[0].fields.password, 'pw-123'); // 값은 확장까지만 간다
  await client.close();
});
