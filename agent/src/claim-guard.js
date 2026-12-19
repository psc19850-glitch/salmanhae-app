'use strict';
/**
 * 설명문 검사: 화장품을 의약품처럼 보이게 하는 말 막기 (기획서 1-3, 3-2 ⑩).
 * 근거: 화장품법 제13조 ① "의약품으로 잘못 인식할 우려가 있는 표시 또는 광고" 금지
 * (대한화장품협회 정리 https://kcia.or.kr/ad/about/law.php, 2026-12-19 확인).
 * 여기 단어 목록은 법 조문의 예시가 아니라 우리 앱의 자체 안전장치다.
 */

const PATTERNS = [
  { re: /치료/, why: '"치료"는 의약품 표현' },
  { re: /완치|낫게|낫는|나아요|나아집/, why: '병이 낫는다는 표현' },
  { re: /처방/, why: '처방은 의약품 표현' },
  { re: /(아토피|습진|건선|여드름|피부염)[^.。!?\n]{0,12}(개선|없애|사라|해결|잡아)/, why: '질환을 개선·제거한다는 표현' },
  { re: /질병[^.。!?\n]{0,6}예방/, why: '질병 예방 표현' },
  { re: /(부작용\s*(이\s*)?(전혀\s*)?없|100\s*%\s*안전)/, why: '단정적인 안전성 표현' }
];

/** 문제 표현 목록을 돌려준다. 빈 배열이면 통과. */
function checkClaims(text) {
  const s = String(text || '');
  const hits = [];
  for (const p of PATTERNS) {
    const m = s.match(p.re);
    if (m) hits.push({ match: m[0], why: p.why });
  }
  return hits;
}

module.exports = { checkClaims, PATTERNS };
