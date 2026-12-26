# 💳 전월실적 함정 — GenRank 0112 피벗 프로토타입 (Toss-style UI · GenRank API v2 연동 · LIVE)

> **GenRank 1위 신용카드가 내 지갑에서는 ₩0?**
> GenRank.com 신용카드 2026-52주 1~7위를 '내 지갑 실제 혜택'으로 다시 줄 세우는 웹앱. 페이지를 열면 **GenRank.com API v2**(신용카드 카테고리 순위)를 먼저 호출하고, 차단(CORS)되면 서버 스냅샷 → **기준 스냅샷(2026-52주)** 순으로 폴백해 명세서 배지에 어느 데이터인지 표기합니다.
> **LIVE:** https://homeandmovie-netizen.github.io/genrank-0112-card-trap/ (`homeandmovie-netizen/genrank-0112-card-trap` · 커밋 `a0122c7` → v4 커밋은 SUBMISSION_CHECKLIST §11) · 외부 요청 = GenRank API v2 호출 1건(선택) · 의존성 0 · 결제 0원.
> UI: 토스 클린 라이트(`#F2F4F6` + 흰카드 24px + `#3182F6`/`#03B26C`/`#F04452`) — 2026-12-26 사용자 지시로 리디자인(계산 로직·데이터·시나리오 불변).

## 열어 보기

```bash
# 방법 1: 파일 직접 열기 (file:// 동작 확인됨)
open index.html            # macOS  /  xdg-open index.html

# 방법 2: 로컬 서버
cd work/genrank-0112-card-trap
python3 -m http.server 8080
# → http://localhost:8080
```

## 🎬 42초 실화면 데모 영상

**[demo_card_trap.mp4](demo_card_trap.mp4)** — 실제 페이지를 Playwright로 띄워 진짜 드래그·클릭으로 조작하며 녹화
(1280×720 · 25fps · H.264/AAC · 42.76초 · −14.0 LUFS · ₩0 · PII 0).
0–5초 훅 → 5–18초 슬라이더 500,000원 드래그(`삑-` + 영수증 재인쇄 + 순위 역전, Mr.Life ₩18,750) → 18–32초 300,000원 + `기프트카드·선불충전 10%` 함정 → 32–42초 영수증 PNG 저장 + 아웃트로.
제작 과정·라이선스: [`demo/README.md`](demo/README.md) · [`demo/LICENSE_LOG.md`](demo/LICENSE_LOG.md)

![og image](assets/og-image-1200x630.png)

## 만져 보기

1. **이번 달 카드 사용액** 슬라이더 (10만~100만 원, 기본 258,000원)
2. **이것도 내 지출이에요** 토글 6개 — 교통 · 배달 · 편의점 · 해외 · 아파트관리비·세금 · 기프트카드·선불충전
3. 슬라이더를 **30만 원 위**로 넘기면 → 결제 단말기 **"삑-"** 과 함께 순위가 뒤집힙니다 (헤더 🔊 버튼으로 뮤트).
4. **영수증 PNG 저장** → 1440px 폭 열영수증 이미지 · **한 줄 요약 복사** → 공유용 텍스트.

기본 화면: GenRank 1위 신한카드 Mr.Life → **₩0 (전월실적 미달 42,000원!)** · 내 지갑 1위 = GenRank 7위 우리 카드의정석2 SUPER → **₩2,660/월**

> v2 (독립 검수 P0/P1 반영): 교통·해외는 실적 **제외가 아니라 한 달 늦게** 반영(전전월·매입일자) → 실적에 포함. 함정 토글은 공식 실적 제외 항목 **기프트카드 구매·선불카드 충전**. Mr.Life 혜택은 **TIME 영역 10% + 구간별 TIME 한도**로 캡(월납·주말 미반영), 500,000원 → ₩18,750.
> 상세: [`data/SOURCES.md`](data/SOURCES.md) · [`PROTOTYPE_REPORT.md`](PROTOTYPE_REPORT.md) §8-3 · [`SUBMISSION_CHECKLIST.md`](SUBMISSION_CHECKLIST.md)

## 파일

| 파일 | 내용 |
|---|---|
| `index.html` | 마크업·카피·출처·계산 기준 |
| `styles.css` | 에디토리얼 디자인 시스템 (모바일 퍼스트 + 1280px 2컬럼) |
| `app.js` | 계산 엔진 · GenRank API v2 호출/폴백 · Web Audio · Canvas 영수증 · FLIP 순위 애니메이션 · PNG/복사 |
| `data/cards.js` | 기준 스냅샷(2026-52주) 폴백 데이터 (GenRank 1~7위 + 카드사 공시 조건) |
| `data/api_snapshot.js` | 서버(GitHub Actions)가 API v2로 갱신하는 스냅샷 자리 (현재 null → 기준 스냅샷 폴백) |
| `scripts/refresh_api_snapshot.py` | 서버 측 API v2 호출 스크립트 (`GET /categories/services-financial-creditcards/rankings?language=ko`, `Authorization: Bearer $GENRANK_API_KEY`) |
| `.github/workflows/refresh-genrank-snapshot.yml` | 매주 월 06:00 KST API v2 스냅샷 갱신 워크플로 (Secret 없으면 skip) |
| `data/SOURCES.md` | 출처 URL·확인일·단순화 가정 (v2: 독립 검수 P0/P1 반영) |
| `demo_card_trap.mp4` | 42초 실화면 데모 영상 (1280×720 · 25fps · −14 LUFS) |
| `screenshots/` | QA 스크린샷 (1280×800 / 390×844 전·후, 공유 영수증 PNG 등) |
| `assets/og-image-1200x630.png` | og:image (1200×630) · 원본 `assets/og.html` |
| `demo/` | 녹화·합성 스크립트, 라이선스 로그, 원본 webm, 오디오, 미리보기 스틸 |
| `qa_check.py` / `qa_report.json` | Playwright 자동 QA 스크립트와 결과 |
| `PROTOTYPE_REPORT.md` | 빌드 리포트 (요구사항 대응·QA·출처·다음 단계) |
| `SUBMISSION_CHECKLIST.md` | 제출 체크리스트 (게이트·호스팅 계획·og:image·README 스니펫) |

## GenRank.com API v2 연동

- **엔드포인트** (공식 문서 https://www.genrank.com/api/v2/docs.md): `GET https://www.genrank.com/api/v2/categories/services-financial-creditcards/rankings?language=ko&limit=10` → `{ week_start, previous_week, methodology_version, rankings:[{name, rank, score, previous_rank, …}] }`
- **페이지 로드 시**: `app.js` `connectGenRankApi()`가 위 주소를 브라우저에서 1회 호출(2.5초 타임아웃). 성공하면 주차(`week_start` → `2026-52주` 형식)·점수·순위를 즉시 갱신하고 명세서 배지를 **“GenRank API 실시간 연동 · OOOO-NN주”**로 바꿉니다.
- **폴백 사슬**: 공식 문서에 *"There are no CORS headers, so a browser cannot call it directly, and a key placed in a page would be public"*라고 명시돼 있어 브라우저 호출은 CORS로 차단됩니다. 이때 ① 서버(GitHub Actions)가 `scripts/refresh_api_snapshot.py`로 같은 API v2를 받아 둔 `data/api_snapshot.js`가 있으면 그것을, ② 없으면 `data/cards.js` **기준 스냅샷(2026-52주)**을 쓰고 배지에 **“기준 스냅샷(2026-52주) · 실시간 API 폴백”**으로 표기합니다.
- **서버 측 호출**: `GENRANK_API_KEY`(GitHub Actions Secret, 페이지·저장소에 없음)가 등록되면 `.github/workflows/refresh-genrank-snapshot.yml`이 매주 월요일 06:00 KST(일요일 측정 뒤)에 `data/api_snapshot.js`를 갱신·커밋합니다. Secret이 없으면 워크플로는 아무것도 하지 않고 성공합니다.
- **로컬 검증**: `python3 scripts/refresh_api_snapshot.py --from-file sample.json --out /tmp/x.js` (오프라인 파싱) · `qa_check.py`가 ① 기본 로드(CORS 차단 → fallback) ② 라이브 목(200 + CORS 허용 → live, week `2026-12-27` → `2027-1주`, 점수 +0.5 반영) ③ 서버 스냅샷 목 → snapshot 세 경로를 자동 검증합니다.

## 주의

공개 상품설명서를 단순화한 **예시 계산기**입니다. 실시간 카드사 조회가 아니며 발급·이용을 권유하지 않습니다.
카드 조건은 2026-12 공개 상품 안내 기준이며 바뀔 수 있습니다. GenRank 순위만 API v2 연동(실패 시 기준 스냅샷 2026-52주 폴백)을 시도합니다.
