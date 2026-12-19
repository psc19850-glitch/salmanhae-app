# 살만해? 전체 기획서 (v0.1, 2026-12-19)

> 한 줄 요약: **사용자가 물어볼 때마다 에이전트가 그 자리에서 조사해서**,
> "이거 사도 되나?"에 근거와 함께 답하고 가장 합리적인 구매 링크를 주는 앱.
> 미리 만든 제품 DB를 팔지 않는다. 조사 방법(규칙)과 공식 데이터 연결이 자산이다.

이 문서의 규칙: 외부 서비스·법·API에 대한 내용은 **공식 문서나 실제 화면으로 확인한 것만** 적고 출처를 단다.
확인하지 못한 것은 "**확인 못 함**"이라고 적는다. 출처 목록은 맨 아래 [출처](#출처)에 있다.

---

## 1. 무엇을 만드나

### 1-1. 두 가지 질문 유형

| 유형 | 사용자 말 예시 | 에이전트가 하는 일 |
|---|---|---|
| **A. 제품 지정** | "아토덤 인텐시브 밤 500ml 살만해?" | 그 제품의 판매처를 모아 **가성비 → 수입처 명확성 → 유통기한** 순서로 따져 가장 합리적인 링크를 준다 |
| **B. 고민 지정** | "피부가 얇고 건조해요", "미백 원해요", "아토피가 있어요" | 고민에 맞는 **성분·기능성 조건**을 먼저 정하고 → 후보 제품을 고르고 → 각 후보를 A와 똑같이 검증한다 |

B는 "후보 고르기" 단계가 앞에 붙을 뿐, 뒤쪽 검증은 A와 같은 파이프라인을 쓴다. 그래서 **A를 먼저 튼튼하게 만들고 B를 그 위에 얹는다.**

### 1-2. 판정 기준 (사용자가 정한 우선순위)

1. **가성비**: 배송비 포함, 쿠폰 반영, **100ml(또는 100g)당 실구매가**로 비교한다.
2. **수입처가 명확한가**: 상품정보 고시의 책임판매업자·수입사·제조국이 적혀 있는지, 공식 수입인지 병행수입인지, 해외 직배송인지.
3. **유통기한(사용기한)**: 판매자가 밝힌 사용기한이 충분히 남았는지. 밝히지 않으면 "확인 안 됨"으로 표시하고 문의 초안을 준다.
4. (B 유형) **고민에 맞는 성분·기능성**: 식약처 기능성화장품 보고 여부, 피해야 할 성분.

### 1-3. 하지 않는 것

- 결제·구매 대행을 하지 않는다 (지금 README 방침 유지).
- **질병을 치료한다는 식의 말을 하지 않는다.** 화장품법 제13조는 화장품을 의약품으로 잘못 알게 하는 표시·광고를 금지한다([KCIA 정리](https://kcia.or.kr/ad/about/law.php)). 우리 앱은 광고주가 아니지만 같은 선을 지킨다.
  예: "아토피를 낫게 하는 크림" ✗ → "피부장벽 기능 회복 기능성으로 보고된 보습제" ○
- 가짜 확신을 주지 않는다. 확인 못 한 칸은 비워 두지 말고 "확인 안 됨"이라고 쓴다.

---

## 2. 참고한 앱·오픈소스·공식 데이터 (스터디 결과)

### 2-1. 참고할 앱

| 이름 | 무엇이 참고되나 | 우리와 다른 점 | 출처 |
|---|---|---|---|
| **화해** | 피부타입·고민 입력 → "궁합 점수"로 추천, 전성분 확인, 알레르기 유발 성분 표시, 내돈내산 리뷰, 랭킹 | 자체 DB·리뷰 중심. 가격·유통경로·유통기한 검증은 앱 설명에 없음 | [앱스토어 설명](https://apps.apple.com/KR/app/id940056100) |
| **INCI Beauty, Skinimalist, Skinbuddy 등 성분 스캐너 앱** | 바코드/전성분 → 성분 해석 UX | 해외 성분 기준, 한국 판매처·가격 비교 없음 | [INCI Beauty](https://apps.apple.com/app/id1276113963), [Skinimalist](https://apps.apple.com/us/app/skinimalist/id1549499130) |
| **COSMILE Europe** | 유럽 화장품협회가 운영하는 성분 설명 사이트·앱. "성분을 소비자 말로 설명"하는 문장 톤 참고 | 유럽 기준 | [cosmileeurope.eu](https://cosmileeurope.eu/) |

→ **우리의 빈자리**: 성분 앱은 "무엇이 좋은가"까지만, 가격 비교 사이트는 "어디가 싼가"까지만 한다.
"좋은 것 중에 **수입처가 확실하고 기한이 넉넉한 가장 싼 곳**"을 근거와 함께 한 번에 주는 것이 살만해?의 자리다.

### 2-2. 참고할 오픈소스·공개 데이터

| 이름 | 쓸 곳 | 조건 | 출처 |
|---|---|---|---|
| **Open Beauty Facts** | 바코드 → 제품명·전성분 조회 (해외 제품 위주) | 데이터베이스 ODbL, 내용 DbCL, 이미지 CC-BY-SA. **"API 1회 호출 = 실제 사용자 1회 스캔"일 때 운영 사용 가능, API로 긁어가기는 차단될 수 있음.** 화면에 출처 표시 필요. 전체 덤프(JSONL·CSV·Parquet) 제공 | [데이터 페이지](https://ro.openbeautyfacts.org/data), [API 튜토리얼](https://openfoodfacts.github.io/openfoodfacts-server/api/tutorials/scanning-cosmetics-pet-food-and-other-products) |
| **EU CosIng** | 성분의 국제 표준명(INCI)·기능 확인 | 유럽연합 공식 성분 DB | [CosIng 용어 안내](https://single-market-economy.ec.europa.eu/sectors/cosmetics/cosmetic-ingredient-database/cosing-glossary-ingredients_en?prefLang=ro) |
| GitHub `benibela/comedogenic` 등 소형 성분 검사기 | 코메도제닉(모공 막힘) 성분 목록 아이디어 | 라이선스·정확성 **확인 못 함** → 참고만, 판정 근거로 쓰지 않음 | [github.com/benibela/comedogenic](https://www.github.com/benibela/comedogenic) |

### 2-3. 한국 공식 데이터 (식품의약품안전처, 공공데이터포털, 모두 무료)

| API | 무엇을 알 수 있나 | 확인된 정보 | 출처 |
|---|---|---|---|
| **화장품 원료성분정보** | 성분 표준명·영문명·CAS·기원 및 정의·이명 | 엔드포인트 `https://apis.data.go.kr/1471000/CsmtcsIngdCpntInfoService01`, 요청값 `INGR_KOR_NAME`, JSON/XML, 실시간 갱신. 응답 필드명은 **확인 못 함** | [data.go.kr 15111774](https://www.data.go.kr/data/15111774/openapi.do) |
| **화장품 사용제한 원료정보** | 사용 제한 성분, 배합제한 국가, 제한사항 | 개발계정 10,000건, 실시간 갱신. 엔드포인트·필드명 **확인 못 함**(활용신청 후 명세서 확인 필요) | [data.go.kr 15111772](https://www.data.go.kr/data/15111772/openapi.do) |
| **기능성화장품 보고품목정보** | 이 제품이 기능성으로 보고됐는지, 책임판매업자, 보고일 | 개발계정 10,000건, 실시간 갱신. 엔드포인트·필드명 **확인 못 함** | [data.go.kr 15095680](https://www.data.go.kr/tcs/dss/selectApiDataDetailView.do?publicDataPk=15095680) |
| **화장품 제조(판매)업 정보조회** | 책임판매업자(수입사)가 실제 등록된 업체인지 | 무료, 실시간, JSON/XML | [data.go.kr 15020628](https://www.data.go.kr/data/15020628/openapi.do?format=md) |

### 2-4. 법·제도에서 가져온 판정 근거

- **화장품 용기에 꼭 적어야 하는 것** (1차 포장): 화장품 명칭, 제조업자·제조판매업자 상호, 제조번호, **사용기한 또는 개봉 후 사용기간**. 수입화장품은 **제조국 명칭, 제조회사명과 소재지**를 표시해야 한다. 개봉 후 사용기간을 쓸 때는 제조연월일도 함께 적는다. ([찾기쉬운 생활법령정보](https://www.easylaw.go.kr/CSA/template/hwp/csm/1138/3-1-1-1/parsed/content.view.html))
  → 상품 페이지 고시에 이 값이 빠져 있으면 "고시 정보 부족" 배지를 단다.
- **기능성화장품 종류** (식약처 안내 페이지 문구 그대로): 피부 — "미백", "주름 개선", "곱게 태워주는 기능, 자외선으로부터 보호", "여드름 완화 (인체세정용 제품)", "**피부장벽의 기능회복**", "튼살로 인한 붉은 선을 엷게 하는데 도움". 모발 — 염모제, 탈염·탈색제, 탈모 증상 완화에 도움, 제모제. ([식약처](https://mfds.go.kr/wpge/m_639/de050601l001.do))
  → 사용자가 "아토피·피부가 얇음"이라고 하면 앱은 "**피부장벽의 기능회복**" 기능성을 찾는다. (식약처 페이지에 '아토피'라는 단어로 된 종류는 없음을 확인함.)
- **사용금지·사용제한 원료**는 「화장품 안전기준 등에 관한 규정」 별표 1·2에 있다. 그 외 성분은 업체 책임 아래 사용할 수 있는 네거티브 방식. ([생활법령정보](https://www.easylaw.go.kr/CSA/template/hwp/csm/1301/3-1-1-17/parsed/content.view.html))
- **병행수입 통관인증표지**: 관세청이 2012년 8월 도입. 합법 통관을 인증하는 QR 표지이며 **정품 보증 표시는 아니다**. QR을 찍으면 수입자·품명·브랜드·통관일자·세관·A/S 정보가 나온다. 무역관련지식재산권보호협회(TIPA) 회원사만 붙일 수 있다. ([정책브리핑 2016-01-04](https://korea.kr/briefing/policyBriefingView.do?newsId=148807421))
  → 2026년 현재 제도 운영 상태와 온라인 조회 주소는 **확인 못 함**. 판매자가 "통관표지 있음"이라고 밝히면 신뢰 신호로만 쓴다.

### 2-5. 쇼핑 가격 데이터 (가장 불확실한 부분)

| 후보 | 상태 |
|---|---|
| 네이버 검색 API(쇼핑) | 이 환경에서 네이버 개발자센터 공식 문서에 접속이 막혀 **확인 못 함**. 네이버 클라우드 API Hub 공식 문서(2026-11-24 갱신)에는 쇼핑 *상품 검색*은 없고 **쇼핑인사이트(검색 클릭 추이)만** 있음을 확인. ([API Hub 개요](https://api.ncloud-docs.com/docs/naver-api-hub-overview.md)) → 코딩 시작 전에 사용자가 [developers.naver.com](https://developers.naver.com)에서 직접 확인 필요 |
| 쿠팡 파트너스 API | 공식 문서를 찾지 못해 **확인 못 함** (검색 결과는 블로그·제3자 패키지뿐) |
| **Claude 웹 검색 도구** | 공식 문서 확인. 실시간 웹 결과 + **출처 인용이 항상 붙음**. `max_uses`로 검색 횟수 제한, `allowed_domains`/`blocked_domains`로 사이트 제한, `user_location`으로 지역 지정. **1,000회 검색당 10달러 + 토큰 비용.** ([공식 문서](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool)) |
| Claude 웹 페치 도구 | 특정 URL 본문을 읽는 도구가 있음을 공식 문서에서 확인 ([링크](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool)). 세부 조건은 코딩 단계에서 확인 |

→ **1단계 결론**: 공식 쇼핑 API가 확인되기 전까지는 **Claude 웹 검색 + 웹 페치**로 판매처를 찾고, 상품 페이지 본문(가격·고시·Q&A)을 읽는다.
자동 접속을 막는 쇼핑몰은 지금 데모처럼 "자동 접속 차단으로 미확인"이라고 표시한다.

---

## 3. 사용자 흐름

### 3-1. 화면 흐름 (사용자 눈에 보이는 것)

```
[홈: 한 줄 입력창]  "무엇이 살만한지 물어보세요"
        │
        ▼
[질문 해석 확인]  "아토덤 인텐시브 밤 500ml 맞나요?"  /  "고민: 건조, 피부장벽 — 맞나요?"
        │  (B 유형이면) 피부 고민 칩 선택: 건조 · 피부장벽 · 미백 · 주름 · 자외선 · 여드름 · 민감
        ▼
[조사 중 화면]  단계별 진행 표시 (판매처 찾는 중 → 고시 읽는 중 → 기능성 확인 중 …)
        │  보통 1~3분. 끝나면 알림
        ▼
[결과: "살만해요!" 카드 1장 + 비교표]
   ├ 추천 1곳: 100ml당 가격, 수입처, 유통기한, 근거 배지, [구매하러 가기]
   ├ 왜 이걸 골랐나 (한 문단, 출처 링크 포함)
   ├ 전체 비교표 (지금 데모의 표 재사용: 공식 / 병행·제3국 / 고시 부족 필터)
   └ 확인 안 된 칸 → [판매자 문의 초안 복사]
        │
        ▼
[내 기록]  조사 결과 저장 · 메모 · "가격 다시 확인" 버튼
```

### 3-2. 에이전트 내부 흐름 (코딩 담당자용)

```
① 질문 해석 ─────────── 유형 A(제품) / B(고민) 분류, 용량·개수 정규화
      │
      ├─ B면 ② 고민 → 조건 변환
      │        고민 사전(정적 규칙표) → 찾을 기능성 종류 + 피할 성분
      │        예) 피부장벽·건조 → 기능성 "피부장벽의 기능회복"
      │            미백 → 기능성 "미백"
      │     ③ 후보 제품 찾기 (웹 검색, 최대 5개)
      │     ④ 후보별 기능성 보고 여부 확인 (식약처 기능성화장품 보고품목 API)
      │     ⑤ 후보별 성분 확인 (식약처 원료성분·사용제한 원료 API, Open Beauty Facts)
      │        → 조건에 맞는 2~3개만 다음 단계로
      ▼
⑥ 판매처 모으기 ─────── 웹 검색으로 판매 페이지 URL 수집 (제품당 최대 15곳)
⑦ 페이지 읽기 ────────── 웹 페치로 가격·배송비·쿠폰·고시(제조국/책임판매업자/사용기한)·Q&A 추출
⑧ 판정 (결정적 코드) ── LLM이 아니라 정해진 규칙 코드가 계산 ← 여기서 신뢰가 나온다
      • 100ml당 실구매가 = (가격 + 배송비) ÷ 총용량 × 100
      • 유통경로 배지: 공식(official) / 병행·직구(parallel) / 고시 부족(insufficient)
      • 사용기한 남은 개월 수, 기준(예: 6개월) 미만 경고
      • 책임판매업자가 식약처 제조(판매)업 등록 업체인지
⑨ 추천 고르기 ────────── 고시 부족 제외 → 기한 기준 통과 → 100ml당 최저가
⑩ 설명 쓰기 ─────────── LLM이 판정 결과만 가지고 쉬운 말로 설명 + 출처 링크. 질병 치료 표현 금지 검사
⑪ 저장 ──────────────── 조사 시각과 함께 결과 저장 (가격은 바뀌므로 "몇 시 기준" 필수)
```

**핵심 설계 원칙**: LLM(Claude)은 **찾고 읽고 설명**하는 일, 숫자 계산·배지 판정은 **테스트 가능한 규칙 코드**가 한다.
그래야 같은 입력에 같은 판정이 나오고, 틀렸을 때 어디가 틀렸는지 고칠 수 있다.

---

## 4. 필요한 도구 목록

| # | 도구 이름(코드) | 하는 일 | 구현 방법 | 상태 |
|---|---|---|---|---|
| 1 | `web_search` | 판매처·후보 제품 찾기 | Claude 서버 도구 (공식) | 문서 확인됨 |
| 2 | `web_fetch` | 상품 페이지 본문 읽기 | Claude 서버 도구 (공식) | 문서 존재 확인, 세부 확인 필요 |
| 3 | `extract_listing` | 페이지 본문 → 가격·배송비·고시·사용기한 구조화 | Claude 구조화 출력 + 결과 검증 코드 | 설계 |
| 4 | `mfds_ingredient` | 성분 표준명·정의 | 식약처 원료성분정보 API | 키 발급 필요 |
| 5 | `mfds_restricted` | 사용제한 성분 여부 | 식약처 사용제한 원료정보 API | 키 발급 필요 |
| 6 | `mfds_functional` | 기능성 보고 여부 | 식약처 기능성화장품 보고품목 API | 키 발급 필요 |
| 7 | `mfds_company` | 책임판매업자 등록 여부 | 식약처 화장품 제조(판매)업 정보 API | 키 발급 필요 |
| 8 | `obf_lookup` | 바코드 → 전성분 (해외 제품) | Open Beauty Facts API (사용자 1회 요청당 1회 호출 규칙 준수) | 키 불필요 |
| 9 | `judge` | 단가·배지·기한·추천 판정 | **자체 규칙 코드 + 자동 테스트** | 이번 PR에서 시작 |
| 10 | `concern_map` | 고민 → 기능성 종류·피할 성분 | 자체 규칙표 (식약처 기능성 종류 문구 기준) | 이번 PR에서 시작 |
| 11 | `claim_guard` | 설명문에 질병 치료 표현이 있는지 검사 | 자체 규칙 코드 | 이번 PR에서 시작 |
| 12 | `inquiry_draft` | 확인 안 된 칸 → 판매자 문의 초안 | 지금 데모 기능 재사용 | 있음 |

### 4-1. 시스템 구성

```
[휴대폰 PWA (지금 index.html)]  ──질문──▶  [작은 서버 (Node.js)]  ──▶ Claude API (웹 검색·페치·설명)
        ▲                                     │                 └─▶ 식약처 API (공공데이터포털 키)
        └────────── 결과 카드 ◀───── 판정 규칙 코드(judge) ◀┘     └─▶ Open Beauty Facts
```

- API 키(Claude, 공공데이터포털)는 **서버에만** 둔다. 지금처럼 GitHub Pages만으로는 키를 숨길 수 없으므로 서버가 꼭 필요하다.
  서버를 어디에 둘지(무료 호스팅 등)는 **아직 정하지 않음** — 코딩 단계에서 공식 요금표 확인 후 제안.
- 보안·금고 기능은 `security/` 폴더(별도 작업)와 연결하되 이 기획 범위 밖이다.

---

## 5. 비용 감각 (공식 가격만)

- Claude 웹 검색: 1,000회당 10달러 → 질문 1건에 검색 10회면 **약 0.1달러 + 토큰 비용**. ([공식 문서](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool))
- 토큰 비용은 모델에 따라 다르며 이 문서에서는 **확인 못 함** — 코딩 단계에서 공식 가격표로 계산.
- 식약처 API, Open Beauty Facts: 무료.
- 비용 줄이는 방법: 같은 제품을 몇 시간 안에 다시 물으면 저장된 결과를 보여 주고 "다시 확인" 버튼으로만 새로 조사.

---

## 6. 단계별 개발 계획

| 단계 | 내용 | 끝났다는 기준 |
|---|---|---|
| **0 (이번 PR)** | 기획서 + 판정 규칙 코드(`agent/`) + 자동 테스트. 기존 아토덤 13건 데이터로 판정이 맞는지 검증 | 테스트 통과, 아토덤 추천 결과가 데모 결론과 같음 |
| 1 | 사용자: 공공데이터포털 활용신청(키 발급), Claude API 키 준비. 개발: 식약처 API 4종 연결 + 응답 필드 실제 확인 | 성분·기능성·업체 조회가 실제 값으로 됨 |
| 2 | 유형 A 에이전트: 웹 검색·페치 → 추출 → 판정 → 설명. 서버 1개 | 제품명 하나로 결과 카드가 나옴 |
| 3 | 앱 화면 연결 (입력창 → 진행 표시 → 결과 카드) | 휴대폰에서 실제 질문이 됨 |
| 4 | 유형 B: 고민 칩, 후보 고르기, 기능성 확인 | "피부장벽"으로 후보 3개 + 각각 판매처 판정 |
| 5 | 품질: 결과 저장·재확인, 자동 접속 차단 몰 처리, 비용 상한 | 같은 질문 재사용, 질문당 비용 상한 지킴 |

### 사용자가 해 줘야 하는 일 (코딩 시작 전)
1. 공공데이터포털에서 위 식약처 API 4종 **활용신청** (무료) — 신청 화면은 이 문서 작성자가 직접 보지 못해 **메뉴 경로는 확인 못 함**. 각 API 페이지 링크는 2-3 표에 있음.
2. Claude API 키 준비 ([platform.claude.com](https://platform.claude.com)).
3. 네이버 쇼핑 검색 API를 쓸지: developers.naver.com 에서 이용 조건 직접 확인.

---

## 7. 열린 질문 (사용자 결정 필요)

1. **유통기한 기준**: 남은 기간 몇 개월 미만이면 경고할까? (코드 기본값 6개월로 둠, 바꾸기 쉬움)
2. **병행수입 취급**: 병행수입이 더 싸면 추천 1순위로 둘까, 아니면 "공식 수입 중 최저가"를 1순위로 하고 병행은 참고로만?
   (코드 기본값: 공식 수입 우선, 병행은 사용자가 켜면 포함)
3. 수익 모델: 제휴 링크(쿠팡 파트너스 등) — 해당 프로그램 약관은 **확인 못 함**.

---

## 출처

모든 링크는 2026-12-19에 확인했다.

- 화해 앱 설명: https://apps.apple.com/KR/app/id940056100
- INCI Beauty: https://apps.apple.com/app/id1276113963 · Skinimalist: https://apps.apple.com/us/app/skinimalist/id1549499130
- COSMILE Europe: https://cosmileeurope.eu/
- Open Beauty Facts 데이터·라이선스: https://ro.openbeautyfacts.org/data
- Open Beauty Facts API 튜토리얼: https://openfoodfacts.github.io/openfoodfacts-server/api/tutorials/scanning-cosmetics-pet-food-and-other-products
- EU CosIng: https://single-market-economy.ec.europa.eu/sectors/cosmetics/cosmetic-ingredient-database/cosing-glossary-ingredients_en?prefLang=ro
- 식약처 화장품 원료성분정보 API: https://www.data.go.kr/data/15111774/openapi.do
- 식약처 화장품 사용제한 원료정보 API: https://www.data.go.kr/data/15111772/openapi.do
- 식약처 기능성화장품 보고품목정보 API: https://www.data.go.kr/tcs/dss/selectApiDataDetailView.do?publicDataPk=15095680
- 식약처 화장품 제조(판매)업 정보: https://www.data.go.kr/data/15020628/openapi.do?format=md
- 화장품 기재사항(생활법령정보): https://www.easylaw.go.kr/CSA/template/hwp/csm/1138/3-1-1-1/parsed/content.view.html
- 화장품 원료 사용기준(생활법령정보): https://www.easylaw.go.kr/CSA/template/hwp/csm/1301/3-1-1-17/parsed/content.view.html
- 기능성화장품 종류(식약처): https://mfds.go.kr/wpge/m_639/de050601l001.do
- 화장품법 제13조 표시·광고 금지(대한화장품협회): https://kcia.or.kr/ad/about/law.php
- 병행수입 통관인증표지(정책브리핑 2016-01-04): https://korea.kr/briefing/policyBriefingView.do?newsId=148807421
- 네이버 클라우드 API Hub 개요: https://api.ncloud-docs.com/docs/naver-api-hub-overview.md
- Claude 웹 검색 도구: https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool
- Claude 웹 페치 도구: https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool
- Claude Agent SDK 개요: https://code.claude.com/docs/en/agent-sdk/overview
