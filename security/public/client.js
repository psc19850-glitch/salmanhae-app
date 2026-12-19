// 승인 페이지와 기기 관리 페이지의 브라우저 쪽 코드.
// 휴대폰 지문 확인은 브라우저의 WebAuthn(패스키) 기능으로 한다.
'use strict';

const b64uToBuf = (s) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const b = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0)).buffer;
};
const bufToB64u = (buf) => {
  let s = '';
  for (const x of new Uint8Array(buf)) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

async function api(path, body) {
  const r = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || '오류');
  return j;
}

function setMsg(text, kind) {
  const el = document.getElementById('msg');
  el.textContent = text;
  el.className = kind || '';
}

// ── WebAuthn 호출 ──

async function createPasskey(o) {
  const cred = await navigator.credentials.create({
    publicKey: {
      ...o,
      challenge: b64uToBuf(o.challenge),
      user: { ...o.user, id: b64uToBuf(o.user.id) },
      excludeCredentials: (o.excludeCredentials || []).map((c) => ({ ...c, id: b64uToBuf(c.id) })),
    },
  });
  return {
    id: cred.id,
    rawId: bufToB64u(cred.rawId),
    type: cred.type,
    authenticatorAttachment: cred.authenticatorAttachment,
    clientExtensionResults: {},
    response: {
      clientDataJSON: bufToB64u(cred.response.clientDataJSON),
      attestationObject: bufToB64u(cred.response.attestationObject),
      transports: cred.response.getTransports ? cred.response.getTransports() : [],
    },
  };
}

/** 지문 확인. 서명 결과와 PRF 열쇠 값을 함께 돌려준다. */
async function getAssertion(o) {
  const evalByCredential = {};
  for (const [id, v] of Object.entries(o.extensions?.prf?.evalByCredential || {})) {
    evalByCredential[id] = { first: b64uToBuf(v.first) };
  }
  const cred = await navigator.credentials.get({
    publicKey: {
      ...o,
      challenge: b64uToBuf(o.challenge),
      allowCredentials: (o.allowCredentials || []).map((c) => ({ ...c, id: b64uToBuf(c.id) })),
      extensions: { prf: { evalByCredential } },
    },
  });
  const ext = cred.getClientExtensionResults();
  const first = ext?.prf?.results?.first;
  return {
    prf: first ? bufToB64u(first) : null,
    response: {
      id: cred.id,
      rawId: bufToB64u(cred.rawId),
      type: cred.type,
      authenticatorAttachment: cred.authenticatorAttachment,
      clientExtensionResults: {},
      response: {
        clientDataJSON: bufToB64u(cred.response.clientDataJSON),
        authenticatorData: bufToB64u(cred.response.authenticatorData),
        signature: bufToB64u(cred.response.signature),
        userHandle: cred.response.userHandle ? bufToB64u(cred.response.userHandle) : undefined,
      },
    },
  };
}

// ── 승인 페이지 ──

const ACTION_TEXT = { login: '로그인', signup: '회원가입' };

async function initApprove() {
  const id = location.hash.slice(1);
  const approveBtn = document.getElementById('approve');
  const denyBtn = document.getElementById('deny');
  let data;
  try {
    data = await api('/api/approval/options', { id });
  } catch (e) {
    setMsg(`승인 요청을 찾을 수 없습니다: ${e.message}`, 'err');
    return;
  }
  document.getElementById('action').textContent = ACTION_TEXT[data.what.action] || data.what.action;
  document.getElementById('host').textContent = data.what.host;
  approveBtn.disabled = false;
  denyBtn.disabled = false;

  approveBtn.addEventListener('click', async () => {
    approveBtn.disabled = true;
    setMsg('휴대폰에서 지문을 확인해 주세요…');
    try {
      const a = await getAssertion(data.options);
      if (!a.prf) throw new Error('이 기기에서 지문 열쇠(PRF)를 받지 못했습니다');
      await api('/api/approval/verify', { id, ...a });
      denyBtn.disabled = true;
      setMsg('승인했습니다. 이 창은 닫아도 됩니다.', 'ok');
    } catch (e) {
      approveBtn.disabled = false;
      setMsg(`승인하지 못했습니다: ${e.message}`, 'err');
    }
  });
  denyBtn.addEventListener('click', async () => {
    await api('/api/approval/deny', { id }).catch(() => {});
    approveBtn.disabled = true;
    denyBtn.disabled = true;
    setMsg('거절했습니다.', 'ok');
  });
}

// ── 기기 관리 페이지 ──

async function refreshDevices() {
  const { devices, max } = await api('/api/devices/list');
  const list = document.getElementById('devices');
  list.replaceChildren();
  for (const d of devices) {
    const li = document.createElement('li');
    const name = document.createElement('strong');
    name.textContent = d.name;
    const meta = document.createElement('span');
    meta.textContent = ` 등록 ${d.createdAt.slice(0, 10)}${d.lastUsedAt ? ` · 최근 사용 ${d.lastUsedAt.slice(0, 10)}` : ''} `;
    const byDevice = document.createElement('button');
    byDevice.textContent = '다른 등록 폰 지문으로 삭제';
    byDevice.addEventListener('click', () => removeWithDevice(d.credentialId));
    const byPw = document.createElement('button');
    byPw.textContent = '마스터 비밀번호로 삭제';
    byPw.addEventListener('click', () => removeWithPassword(d.credentialId));
    li.append(name, meta, byDevice, byPw);
    list.append(li);
  }
  document.getElementById('count').textContent = `${devices.length} / ${max}대`;
  document.getElementById('enroll').disabled = devices.length >= max;
}

async function enroll() {
  const masterPassword = document.getElementById('mp').value;
  const deviceName = document.getElementById('dname').value || '내 휴대폰';
  const btn = document.getElementById('enroll');
  btn.disabled = true;
  try {
    setMsg('마스터 비밀번호 확인 중…');
    const { options } = await api('/api/devices/enroll/start', { masterPassword, deviceName });
    document.getElementById('mp').value = '';
    setMsg('1/2 휴대폰에 패스키를 만듭니다. "휴대폰 사용"을 고르고 지문을 확인해 주세요.');
    const reg = await createPasskey(options);
    const step2 = await api('/api/devices/enroll/register', { response: reg });
    setMsg('2/2 같은 휴대폰에서 지문을 한 번 더 확인해 주세요 (열쇠 만들기).');
    const a = await getAssertion(step2.options);
    await api('/api/devices/enroll/finish', a);
    setMsg('등록했습니다.', 'ok');
  } catch (e) {
    setMsg(`등록하지 못했습니다: ${e.message}`, 'err');
  } finally {
    document.getElementById('mp').value = '';
    await refreshDevices().catch(() => {});
  }
}

async function removeWithDevice(target) {
  try {
    const { options } = await api('/api/devices/remove/options');
    setMsg('남아 있는 등록 휴대폰에서 지문을 확인해 주세요.');
    const a = await getAssertion(options);
    await api('/api/devices/remove/with-device', { target, ...a });
    setMsg('삭제했습니다.', 'ok');
  } catch (e) {
    setMsg(`삭제하지 못했습니다: ${e.message}`, 'err');
  }
  await refreshDevices().catch(() => {});
}

async function removeWithPassword(target) {
  const masterPassword = document.getElementById('mp').value;
  if (!masterPassword) {
    setMsg('위 "마스터 비밀번호" 칸에 입력한 뒤 다시 눌러 주세요.', 'err');
    return;
  }
  try {
    await api('/api/devices/remove/with-master-password', { target, masterPassword });
    setMsg('삭제했습니다.', 'ok');
  } catch (e) {
    setMsg(`삭제하지 못했습니다: ${e.message}`, 'err');
  } finally {
    document.getElementById('mp').value = '';
  }
  await refreshDevices().catch(() => {});
}

function initDevices() {
  document.getElementById('enroll').addEventListener('click', enroll);
  refreshDevices().catch((e) => setMsg(e.message, 'err'));
}

if (document.body.dataset.page === 'approve') initApprove();
if (document.body.dataset.page === 'devices') initDevices();
