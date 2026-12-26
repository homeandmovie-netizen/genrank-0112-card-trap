/* GenRank.com API v2 — 신용카드 카테고리 주간 순위 스냅샷 (서버 생성 파일)
 * ------------------------------------------------------------
 * 이 파일은 서버(GitHub Actions: .github/workflows/refresh-genrank-snapshot.yml)가
 * scripts/refresh_api_snapshot.py 로 GenRank.com API v2를 호출해 덮어쓰는 자리입니다.
 *   GET https://www.genrank.com/api/v2/categories/services-financial-creditcards/rankings?language=ko
 * API 키는 저장소에 없고 GitHub Actions Secret(GENRANK_API_KEY)으로만 전달됩니다.
 * (공식 문서: "Call the API from a server. There are no CORS headers, so a browser
 *  cannot call it directly, and a key placed in a page would be public.")
 *
 * 지금은 값이 비어 있어(null) 페이지가 data/cards.js 기준 스냅샷(2026-52주)으로 폴백합니다.
 * 서버 스냅샷이 생기면 window.GENRANK_API_SNAPSHOT.rankings 가 화면에 반영됩니다.
 */
window.GENRANK_API_SNAPSHOT = null;
