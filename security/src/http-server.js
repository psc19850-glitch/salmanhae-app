// localhost 전용 웹 서버: 승인 페이지, 기기 관리 페이지, 확장 연결(bridge) API.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const STATIC = {
  '/approve.html': 'text/html; charset=utf-8',
  '/devices.html': 'text/html; charset=utf-8',
  '/client.js': 'text/javascript; charset=utf-8',
  '/style.css': 'text/css; charset=utf-8',
};
const MAX_BODY = 64 * 1024;

export function createHttpServer({ config, keeper, bridge, bridgeToken }) {
  const expectedHost = `localhost:${config.port}`;

  const server = http.createServer(async (req, res) => {
    try {
      // DNS 리바인딩 방지: Host 헤더가 정확히 localhost:포트일 때만 응답
      if (req.headers.host !== expectedHost) return send(res, 421, { error: 'bad host' });
      const url = new URL(req.url, config.origin);

      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(302, { Location: '/devices.html' });
        return res.end();
      }
      if (req.method === 'GET' && STATIC[url.pathname]) {
        const body = fs.readFileSync(path.join(PUBLIC_DIR, url.pathname.slice(1)));
        res.writeHead(200, {
          'Content-Type': STATIC[url.pathname],
          'Cache-Control': 'no-store',
          'Content-Security-Policy':
            "default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'",
          'X-Frame-Options': 'DENY',
        });
        return res.end(body);
      }

      if (url.pathname.startsWith('/bridge/')) return handleBridge(req, res, url);
      if (url.pathname.startsWith('/api/')) {
        // 페이지 API는 같은 출처에서 온 POST만 받는다
        if (req.method !== 'POST' || req.headers.origin !== config.origin) {
          return send(res, 403, { error: 'forbidden' });
        }
        const body = await readJson(req);
        return send(res, 200, await handleApi(url.pathname, body));
      }
      send(res, 404, { error: 'not found' });
    } catch (e) {
      send(res, 400, { error: String(e?.message || 'error').slice(0, 200) });
    }
  });

  async function handleApi(pathname, body) {
    switch (pathname) {
      case '/api/approval/options': {
        const r = await keeper.approvalOptions(String(body.id || ''));
        if (!r) throw new Error('없거나 끝난 승인 요청입니다');
        return r;
      }
      case '/api/approval/verify':
        await keeper.approve(String(body.id || ''), { response: body.response, prf: body.prf });
        return { ok: true };
      case '/api/approval/deny':
        keeper.deny(String(body.id || ''));
        return { ok: true };
      case '/api/devices/list':
        return { devices: keeper.listDevices(), max: config.maxDevices };
      case '/api/devices/enroll/start':
        return {
          options: await keeper.startEnrollment({
            masterPassword: String(body.masterPassword || ''),
            deviceName: String(body.deviceName || ''),
          }),
        };
      case '/api/devices/enroll/register':
        return { options: await keeper.finishRegistration({ response: body.response }) };
      case '/api/devices/enroll/finish':
        return { devices: await keeper.finishEnrollment({ response: body.response, prf: body.prf }) };
      case '/api/devices/remove/options':
        return { options: await keeper.removalOptions() };
      case '/api/devices/remove/with-device':
        return {
          devices: await keeper.removeWithDevice(String(body.target || ''), {
            response: body.response,
            prf: body.prf,
          }),
        };
      case '/api/devices/remove/with-master-password':
        return {
          devices: await keeper.removeWithMasterPassword(
            String(body.target || ''),
            String(body.masterPassword || ''),
          ),
        };
      default:
        throw new Error('unknown api');
    }
  }

  async function handleBridge(req, res, url) {
    if (req.headers.authorization !== `Bearer ${bridgeToken}` || req.headers.origin) {
      return send(res, 403, { error: 'forbidden' });
    }
    if (req.method === 'GET' && url.pathname === '/bridge/next') {
      const job = await bridge.next();
      return send(res, 200, { job });
    }
    if (req.method === 'POST' && url.pathname === '/bridge/result') {
      const body = await readJson(req);
      bridge.result(String(body.id || ''), { status: body.status, filled: body.filled });
      return send(res, 200, { ok: true });
    }
    send(res, 404, { error: 'not found' });
  }

  return {
    listen() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(config.port, '127.0.0.1', () => resolve(server));
      });
    },
    close() {
      return new Promise((resolve) => server.close(() => resolve()));
    },
    server,
  };
}

function send(res, code, obj) {
  if (res.headersSent) return;
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new Error('bad json'));
      }
    });
    req.on('error', reject);
  });
}
