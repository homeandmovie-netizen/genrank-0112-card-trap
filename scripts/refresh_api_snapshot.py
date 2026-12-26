#!/usr/bin/env python3
"""GenRank.com API v2 — 신용카드 카테고리 순위 스냅샷 (서버 측 호출 스크립트)

왜 서버에서 부르나
  GenRank.com API v2 문서(https://www.genrank.com/api/v2/docs.md):
    "Call the API from a server. There are no CORS headers, so a browser cannot call it
     directly, and a key placed in a page would be public."
  → 브라우저에서는 직접 호출할 수 없고(CORS 헤더 없음), 키도 페이지에 둘 수 없다.
    그래서 이 스크립트가 서버(GitHub Actions 또는 로컬)에서 키(GENRANK_API_KEY)로 호출하고
    집계된 순위 스냅샷만 data/api_snapshot.js 로 커밋한다. 키는 저장소에 없다.

호출
  GET https://www.genrank.com/api/v2/categories/services-financial-creditcards/rankings?language=ko&limit=10
  Authorization: Bearer $GENRANK_API_KEY

실행
  GENRANK_API_KEY=grk_... python3 scripts/refresh_api_snapshot.py           # 받아서 data/api_snapshot.js 갱신
  GENRANK_API_KEY=grk_... python3 scripts/refresh_api_snapshot.py --check   # 받아서 검증만 (파일 안 씀)
  python3 scripts/refresh_api_snapshot.py --from-file sample.json --out /tmp/api_snapshot.js
                                                                            # 오프라인 파싱 테스트
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "data" / "api_snapshot.js"

API_BASE = "https://www.genrank.com/api/v2"
CATEGORY_KEY = "services-financial-creditcards"
LANGUAGE = "ko"
LIMIT = 10

USER_AGENT = "genrank-0112-card-trap/1.0 (contest entry 0112; weekly server snapshot)"


def api_url() -> str:
    q = urllib.parse.urlencode({"language": LANGUAGE, "limit": LIMIT})
    return f"{API_BASE}/categories/{CATEGORY_KEY}/rankings?{q}"


def fetch(url: str, key: str, timeout: int = 45) -> dict:
    req = urllib.request.Request(url, headers={
        "Authorization": f"Bearer {key}",
        "Accept": "application/json",
        "User-Agent": USER_AGENT,
    })
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")[:300]
        raise SystemExit(f"HTTP {e.code} for {url}: {body}")


def validate(payload: dict) -> dict:
    """응답에서 화면에 쓸 최소 필드만 추린다. 형식이 다르면 SystemExit."""
    if not isinstance(payload, dict):
        raise SystemExit("invalid payload: not an object")
    rankings = payload.get("rankings")
    if not isinstance(rankings, list) or not rankings:
        raise SystemExit("invalid payload: rankings[] is empty")
    week = payload.get("week_start")
    if not isinstance(week, str) or not re.match(r"^\d{4}-\d{2}-\d{2}$", week):
        raise SystemExit(f"invalid payload: week_start={week!r}")

    rows = []
    for r in rankings:
        if not isinstance(r, dict):
            continue
        name, rank, score = r.get("name"), r.get("rank"), r.get("score")
        if not isinstance(name, str) or not isinstance(rank, int) or not isinstance(score, (int, float)):
            continue
        rows.append({
            "id": r.get("id"),
            "slug": r.get("slug"),
            "name": name,
            "rank": rank,
            "score": score,
            "previous_rank": r.get("previous_rank"),
        })
    if not rows:
        raise SystemExit("invalid payload: no usable rankings rows")

    cat = payload.get("category") or {}
    return {
        "source": "GenRank.com API v2",
        "source_url": "https://www.genrank.com/api/v2/docs.md",
        "endpoint": f"{API_BASE}/categories/{CATEGORY_KEY}/rankings?language={LANGUAGE}&limit={LIMIT}",
        "attribution": "출처: GenRank.com",
        "category": {"key": CATEGORY_KEY, "name": cat.get("name_ko") or cat.get("name") or "신용카드"},
        "week_start": week,
        "previous_week": payload.get("previous_week"),
        "methodology_version": payload.get("methodology_version"),
        "total": payload.get("total"),
        "rankings": rows,
    }


def render_js(snapshot: dict) -> str:
    kst = timezone(timedelta(hours=9))
    fetched_at = datetime.now(kst).isoformat(timespec="seconds")
    snapshot = dict(snapshot, fetched_at=fetched_at)
    body = json.dumps(snapshot, ensure_ascii=False, indent=1)
    return (
        "/* GenRank.com API v2 — 신용카드 카테고리 주간 순위 스냅샷 (서버에서 생성)\n"
        f" * 생성: {fetched_at} · 출처: GenRank.com (https://www.genrank.com/api/v2/docs.md)\n"
        f" * GET /categories/{CATEGORY_KEY}/rankings?language={LANGUAGE}&limit={LIMIT}\n"
        " * 키는 저장소·페이지에 없음 (GitHub Actions Secret GENRANK_API_KEY)\n"
        " * 호출: scripts/refresh_api_snapshot.py · .github/workflows/refresh-genrank-snapshot.yml\n"
        " */\n"
        f"window.GENRANK_API_SNAPSHOT = {body};\n"
    )


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="GenRank.com API v2 신용카드 순위 스냅샷 갱신")
    ap.add_argument("--check", action="store_true", help="검증만 하고 파일은 쓰지 않음")
    ap.add_argument("--from-file", help="네트워크 대신 JSON 파일에서 응답을 읽음 (오프라인 테스트)")
    ap.add_argument("--out", default=str(DEFAULT_OUT), help="출력 경로 (기본 data/api_snapshot.js)")
    args = ap.parse_args(argv)

    if args.from_file:
        payload = json.loads(Path(args.from_file).read_text(encoding="utf-8"))
    else:
        key = os.environ.get("GENRANK_API_KEY", "")
        if not key.startswith("grk_"):
            raise SystemExit("GENRANK_API_KEY is not set (grk_… key from https://www.genrank.com/api-key)")
        payload = fetch(api_url(), key)

    snapshot = validate(payload)
    out = Path(args.out)
    summary = {
        "endpoint": snapshot["endpoint"],
        "week_start": snapshot["week_start"],
        "methodology_version": snapshot["methodology_version"],
        "rankings": [{"rank": r["rank"], "name": r["name"], "score": r["score"]} for r in snapshot["rankings"]],
    }
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    if args.check:
        print("check ok — file not written")
        return 0
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(render_js(snapshot), encoding="utf-8")
    print(f"wrote {out} ({out.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
