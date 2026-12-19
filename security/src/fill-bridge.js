// 금고 지기 → (native messaging 호스트) → Chrome 확장 으로 채우기 작업을 넘기는 대기열.
// 호스트는 /bridge/next 로 작업을 가져가고 /bridge/result 로 결과만 돌려준다.
import crypto from 'node:crypto';

export class FillBridge {
  constructor({ timeoutMs = 30_000 } = {}) {
    this.timeoutMs = timeoutMs;
    this.queue = [];
    this.waiters = [];
    this.inflight = new Map();
    this.lastPollAt = 0;
  }

  /** 확장이 최근에 연결돼 있었는지 (작업 대기 중이거나 10초 안에 가져갔는지). */
  isConnected() {
    return this.waiters.length > 0 || Date.now() - this.lastPollAt < 10_000;
  }

  /**
   * @param {{host: string, mode: 'login'|'signup', fields: object}} job
   * @returns {Promise<{status: string, filled?: number}>}
   */
  fill(job) {
    const id = crypto.randomBytes(12).toString('base64url');
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.queue = this.queue.filter((j) => j.id !== id);
        this.inflight.delete(id);
        resolve({ status: 'no_extension' });
      }, this.timeoutMs);
      this.inflight.set(id, { resolve, timer });
      const item = { id, ...job };
      const w = this.waiters.shift();
      if (w) w(item);
      else this.queue.push(item);
    });
  }

  /** 호스트가 다음 작업을 기다린다(long poll). 없으면 null. */
  next(waitMs = 25_000) {
    this.lastPollAt = Date.now();
    const item = this.queue.shift();
    if (item) return Promise.resolve(item);
    return new Promise((resolve) => {
      const w = (job) => {
        clearTimeout(t);
        resolve(job);
      };
      const t = setTimeout(() => {
        this.waiters = this.waiters.filter((x) => x !== w);
        this.lastPollAt = Date.now();
        resolve(null);
      }, waitMs);
      this.waiters.push(w);
    });
  }

  /** 확장이 돌려준 결과. 값은 받지 않고 상태와 채운 칸 수만 받는다. */
  result(id, { status, filled }) {
    const f = this.inflight.get(id);
    if (!f) return false;
    this.inflight.delete(id);
    clearTimeout(f.timer);
    const allowed = ['filled', 'tab_mismatch', 'no_fields', 'error'];
    f.resolve({
      status: allowed.includes(status) ? status : 'error',
      filled: Number.isInteger(filled) ? filled : 0,
    });
    return true;
  }
}
