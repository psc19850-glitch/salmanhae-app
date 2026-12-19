'use strict';
/**
 * 판정 규칙 (기획서 docs/PLAN.md 3-2의 ⑧·⑨ 단계).
 * LLM이 아니라 이 코드가 숫자와 배지를 정한다. 같은 입력이면 항상 같은 결과.
 *
 * listing 모양:
 * {
 *   id, mall, seller, name,
 *   price,                 // 쿠폰 반영 결제가(원)
 *   priceIncludesShipping, // price에 배송비가 이미 들어 있으면 true
 *   shippingFee,           // 배송비(원). 모르면 null
 *   unitVolumeMl,          // 1개 용량(ml 또는 g)
 *   units,                 // 개수
 *   badge,                 // 'official' | 'parallel' | 'insufficient'
 *   expiry,                // 판매자가 밝힌 사용기한 원문 ("2029.02.01", "2028.12 이후", "개봉 후 12개월", "확인 안 함")
 *   checkedAt              // 조사 날짜 "YYYY-MM-DD"
 * }
 */

const BADGES = ['official', 'parallel', 'insufficient'];

/** 배송비 포함 실구매가. 배송비를 모르면 shippingUnknown=true. */
function totalPrice(l) {
  if (l.priceIncludesShipping) return { total: l.price, shippingUnknown: false };
  if (l.shippingFee == null) return { total: l.price, shippingUnknown: true };
  return { total: l.price + l.shippingFee, shippingUnknown: false };
}

/** 100ml(또는 100g)당 실구매가, 원 단위 반올림. */
function per100(l) {
  const vol = (l.unitVolumeMl || 0) * (l.units || 1);
  if (!(vol > 0)) return null;
  return Math.round((totalPrice(l).total / vol) * 100);
}

/**
 * 상품명에서 용량·개수 읽기. 예) "아토덤 인텐시브 밤 500ml · 2개팩" → {unitVolume:500, unit:'ml', units:2}
 * 못 읽으면 null 칸으로 돌려준다(추측하지 않음).
 */
function parseVolume(name) {
  const s = String(name || '');
  const v = s.match(/(\d+(?:\.\d+)?)\s*(ml|mL|ML|g|G)\b/);
  const u = s.match(/(\d+)\s*(?:개|입|팩|ea|EA)(?!월)/);
  const xu = s.match(/[x×]\s*(\d+)/);
  return {
    unitVolume: v ? Number(v[1]) : null,
    unit: v ? v[2].toLowerCase() : null,
    units: u ? Number(u[1]) : xu ? Number(xu[1]) : 1
  };
}

/**
 * 사용기한 원문 해석.
 *  "2029.02.01" → {kind:'date', year, month, day, atLeast:false}
 *  "2028.12 이후" → {kind:'date', year:2028, month:12, day:null, atLeast:true}
 *  "개봉 후 12개월" → {kind:'pao', months:12}   (제조일을 모르면 남은 기간 계산 불가)
 *  그 밖 → {kind:'unknown'}
 */
function parseExpiry(text) {
  const s = String(text || '').trim();
  const pao = s.match(/개봉\s*후\s*(\d+)\s*개월/);
  if (pao) return { kind: 'pao', months: Number(pao[1]) };
  const d = s.match(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})(?:\s*[.\-/월]\s*(\d{1,2}))?/);
  if (d) {
    const month = Number(d[2]);
    if (month < 1 || month > 12) return { kind: 'unknown' };
    return {
      kind: 'date', year: Number(d[1]), month,
      day: d[3] ? Number(d[3]) : null,
      atLeast: /이후|이상|넘/.test(s)
    };
  }
  return { kind: 'unknown' };
}

/** 조사일 기준 남은 개월 수(내림). 날짜가 없으면 null. 일(day)이 없으면 그 달 1일로 본다(보수적). */
function monthsLeft(expiryText, checkedAt) {
  const e = parseExpiry(expiryText);
  if (e.kind !== 'date') return null;
  const c = String(checkedAt || '').match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!c) return null;
  const cy = Number(c[1]), cm = Number(c[2]), cd = Number(c[3]);
  let m = (e.year - cy) * 12 + (e.month - cm);
  const day = e.day == null ? 1 : e.day;
  if (day < cd) m -= 1;
  return m;
}

/**
 * 고시·판매자 답변 정보로 유통경로 배지 정하기 (실제 조사 단계에서 사용).
 * facts: { overseasDirect, sellerSaysParallel, importer, origin, officialImporters: [] }
 */
function deriveBadge(facts) {
  const f = facts || {};
  const unknown = (x) => !x || /확인 안|상세페이지 참조|미기재|^-$/.test(String(x));
  if (f.overseasDirect || f.sellerSaysParallel) return 'parallel';
  if (unknown(f.importer) || unknown(f.origin)) return 'insufficient';
  const list = f.officialImporters || [];
  if (list.length && !list.some((name) => String(f.importer).includes(name))) return 'parallel';
  return 'official';
}

/**
 * 추천 고르기 (기획서 3-2 ⑨).
 * 규칙: 고시 부족 제외 → (기본) 병행 제외 → 사용기한이 기준 미만이면 제외 → 100ml당 실구매가 낮은 순.
 * 사용기한·배송비를 모르는 항목은 추천에 남기되 warnings를 단다.
 */
function recommend(listings, opts) {
  const o = Object.assign({ minMonthsLeft: 6, includeParallel: false, top: 3 }, opts || {});
  const picks = [];
  const excluded = [];
  for (const l of listings) {
    if (!BADGES.includes(l.badge)) { excluded.push({ id: l.id, reason: '유통경로 배지 없음' }); continue; }
    if (l.badge === 'insufficient') { excluded.push({ id: l.id, reason: '고시 정보 부족' }); continue; }
    if (l.badge === 'parallel' && !o.includeParallel) { excluded.push({ id: l.id, reason: '병행·직구 (설정에서 켜면 포함)' }); continue; }
    const p = per100(l);
    if (p == null) { excluded.push({ id: l.id, reason: '용량을 몰라 단가 계산 불가' }); continue; }
    const left = monthsLeft(l.expiry, l.checkedAt);
    if (left != null && left < o.minMonthsLeft) {
      excluded.push({ id: l.id, reason: `사용기한 ${left}개월 남음 (기준 ${o.minMonthsLeft}개월)` });
      continue;
    }
    const warnings = [];
    const ex = parseExpiry(l.expiry);
    if (ex.kind === 'pao') warnings.push('개봉 후 사용기간만 표기 · 제조일 확인 필요');
    else if (left == null) warnings.push('사용기한 확인 안 됨 · 판매자 문의 권장');
    if (totalPrice(l).shippingUnknown) warnings.push('배송비 확인 안 됨 · 단가가 더 오를 수 있음');
    picks.push({ id: l.id, per100: p, total: totalPrice(l).total, monthsLeft: left, badge: l.badge, warnings });
  }
  picks.sort((a, b) => a.per100 - b.per100 || (b.monthsLeft ?? -1) - (a.monthsLeft ?? -1));
  return { picks: picks.slice(0, o.top), others: picks.slice(o.top), excluded };
}

module.exports = { totalPrice, per100, parseVolume, parseExpiry, monthsLeft, deriveBadge, recommend, BADGES };
