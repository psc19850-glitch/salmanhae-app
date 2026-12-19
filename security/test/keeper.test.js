import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MP, enroll, fakeExtension, makeKit, newPhone, waitFor } from './setup.js';

const LOGIN_ITEM = {
  id: 'i1',
  type: 1,
  name: 'example',
  login: { username: 'me@example.com', password: 'S3cret-Value!', uris: [{ uri: 'https://example.com/login' }] },
};

async function approveWith(kit, phone, mutate) {
  const req = await waitFor(() => kit.notified.at(-1));
  const { options, what } = await kit.keeper.approvalOptions(req.id);
  const a = phone.get(options);
  if (mutate) mutate(a);
  await kit.keeper.approve(req.id, a);
  return what;
}

test('등록된 휴대폰 지문으로 승인하면 채우고, 에이전트에게는 상태만 돌려준다', async () => {
  const kit = makeKit({ items: [structuredClone(LOGIN_ITEM)] });
  const phone = newPhone(kit.config);
  await enroll(kit.keeper, phone);
  const ext = fakeExtension(kit.bridge);

  const p = kit.keeper.fillLogin('https://www.example.com/');
  const what = await approveWith(kit, phone);
  const result = await p;
  ext.stop();

  assert.deepEqual(what, { action: 'login', host: 'www.example.com' });
  assert.equal(result.status, 'filled');
  // 값은 확장에만 가고
  assert.equal(ext.jobs[0].fields.password, 'S3cret-Value!');
  assert.equal(ext.jobs[0].host, 'www.example.com');
  // 에이전트 결과에는 없다
  assert.ok(!JSON.stringify(result).includes('S3cret'));
  assert.ok(!JSON.stringify(result).includes('me@example.com'));
  // 금고는 열었다가 반드시 다시 잠근다
  assert.equal(kit.bw.unlockCount, 2); // 등록 확인 1 + 채우기 1
  assert.equal(kit.bw.lockCount, 2);
});

test('등록 안 된 휴대폰은 지문을 대도 승인되지 않는다', async () => {
  const kit = makeKit({ items: [structuredClone(LOGIN_ITEM)] });
  await enroll(kit.keeper, newPhone(kit.config));
  const stranger = newPhone(kit.config);

  const p = kit.keeper.fillLogin('example.com');
  await assert.rejects(approveWith(kit, stranger), /등록되지 않은 기기/);
  kit.keeper.deny(kit.notified.at(-1).id);
  assert.equal((await p).status, 'denied');
  assert.equal(kit.bw.unlockCount, 1); // 등록 때만
});

test('PRF 열쇠가 틀리면(다른 값) 금고를 열지 못한다', async () => {
  const kit = makeKit({ items: [structuredClone(LOGIN_ITEM)] });
  const phone = newPhone(kit.config);
  await enroll(kit.keeper, phone);
  const p = kit.keeper.fillLogin('example.com');
  await assert.rejects(
    approveWith(kit, phone, (a) => (a.prf = Buffer.alloc(32, 7).toString('base64url'))),
    /열쇠로 금고를 열 수 없습니다/,
  );
  kit.keeper.deny(kit.notified.at(-1).id);
  assert.equal((await p).status, 'denied');
});

test('지문(사용자 확인) 없이 누른 승인은 거부된다', async () => {
  const kit = makeKit({ items: [structuredClone(LOGIN_ITEM)] });
  const phone = newPhone(kit.config);
  await enroll(kit.keeper, phone);
  phone.userVerified = false;
  const p = kit.keeper.fillLogin('example.com');
  await assert.rejects(approveWith(kit, phone));
  kit.keeper.deny(kit.notified.at(-1).id);
  assert.equal((await p).status, 'denied');
});

test('한 번 쓴 승인은 다시 쓸 수 없다', async () => {
  const kit = makeKit({ items: [structuredClone(LOGIN_ITEM)] });
  const phone = newPhone(kit.config);
  await enroll(kit.keeper, phone);
  const ext = fakeExtension(kit.bridge);
  const p = kit.keeper.fillLogin('example.com');
  const req = await waitFor(() => kit.notified.at(-1));
  const { options } = await kit.keeper.approvalOptions(req.id);
  const a = phone.get(options);
  await kit.keeper.approve(req.id, a);
  await p;
  ext.stop();
  await assert.rejects(kit.keeper.approve(req.id, a), /없거나 끝난/);
});

test('승인하지 않으면 시간이 지나 timeout', async () => {
  const kit = makeKit({ approvalTimeoutMs: 100 });
  await enroll(kit.keeper, newPhone(kit.config));
  assert.equal((await kit.keeper.fillLogin('example.com')).status, 'timeout');
});

test('등록된 기기가 없으면 아예 승인 요청을 만들지 않는다', async () => {
  const kit = makeKit();
  assert.equal((await kit.keeper.fillLogin('example.com')).status, 'no_device');
  assert.equal(kit.notified.length, 0);
});

test('저장된 항목이 없는 사이트는 not_found, 확장이 없으면 no_extension', async () => {
  const kit = makeKit({ items: [structuredClone(LOGIN_ITEM)] });
  const phone = newPhone(kit.config);
  await enroll(kit.keeper, phone);

  let p = kit.keeper.fillLogin('other.com');
  await approveWith(kit, phone);
  assert.equal((await p).status, 'not_found');

  p = kit.keeper.fillLogin('example.com');
  await approveWith(kit, phone);
  assert.equal((await p).status, 'no_extension');
});

test('비슷한 가짜 주소에는 채우지 않는다', async () => {
  const kit = makeKit({
    items: [{ ...structuredClone(LOGIN_ITEM), login: { ...LOGIN_ITEM.login, uris: [{ uri: 'https://example.com.evil.net' }] } }],
  });
  const phone = newPhone(kit.config);
  await enroll(kit.keeper, phone);
  const p = kit.keeper.fillLogin('example.com');
  await approveWith(kit, phone);
  assert.equal((await p).status, 'not_found');
});

test('회원가입: 새 비밀번호를 먼저 금고에 저장하고 채운다', async () => {
  const kit = makeKit({
    items: [{ id: 'id1', type: 4, name: '살만해 신원', identity: { email: 'me@mail.com', firstName: '길동', lastName: '홍', phone: '010-0000-0000' } }],
  });
  const phone = newPhone(kit.config);
  await enroll(kit.keeper, phone);
  const ext = fakeExtension(kit.bridge, { filled: 5 });

  const p = kit.keeper.fillSignup('shop.example.com');
  await approveWith(kit, phone);
  const r = await p;
  ext.stop();
  assert.equal(r.status, 'filled');
  assert.equal(kit.bw.created.length, 1);
  assert.equal(kit.bw.created[0].login.uris[0].uri, 'https://shop.example.com');
  assert.equal(kit.bw.created[0].login.username, 'me@mail.com');
  assert.equal(ext.jobs[0].fields.password, kit.bw.created[0].login.password);
  assert.equal(ext.jobs[0].fields.name, '홍길동');
  assert.ok(!JSON.stringify(r).includes('Gen3rated'));

  // 같은 사이트에 다시 가입하려 하면 막는다
  const p2 = kit.keeper.fillSignup('shop.example.com');
  await approveWith(kit, phone);
  assert.equal((await p2).status, 'already_exists');
});

test('기기는 최대 3대, 틀린 마스터 비밀번호로는 등록 불가', async () => {
  const kit = makeKit();
  await assert.rejects(enroll(kit.keeper, newPhone(kit.config), { mp: 'wrong' }), /Invalid master password/);
  for (let i = 0; i < 3; i += 1) await enroll(kit.keeper, newPhone(kit.config), { name: `폰${i}` });
  assert.equal(kit.devices.count(), 3);
  await assert.rejects(enroll(kit.keeper, newPhone(kit.config)), /최대 3대/);
});

test('잃어버린 폰은 다른 등록 폰 지문으로 지우고, 지운 폰은 더 이상 승인 못 한다', async () => {
  const kit = makeKit({ items: [structuredClone(LOGIN_ITEM)] });
  const lost = newPhone(kit.config);
  const other = newPhone(kit.config);
  await enroll(kit.keeper, lost, { name: '잃어버린 폰' });
  await enroll(kit.keeper, other, { name: '남은 폰' });

  const opts = await kit.keeper.removalOptions();
  const left = await kit.keeper.removeWithDevice(lost.id, other.get(opts));
  assert.deepEqual(left.map((d) => d.name), ['남은 폰']);

  const p = kit.keeper.fillLogin('example.com');
  await assert.rejects(approveWith(kit, lost), /등록되지 않은 기기/);
  kit.keeper.deny(kit.notified.at(-1).id);
  assert.equal((await p).status, 'denied');
});

test('폰을 모두 잃어버렸을 때는 마스터 비밀번호로 지우고 새로 등록한다', async () => {
  const kit = makeKit();
  const lost = newPhone(kit.config);
  await enroll(kit.keeper, lost);
  await assert.rejects(kit.keeper.removeWithMasterPassword(lost.id, 'wrong'));
  assert.deepEqual(await kit.keeper.removeWithMasterPassword(lost.id, MP), []);
  await enroll(kit.keeper, newPhone(kit.config), { name: '새 폰' });
  assert.equal(kit.devices.list()[0].name, '새 폰');
});

test('저장 파일에는 마스터 비밀번호가 평문으로 남지 않는다', async () => {
  const kit = makeKit();
  await enroll(kit.keeper, newPhone(kit.config));
  const fs = await import('node:fs');
  const raw = fs.readFileSync(`${kit.dataDir}/devices.json`, 'utf8');
  assert.ok(!raw.includes(MP));
  assert.ok(!raw.includes(Buffer.from(MP).toString('base64')));
});
