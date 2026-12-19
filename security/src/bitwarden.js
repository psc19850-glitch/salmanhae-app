// Bitwarden 공식 CLI(bw) 호출. 문서: https://bitwarden.com/help/cli/
// - 금고 열기: bw unlock --passwordenv <변수> --raw  → 세션 키
// - 세션 키는 BW_SESSION 환경변수로만 넘긴다(명령줄 인자에 남기지 않기 위해).
// - 끝나면 반드시 bw lock.
import { spawn } from 'node:child_process';

export class BitwardenError extends Error {}

/** 기본 실행기: 셸 없이 bw를 실행하고 stdout을 돌려준다. */
export function makeRunner(bwPath) {
  if (/\.(cmd|bat)$/i.test(bwPath)) {
    throw new BitwardenError(
      'bw.cmd 대신 Bitwarden 공식 단독 실행 파일(bw.exe)의 경로를 SALMANHAE_BW_PATH에 지정해 주세요',
    );
  }
  return function run(args, { env = {}, timeoutMs = 60_000 } = {}) {
    return new Promise((resolve, reject) => {
      const child = spawn(bwPath, args, {
        env: { ...process.env, ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      const out = [];
      const err = [];
      const timer = setTimeout(() => child.kill(), timeoutMs);
      child.stdout.on('data', (d) => out.push(d));
      child.stderr.on('data', (d) => err.push(d));
      child.on('error', (e) => {
        clearTimeout(timer);
        reject(new BitwardenError(`bw 실행 실패: ${e.code || e.message}`));
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        const stdout = Buffer.concat(out).toString('utf8');
        if (code === 0) return resolve(stdout);
        // stderr에는 비밀값이 없지만, 그래도 첫 줄만 짧게 남긴다.
        const first = Buffer.concat(err).toString('utf8').split('\n')[0].slice(0, 200);
        reject(new BitwardenError(`bw ${args[0]} 실패(${code}): ${first}`));
      });
    });
  };
}

export class Bitwarden {
  constructor(run) {
    this.run = run;
  }

  async status() {
    const s = JSON.parse(await this.run(['status']));
    return s.status; // unauthenticated | locked | unlocked
  }

  /** 마스터 비밀번호로 금고를 열고, 세션 키로 작업한 뒤 반드시 잠근다. */
  async withUnlocked(masterPassword, fn) {
    const st = await this.status();
    if (st === 'unauthenticated') {
      throw new BitwardenError('Bitwarden CLI에 먼저 로그인해 주세요 (bw login)');
    }
    const session = (
      await this.run(['unlock', '--passwordenv', 'SALMANHAE_BW_PW', '--raw'], {
        env: { SALMANHAE_BW_PW: masterPassword },
      })
    ).trim();
    if (!session) throw new BitwardenError('금고를 열지 못했습니다');
    const env = { BW_SESSION: session };
    const api = {
      sync: () => this.run(['sync'], { env }),
      listItemsByUrl: async (host) =>
        JSON.parse(await this.run(['list', 'items', '--url', host], { env })),
      findItemByName: async (name) => {
        const items = JSON.parse(await this.run(['list', 'items', '--search', name], { env }));
        return items.find((i) => i.name === name) || null;
      },
      generatePassword: async () =>
        (await this.run(['generate', '-ulns', '--length', '20'], { env })).trim(),
      createItem: async (item) => {
        // bw encode와 같은 base64 인코딩 (문서의 get template → encode → create 흐름)
        const encoded = Buffer.from(JSON.stringify(item), 'utf8').toString('base64');
        return JSON.parse(await this.run(['create', 'item', encoded], { env }));
      },
      totp: async (id) => (await this.run(['get', 'totp', id], { env })).trim(),
    };
    try {
      return await fn(api);
    } finally {
      try {
        await this.run(['lock'], { env });
      } catch {
        // 잠금 실패는 다음 호출 때 status로 드러난다
      }
    }
  }
}
