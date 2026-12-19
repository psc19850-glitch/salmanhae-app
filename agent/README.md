# agent/ — 살만해? 조사 에이전트 (0단계: 판정 규칙)

전체 기획은 [../docs/PLAN.md](../docs/PLAN.md)에 있습니다.

지금 들어 있는 것 (외부 라이브러리·API 키 없이 동작):

| 파일 | 하는 일 |
|---|---|
| `src/judge.js` | 배송비 포함 100ml당 실구매가, 사용기한 해석·남은 개월 수, 유통경로 배지, 추천 고르기 |
| `src/concern-map.js` | 피부 고민 → 식약처 기능성 종류 (식약처 안내 문구 그대로) |
| `src/claim-guard.js` | 설명문에 질병 치료처럼 들리는 표현이 있는지 검사 |
| `fixtures/atoderm-2026-12-18.json` | 데모(index.html)의 아토덤 13건 실측 데이터 |

실행 (Node.js 20 이상):

```
cd agent
npm test        # 자동 테스트 16개
npm run demo    # 아토덤 13건 판정 결과 출력
```

다음 단계(1단계)는 식약처 API 4종 연결입니다. 공공데이터포털 키가 필요해요.
