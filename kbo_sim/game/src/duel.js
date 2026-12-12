/* 승부처 수 싸움(경기 플레이 1단계).
 *  - 승부처: 지금 타석이 '안타면 어디까지 오르고 아웃이면 어디까지 떨어지나'(승리 확률 차)가 큰 타석. 승리 확률은 화면의 참고 모델(리그 평균 타자·투수로 남은 경기를 굴린 값)과 같다.
 *  - 수 싸움(⚠ 게임 설정): 승부처 타석에서 3번 주고받는다. 투수는 빠른 공 정면 승부 / 변화구 승부 / 유인구, 타자는 빠른 공 노림 / 변화구 노림 / 기다리기 중 하나를 동시에 고른다.
 *    읽힌 쪽이 크게 잃고(−2), 나머지는 상대가 조금 얻는다(+1). 표의 모든 가로줄·세로줄 합이 0이라, 한쪽이 무작위로 고르면 기댓값은 정확히 0이다.
 *  - 결과: 세 번의 합(투수 쪽 우세도: +3·0·−3·−6 중 하나)이 그 타석의 삼진·볼넷·홈런·인플레이 안타 확률을 직선으로 움직인다.
 *    우세도 1당 삼진 ×(1+0.025), 볼넷 ×(1−0.03), 홈런 ×(1−0.025), 인플레이 안타 ×(1−0.0075) — +3이면 삼진 +7.5%, −6(두 번 이상 읽힘)이면 삼진 −15%·볼넷 +18%·홈런 +15%.
 *    자르지 않은 직선이라 한쪽이 무작위로 고르면 보정의 기댓값이 정확히 1(효과 없음)이다.
 *    타석 결과 자체는 엔진이 지금과 같은 방식(선수 능력·구장·수비)으로 계산한다. 수 싸움은 내가 직접 고른 타석에만 쓰이고, AI끼리·자동 진행 경기는 그대로다.
 *  - 상대 AI의 성향(⚠ 게임 설정): 실제 구종 기록이 아니라 이 게임의 능력치에서 만든다. 타자 — 홈런 비율 높으면 빠른 공 노림, 삼진 적으면 변화구 노림, 볼넷 많으면 기다리기.
 *    투수 — 삼진 많으면(구위) 빠른 공, 볼넷 적으면(제구) 변화구, 볼넷 많으면 유인구. 여기에 '이 경기에서 내가 고른 것'을 읽고 맞서는 쪽으로 기운다. 한 선택의 확률은 15~60%. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, clamp, KO0 } = LG.OFFC;
  const PIT = ['fast', 'brk', 'lure'], BAT = ['sitF', 'sitB', 'take'];
  const M = [[-2, 1, 1], [1, -2, 1], [1, 1, -2]];   /* 투수 쪽 득실: 가로 = 투수 선택, 세로 = 타자 선택 */
  const LBL = { fast: '빠른 공 정면 승부', brk: '변화구 승부', lure: '유인구', sitF: '빠른 공 노림', sitB: '변화구 노림', take: '기다리기' };
  const TXT = [
    ['빠른 공을 노리고 있었다 — 정타성 타구가 아슬아슬하게 파울', '변화구를 기다리던 방망이가 빠른 공에 늦었다', '기다리던 타자 앞으로 꽂히는 빠른 공'],
    ['빠른 공 타이밍에 떨어지는 변화구 — 헛스윙', '노리던 변화구가 들어왔다 — 강한 타구가 파울라인을 살짝 벗어났다', '변화구가 존 구석에 걸쳤다 — 지켜볼 수밖에 없었다'],
    ['빠른 공 노림수에 유인구 — 방망이가 따라 나갔다', '변화구 노림수가 유인구에 끌려 나갔다', '유인구에 속지 않았다 — 볼, 타자가 카운트를 잡았다']];
  /* 공 하나 = 한 번의 수 싸움. 카운트 모델(⚠ 게임 설정): 파울 비율 PF 고정, 볼·스트라이크 확률은 엔진이 계산한 이 타석의 삼진·볼넷 확률이 그대로 나오도록 맞춘다(무작위로 고르면 엔진과 같은 분포).
   * A: 수 싸움 결과가 스트라이크 확률을 움직이는 폭(투수 승 +A, 타자 승 −2A, 비율) · W: 결정구 카운트(2스트라이크·3볼) 배율 · QB/QH: 누적 우세가 인플레이 타구의 안타·홈런 확률을 움직이는 폭 · cap: 공 수 상한 */
  const K = { lean: 0.35, read: 0.6, pMin: 0.15, pMax: 0.6, swing: 0.18, maxPerGame: 8, PF: 0.18, A: 0.2, W: 1.5, QB: 0.02, QH: 0.05, cap: 12 };
  proto.duelTerms = function () { return Object.assign({ labels: Object.assign({}, LBL) }, K); };

  /* ---- 승리 확률 참고 모델(화면의 '우리 승리 확률'과 같은 식) ---- */
  const WP_CACHE = new Map(), WPR = { s2: 0.75, t1: 0.3, d1: 0.5, sf: 0.55, adv: 0.4, roe: 0.015, adv0: 0.013 };
  /* WPR: adv0: 타석 전 주자 한 베이스 진루(폭투·포일·보크·진루 실책 몫). 이 모델은 단순 주루 규칙을 엔진 경기당 득점에 맞춘 것이라 엔진 합(0.0449)이 아니라 엔진 득점(약 5.01)에 맞춘 값. 주루·실책 가정(⚠): 단타 2루→홈 75%·1루→3루 30%, 2루타 1루→홈 50%, 아웃 때 3루→홈 55%·2루→3루 40%, 인플레이 아웃의 1.5%는 실책 출루 — 이 게임 엔진의 경기당 득점에 맞춘 값 */
  proto.wpHomeAt = function (inn, top, outs, bases, diff, maxInn) {
    const lb = this.S.calib.lb, b = bases.map(x => !!x); maxInn = maxInn || 11;
    const key = [inn, top ? 1 : 0, outs, b.map(x => x ? 1 : 0).join(''), diff, maxInn].join('|'); let ph = WP_CACHE.get(key);
    if (ph === undefined) {
      let seed = 0; for (const ch of key) seed = (Math.imul(seed ^ ch.charCodeAt(0), 16777619) + 2166136261) >>> 0; const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const pk = lb.k, pbb = lb.bb + lb.hbp, phr = lb.hr, bab = lb.babip, xbh = lb.xbh, tri = lb.tri || 0.08, N = 2000;
      const half = (o0, b0) => { let o = o0, r = 0, B = b0.slice(); while (o < 3) { if ((B[0] || B[1] || B[2]) && rnd() < WPR.adv0) { if (B[2]) r++; B = [false, B[0], B[1]]; } const u = rnd(); if (u < pk) { o++; continue; } if (u < pk + pbb) { if (B[0]) { if (B[1]) { if (B[2]) r++; B[2] = true; } B[1] = true; } B[0] = true; continue; } if (u < pk + pbb + phr) { r += 1 + B.filter(Boolean).length; B = [false, false, false]; continue; }
          if (rnd() < bab) { const x = rnd(); if (x < xbh * tri) { r += B.filter(Boolean).length; B = [false, false, true]; } else if (x < xbh) { const s1 = B[0] && rnd() < WPR.d1; r += (B[2] ? 1 : 0) + (B[1] ? 1 : 0) + (s1 ? 1 : 0); B = [false, true, B[0] && !s1]; } else { r += B[2] ? 1 : 0; const s2 = B[1] && rnd() < WPR.s2, t1 = B[0] && !(B[1] && !s2) && rnd() < WPR.t1; if (s2) r++; B = [true, B[0] && !t1, (B[1] && !s2) || t1]; } }
          else { if (rnd() < WPR.roe) { if (B[0]) { if (B[1]) { if (B[2]) r++; B[2] = true; } B[1] = true; } B[0] = true; continue; } if (B[0] && o < 2 && rnd() < 0.12) { o += 2; B[0] = false; continue; } o++; if (o < 3 && B[2] && rnd() < WPR.sf) { r++; B[2] = false; } if (o < 3 && B[1] && !B[2] && rnd() < WPR.adv) { B[2] = true; B[1] = false; } } } return r; };
      let win = 0; for (let n = 0; n < N; n++) { let h = 0, a = 0, i = inn, t = top, first = true; const d0 = diff; h = Math.max(0, d0); a = Math.max(0, -d0); let done = false;
        while (!done) { const r = first ? half(outs, b) : half(0, [false, false, false]); first = false; if (t) a += r; else h += r;
          if (t) { if (i >= 9 && h > a) done = true; else t = false; } else { if (i >= 9 && h !== a) done = true; else if (i >= maxInn) done = true; else { i++; t = true; } } }
        win += h > a ? 1 : h === a ? 0.5 : 0; }
      ph = win / N; if (WP_CACHE.size > 3000) WP_CACHE.clear(); WP_CACHE.set(key, ph);
    }
    return ph;
  };
  const liveDiff = (L, g) => { const s = L.liveScore(g); return s.home - s.away; };
  proto.wpHome = function (g) { return this.wpHomeAt(g.inning, g.top, g.outs, g.bases, liveDiff(this, g), g.maxInn || 11); };
  /* 한 타석 뒤 상태의 홈 승리 확률(끝난 경기면 0·0.5·1) */
  proto._wpAfter = function (g, kind) {
    const inn = g.inning, top = g.top, maxInn = g.maxInn || 11, b = g.bases.map(x => !!x); let diff = liveDiff(this, g), outs = g.outs, B;
    if (kind === 'out') { outs++; B = b; if (outs >= 3) { if (top) { if (inn >= 9 && diff > 0) return 1; return this.wpHomeAt(inn, false, 0, [false, false, false], diff, maxInn); } if (inn >= 9 && diff !== 0) return diff > 0 ? 1 : 0; if (inn >= maxInn) return 0.5; return this.wpHomeAt(inn + 1, true, 0, [false, false, false], diff, maxInn); } }
    else { const runs = (b[2] ? 1 : 0) + (b[1] ? 1 : 0); diff += top ? -runs : runs; B = [true, b[0], false]; if (!top && inn >= 9 && diff > 0) return 1; }
    return this.wpHomeAt(inn, top, outs, B, diff, maxInn);
  };
  /* 승부처 판정: 타격 팀 기준 '단타' 뒤 승리 확률 − '아웃' 뒤 승리 확률 */
  proto.duelSwing = function (g) {
    if (g.finished) return { swing: 0 }; const side = g.batSide, f = v => side === 'home' ? v : 1 - v, hit = f(this._wpAfter(g, 'hit')), out = f(this._wpAfter(g, 'out'));
    return { swing: Math.round((hit - out) * 1000) / 1000, hit, out, now: f(this.wpHome(g)) };
  };
  proto.isDuelSpot = function (g, n) { if (g.finished || (n || 0) >= K.maxPerGame) return false; return this.duelSwing(g).swing >= K.swing; };

  /* ---- 상대 AI 성향 ---- */
  const tilt = (v, base) => clamp(v / base - 1, -1, 1);
  proto.duelLean = function (g, aiRole) {
    const lb = this.S.calib.lb, w = [1, 1, 1], tags = [];
    if (aiRole === 'bat') { const p = g.batter.p, hr = tilt(p.hr, lb.hr), ct = tilt(lb.k, p.k), ey = tilt(p.bb, lb.bb);
      w[0] += K.lean * hr; w[1] += K.lean * ct; w[2] += K.lean * ey;
      if (hr > 0.25) tags.push('장타형 — 빠른 공을 노리는 편'); if (ct > 0.2) tags.push('삼진이 적다 — 변화구에도 대처'); if (ey > 0.2) tags.push('선구안이 좋다 — 잘 기다린다'); if (hr < -0.25) tags.push('장타가 적다'); }
    else { const p = g.pitcher.p, st = tilt(p.k, lb.k), ctl = tilt(lb.bb, p.bb);
      w[0] += K.lean * st; w[1] += K.lean * ctl; w[2] += K.lean * -ctl;
      if (st > 0.2) tags.push('구위형 — 빠른 공으로 붙는 편'); if (ctl > 0.2) tags.push('제구가 좋다 — 변화구로 존을 공략'); if (ctl < -0.2) tags.push('제구가 흔들린다 — 유인구가 많다'); if (st < -0.2) tags.push('삼진이 적은 맞혀 잡는 투수'); }
    return { w, tags: tags.length ? tags : ['뚜렷한 성향 없음'] };
  };
  /* AI 선택 확률: 성향 + 이 경기에서 사용자가 고른 것(hist)을 읽고 맞선다 */
  proto.duelProbs = function (g, aiRole, hist) {
    const { w } = this.duelLean(g, aiRole), n = [1, 1, 1], H = (hist || []).slice(-8); for (const h of H) n[h]++; const s = n[0] + n[1] + n[2], q = n.map(x => x / s);
    for (let i = 0; i < 3; i++) { let ev = 0; for (let j = 0; j < 3; j++) ev += q[j] * (aiRole === 'pit' ? M[i][j] : -M[j][i]); w[i] += K.read * ev; }
    let p = w.map(x => Math.max(0.01, x)); const t = p.reduce((a, x) => a + x, 0); p = p.map(x => x / t);
    /* 15~60% 범위로 맞추기: 범위를 벗어난 값은 경계에 고정하고 나머지를 비율대로 다시 나눈다 */
    const fx = [null, null, null];
    for (let it = 0; it < 4; it++) { const free = [0, 1, 2].filter(i => fx[i] === null), rem = 1 - fx.reduce((a, x) => a + (x || 0), 0), sf = free.reduce((a, i) => a + p[i], 0); let ch = false;
      for (const i of free) { const v = p[i] / sf * rem; if (v < K.pMin) { fx[i] = K.pMin; ch = true; } else if (v > K.pMax) { fx[i] = K.pMax; ch = true; } }
      if (!ch || free.length <= 1) { const out = [0, 1, 2].map(i => fx[i] !== null ? fx[i] : p[i] / sf * rem); const t3 = out.reduce((a, x) => a + x, 0); return out.map(x => x / t3); } }
    return fx.map(x => x === null ? 1 / 3 : x);
  };
  /* ---- 카운트 모델 ---- */
  /* 카운트 (b,s)에서 끝날 때까지의 삼진·볼넷·인플레이 확률. q(b,s) = 공 하나의 { B, S, F, X } (2스트라이크 파울은 카운트 그대로라 나머지로 다시 나눈다) */
  const chain = (q, b0, s0) => { const memo = {}; const f = (b, s) => { const k = b * 3 + s; if (memo[k]) return memo[k]; let { B, S, F, X } = q(b, s); if (s === 2) { const t = B + S + X; B /= t; S /= t; X /= t; F = 0; }
    const r = { K: 0, BB: 0, X }; const add = (w, o) => { r.K += w * o.K; r.BB += w * o.BB; r.X += w * o.X; };
    if (b === 3) r.BB += B; else add(B, f(b + 1, s)); if (s === 2) r.K += S; else { add(S, f(b, s + 1)); add(F, f(b, s + 1)); } return (memo[k] = r); }; return f(b0, s0); };
  const flat = (pb, ps) => () => ({ B: pb, S: ps, F: K.PF, X: Math.max(1e-4, 1 - pb - ps - K.PF) });
  /* 엔진의 삼진·볼넷 확률에 맞는 볼·스트라이크 확률(이분법 두 겹) */
  function fitCount(tk, tb) { tk = clamp(tk, 0.02, 0.5); tb = clamp(tb, 0.01, 0.3); let lo = 0.02, hi = 0.75, pb = 0.36, ps = 0.25;
    for (let i = 0; i < 36; i++) { pb = (lo + hi) / 2; let l2 = 0.005, h2 = 1 - K.PF - pb - 1e-4; for (let j = 0; j < 36; j++) { ps = (l2 + h2) / 2; if (chain(flat(pb, ps), 0, 0).K < tk) l2 = ps; else h2 = ps; } if (chain(flat(pb, ps), 0, 0).BB < tb) lo = pb; else hi = pb; }
    return { B: pb, S: ps, F: K.PF, X: Math.max(1e-4, 1 - pb - ps - K.PF) }; }
  /* 수 싸움 결과로 이 공의 확률을 움직인다: 스트라이크 ↔ (볼·인플레이) 사이로만 옮기고 파울은 그대로. v·w에 정비례 → 무작위 선택이면 평균 변화 0 */
  const shifted = (q, v, w) => { const t = K.A * v * w * q.S, bx = q.B + q.X; return { S: q.S + t, B: q.B - t * q.B / bx, X: q.X - t * q.X / bx, F: q.F }; };
  const W8 = (b, s) => (s === 2 || b === 3 ? K.W : 1);
  /* 인플레이 타구가 출루로 이어질 확률(엔진 확률, 삼진·볼넷을 뺀 조건부) — 누적 우세(투수 쪽 +)만큼 안타·홈런 쪽을 움직인다 */
  const xObp = (d, q) => { const p = d.pr, rest = Math.max(1e-6, 1 - p.K - p.BB), hr = p.HR / rest * (1 - K.QH * q), hit = (p['1B'] + p['2B'] + p['3B'] + p.ROE) / rest * (1 - K.QB * q); return clamp(p.HBP / rest + hr + hit, 0, 1); };
  /* 지금 카운트에서 이 타석이 끝날 확률(남은 공은 평범하게 진행된다고 보고) */
  proto.duelOdds = function (d) { if (d.term) { const t = d.term; return { K: t === 'K' ? 1 : 0, BB: t === 'BB' ? 1 : 0, X: t === 'X' ? 1 : 0, obp: t === 'BB' ? 1 : t === 'X' ? xObp(d, d.q) : 0 }; } const o = chain(() => d.base, Math.min(3, d.b), Math.min(2, d.s)); return { K: o.K, BB: o.BB, X: o.X, obp: o.BB + o.X * xObp(d, d.q) }; };
  /* 수 싸움 시작: 사용자 역할('pit' 내가 수비, 'bat' 내가 공격). E = 경기 엔진(이 타석 확률을 경기 계산식 그대로 구한다) */
  proto.duelStart = function (g, userRole, hist, E) {
    const ai = userRole === 'pit' ? 'bat' : 'pit', sw = this.duelSwing(g);
    let pr = null; try { const dm0 = g.duelMod; g.duelMod = null; g._mods(); g.duelMod = dm0; if (E && E.paProbs) { let m = g.h.mod ? Object.assign({}, g.h.mod) : {}; const ss = g.staff[g.fldSide], T = E.env && E.env.tto; if (T && ss && ss.cur === ss.sp) { const t = T[Math.min(2, Math.floor((ss.bf || 0) / 9))]; m = { k: (m.k || 1) * t[0], bb: (m.bb || 1) * t[1], hr: (m.hr || 1) * t[2], babip: (m.babip || 1) * t[3] }; } pr = E.paProbs(g.batter, g.pitcher, g.dm[g.fldSide], g.home, m); } }   /* 선발 상대 타순 바퀴 효과(엔진 advance와 같은 식)까지 포함 */ catch (e) { pr = null; }
    if (!pr) { const lb = this.S.calib.lb, babip = lb.babip || 0.3, rest = 1 - lb.k - lb.bb - lb.hbp - lb.hr; pr = { K: lb.k, BB: lb.bb, HBP: lb.hbp, HR: lb.hr, '1B': rest * babip * 0.75, '2B': rest * babip * 0.22, '3B': rest * babip * 0.03, ROE: rest * 0.012, OUT: rest * (1 - babip - 0.012) }; }
    const d = { role: userRole, ai, r: 0, edge: 0, q: 0, b: 0, s: 0, log: [], tags: this.duelLean(g, ai).tags, swing: sw, hist: (hist || []).slice(), key: g.log.length, done: false, term: null, pr, base: fitCount(pr.K, pr.BB) };
    d.odds0 = this.duelOdds(d); return d;
  };
  /* 공 하나 주고받기. pick = 사용자 선택(0~2). AI 선택·공의 결과는 경기 시드로 정한다(같은 상황이면 같은 결과).
   * 3스트라이크면 삼진, 4볼이면 볼넷, 인플레이면 타구 결과를 엔진이 계산 → d.done */
  const RES_TXT = { S: ['노림수를 피했다', '노린 공이 왔지만 놓쳤다'], B: ['노림수는 피했지만 존을 벗어났다', '속지 않고 골라냈다'], F: ['타이밍을 뺏었다 — 겨우 걷어냈다', '노린 공 — 강한 타구가 파울라인 밖으로'], X: ['노림수를 피한 공 — 타구가 나왔다', '노린 공을 받아쳤다!'] };
  proto.duelAiPick = function (g, d) { const p = this.duelProbs(g, d.ai, d.hist), r = rngFor(this.S.seed, this.S.day, 9800, d.key * 10 + d.r).random(); let ai = 0, acc = 0; for (; ai < 2; ai++) { acc += p[ai]; if (r < acc) break; } return { p, ai }; };
  proto.duelRound = function (g, d, pick) {
    if (d.done || pick < 0 || pick > 2) return null;
    const { p, ai } = this.duelAiPick(g, d);
    const pi = d.role === 'pit' ? pick : ai, bi = d.role === 'pit' ? ai : pick, v = M[pi][bi], w = W8(d.b, d.s), b0 = d.b, s0 = d.s, before = this.duelOdds(d);
    let q = shifted(d.base, v, w); if (s0 === 2) { const t = q.B + q.S + q.X; q = { B: q.B / t, S: q.S / t, X: q.X / t, F: 0 }; }
    const x = rngFor(this.S.seed, this.S.day, 9801, d.key * 20 + d.r).random(); let o = x < q.B ? 'B' : x < q.B + q.S ? 'S' : x < q.B + q.S + q.F ? 'F' : 'X';
    if (d.r + 1 >= K.cap && o === 'F') o = 'X';   /* 끝없는 파울 방지 */
    let res, call; if (o === 'B') { res = 'ball'; call = '볼'; d.b++; if (d.b >= 4) { d.term = 'BB'; call = '볼넷!'; } }
    else if (o === 'S') { res = bi === 2 ? 'look' : 'whiff'; call = bi === 2 ? '스트라이크' : '헛스윙'; d.s++; if (d.s >= 3) { d.term = 'K'; call = '삼진!'; } }
    else if (o === 'F') { res = 'foul'; call = '파울'; if (d.s < 2) d.s++; }
    else { res = 'inplay'; call = '타격!'; d.term = 'X'; }
    d.edge += v * w; d.q += v * w; d.r++; d.hist.push(pick); if (d.term) d.done = true;
    const after = this.duelOdds(d), row = { r: d.r, pi, bi, v, w, b: b0, s: s0, res, call, o, txt: RES_TXT[o][v > 0 ? 0 : 1], pitLbl: LBL[PIT[pi]], batLbl: LBL[BAT[bi]], pAi: Math.round(p[ai] * 100), obp0: before.obp, obp1: d.done ? null : after.obp };
    d.log.push(row); return row;
  };
  /* 타석 결과를 엔진에 넘기는 보정: 삼진·볼넷은 그대로 확정, 인플레이는 삼진·볼넷을 뺀 엔진 확률(홈런은 조건부로 키움) + 누적 우세. 끝나지 않았으면 null */
  proto.duelMod = function (d) {
    if (!d || !d.term) return null; if (d.term === 'K') return { k: 1e9 }; if (d.term === 'BB') return { k: 1e-9, bb: 1e9 };
    const p = d.pr, rest = Math.max(0.05, 1 - p.K - p.BB); return { k: 1e-9, bb: 1e-9, hbp: 1 / rest, hr: Math.max(0.05, (1 - K.QH * d.q)) / rest, babip: Math.max(0.5, 1 - K.QB * d.q) };
  };
  /* 수 싸움 공 기록 → 투구 단위 표시(pitchseq.js 형식, 마지막 공은 엔진 결과 e로 맞춤) */
  proto.duelSeq = function (d, e) { const IN = { '1B': 'hit', '2B': 'hit', '3B': 'hit', HR: 'hr', OUT: 'weak', ROE: 'weak', HBP: 'hbp' }, CL = { hit: '안타', hr: '홈런', weak: '타격', hbp: '몸에 맞는 공' };
    return d.log.map((x, i) => { const last = i === d.log.length - 1, res = last && x.res === 'inplay' ? (IN[e] || 'weak') : x.res; return { n: i + 1, b: x.b, s: x.s, kind: x.pi, res, call: res in CL ? CL[res] : x.call.replace('!', '').replace('삼진', x.res === 'look' ? '스트라이크' : '헛스윙').replace('볼넷', '볼'), last }; }); };
  proto.duelLabels = function (role) { return (role === 'pit' ? PIT : BAT).map(k => LBL[k]); };
  /* ---------------- 판단의 여파(경기 플레이 3단계) ----------------
   *  경기 화면에서 직접 한 수 싸움(ctx.duels: 앱이 타석이 끝난 승부만 넘긴다)을 경기 뒤에 기록하고, 그 경기의 '결정적 승부' 하나만 여파를 남긴다.
   *  - 기록(S.duel, 시즌별): 승부 수·이긴 수·승리 확률 변화 합(내 쪽 기준)·선수별 합. 승리 확률은 화면의 참고 모델 값이다.
   *  - 결정적 승부 = 승리 확률 변화(절댓값)가 가장 큰 승부. 결과(이김/짐)와 승리 확률 변화 방향이 다르면(희생플라이 등) 여파를 남기지 않는다.
   *  - 컨디션(⚠ 게임 설정): 변화 10%p 이상이면 그 승부의 내 선수 — 이기면 +1(5일), 지면 −1(3일). 이미 걸린 컨디션이 있으면 덮지 않는다. 정규시즌만.
   *  - 기자회견·팬(⚠ 게임 설정): 변화 15%p 이상이면 팬 반응 기사 + 팬 충성도 지수 ±0.3, 그리고 7일에 한 번(다른 기자회견이 열려 있지 않을 때) 승부처 기자회견. 정규시즌만. */
  const DT = { mood: 0.10, big: 0.15, pcGap: 7, fan: 0.3, keep: 30 };
  proto.duelAfterTerms = function () { return Object.assign({}, DT); };
  const r3 = x => Math.round(x * 1000) / 1000;
  proto.duelRec = function (y) { const S = this.S, D = S.duel; return D && D.y === (y || S.year) && D.team === S.userTeam ? D : null; };
  proto._duelAfter = function (ctx, d0, post) {
    const S = this.S, t = S.userTeam, raw = ctx && Array.isArray(ctx.duels) ? ctx.duels : []; this.duelLast = null;
    const list = raw.filter(x => x && (x.good === true || x.good === false) && typeof x.wp0 === 'number' && typeof x.wp1 === 'number' && isFinite(x.wp0) && isFinite(x.wp1)); if (!list.length) return null;
    const g = ctx.live, us = ctx.userSide, opp = us === 'home' ? g.away : g.home;
    let D = this.duelRec(); if (!D) D = S.duel = { y: S.year, team: t, n: 0, w: 0, wpa: 0, byP: {}, games: [] };
    for (const x of list) { const dw = x.wp1 - x.wp0; D.n++; if (x.good) D.w++; D.wpa = r3(D.wpa + dw);
      if (x.me) { const b = D.byP[x.me] = D.byP[x.me] || { n: 0, w: 0, wpa: 0, role: x.role }; b.n++; if (x.good) b.w++; b.wpa = r3(b.wpa + dw); } }
    const big = list.reduce((a, x) => Math.abs(x.wp1 - x.wp0) > Math.abs(a.wp1 - a.wp0) ? x : a, list[0]), dw = big.wp1 - big.wp0, consistent = big.good ? dw > 0 : dw < 0;
    const me = big.me ? S.players[big.me] : null, op = big.opp ? S.players[big.opp] : null, out = { n: list.length, w: list.filter(x => x.good).length, big: { lbl: big.lbl || '', good: big.good, dw: r3(dw), me: me ? me.ko : '', opp: op ? op.ko : '' }, msgs: [] };
    D.games.unshift({ d: d0, post: !!post, opp, n: out.n, w: out.w, wpa: r3(list.reduce((a, x) => a + x.wp1 - x.wp0, 0)), big: out.big }); if (D.games.length > DT.keep) D.games.length = DT.keep;
    const reg = !post && (S.phase === 'regular' || S.phase === 'regular_done'), ad = Math.abs(dw);
    if (reg && consistent && me && me.team === t && !me.retired && ad >= DT.mood) {
      if (!(me.mood && S.day < me.mood.until)) { me.mood = big.good ? { v: 1, until: S.day + 5 } : { v: -1, until: S.day + 3 }; this.invalidate();
        const m = big.good ? `${me.ko}, 승부처 승리로 자신감 상승 — 컨디션 +1(5일)` : `${me.ko}, 승부처 패배로 위축 — 컨디션 −1(3일)`; out.msgs.push(m); if (this._news) this._news(`승부처: ${m}`); }
      else out.msgs.push(`${me.ko}은(는) 이미 컨디션 변화가 걸려 있어 이번 승부의 여파는 남지 않았습니다.`); }
    if (reg && consistent && me && ad >= DT.big) {
      const vs = op ? `${op.ko}와(과)의 승부` : '승부', head = `[승부처] ${big.lbl} ${me.ko}, ${KO0[opp] || opp} ${vs}에서 ${big.good ? '이겼다' : '졌다'} (승리 확률 ${big.good ? '+' : '−'}${Math.round(ad * 100)}%p)`;
      const f = S.fin && S.fin.teams && S.fin.teams[t]; if (f) { const v0 = f.fl === undefined ? 100 : f.fl; f.fl = big.good ? Math.max(v0, Math.min(100, Math.round((v0 + DT.fan) * 10) / 10)) : Math.max(0, Math.round((v0 - DT.fan) * 10) / 10); const dv = Math.round((f.fl - v0) * 10) / 10; out.msgs.push(dv ? `팬 충성도 지수 ${dv > 0 ? '+' : '−'}${Math.abs(dv)}` : '팬 충성도 지수는 이미 상한이라 그대로'); }
      if (this._press) this._press('race', { text: head, fan: big.good ? '팬 반응: "오늘 경기는 그 승부 하나로 갈렸다"는 글이 이어집니다.' : '커뮤니티: "그 장면에서 다른 선택은 없었나"라는 아쉬움이 나옵니다.' });
      if (big.good && big.wp1 >= 1 && this.story) this.story('clutch', `${big.lbl} ${me.ko}, 승부처에서 ${KO0[opp] || opp}전을 끝냈다`, 2);
      const P = S.duelPc = S.duelPc && S.duelPc.y === S.year ? S.duelPc : { y: S.year, last: -99 };
      if (this._evAdd && d0 - P.last >= DT.pcGap && !(this.eventsOpen ? this.eventsOpen() : []).some(e => e.type === 'presscon')) { P.last = d0; const good = big.good, topic = good ? 'duelW' : 'duelL';
        this._evAdd({ type: 'presscon', ttl: 4, def: 'quiet', rec: good ? 'credit' : 'shield', data: { topic, who: me.ko }, title: good ? '승부처 기자회견' : '승부처 패배 기자회견',
          text: `${big.lbl} ${me.ko}의 ${vs}(승리 확률 ${good ? '+' : '−'}${Math.round(ad * 100)}%p)에 대해 ${good ? '"그 장면에서 무엇을 노렸나"' : '"그 선택이 맞았나"'}는 질문이 이어집니다. 어떤 메시지를 낼까요? 선택은 라커룸 분위기·팬·이사회에 작게 반영됩니다.`, choices: [
            { k: good ? 'credit' : 'shield', label: good ? `${me.ko}에게 공을 돌린다` : `${me.ko}을(를) 감싼다`, hint: '라커룸 분위기 +6(14일)' },
            { k: 'push', label: good ? '한 장면일 뿐이라며 경계한다' : '선택을 공개적으로 짚는다', hint: '50%: 팀 컨디션 +1(7일) / 아니면 라커룸 분위기 −6(14일)' },
            { k: 'fans', label: good ? '팬들의 응원 덕분이라고 말한다' : '팬들에게 사과한다', hint: '팬 충성도 지수 +2' },
            { k: 'quiet', label: '말을 아낀다', hint: '변화 없음' }] });
        out.msgs.push('기자회견 요청이 들어왔습니다(할 일 목록에서 답변)'); } }
    this.duelLast = out; return out;
  };
  for (const [fn, post] of [['finishUserGame', false], ['finishUserPostGame', true]]) { const o = proto[fn]; if (!o) continue;
    proto[fn] = function (ctx) { const d0 = this.S.day, res = o.apply(this, arguments); try { this._duelAfter(ctx, d0, post); } catch (e) { /* 진행 우선 */ } return res; }; }
  /* 한 번에 기자회견 하나: 승부처 기자회견이 열려 있으면 연승·연패 기자회견은 다음 날로 */
  { const o = proto._pressConDay; if (o) proto._pressConDay = function () { if (this.eventsOpen && this.eventsOpen().some(e => e.type === 'presscon')) return; return o.apply(this, arguments); }; }
  /* 연감: 시즌 승부처 요약 */
  { const o = proto._annalSeason; if (o) proto._annalSeason = function () { const e = o.apply(this, arguments); try { const D = this.duelRec(); if (e && D && D.n) { let best = null; for (const id in D.byP) { const b = D.byP[id]; if (!best || b.wpa > best.wpa) best = Object.assign({ id }, b); } const bp = best && best.wpa > 0 ? this.S.players[best.id] : null; e.duel = { n: D.n, w: D.w, wpa: D.wpa, star: bp ? { name: bp.ko, wpa: best.wpa } : null }; } } catch (x) { /* 진행 우선 */ } return e; }; }
});
