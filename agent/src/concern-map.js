'use strict';
/**
 * 피부 고민 → 찾을 식약처 기능성 종류 (기획서 2-4, 3-2 ②).
 * 기능성 이름은 식약처 안내 페이지 문구 그대로 쓴다:
 * https://mfds.go.kr/wpge/m_639/de050601l001.do (2026-12-19 확인)
 *
 * 피할 성분 목록은 여기서 지어내지 않는다. 식약처 사용제한 원료정보 API(1단계)로 채운다.
 */

const FUNCTIONAL = {
  WHITENING: '미백',
  WRINKLE: '주름 개선',
  UV: '곱게 태워주는 기능, 자외선으로부터 보호',
  ACNE: '여드름 완화 (인체세정용 제품)',
  BARRIER: '피부장벽의 기능회복',
  STRETCH: '튼살로 인한 붉은 선을 엷게 하는데 도움'
};

// 사용자 말(키워드) → 기능성. 순서대로 검사.
const RULES = [
  { id: 'barrier', words: ['아토피', '피부장벽', '장벽', '피부가 얇', '얇은 피부', '피부벽', '건조', '가려'], functional: FUNCTIONAL.BARRIER,
    note: '식약처 기능성 종류에 "아토피"라는 이름은 없어요. 건조·장벽 고민은 "피부장벽의 기능회복" 기능성으로 찾아요. 질환 치료는 병원 진료가 필요해요.' },
  { id: 'whitening', words: ['미백', '잡티', '기미', '톤업', '칙칙'], functional: FUNCTIONAL.WHITENING },
  { id: 'wrinkle', words: ['주름', '탄력'], functional: FUNCTIONAL.WRINKLE },
  { id: 'uv', words: ['자외선', '선크림', '썬크림', '선블록', '햇빛'], functional: FUNCTIONAL.UV },
  { id: 'acne', words: ['여드름', '트러블', '뾰루지'], functional: FUNCTIONAL.ACNE,
    note: '식약처 여드름 완화 기능성은 "인체세정용 제품"만 해당돼요.' },
  { id: 'stretch', words: ['튼살'], functional: FUNCTIONAL.STRETCH },
  { id: 'sensitive', words: ['민감', '예민', '자극'], functional: null,
    note: '민감 피부는 식약처 기능성 종류가 따로 없어요. 성분(사용제한 원료 등) 확인 위주로 골라요.' }
];

/** 문장 → {concerns:[{id, functional, note}], functionalTypes:[...중복 제거]} */
function mapConcerns(text) {
  const s = String(text || '');
  const concerns = [];
  for (const r of RULES) {
    if (r.words.some((w) => s.includes(w))) {
      concerns.push({ id: r.id, functional: r.functional, note: r.note || null });
    }
  }
  const functionalTypes = [...new Set(concerns.map((c) => c.functional).filter(Boolean))];
  return { concerns, functionalTypes };
}

module.exports = { mapConcerns, FUNCTIONAL, RULES };
