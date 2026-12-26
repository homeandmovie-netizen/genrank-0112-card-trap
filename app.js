/* ============================================================
   전월실적 함정 — GenRank 0112 피벗 프로토타입
   의존성 0 · 외부 요청: GenRank.com API v2 호출 1건(실패 시 기준 스냅샷 폴백)
   데이터: data/cards.js (기준 스냅샷 2026-52주 폴백) · data/api_snapshot.js (서버 스냅샷 자리)
   ============================================================ */
(function () {
  "use strict";

  var D = window.CARD_TRAP_DATA;
  if (!D) return;

  /* ---------------- utils ---------------- */

  function $(sel) { return document.querySelector(sel); }
  function fmt(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function won(n) { return (n < 0 ? "−₩" : "₩") + fmt(Math.abs(n)); }
  function wonSigned(n) { return n > 0 ? "+₩" + fmt(n) : won(n); }

  var measureCtx = document.createElement("canvas").getContext("2d");

  function fitText(str, font, maxW) {
    measureCtx.font = font;
    if (measureCtx.measureText(str).width <= maxW) return str;
    var s = str;
    while (s.length > 1 && measureCtx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
    return s + "…";
  }

  function wrapLines(str, font, maxW) {
    measureCtx.font = font;
    var out = [], line = "";
    str.split(" ").forEach(function (w) {
      var sep = line.length ? " " : "";
      if (measureCtx.measureText(line + sep + w).width <= maxW) { line = line + sep + w; return; }
      if (line.length) { out.push(line); line = ""; }
      if (measureCtx.measureText(w).width <= maxW) { line = w; return; }
      var chunk = "";
      for (var k = 0; k < w.length; k++) {
        if (chunk.length && measureCtx.measureText(chunk + w[k]).width > maxW) { out.push(chunk); chunk = w[k]; }
        else chunk += w[k];
      }
      line = chunk;
    });
    if (line.length) out.push(line);
    return out;
  }

  var prefersReduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---------------- state ---------------- */

  var state = {
    spend: D.meta.defaultSpend,
    toggles: { transport: false, delivery: false, cvs: false, overseas: false, apt: false, giftcard: false },
    muted: false,
    audioUnlocked: false
  };

  /* ---------------- GenRank.com API v2 연동 (실패 시 기준 스냅샷 폴백) ----------------
     · 공식 문서 https://www.genrank.com/api/v2/docs.md
       엔드포인트: GET https://www.genrank.com/api/v2/categories/services-financial-creditcards/rankings?language=ko
       응답: { week_start, previous_week, methodology_version, rankings:[{name, rank, score, previous_rank, …}] }
     · 문서 안내: "Call the API from a server. There are no CORS headers, so a browser cannot call it
       directly, and a key placed in a page would be public."
       → 브라우저에서 직접 호출하면 CORS로 차단되므로, 페이지를 열 때 한 번 시도하고
         ① 성공하면 주차·점수·순위를 즉시 갱신(live),
         ② 실패하면 서버(GitHub Actions + scripts/refresh_api_snapshot.py)가 API v2로 받아 둔
            data/api_snapshot.js(window.GENRANK_API_SNAPSHOT)가 있으면 사용(snapshot),
         ③ 그것도 없으면 data/cards.js 기준 스냅샷(2026-52주)으로 폴백(fallback).
     · 어느 상태인지 명세서 헤더 배지·#apiStatusText·data-api-status 로 그대로 표기한다. */

  var GENRANK_API = {
    base: "https://www.genrank.com/api/v2",
    categoryKey: "services-financial-creditcards",
    language: "ko",
    limit: 10,
    timeoutMs: 2500
  };

  var apiState = { status: "checking", detail: "" };

  function apiUrl() {
    return GENRANK_API.base + "/categories/" + GENRANK_API.categoryKey +
      "/rankings?language=" + GENRANK_API.language + "&limit=" + GENRANK_API.limit;
  }

  function apiStatusLabel(status) {
    var ed = D.meta.edition;
    if (status === "live") return "GenRank API 실시간 연동 · " + ed;
    if (status === "snapshot") return "GenRank API v2 서버 스냅샷 · " + ed;
    if (status === "fallback") return "기준 스냅샷(" + ed + ") · 실시간 API 폴백";
    return "GenRank API 실시간 확인 중…";
  }

  function apiBadgeSpec() {
    var s = apiState.status;
    if (s === "live") return { text: "● " + apiStatusLabel("live"), bg: COL.greenSoft, fg: COL.greenInk };
    if (s === "snapshot") return { text: "● " + apiStatusLabel("snapshot"), bg: COL.blueSoft, fg: COL.blueInk };
    if (s === "fallback") return { text: "● " + apiStatusLabel("fallback"), bg: "#F2F4F6", fg: COL.ink2 };
    return { text: "○ GenRank API 실시간 확인 중…", bg: COL.blueSoft, fg: COL.blueInk };
  }

  function setApiStatus(status, detail) {
    apiState.status = status;
    apiState.detail = detail || "";
    try { document.documentElement.setAttribute("data-api-status", status); } catch (e) { /* ignore */ }
    var node = document.getElementById("apiStatusText");
    if (node) node.textContent = apiStatusLabel(status);
    if (lastModel) renderReceipt();
  }

  /* API 의 week_start(일요일, KST) → GenRank 주차 표기("2026-52주").
     GenRank 주차는 1월 1일이 속한 주(일요일 시작)를 그 해 1주로 센다: 2026-12-20 → 2026-52주. */
  function genrankEditionFromWeekStart(ws) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ws || ""));
    if (!m) return null;
    var d = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var year = +m[1], best = null;
    for (var yy = year - 1; yy <= year + 1; yy++) {
      var jan1 = new Date(Date.UTC(yy, 0, 1));
      var week1 = Date.UTC(yy, 0, 1 - jan1.getUTCDay());
      if (week1 <= d) best = yy + "-" + (Math.round((d - week1) / 604800000) + 1) + "주";
    }
    return best;
  }

  /* GenRank API 의 엔티티 이름 → 계산기 카드 id (이름 표기가 API/공시에서 조금씩 달라 정규화 매칭) */
  function apiCardId(name) {
    var n = String(name || "").toLowerCase().replace(/[\s()\[\]{}·._\-\/&,+]/g, "");
    if (n.indexOf("mrlife") >= 0) return "mrlife";
    if (n.indexOf("deepoil") >= 0) return "deepoil";
    if (n.indexOf("mileageplatinum") >= 0 || n.indexOf("스카이패스") >= 0) return "mileage";
    if (n.indexOf("zeroedition3") >= 0 || n.indexOf("zeroedition") >= 0) return "zero3";
    if (n.indexOf("sol") >= 0 && n.indexOf("체크") >= 0) return "solcheck";
    if (n.indexOf("트래블로그") >= 0) return "travelogue";
    if (n.indexOf("카드의정석2") >= 0 || n.indexOf("의정석2") >= 0) return "super2";
    return null;
  }

  function applyEditionDom() {
    var i, els;
    els = document.querySelectorAll(".js-edition");
    for (i = 0; i < els.length; i++) els[i].textContent = D.meta.edition;
    els = document.querySelectorAll(".js-methodology");
    for (i = 0; i < els.length; i++) els[i].textContent = D.meta.methodology;
    els = document.querySelectorAll(".js-measured");
    for (i = 0; i < els.length; i++) els[i].textContent = D.meta.measured;
  }

  function renderCardsIndex() {
    var list = document.getElementById("cardsIndex");
    if (!list) return;
    var byId = {};
    D.cards.forEach(function (c) { byId[c.id] = c; });
    var items = Array.prototype.slice.call(list.querySelectorAll(".ci-item"));
    items.forEach(function (li) {
      var c = byId[li.dataset.id];
      if (!c) return;
      var rankEl = li.querySelector(".ci-rank");
      var scoreEl = li.querySelector(".ci-score");
      if (rankEl) rankEl.textContent = String(c.genrank);
      if (scoreEl) scoreEl.textContent = "GenRank " + c.score;
    });
    items.sort(function (a, b) { return (byId[a.dataset.id].genrank - byId[b.dataset.id].genrank) || (a.dataset.id < b.dataset.id ? -1 : 1); });
    items.forEach(function (li) { list.appendChild(li); });
  }

  function rebuildWalletDom() {
    if (!walletList) return;
    walletList.innerHTML = "";
    rowEls = {};
    buildRows();
  }

  /* API 응답(rankings)을 계산기 데이터에 반영. 반영 성공 시 true */
  function applyApiRankings(payload) {
    if (!payload || !Array.isArray(payload.rankings) || !payload.rankings.length) return false;
    var byId = {};
    D.cards.forEach(function (c) { byId[c.id] = c; });
    var updates = [], gotRank1 = false, seen = {};
    payload.rankings.forEach(function (r) {
      var id = apiCardId(r && r.name);
      if (!id || !byId[id] || seen[id]) return;
      seen[id] = true;
      if (r.rank === 1) gotRank1 = true;
      updates.push({ card: byId[id], rank: r.rank, score: r.score });
    });
    if (!updates.length) return false;

    var weekStart = /^\d{4}-\d{2}-\d{2}$/.test(String(payload.week_start || "")) ? payload.week_start : null;
    var edition = genrankEditionFromWeekStart(weekStart);
    if (edition) D.meta.edition = edition;
    if (weekStart) { D.meta.measured = weekStart; D.meta.apiWeekStart = weekStart; }
    if (payload.methodology_version) D.meta.methodology = "v" + String(payload.methodology_version).replace(/^v/i, "");

    updates.forEach(function (u) {
      if (typeof u.score === "number" && isFinite(u.score)) u.card.score = Math.round(u.score * 10) / 10;
      /* API 1위 카드가 우리 7장 안에 있을 때만 순위(genrank)를 갱신 — 밖이면 계산기의 'GenRank 1위' 전제 유지 */
      if (gotRank1 && typeof u.rank === "number" && u.rank >= 1) u.card.genrank = u.rank;
    });
    if (gotRank1) {
      var maxRank = 0;
      D.cards.forEach(function (c) { if (c.genrank > maxRank) maxRank = c.genrank; });
      D.cards.forEach(function (c) { if (!seen[c.id]) c.genrank = ++maxRank; });
    }

    applyEditionDom();
    renderCardsIndex();
    rebuildWalletDom();
    firstPaintDone = false;  /* 프로그램 갱신: FLIP 애니메이션·삑 없이 바로 반영 */
    prevTopId = null;
    update({});
    firstPaintDone = true;
    return true;
  }

  function connectGenRankApi() {
    setApiStatus("checking");
    var ctrl = null;
    try { if (window.AbortController) ctrl = new AbortController(); } catch (e) { /* ignore */ }
    var timer = setTimeout(function () { try { if (ctrl) ctrl.abort(); } catch (e) { /* ignore */ } }, GENRANK_API.timeoutMs);
    var req;
    try {
      req = fetch(apiUrl(), {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: ctrl ? ctrl.signal : undefined
      });
    } catch (e) { req = Promise.reject(e); }

    req.then(function (res) {
      if (!res || !res.ok) throw new Error("HTTP " + (res ? res.status : "?"));
      return res.json();
    }).then(function (json) {
      clearTimeout(timer);
      if (applyApiRankings(json)) { setApiStatus("live"); return; }
      throw new Error("unexpected payload");
    }).catch(function (err) {
      clearTimeout(timer);
      /* ① 서버(GitHub Actions)가 GenRank API v2로 받아 둔 스냅샷이 있으면 사용 */
      var snap = window.GENRANK_API_SNAPSHOT;
      if (snap && Array.isArray(snap.rankings) && snap.rankings.length && applyApiRankings(snap)) {
        setApiStatus("snapshot", err && err.message);
        return;
      }
      /* ② 기준 스냅샷(data/cards.js · 2026-52주) 유지 */
      setApiStatus("fallback", err && err.message);
    });
  }

  /* ---------------- compute engine ---------------- */

  function categoryAmounts(spend, toggles) {
    var amt = { transport: 0, delivery: 0, cvs: 0, overseas: 0, apt: 0, giftcard: 0 };
    D.categories.forEach(function (c) {
      if (toggles[c.key]) amt[c.key] = Math.round(spend * c.share);
    });
    amt.other = spend - (amt.transport + amt.delivery + amt.cvs + amt.overseas + amt.apt + amt.giftcard);
    return amt;
  }

  /* 각 카드 단순화 모델 — 자세한 가정은 index.html '계산 기준' 참고
     · 교통은 전전월·해외는 매입일자 기준이라 한 달 늦게 반영: 매달 같은 금액을 쓴다고 가정하므로
       전월실적에는 그대로 포함된다(제외 아님).
     · 전월실적에서 실제로 빠지는 공식 제외 항목은 기프트카드 구매·선불카드 충전(giftcard). */
  var MODELS = {
    mrlife: function (card, s) {
      var excl = s.amt.giftcard;
      var eligible = s.spend - excl;
      var meets = eligible >= card.threshold;
      if (!meets) return { eligible: eligible, excl: excl, meets: false, shortfall: card.threshold - eligible, benefit: 0 };
      /* TIME 할인만 반영: TIME 업종·시간대 지출(일반 소비×60% + 편의점)의 10% → 구간별 TIME 한도로 캡.
         월납(전기·도시가스·통신)·주말(할인마트·주유) 할인은 지출 항목에 없어 미반영(보수적). */
      var tier = eligible >= 1000000 ? 2 : eligible >= 500000 ? 1 : 0;
      var timeCap = D.meta.mrlifeTimeCaps[tier];
      var target = s.amt.other * D.meta.mrlifeTimeShare + s.amt.cvs;
      var raw = Math.round(target * 0.10);
      var benefit = Math.min(raw, timeCap);
      return { eligible: eligible, excl: excl, meets: true, shortfall: 0, benefit: benefit, cap: timeCap, raw: raw };
    },
    deepoil: function (card, s) {
      var excl = s.amt.giftcard;
      var eligible = s.spend - excl;
      var meets = eligible >= card.threshold;
      if (!meets) return { eligible: eligible, excl: excl, meets: false, shortfall: card.threshold - eligible, benefit: 0 };
      var cap = eligible >= 700000 ? 15000 : 7500;
      var raw = Math.round(s.amt.cvs * 0.05);
      return { eligible: eligible, excl: excl, meets: true, shortfall: 0, benefit: Math.min(raw, cap), cap: cap };
    },
    mileage: function (card, s) {
      var base = s.spend - s.amt.apt - s.amt.transport - s.amt.giftcard;
      var baseMiles = Math.floor(base / 1000);
      var extraMiles = Math.min(Math.floor(s.amt.cvs / 1000), 2000);
      var miles = baseMiles + extraMiles;
      var benefit = Math.round(miles * D.meta.martValueKrw);
      return { eligible: s.spend, excl: 0, meets: true, shortfall: 0, benefit: benefit, miles: miles };
    },
    travelogue: function (card, s) {
      var base = s.spend - s.amt.apt - s.amt.overseas - s.amt.giftcard;
      var overseasBenefit = Math.min(Math.round(s.amt.overseas * 0.03), 50000);
      var benefit = Math.round(base * 0.01) + overseasBenefit;
      return { eligible: s.spend, excl: 0, meets: true, shortfall: 0, benefit: benefit };
    },
    zero3: function (card, s) {
      var base = s.spend - s.amt.apt - s.amt.giftcard;
      return { eligible: s.spend, excl: 0, meets: true, shortfall: 0, benefit: Math.round(base * 0.008) };
    },
    solcheck: function (card, s) {
      var excl = s.amt.apt + s.amt.overseas + s.amt.giftcard;
      var eligible = s.spend - excl;
      var meets = eligible >= card.threshold;
      if (!meets) return { eligible: eligible, excl: excl, meets: false, shortfall: card.threshold - eligible, benefit: 0 };
      var cvsB = Math.min(Math.round(s.amt.cvs * 0.05), 3000);
      var trB = Math.min(Math.round(s.amt.transport * 0.01), 3000);
      return { eligible: eligible, excl: excl, meets: true, shortfall: 0, benefit: cvsB + trB };
    },
    super2: function (card, s) {
      var base = s.spend - s.amt.apt - s.amt.giftcard;
      var benefit = Math.min(Math.round(base * 0.02), 100000);
      return { eligible: s.spend, excl: 0, meets: true, shortfall: 0, benefit: benefit };
    }
  };

  function computeModel() {
    var spend = state.spend;
    var amt = categoryAmounts(spend, state.toggles);
    var ctx = { spend: spend, amt: amt };

    var rows = D.cards.map(function (card) {
      var r = MODELS[card.model](card, ctx);
      var annualMonthly = Math.round(card.annualFee / 12);
      return {
        card: card,
        eligible: r.eligible,
        excl: r.excl,
        meets: r.meets,
        shortfall: r.shortfall,
        benefit: r.benefit,
        cap: r.cap,
        raw: r.raw,
        annualMonthly: annualMonthly,
        net: r.benefit - annualMonthly
      };
    });

    var sorted = rows.slice().sort(function (a, b) {
      return (b.net - a.net) || (b.benefit - a.benefit) || (a.card.genrank - b.card.genrank);
    });
    sorted.forEach(function (r, i) { r.walletRank = i + 1; });

    var top = sorted[0];
    var ai = null;
    rows.forEach(function (r) { if (r.card.genrank === 1) ai = r; });

    return { spend: spend, amt: amt, rows: rows, sorted: sorted, top: top, ai: ai, total: rows.length, flipped: top.card.id !== ai.card.id };
  }

  /* ---------------- audio: card terminal "삑-" ---------------- */

  var audioCtx = null;
  var lastBeepAt = 0;

  function unlockAudio() {
    if (state.audioUnlocked) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
      state.audioUnlocked = true;
    } catch (e) { /* audio unavailable: silent fallback */ }
  }

  function beep(freq, dur, vol) {
    if (state.muted || !audioCtx) return;
    try {
      if (audioCtx.state === "suspended") audioCtx.resume();
      var t0 = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.setValueAtTime(Math.round(freq * 0.82), t0 + dur * 0.52);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
      gain.gain.setValueAtTime(vol, t0 + dur * 0.78);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch (e) { /* ignore */ }
  }

  function beepFlip() {
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    if (now - lastBeepAt < 320) return;
    lastBeepAt = now;
    beep(2350, 0.15, 0.16);
  }

  /* ---------------- receipt canvas (Toss-style statement card) ---------------- */

  var RW = 720;      /* logical width */
  var DPR = 2;       /* output 1440px wide for crisp PNG */
  var RAD = 44;      /* card corner radius (logical px) */

  var COL = {
    ink: "#191F28", ink2: "#4E5968", muted: "#8B95A1",
    red: "#F04452", redInk: "#D62436", redSoft: "#FDECEE",
    green: "#03B26C", greenInk: "#009A5B", greenSoft: "#E7F8F0",
    blue: "#3182F6", blueInk: "#1B64DA", blueSoft: "#E8F3FF",
    line: "#E5E8EB", paper: "#FFFFFF"
  };
  var F_SANS = '"Pretendard", -apple-system, "Apple SD Gothic Neo", "Noto Sans CJK KR", "Noto Sans KR", "Malgun Gothic", sans-serif';

  var canvas = $("#receipt");
  var rctx = canvas.getContext("2d");

  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function receiptSummary(m) {
    var ai = m.ai, top = m.top;
    if (top.card.id === ai.card.id) {
      if (!ai.meets) {
        return "GenRank AI 추천 1위 카드는 전월실적이 " + fmt(ai.shortfall) + "원 모자라 이번 달 혜택이 0원입니다.";
      }
      return "전월실적을 채운 이번 달, GenRank AI 추천 1위 " + ai.card.name + "가 내 지갑에서도 1위 (" + won(ai.net) + ").";
    }
    if (!ai.meets) {
      return "GenRank AI 추천 1위 " + ai.card.name + "는 전월실적 " + fmt(ai.shortfall) + "원이 모자라 ₩0. 내 지갑 1위는 GenRank " + top.card.genrank + "위 " + top.card.name + ".";
    }
    return "GenRank AI 추천 1위 카드의 월 혜택은 " + fmt(ai.benefit) + "원. 연회비까지 빼면 내 지갑 1위는 " + top.card.name + " (" + won(top.net) + ").";
  }

  function buildReceipt(m) {
    var W = RW, L = 40, R = W - 40, CX = W / 2, CW = R - L;
    var items = [];
    var y = 40;

    function push(fn) { items.push(fn); }

    function lbl(str, x, yy, font, color, align) {
      push(function (c) {
        c.font = font; c.fillStyle = color; c.textAlign = align || "left";
        c.textBaseline = "alphabetic"; c.fillText(str, x, yy);
      });
    }

    function rule(yy) {
      push(function (c) {
        c.save(); c.strokeStyle = COL.line; c.lineWidth = 2;
        c.beginPath(); c.moveTo(L, yy); c.lineTo(R, yy); c.stroke(); c.restore();
      });
    }

    /* pill(x, topY, label, bg, fg, fontSize) → returns pill height */
    function pill(x, yy, label, bg, fg, fs) {
      fs = fs || 15;
      push(function (c) {
        c.font = "700 " + fs + "px " + F_SANS;
        var h = fs + 16;
        var w = c.measureText(label).width + 26;
        rr(c, x, yy, w, h, h / 2);
        c.fillStyle = bg; c.fill();
        c.fillStyle = fg; c.textAlign = "left"; c.textBaseline = "middle";
        c.fillText(label, x + 13, yy + h / 2 + 1);
      });
      return fs + 16;
    }

    function kv(label, value, opt) {
      opt = opt || {};
      var yy = y;
      var fs = opt.fs || 15.5;
      var vs = opt.vs || 17;
      lbl(label, L, yy, (opt.lw || 500) + " " + fs + "px " + F_SANS, opt.lc || COL.ink2, "left");
      lbl(value, R, yy, (opt.vw || 700) + " " + vs + "px " + F_SANS, opt.vc || COL.ink, "right");
      y += opt.gap || 25;
    }

    var ai = m.ai, top = m.top, same = top.card.id === ai.card.id;
    var edLabel = D.meta.edition || "2026-52주";

    /* ---- header ---- */
    var ph = pill(L, y, "GENRANK 0112 · " + edLabel, COL.blueSoft, COL.blueInk, 15);
    lbl("NO. " + String(edLabel).replace(/주\s*$/, ""), R, y + ph / 2 + 5, "600 14px " + F_SANS, COL.muted, "right");
    y += ph + 16;
    lbl("전월실적 요약 명세서", L, y + 29, "800 30px " + F_SANS, COL.ink, "left"); y += 29 + 9;
    lbl("GenRank AI 추천 1위 카드, 내 지갑에서는?", L, y + 15, "500 16px " + F_SANS, COL.muted, "left"); y += 15 + 10;
    /* API 상태 배지 — 실시간 연동 / 기준 스냅샷 폴백을 명세서에 그대로 표기 */
    var ab = apiBadgeSpec();
    var abh = pill(L, y, ab.text, ab.bg, ab.fg, 14.5);
    y += abh + 12;
    rule(y); y += 18;

    /* ---- summary ---- */
    kv("이번 달 카드 사용액", fmt(m.spend) + "원", { lw: 600, fs: 16, vw: 800, vs: 23, gap: 31 });
    kv(ai.card.name + "가 보는 실적", fmt(ai.eligible) + "원", { fs: 15.5, vs: 17.5, gap: 26 });
    if (ai.excl > 0) {
      kv("  └ 실적 제외(기프트카드·선불충전)", "−" + fmt(ai.excl) + "원", { lc: COL.muted, vc: COL.redInk, fs: 15, vs: 16, gap: 24 });
    }
    rule(y - 7); y += 15;

    /* ---- Block A: GenRank 1위 ---- */
    pill(L, y, "GENRANK 1위", COL.red, "#fff", 15);
    lbl("점수 " + ai.card.score, R, y + 21, "600 15px " + F_SANS, COL.muted, "right");
    y += 31 + 10;
    lbl(fitText(ai.card.name, "800 26px " + F_SANS, CW), L, y + 23, "800 26px " + F_SANS, COL.ink, "left"); y += 23 + 11;
    lbl(fitText("표면 혜택: " + ai.card.headline, "500 16px " + F_SANS, CW), L, y + 13, "500 16px " + F_SANS, COL.ink2, "left"); y += 13 + 18;
    kv("전월실적 문턱", fmt(ai.card.threshold) + "원 이상", { fs: 15.5, vs: 16.5, gap: 27 });
    kv("이 카드가 보는 내 실적", fmt(ai.eligible) + "원", { fs: 15.5, vs: 18, vw: 800, vc: ai.meets ? COL.ink : COL.redInk, gap: 26 });

    if (!ai.meets) {
      kv("판정", "미달 −" + fmt(ai.shortfall) + "원", { lc: COL.redInk, vc: COL.redInk, fs: 15.5, vw: 800, vs: 17, gap: 22 });
      lbl("GENRANK 1위 카드 → 내 지갑 실제 혜택", CX, y + 14, "600 16px " + F_SANS, COL.ink2, "center"); y += 14 + 7;
      lbl("₩0", CX, y + 54, "800 58px " + F_SANS, COL.red, "center"); y += 54 + 10;
      lbl("(전월실적 미달 " + fmt(ai.shortfall) + "원!)", CX, y + 15, "700 17px " + F_SANS, COL.redInk, "center"); y += 15 + 12;
    } else {
      kv("판정", "충족 (+" + fmt(ai.eligible - ai.card.threshold) + "원 여유)", { lc: COL.greenInk, vc: COL.greenInk, fs: 15.5, vw: 800, vs: 16, gap: 22 });
      lbl("GENRANK 1위 카드 → 내 지갑 실제 혜택", CX, y + 14, "600 16px " + F_SANS, COL.ink2, "center"); y += 14 + 7;
      lbl(won(ai.benefit), CX, y + 52, "800 54px " + F_SANS, same ? COL.greenInk : COL.ink, "center"); y += 52 + 10;
      lbl("(전월실적 충족 · TIME 한도 " + fmt(ai.cap) + "원 중 " + fmt(ai.benefit) + "원)", CX, y + 14, "600 15.5px " + F_SANS, COL.ink2, "center"); y += 14 + 12;
    }
    lbl("연회비 월 " + fmt(ai.annualMonthly) + "원 차감 → 실질 손익 " + wonSigned(ai.net), CX, y + 13, "500 14.5px " + F_SANS, COL.muted, "center"); y += 13 + 12;
    if (ai.card.model === "mrlife") {
      lbl(fitText("가정: TIME 지출 = 일반 소비×60% + 편의점 · 월납·주말 할인 미반영", "500 13px " + F_SANS, CW), CX, y + 12, "500 13px " + F_SANS, COL.muted, "center"); y += 12 + 7;
    }

    /* ---- Block B: 내 지갑 1위 ---- */
    rule(y - 3); y += 20;
    pill(L, y, same ? "내 지갑 1위 = GENRANK 1위" : "내 지갑 1위", COL.green, "#fff", 15);
    lbl(same ? "역전 없음" : "GENRANK " + top.card.genrank + "위 → 1위", R, y + 21, "700 15px " + F_SANS, COL.greenInk, "right");
    y += 31 + 10;
    lbl(fitText(top.card.name, "800 24px " + F_SANS, CW), L, y + 21, "800 24px " + F_SANS, COL.ink, "left"); y += 21 + 10;
    lbl(fitText(top.card.thresholdRule + " · " + top.card.headline, "500 15px " + F_SANS, CW), L, y + 13, "500 15px " + F_SANS, COL.muted, "left"); y += 13 + 18;
    if (top.card.threshold > 0 && !top.meets) {
      lbl(fitText("전월실적 " + fmt(top.card.threshold) + "원 대비 " + fmt(top.shortfall) + "원 부족 — 이번 달 혜택 0원", "700 15px " + F_SANS, CW), L, y + 13, "700 15px " + F_SANS, COL.redInk, "left"); y += 13 + 16;
    }
    kv("월 혜택", fmt(top.benefit) + "원", { fs: 15.5, vs: 16.5, gap: 27 });
    kv("연회비 (월 환산)", top.annualMonthly > 0 ? "−" + fmt(top.annualMonthly) + "원" : "없음", { fs: 15.5, vs: 16.5, vc: COL.ink2, gap: 26 });
    lbl(same ? "GENRANK 1위 = 내 지갑 실제 혜택" : "내 지갑 1위 카드 → 내 지갑 실제 혜택", CX, y + 14, "600 16px " + F_SANS, COL.ink2, "center"); y += 14 + 7;
    lbl(won(top.net), CX, y + 52, "800 54px " + F_SANS, COL.greenInk, "center"); y += 52 + 10;
    lbl(top.annualMonthly > 0 ? "(월 혜택 " + fmt(top.benefit) + "원 − 연회비 " + fmt(top.annualMonthly) + "원)" : "(월 혜택 " + fmt(top.benefit) + "원 · 연회비 없음)", CX, y + 14, "600 15.5px " + F_SANS, COL.ink2, "center"); y += 14 + 12;

    /* ---- closing ---- */
    rule(y - 3); y += 20;
    kv("GenRank 1위의 내 지갑 순위", ai.walletRank + "위 / " + m.total + "장", { fs: 15.5, vw: 800, vs: 16.5, vc: same ? COL.greenInk : COL.redInk, gap: 21 });

    var sumFont = "600 15.5px " + F_SANS;
    var sumLines = wrapLines(receiptSummary(m), sumFont, CW - 6);
    sumLines.forEach(function (ln, i) { lbl(ln, CX, y + 15 + i * 23, sumFont, COL.ink, "center"); });
    y += 15 + sumLines.length * 23 + 2;

    lbl("출처: GenRank.com 신용카드 " + edLabel + " (" + D.meta.methodology + ") · 카드사 공시 기반 예시 계산", CX, y + 13, "500 13px " + F_SANS, COL.muted, "center"); y += 13 + 15;
    lbl("발급·이용 권유 아님 · 카드 조건은 공시 기준 · GenRank 0112", CX, y + 12, "500 13px " + F_SANS, COL.muted, "center"); y += 12 + 12;

    return {
      height: Math.round(y + 28),
      draw: function (c) { items.forEach(function (fn) { fn(c); }); }
    };
  }

  var printT = 1;
  var printRaf = 0;

  function renderReceipt() {
    if (!lastModel) return;
    var R = buildReceipt(lastModel);
    var H = R.height;
    if (canvas.width !== RW * DPR || canvas.height !== H * DPR) {
      canvas.width = RW * DPR;
      canvas.height = H * DPR;
    }
    rctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    rctx.clearRect(0, 0, RW, H);
    rctx.save();
    if (printT < 1) {
      rctx.beginPath();
      rctx.rect(0, 0, RW, H * printT);
      rctx.clip();
    }
    rr(rctx, 0, 0, RW, H, RAD);
    rctx.fillStyle = COL.paper;
    rctx.fill();
    rctx.save();
    rctx.lineWidth = 2;
    rctx.strokeStyle = COL.line;
    rr(rctx, 1, 1, RW - 2, H - 2, RAD - 1);
    rctx.stroke();
    rctx.restore();
    rr(rctx, 0, 0, RW, H, RAD);
    rctx.clip();
    R.draw(rctx);
    rctx.restore();
  }

  function startPrintAnim(dur) {
    if (prefersReduced) { printT = 1; renderReceipt(); return; }
    if (printRaf) cancelAnimationFrame(printRaf);
    var start = performance.now();
    dur = dur || 700;
    printT = 0;
    var tick = function (now) {
      var t = Math.min(1, (now - start) / dur);
      printT = 1 - Math.pow(1 - t, 3);
      renderReceipt();
      if (t < 1) printRaf = requestAnimationFrame(tick);
      else { printT = 1; printRaf = 0; renderReceipt(); }
    };
    printRaf = requestAnimationFrame(tick);
  }

  /* ---------------- DOM refs ---------------- */

  var rangeEl = $("#spend");
  var spendOut = $("#spendOut");
  var chipsEl = $("#chips");
  var flipEl = $("#flip");
  var aiName = $("#aiName"), aiValue = $("#aiValue"), aiNote = $("#aiNote");
  var topLabel = $("#topLabel"), topName = $("#topName"), topValue = $("#topValue"), topNote = $("#topNote");
  var ledeEl = $("#lede");
  var walletList = $("#walletList");
  var rankState = $("#rankState");
  var rankLive = $("#rankLive");
  var muteBtn = $("#muteBtn");
  var downloadBtn = $("#downloadBtn");
  var copyBtn = $("#copyBtn");

  var rowEls = {};
  var chipEls = {};
  var lastModel = null;
  var prevTopId = null;
  var firstPaintDone = false;
  var flipTimer = 0;
  var liveTimer = 0;

  /* 순위·결과 영역 스크린리더 안내 (aria-live="polite" — 입력이 멈추면 한 번만) */
  function announce(m) {
    if (!rankLive) return;
    clearTimeout(liveTimer);
    liveTimer = setTimeout(function () {
      var ai = m.ai, top = m.top;
      var aiTxt = ai.meets
        ? "월 혜택 " + fmt(ai.benefit) + "원, 연회비 빼면 " + won(ai.net)
        : "전월실적 " + fmt(ai.shortfall) + "원 미달로 0원";
      rankLive.textContent = "내 지갑 순위 1위 " + top.card.name + ", " + won(top.net) + ". GenRank AI 추천 1위 카드 " + ai.card.name + "는 " + aiTxt + ".";
    }, 550);
  }

  /* ---------------- build chips & rows ---------------- */

  function buildChips() {
    D.categories.forEach(function (c) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.dataset.key = c.key;
      b.setAttribute("aria-pressed", "false");
      b.title = c.hint + " · 사용액의 " + Math.round(c.share * 100) + "%로 가정";
      var ico = document.createElement("span"); ico.className = "chip-ico"; ico.setAttribute("aria-hidden", "true"); ico.textContent = c.icon;
      var nm = document.createElement("span"); nm.className = "chip-name"; nm.textContent = c.label;
      var sh = document.createElement("span"); sh.className = "chip-share"; sh.textContent = Math.round(c.share * 100) + "%";
      b.appendChild(ico); b.appendChild(nm); b.appendChild(sh);
      b.addEventListener("click", function () {
        unlockAudio();
        state.toggles[c.key] = !state.toggles[c.key];
        b.setAttribute("aria-pressed", String(state.toggles[c.key]));
        update({ fromUser: true });
      });
      chipEls[c.key] = b;
      chipsEl.appendChild(b);
    });
  }

  function buildRows() {
    D.cards.forEach(function (card) {
      var li = document.createElement("li");
      li.className = "wrow" + (card.genrank === 1 ? " is-ai" : "");
      li.dataset.id = card.id;

      var wrank = document.createElement("div"); wrank.className = "wrank";
      var wrankNum = document.createElement("span"); wrankNum.className = "wrank-num"; wrankNum.textContent = "-";
      var wrankLbl = document.createElement("span"); wrankLbl.className = "wrank-label"; wrankLbl.textContent = "내 지갑";
      wrank.appendChild(wrankNum); wrank.appendChild(wrankLbl);

      var main = document.createElement("div"); main.className = "wmain";
      var title = document.createElement("div"); title.className = "wtitle";
      var nm = document.createElement("span"); nm.className = "wname"; nm.textContent = card.name;
      var tagDelta = document.createElement("span"); tagDelta.className = "wtag same"; tagDelta.dataset.tag = "delta";
      title.appendChild(nm); title.appendChild(tagDelta);
      if (card.genrank === 1) {
        var tagAi = document.createElement("span"); tagAi.className = "wtag ai"; tagAi.textContent = "GenRank 1위";
        title.appendChild(tagAi);
      }
      (card.badges || []).forEach(function (b) {
        var tagNote = document.createElement("span"); tagNote.className = "wtag note"; tagNote.textContent = b;
        title.appendChild(tagNote);
      });
      var tagFail = document.createElement("span"); tagFail.className = "wtag fail"; tagFail.dataset.tag = "fail"; tagFail.textContent = "전월실적 미달"; tagFail.hidden = true;
      title.appendChild(tagFail);

      var meta = document.createElement("div"); meta.className = "wmeta"; meta.textContent = card.meta;
      var bar = document.createElement("div"); bar.className = "wbar";
      var barI = document.createElement("i"); barI.style.width = "0%";
      bar.appendChild(barI);

      main.appendChild(title); main.appendChild(meta); main.appendChild(bar);

      var side = document.createElement("div"); side.className = "wside";
      var net = document.createElement("div"); net.className = "wnet"; net.textContent = "₩0";
      var brk = document.createElement("div"); brk.className = "wbreak"; brk.textContent = "";
      side.appendChild(net); side.appendChild(brk);

      li.appendChild(wrank); li.appendChild(main); li.appendChild(side);
      rowEls[card.id] = li;
    });
  }

  /* ---------------- FLIP reorder animation ---------------- */

  function reorderRows(sorted, animate) {
    var firstTops = {};
    if (animate) {
      sorted.forEach(function (r) { firstTops[r.card.id] = rowEls[r.card.id].getBoundingClientRect().top; });
    }
    sorted.forEach(function (r) { walletList.appendChild(rowEls[r.card.id]); });
    if (!animate) return;
    sorted.forEach(function (r) {
      var el = rowEls[r.card.id];
      var dy = firstTops[r.card.id] - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 0.5) {
        el.style.transition = "none";
        el.style.transform = "translateY(" + dy + "px)";
        void el.offsetHeight;
        el.style.transition = "transform .42s cubic-bezier(.2,.85,.25,1)";
        el.style.transform = "translateY(0)";
        (function (node) {
          var clear = function () { node.style.transition = ""; node.removeEventListener("transitionend", clear); };
          node.addEventListener("transitionend", clear);
        })(el);
      }
    });
  }

  /* ---------------- update ---------------- */

  function update(opts) {
    opts = opts || {};
    var m = computeModel();
    lastModel = m;
    var ai = m.ai, top = m.top;

    var topChanged = prevTopId !== null && prevTopId !== top.card.id;

    /* slider visuals */
    spendOut.textContent = fmt(m.spend) + "원";
    rangeEl.setAttribute("aria-valuetext", fmt(m.spend) + "원");
    var pct = ((m.spend - D.meta.minSpend) / (D.meta.maxSpend - D.meta.minSpend)) * 100;
    rangeEl.style.setProperty("--pct", pct.toFixed(2) + "%");

    /* lede */
    if (!ai.meets) {
      ledeEl.innerHTML = "GenRank.com이 AI 추천 1위 카드로 올린 <b>" + ai.card.name + "</b>. 이번 달 <b>" + fmt(m.spend) + "원</b>을 쓰면 전월실적 30만 원에 <b>" + fmt(ai.shortfall) + "원</b>이 모자라, 실제 받는 혜택은 <b>0원</b>입니다.";
    } else if (top.card.id === ai.card.id) {
      ledeEl.innerHTML = "전월실적 30만 원을 넘긴 이번 달(" + fmt(ai.eligible) + "원), <b>" + ai.card.name + "</b>가 내 지갑에서도 1위 — 월 혜택 <b>" + fmt(ai.benefit) + "원</b>(TIME 한도 " + fmt(ai.cap) + "원), 연회비 차감 후 <b>" + won(ai.net) + "</b>.";
    } else {
      ledeEl.innerHTML = "전월실적을 넘긴 이번 달, <b>" + ai.card.name + "</b>의 월 혜택은 <b>" + fmt(ai.benefit) + "원</b>. 그런데 연회비까지 빼면 내 지갑 1위는 <b>" + top.card.name + "</b> (" + won(top.net) + ").";
    }

    /* flip strip */
    aiName.textContent = ai.card.name;
    aiValue.textContent = ai.meets ? won(ai.benefit) : "₩0";
    aiNote.textContent = !ai.meets
      ? "전월실적 " + fmt(ai.shortfall) + "원 미달 · 표면 혜택은 " + ai.card.headline
      : "전월실적 충족 (" + fmt(ai.eligible) + "원) · TIME 한도 " + fmt(ai.cap) + "원 중 " + fmt(ai.benefit) + "원";

    topLabel.textContent = top.card.id === ai.card.id ? "내 지갑 1위 = GenRank 1위" : "내 지갑 1위 · GenRank " + top.card.genrank + "위";
    topName.textContent = top.card.name;
    topValue.textContent = won(top.net);
    topNote.textContent = "월 혜택 " + fmt(top.benefit) + "원 · " + (top.annualMonthly > 0 ? "연회비 " + fmt(top.annualMonthly) + "원" : "연회비 없음");

    flipEl.classList.toggle("show-stamp", m.flipped);

    /* ranking rows */
    reorderRows(m.sorted, firstPaintDone);

    var maxNet = 1;
    m.sorted.forEach(function (r) { if (r.net > maxNet) maxNet = r.net; });

    m.sorted.forEach(function (r, i) {
      var el = rowEls[r.card.id];
      var rank = i + 1;
      el.setAttribute("aria-posinset", String(rank));
      el.setAttribute("aria-setsize", String(m.total));
      el.classList.toggle("is-top", rank === 1);

      el.querySelector(".wrank-num").textContent = String(rank);

      var delta = r.card.genrank - rank;
      var tag = el.querySelector('[data-tag="delta"]');
      if (delta > 0) { tag.className = "wtag up"; tag.textContent = r.card.genrank + "위 → " + rank + "위 ▲" + delta; }
      else if (delta < 0) { tag.className = "wtag down"; tag.textContent = r.card.genrank + "위 → " + rank + "위 ▼" + (-delta); }
      else { tag.className = "wtag same"; tag.textContent = r.card.genrank + "위 = " + rank + "위"; }

      var unmet = r.card.threshold > 0 && !r.meets;
      el.querySelector('[data-tag="fail"]').hidden = !unmet;

      var meta = el.querySelector(".wmeta");
      if (unmet) {
        meta.innerHTML = "전월실적 " + fmt(r.card.threshold) + "원 대비 <b>" + fmt(r.shortfall) + "원 부족</b> → 이번 달 혜택 0원";
      } else {
        meta.textContent = r.card.meta;
      }

      var netEl = el.querySelector(".wnet");
      netEl.textContent = won(r.net);
      netEl.classList.toggle("is-neg", r.net < 0);

      var feeTxt = r.annualMonthly > 0 ? "연회비 −" + fmt(r.annualMonthly) + "원" : "연회비 없음";
      el.querySelector(".wbreak").textContent = (r.benefit === 0 ? "월 혜택 0원 · " : "월 혜택 " + fmt(r.benefit) + "원 · ") + feeTxt;

      var barI = el.querySelector(".wbar i");
      var p = r.net > 0 ? Math.max(4, Math.round((r.net / maxNet) * 100)) : 0;
      barI.style.width = p + "%";
    });

    var active = D.categories.filter(function (c) { return state.toggles[c.key]; }).map(function (c) { return c.label; });
    rankState.textContent = "이번 달 " + fmt(m.spend) + "원 · 추가 지출: " + (active.length ? active.join(", ") : "없음");
    announce(m);

    /* receipt */
    if (opts.first) {
      renderReceipt();
    } else if (topChanged && opts.fromUser) {
      startPrintAnim(prefersReduced ? 1 : 620);
    } else {
      renderReceipt();
    }

    /* flip moment */
    if (topChanged && opts.fromUser) {
      flipEl.classList.remove("is-flipping");
      void flipEl.offsetWidth;
      flipEl.classList.add("is-flipping");
      if (flipTimer) clearTimeout(flipTimer);
      flipTimer = setTimeout(function () { flipEl.classList.remove("is-flipping"); }, 950);
      beepFlip();
    }

    prevTopId = top.card.id;
    firstPaintDone = true;
  }

  /* ---------------- buttons ---------------- */

  function flashBtn(btn, text) {
    var span = btn.querySelector(".btn-label");
    if (!span) {
      span = document.createElement("span");
      span.className = "btn-label";
      while (btn.firstChild) span.appendChild(btn.firstChild);
      btn.appendChild(span);
    }
    if (!btn.dataset.orig) btn.dataset.orig = span.textContent;
    span.textContent = text;
    btn.classList.add("is-done");
    clearTimeout(btn._t);
    btn._t = setTimeout(function () {
      span.textContent = btn.dataset.orig;
      btn.classList.remove("is-done");
    }, 1600);
  }

  downloadBtn.addEventListener("click", function () {
    unlockAudio();
    if (printRaf) { cancelAnimationFrame(printRaf); printRaf = 0; }
    printT = 1;
    renderReceipt();
    try {
      canvas.toBlob(function (blob) {
        if (!blob) return;
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "전월실적함정_영수증_" + fmt(state.spend) + "원.png";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 2500);
        flashBtn(downloadBtn, "저장됨 ✓");
      }, "image/png");
    } catch (e) { /* ignore */ }
  });

  copyBtn.addEventListener("click", function () {
    if (!lastModel) return;
    var m = lastModel, ai = m.ai, top = m.top;
    var text = [
      "전월실적 함정 — GenRank AI 추천 1위 카드 " + ai.card.name + ": 내 지갑 실제 혜택 " + (ai.meets ? won(ai.benefit) : "₩0") + (!ai.meets ? " (전월실적 " + fmt(ai.shortfall) + "원 미달)" : ""),
      "내 지갑 1위: " + top.card.name + " (GenRank " + top.card.genrank + "위) — 월 " + won(top.net),
      "이번 달 " + fmt(m.spend) + "원" + (ai.excl > 0 ? " · 실적 제외(기프트카드·선불충전) " + fmt(ai.excl) + "원" : "") + " · 출처: GenRank.com 신용카드 " + D.meta.edition
    ].join("\n");

    function done() { flashBtn(copyBtn, "복사됨 ✓"); }
    function fallback() {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        done();
      } catch (e) { /* ignore */ }
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  });

  /* ---------------- mute ---------------- */

  function setMuted(muted) {
    state.muted = muted;
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.setAttribute("aria-label", muted ? "삑- 단말기 소리 꺼짐. 누르면 켜기" : "삑- 단말기 소리 켜짐. 누르면 끄기");
    muteBtn.querySelector(".sound-ico").textContent = muted ? "🔇" : "🔊";
    muteBtn.querySelector(".sound-txt").textContent = muted ? "소리 꺼짐" : "소리 켜짐";
  }

  muteBtn.addEventListener("click", function () {
    setMuted(!state.muted);
    if (!state.muted) {
      unlockAudio();
      beep(1900, 0.06, 0.08);
    }
  });

  /* ---------------- range input ---------------- */

  rangeEl.min = String(D.meta.minSpend);
  rangeEl.max = String(D.meta.maxSpend);
  rangeEl.step = String(D.meta.step);
  rangeEl.value = String(state.spend);

  rangeEl.addEventListener("input", function () {
    unlockAudio();
    state.spend = Number(rangeEl.value);
    update({ fromUser: true });
  });

  /* unlock audio on any first gesture */
  ["pointerdown", "keydown", "touchstart"].forEach(function (evt) {
    document.addEventListener(evt, unlockAudio, { passive: true, once: true });
  });

  /* ---------------- init ---------------- */

  function init() {
    buildChips();
    buildRows();
    printT = prefersReduced ? 1 : 0;
    update({ first: true });

    if (!prefersReduced) {
      startPrintAnim(900);
      setTimeout(function () {
        if (flipEl.classList.contains("is-flipping")) return;
        flipEl.classList.add("is-flipping");
        setTimeout(function () { flipEl.classList.remove("is-flipping"); }, 950);
      }, 420);
    }

    /* GenRank.com API v2 실시간 호출 시도 → 실패 시 서버 스냅샷/기준 스냅샷 폴백 */
    connectGenRankApi();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
