// 금고 지기 설정. 값은 환경변수로 바꿀 수 있다.
import os from 'node:os';
import path from 'node:path';

function defaultDataDir() {
  // Windows: %APPDATA%\salmanhae-security, 그 외: ~/.salmanhae-security
  if (process.platform === 'win32' && process.env.APPDATA) {
    return path.join(process.env.APPDATA, 'salmanhae-security');
  }
  return path.join(os.homedir(), '.salmanhae-security');
}

export function loadConfig(env = process.env) {
  const port = Number(env.SALMANHAE_PORT || 8765);
  return {
    dataDir: env.SALMANHAE_DATA_DIR || defaultDataDir(),
    port,
    // WebAuthn은 localhost를 안전한 출처로 인정하므로 승인 페이지는 localhost에서만 연다.
    rpID: 'localhost',
    rpName: '살만해? 금고 지기',
    origin: `http://localhost:${port}`,
    maxDevices: 3,
    approvalTimeoutMs: Number(env.SALMANHAE_APPROVAL_TIMEOUT_MS || 120_000),
    fillTimeoutMs: Number(env.SALMANHAE_FILL_TIMEOUT_MS || 30_000),
    bwPath: env.SALMANHAE_BW_PATH || 'bw',
    // 회원가입 때 개인정보를 꺼낼 Bitwarden 신원(Identity) 항목 이름
    identityItemName: env.SALMANHAE_IDENTITY_ITEM || '살만해 신원',
  };
}
