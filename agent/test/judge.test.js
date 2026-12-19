'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const j = require('../src/judge');
const fx = require('../fixtures/atoderm-2026-12-18.json');

test('아토덤 13건: 100ml당 단가가 데모에 적힌 값과 모두 같다', () => {
  for (const l of fx.listings) {
    assert.equal(j.per100(l), l.demoPer100, `${l.id} (${l.name})`);
  }
});

test('아토덤 13건: 추천 3곳이 데모의 "살만해요!" 3곳과 같은 순서다', () => {
  const r = j.recommend(fx.listings);
  assert.deepEqual(r.picks.map((p) => p.id), fx.demoBestIds);
});

test('아토덤: 고시 부족·병행은 기본 추천에서 빠지고 이유가 남는다', () => {
  const r = j.recommend(fx.listings);
  const why = Object.fromEntries(r.excluded.map((e) => [e.id, e.reason]));
  assert.match(why['oy-A000000171829'], /고시 정보 부족/);
  assert.match(why['gm-1649286838'], /병행/);
  assert.match(why['11st-1995548887'], /병행/);
});

test('병행 포함 설정을 켜면 병행수입 2개(100ml당 4,885원)가 2위로 들어온다', () => {
  const r = j.recommend(fx.listings, { includeParallel: true });
  assert.equal(r.picks[1].id, 'gm-1649286838');
});

test('배송비를 모르는 나오스 공식몰은 경고가 붙는다', () => {
  const r = j.recommend(fx.listings, { top: 99 });
  const naos = r.picks.find((p) => p.id === 'naos-official');
  assert.ok(naos.warnings.some((w) => /배송비/.test(w)));
});

test('배송비 별도면 더해서 계산한다', () => {
  const l = { price: 20000, priceIncludesShipping: false, shippingFee: 3000, unitVolumeMl: 200, units: 1 };
  assert.equal(j.per100(l), 11500);
});

test('상품명에서 용량·개수 읽기', () => {
  assert.deepEqual(j.parseVolume('아토덤 인텐시브 밤 500ml · 2개팩'), { unitVolume: 500, unit: 'ml', units: 2 });
  assert.deepEqual(j.parseVolume('수분크림 50g x 3'), { unitVolume: 50, unit: 'g', units: 3 });
  assert.deepEqual(j.parseVolume('아토덤 인텐시브 밤 500ml · 단품'), { unitVolume: 500, unit: 'ml', units: 1 });
  assert.equal(j.parseVolume('용량 표기 없음').unitVolume, null);
});

test('사용기한 원문 해석', () => {
  assert.deepEqual(j.parseExpiry('2029.02.01'), { kind: 'date', year: 2029, month: 2, day: 1, atLeast: false });
  assert.deepEqual(j.parseExpiry('2028.12 이후'), { kind: 'date', year: 2028, month: 12, day: null, atLeast: true });
  assert.deepEqual(j.parseExpiry('2029년 3월'), { kind: 'date', year: 2029, month: 3, day: null, atLeast: false });
  assert.deepEqual(j.parseExpiry('개봉 후 12개월'), { kind: 'pao', months: 12 });
  assert.deepEqual(j.parseExpiry('확인 안 함'), { kind: 'unknown' });
  assert.deepEqual(j.parseExpiry('2029.13'), { kind: 'unknown' });
});

test('남은 개월 수와 기한 임박 제외', () => {
  assert.equal(j.monthsLeft('2029.02.01', '2026-12-18'), 25);
  assert.equal(j.monthsLeft('2027.03', '2026-12-18'), 2);
  const r = j.recommend([
    { id: 'old', badge: 'official', price: 10000, shippingFee: 0, unitVolumeMl: 100, units: 1, expiry: '2027.03', checkedAt: '2026-12-18' },
    { id: 'new', badge: 'official', price: 12000, shippingFee: 0, unitVolumeMl: 100, units: 1, expiry: '2028.12', checkedAt: '2026-12-18' }
  ]);
  assert.deepEqual(r.picks.map((p) => p.id), ['new']);
  assert.match(r.excluded[0].reason, /2개월 남음/);
});

test('유통경로 배지 정하기', () => {
  assert.equal(j.deriveBadge({ overseasDirect: true, importer: 'A', origin: '독일' }), 'parallel');
  assert.equal(j.deriveBadge({ importer: '상세페이지 참조', origin: '프랑스' }), 'insufficient');
  assert.equal(j.deriveBadge({ importer: '나오스코리아(유)', origin: '프랑스', officialImporters: ['나오스코리아'] }), 'official');
  assert.equal(j.deriveBadge({ importer: '다른수입사', origin: '프랑스', officialImporters: ['나오스코리아'] }), 'parallel');
});
