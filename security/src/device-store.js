// 등록된 휴대폰 목록 (최대 3대). Bitwarden에 없는 "기기 등록"을 여기서 만든다.
// 각 기기 기록에는 그 기기 열쇠로 따로 잠근 마스터 비밀번호가 들어 있다.
import fs from 'node:fs';
import path from 'node:path';

export class DeviceLimitError extends Error {}

export class DeviceStore {
  constructor(dataDir, { maxDevices = 3 } = {}) {
    this.file = path.join(dataDir, 'devices.json');
    this.maxDevices = maxDevices;
    fs.mkdirSync(dataDir, { recursive: true });
  }

  #read() {
    if (!fs.existsSync(this.file)) return { devices: [] };
    return JSON.parse(fs.readFileSync(this.file, 'utf8'));
  }

  #write(data) {
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }

  list() {
    return this.#read().devices;
  }

  get(credentialId) {
    return this.list().find((d) => d.credentialId === credentialId) || null;
  }

  count() {
    return this.list().length;
  }

  /** 외부(에이전트·화면)에 보여도 되는 정보만. */
  summary() {
    return this.list().map((d) => ({
      credentialId: d.credentialId,
      name: d.name,
      createdAt: d.createdAt,
      lastUsedAt: d.lastUsedAt || null,
    }));
  }

  add(device) {
    const data = this.#read();
    if (data.devices.length >= this.maxDevices) {
      throw new DeviceLimitError(`기기는 최대 ${this.maxDevices}대까지만 등록할 수 있습니다`);
    }
    if (data.devices.some((d) => d.credentialId === device.credentialId)) {
      throw new Error('이미 등록된 기기입니다');
    }
    data.devices.push({ ...device, createdAt: new Date().toISOString() });
    this.#write(data);
  }

  update(credentialId, patch) {
    const data = this.#read();
    const d = data.devices.find((x) => x.credentialId === credentialId);
    if (!d) throw new Error('등록되지 않은 기기입니다');
    Object.assign(d, patch);
    this.#write(data);
  }

  remove(credentialId) {
    const data = this.#read();
    const before = data.devices.length;
    data.devices = data.devices.filter((d) => d.credentialId !== credentialId);
    if (data.devices.length === before) throw new Error('등록되지 않은 기기입니다');
    this.#write(data);
  }
}
