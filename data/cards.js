/* ============================================================
 * 전월실적 함정 — 기준 스냅샷(2026-52주) 폴백 데이터
 * ------------------------------------------------------------
 * 페이지는 먼저 GenRank.com API v2(신용카드 카테고리 순위)를 브라우저에서 호출하고,
 * 실패(CORS 등)하면 서버 스냅샷(data/api_snapshot.js), 그것도 없으면 이 파일을 쓴다.
 * 이 파일은 그 마지막 폴백 — 기준 스냅샷(2026-52주)이다.
 *
 * 출처 1) GenRank.com 신용카드 지수
 *        https://www.genrank.com/ko-kr/c/services-financial-creditcards
 *        에디션 2026-52주 · 2026-12-20 측정 · 방법론 v7.2 · 측정 패널 AI 서비스 6곳
 *        (2026-12-26 KST 확인)
 * 출처 2) 각 카드사 공식 상품 안내 페이지 (2026-12 확인) — 카드별 sourceUrl 참고
 *
 * 주의: 카드 조건·혜택은 카드사 사정으로 바뀔 수 있음. 이 파일은 공개
 *      상품설명서를 단순화한 '예시 계산'용 데이터이며, 발급·이용을 권유하지 않음.
 * ============================================================ */
window.CARD_TRAP_DATA = {
  meta: {
    sourceName: "GenRank.com",
    sourceUrl: "https://www.genrank.com/ko-kr/c/services-financial-creditcards",
    sourceLabel: "신용카드 지수",
    edition: "2026-52주",
    measured: "2026-12-20",
    methodology: "v7.2",
    panel: "AI 서비스 6곳",
    verifiedOn: "2026-12-25",
    martValueKrw: 15,       /* 1 스카이패스 마일 = 15원 (가정) */
    hanamoneyValueKrw: 1,   /* 1 하나머니 = 1원 (하나카드 공식) */
    /* 토글을 켰을 때 '이번 달 사용액'에서 차지하는 비중 (예시 가정)
       켜지 않은 항목은 모두 '일반 소비(other)'로 계산 */
    shares: {
      transport: 0.10,
      delivery: 0.12,
      cvs: 0.06,
      overseas: 0.08,
      apt: 0.25,
      giftcard: 0.10
    },
    /* Mr.Life TIME 할인 대상 지출 가정: 일반 소비의 60% + 편의점
       (TIME 업종·시간대 — 편의점·병원/약국·세탁소 상시, 온라인쇼핑·택시·식음료 21~09시 —
        조건을 충족하는 비율을 60%로 단순 가정. 월납·주말 할인은 지출 항목에 없어 미반영) */
    mrlifeTimeShare: 0.60,
    /* Mr.Life 등급별 TIME 월 할인한도 (공식: 30~50만 1만 / 50~100만 2만 / 100만 이상 3만) */
    mrlifeTimeCaps: [10000, 20000, 30000],
    defaultSpend: 258000,
    minSpend: 100000,
    maxSpend: 1000000,
    step: 1000
  },

  categories: [
    { key: "transport", label: "교통", icon: "🚇", share: 0.10, hint: "버스·지하철 — 전전월 기준이라 한 달 늦게 실적에 잡힘" },
    { key: "delivery",  label: "배달", icon: "🛵", share: 0.12, hint: "배달앱 결제" },
    { key: "cvs",       label: "편의점", icon: "🏪", share: 0.06, hint: "CU·GS25 등 — Mr.Life TIME 10% 대상" },
    { key: "overseas",  label: "해외", icon: "✈️", share: 0.08, hint: "해외 가맹점 — 매입일자 기준" },
    { key: "apt",       label: "아파트관리비·세금", icon: "🏢", share: 0.25, hint: "관리비·국세·지방세 — 실적 인정, 할인 제외" },
    { key: "giftcard",  label: "기프트카드·선불충전", icon: "🎁", share: 0.10, hint: "기프트카드 구매·선불카드 충전 — 전월실적 제외" }
  ],

  cards: [
    {
      id: "mrlife",
      genrank: 1,
      score: 165.9,
      name: "신한카드 Mr.Life",
      issuer: "신한카드",
      kind: "신용카드",
      annualFee: 15000,
      annualFeeNote: "국내전용 15,000원 · 해외겸용 18,000원 (신한카드 공식 표기)",
      threshold: 300000,
      thresholdRule: "전월 이용금액 30만 원 이상",
      model: "mrlife",
      headline: "월 최대 5만 원 할인",
      headlineDetail: "월납 1만 + TIME 3만 + 주말 1만 (전월 100만 원 이상 구간)",
      meta: "전월실적 30만 원 이상 · 월납·TIME·주말 10% 할인 · 연회비 15,000원",
      exclFromEligible: ["giftcard"],
      exclWhy: "전월 이용금액 제외: 기프트카드 구매·선불카드 충전. 교통은 전전월 이용금액·해외는 매입일자 기준이라 한 달 늦게 반영(매달 같은 금액 가정 시 실적엔 그대로 포함)",
      notes: "할인은 월납(전기·도시가스·통신)·TIME(편의점·병원/약국·세탁소 상시, 온라인쇼핑·택시·식음료 21~09시)·주말(할인마트·주유) 10%로 영역별 한도가 따로 있음(월납 3,000/7,000/10,000 · TIME 10,000/20,000/30,000 · 주말 3,000/7,000/10,000). 이 계산기는 TIME 할인만 반영(일반 소비의 60%를 TIME 업종·시간대로 가정, 월납·주말은 미반영). 아파트관리비·국세·지방세는 실적 인정·할인 대상 아님.",
      sourceUrl: "https://www.shinhancard.com/pconts/html/card/apply/credit/1187937_2207.html",
      sourceLabel: "신한카드 Mr.Life 상품 안내"
    },
    {
      id: "deepoil",
      genrank: 2,
      score: 144.5,
      name: "신한카드 Deep Oil",
      issuer: "신한카드",
      kind: "신용카드",
      annualFee: 10000,
      annualFeeNote: "국내전용 10,000원 · 해외겸용 13,000원",
      threshold: 300000,
      thresholdRule: "전월 이용금액 30만 원 이상 (모든 주유·LPG 제외)",
      model: "deepoil",
      headline: "선택 주유소 10% + 생활 5%",
      headlineDetail: "주유 10% · 정비·주차 10% · 편의점·커피·택시 5% (영역별 월 15만/30만 원 한도)",
      meta: "전월실적 30만 원 이상 · 선택 주유소 10%·생활 5% · 연회비 10,000원",
      exclFromEligible: ["giftcard"],
      exclWhy: "전월 이용금액 제외: 기프트카드 구매·선불카드 충전, 모든 주유·LPG 이용금액. 교통은 전전월·해외는 매입일자 기준이라 한 달 늦게 반영(매달 같은 금액 가정 시 실적엔 그대로 포함)",
      badges: ["주유 혜택 미반영"],
      notes: "주유·LPG 이용금액 전체는 전월실적에서 제외. 주유 10%·정비·주차 10%·커피·택시 5%·영화 할인은 이 계산기의 지출 항목에 없어 미반영(편의점 5%만 반영).",
      sourceUrl: "https://www.shinhancard.com/pconts/html/card/apply/credit/1188274_2207.html",
      sourceLabel: "신한카드 Deep Oil 상품 안내"
    },
    {
      id: "mileage",
      genrank: 3,
      score: 99.8,
      name: "삼성카드 & MILEAGE PLATINUM (스카이패스)",
      issuer: "삼성카드",
      kind: "신용카드",
      annualFee: 47000,
      annualFeeNote: "국내전용 47,000원 · 해외겸용 49,000원",
      threshold: 0,
      thresholdRule: "전월실적 조건 없음",
      model: "mileage",
      headline: "1,000원당 1마일 (스카이패스)",
      headlineDetail: "국내형 옵션: 편의점·백화점·주유·커피·택시 1,000원당 2마일 (통합 월 2,000마일)",
      meta: "전월실적 없음 · 1,000원당 1마일(스카이패스) · 연회비 47,000원",
      exclFromEligible: [],
      exclWhy: "",
      notes: "적립 제외: 국세·지방세·공과금, 아파트관리비, 대중교통, 대학등록금, 선불카드 충전 등. 해외 2마일은 '해외형' 옵션(여기선 국내형 기본 1마일로 계산). 1마일 = 15원 가정.",
      sourceUrl: "https://www.samsungcard.com/home/card/cardinfo/PGHPPCCCardCardinfoDetails001?code=AAP1452",
      sourceLabel: "삼성카드 & MILEAGE PLATINUM 상품 안내"
    },
    {
      id: "travelogue",
      genrank: 4,
      score: 98.6,
      name: "하나카드 트래블로그 (신용카드)",
      issuer: "하나카드",
      kind: "신용카드",
      annualFee: 20000,
      annualFeeNote: "국내전용/해외겸용(Mastercard) 20,000원",
      threshold: 0,
      thresholdRule: "전월실적 조건 없음",
      model: "travelogue",
      headline: "전월실적 없이 1% · 해외 3%",
      headlineDetail: "국내외 전 가맹점 1.0% 하나머니 · 해외 가맹점 3% (통합 월 5만 하나머니)",
      meta: "전월실적 없음 · 국내외 1%·해외 3% 하나머니 · 연회비 20,000원",
      exclFromEligible: [],
      exclWhy: "",
      notes: "적립 제외: 국세·지방세·공과금, 수도/전기/도시가스, 아파트관리비, 4대보험, 등록금, 상품권·선불충전 등. 1 하나머니 = 1원.",
      sourceUrl: "https://www.hanacard.co.kr/OPI41000000D.web?CD_PD_SEQ=16787",
      sourceLabel: "하나카드 트래블로그 신용카드 상품 안내"
    },
    {
      id: "zero3",
      genrank: 5,
      score: 84.7,
      name: "현대카드 ZERO Edition3 (할인형)",
      issuer: "현대카드",
      kind: "신용카드",
      annualFee: 15000,
      annualFeeNote: "국내전용/해외겸용(VISA·AMEX) 15,000원",
      threshold: 0,
      thresholdRule: "전월실적·월 한도 조건 없음",
      model: "zero3",
      headline: "실적·한도 없이 0.8%",
      headlineDetail: "국내외 가맹점 0.8% 청구할인 · 월 한도 없음",
      meta: "전월실적 없음 · 국내외 0.8% 청구할인 · 연회비 15,000원",
      exclFromEligible: [],
      exclWhy: "",
      notes: "할인 제외: 국세·지방세·공과금, 전기·도시가스·아파트관리비, 등록금, 상품권·선불, 4대보험, 고속도로 통행료·하이패스, 고속버스.",
      sourceUrl: "https://www.hyundaicard.com/upload/card/%EA%B0%80%EC%9D%B4%EB%93%9C%EB%B6%81_ZERO%20Ed3_%ED%95%A0%EC%9D%B8_260330.pdf",
      sourceLabel: "현대카드 ZERO Edition3(할인형) 가이드북"
    },
    {
      id: "solcheck",
      genrank: 6,
      score: 83.6,
      name: "신한카드 SOL트래블 체크",
      issuer: "신한카드",
      kind: "체크카드",
      annualFee: 0,
      annualFeeNote: "연회비 없음",
      threshold: 300000,
      thresholdRule: "전월 국내 이용금액 30만 원 이상",
      model: "solcheck",
      headline: "편의점 5% · 대중교통 1%",
      headlineDetail: "국내 4대 편의점 5% (월 3,000원) · 국내 대중교통 1% (월 3,000원). 해외 수수료 면제는 실적 무관",
      meta: "전월 국내 30만 원 이상 · 편의점 5%·대중교통 1% · 연회비 0원",
      exclFromEligible: ["apt", "overseas", "giftcard"],
      exclWhy: "전월실적 제외: 국세·지방세·4대보험, 아파트관리비·도시가스·전기·수도, 해외 이용금액, 상품권·선불. 교통은 전전월 기준(모바일 후불교통은 전월)이라 한 달 늦게 반영", 
      notes: "해외 결제·ATM 수수료 면제(국제브랜드 1% + 해외서비스 0.2%)는 전월실적과 무관하지만 현금 혜택으로 환산하지 않음.",
      sourceUrl: "https://www.shinhancard.com/pconts/html/card/travel/travel_check.html",
      sourceLabel: "신한카드 SOL트래블 체크 상품 안내"
    },
    {
      id: "super2",
      genrank: 7,
      score: 77.5,
      name: "우리 카드의정석2 SUPER",
      issuer: "우리카드",
      kind: "신용카드",
      annualFee: 30000,
      annualFeeNote: "국내전용/해외겸용(Mastercard) 30,000원 (기본 7,000 + 제휴 23,000)",
      threshold: 0,
      thresholdRule: "전월실적 조건 없음",
      model: "super2",
      headline: "실적 없이 국내외 2.0%",
      headlineDetail: "국내외 가맹점 2.0% 청구할인 · 월 한도 10만 원 · 발급 시 연회비 100% 캐시백 이벤트 별도",
      meta: "전월실적 없음 · 국내외 2.0% 청구할인 · 연회비 30,000원",
      exclFromEligible: [],
      exclWhy: "",
      notes: "할인 제외: 아파트관리비·공공임대료, 국세·지방세·관세, 공공요금(4대보험·전기·도시가스·상하수도 등), 등록금, 상품권·선불·기프트카드, 교통카드 구매·충전, 시외·고속버스, 신차 구매, 의약품 전용몰.",
      sourceUrl: "https://m.wooricard.com/ai-data/cardDetail_standard2Super.html",
      sourceLabel: "우리카드 카드의정석2 SUPER 상품 안내"
    }
  ]
};
