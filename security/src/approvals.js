// 승인 요청 관리. 요청마다 새 challenge를 만들고, 한 번만, 제한 시간 안에만 쓸 수 있다.
import crypto from 'node:crypto';

export class ApprovalTimeoutError extends Error {}
export class ApprovalDeniedError extends Error {}

export class ApprovalBook {
  constructor({ timeoutMs = 120_000 } = {}) {
    this.timeoutMs = timeoutMs;
    this.pending = new Map();
  }

  /**
   * @param {object} what 화면에 보여 줄 내용 { action, host }
   * @returns {{ id, challenge, promise }}
   */
  open(what) {
    const id = crypto.randomBytes(16).toString('base64url');
    const challenge = crypto.randomBytes(32).toString('base64url');
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const timer = setTimeout(() => {
      if (this.pending.delete(id)) reject(new ApprovalTimeoutError('승인 시간이 지났습니다'));
    }, this.timeoutMs);
    this.pending.set(id, { id, challenge, what, resolve, reject, timer, createdAt: Date.now() });
    return { id, challenge, promise };
  }

  /** 승인 페이지가 화면에 보여 줄 정보 (challenge 포함, 비밀값 없음). */
  peek(id) {
    const p = this.pending.get(id);
    if (!p) return null;
    return { id: p.id, challenge: p.challenge, what: p.what };
  }

  /** 승인 완료. 한 번 쓰면 사라진다. */
  settle(id, result) {
    const p = this.pending.get(id);
    if (!p) return false;
    this.pending.delete(id);
    clearTimeout(p.timer);
    p.resolve(result);
    return true;
  }

  deny(id, reason = '사용자가 거절했습니다') {
    const p = this.pending.get(id);
    if (!p) return false;
    this.pending.delete(id);
    clearTimeout(p.timer);
    p.reject(new ApprovalDeniedError(reason));
    return true;
  }
}
