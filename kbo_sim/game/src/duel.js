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
  const K = { rounds: 3, k: 0.025, bb: 0.03, hr: 0.025, babip: 0.0075, lean: 0.35, read: 0.6, pMin: 0.15, pMax: 0.6, swing: 0.18, maxPerGame: 8 };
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
  /* 수 싸움 시작: 사용자 역할('pit' 내가 수비, 'bat' 내가 공격) */
  proto.duelStart = function (g, userRole, hist) {
    const ai = userRole === 'pit' ? 'bat' : 'pit', sw = this.duelSwing(g);
    return { role: userRole, ai, r: 0, edge: 0, b: 0, s: 0, log: [], tags: this.duelLean(g, ai).tags, swing: sw, hist: (hist || []).slice(), key: g.log.length, done: false };
  };
  /* 한 번 주고받기. pick = 사용자 선택 인덱스(0~2). AI 선택은 경기 시드·로그 길이로 정한다(같은 상황이면 같은 결과) */
  proto.duelRound = function (g, d, pick) {
    if (d.done || pick < 0 || pick > 2) return null;
    const p = this.duelProbs(g, d.ai, d.hist), r = rngFor(this.S.seed, this.S.day, 9800, d.key * 10 + d.r).random(); let ai = 0, acc = 0; for (; ai < 2; ai++) { acc += p[ai]; if (r < acc) break; }
    const pi = d.role === 'pit' ? pick : ai, bi = d.role === 'pit' ? ai : pick, v = M[pi][bi];
    let call; if (v > 0) { if (d.s < 2) { d.s++; call = pi === 2 || bi === 0 && pi === 1 || bi === 1 && pi === 0 ? '헛스윙' : '스트라이크'; } else call = '파울'; } else if (pi === 2) { d.b++; call = '볼'; } else { if (d.s < 2) d.s++; call = '파울'; }
    d.edge += v; d.r++; d.hist.push(pick); const row = { r: d.r, pi, bi, v, call, txt: TXT[pi][bi], pitLbl: LBL[PIT[pi]], batLbl: LBL[BAT[bi]], pAi: Math.round(p[ai] * 100) };
    d.log.push(row); if (d.r >= K.rounds) d.done = true; return row;
  };
  /* 우세도 → 타석 확률 보정(엔진 h.mod 에 곱해진다) */
  proto.duelMod = function (edge) { const e = edge; if (!e) return null; return { k: 1 + K.k * e, bb: 1 - K.bb * e, hr: 1 - K.hr * e, babip: 1 - K.babip * e }; };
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
