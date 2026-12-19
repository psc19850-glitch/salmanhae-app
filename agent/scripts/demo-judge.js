'use strict';
// 아토덤 13건 데이터로 판정 결과를 사람이 읽기 좋게 출력: npm run demo
const { recommend } = require('../src/judge');
const fx = require('../fixtures/atoderm-2026-12-18.json');
const byId = Object.fromEntries(fx.listings.map((l) => [l.id, l]));
const r = recommend(fx.listings);
const won = (n) => n.toLocaleString('ko-KR') + '원';
console.log('살만해요! (공식 유통 · 사용기한 6개월 이상 · 100ml당 실구매가 순)');
r.picks.forEach((p, i) => {
  const l = byId[p.id];
  console.log(`${i + 1}. ${l.mall} ${l.seller} — ${l.name} · 100ml당 ${won(p.per100)} · 사용기한 ${l.expiry}` +
    (p.warnings.length ? ` · 주의: ${p.warnings.join(', ')}` : ''));
});
console.log('\n제외');
for (const e of r.excluded) console.log(`- ${byId[e.id].mall} ${byId[e.id].name}: ${e.reason}`);
