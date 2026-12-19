// 금고 지기의 채우기 작업을 native messaging 호스트에서 받아 지금 탭에 채운다.
// 값은 페이지 입력칸에만 넣고, 호스트에는 상태와 채운 칸 수만 돌려준다.
import { fillPage } from './fill.js';

const HOST_NAME = 'com.salmanhae.vault_keeper';
let port = null;

function connect() {
  port = chrome.runtime.connectNative(HOST_NAME);
  port.onMessage.addListener(onJob);
  port.onDisconnect.addListener(() => {
    port = null;
    setTimeout(connect, 5000);
  });
}

function hostMatches(requested, candidate) {
  const a = requested.toLowerCase();
  const b = candidate.toLowerCase();
  return b === a || b.endsWith(`.${a}`);
}

async function onJob(job) {
  if (!job || job.type !== 'fill') return;
  let result = { id: job.id, status: 'error', filled: 0 };
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const url = tab?.url ? new URL(tab.url) : null;
    if (!url || url.protocol !== 'https:' && url.hostname !== 'localhost' || !hostMatches(job.host, url.hostname)) {
      result.status = 'tab_mismatch';
    } else {
      const [res] = await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: false },
        func: fillPage,
        args: [job.mode, job.fields],
      });
      const n = res?.result ?? 0;
      result = { id: job.id, status: n > 0 ? 'filled' : 'no_fields', filled: n };
    }
  } catch {
    result.status = 'error';
  } finally {
    job.fields = null;
  }
  port?.postMessage({ type: 'result', ...result });
}

chrome.runtime.onStartup.addListener(() => {});
connect();
