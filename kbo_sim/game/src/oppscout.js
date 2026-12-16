/* KBO 감독 모드: 상대 전력분석 리포트
 *  - 예상 선발: 상대 구단도 내 팀과 같은 규칙(로테이션 순서 · 4일 이상 휴식, league.js _aiRotPick)으로 선발을 정하므로, 지금 로테이션·휴식일로 앞으로의 선발을 그대로 계산한다.
 *    부상·트레이드·1군 변동으로 로테이션이 바뀌면 빗나갈 수 있다 → 처음 예상한 값을 저장해 두고 경기 뒤 실제 선발과 비교(적중 기록).
 *  - 분석 범위: 다음 경기 선발은 KBO처럼 미리 발표(누구나 앎). 스카우팅·데이터 센터 투자 1~2단계 = 2경기, 3단계 이상 = 3경기 앞까지 예상.
 *  - 상대 타선: 엔진의 출전 확률(주전 비중) 순. 좌우 예상 OPS = 엔진 상성 계산(리그 평균 좌·우투 상대, 경기 계산식과 동일).
 *  - 상대 불펜: 피로(내 팀과 같은 규칙, 35 이상이면 등판 제외)·최근 3일 등판·구원 비중(엔진이 구원을 고르는 가중치).
 *  - 매치업·추천 라인업: 예상 선발 상대 타석 결과 확률(engine.paProbs)로 득점 가치를 비교해 벤치 교체를 제안. 적용은 오늘 경기에만(S.tonight).
 *  - 최근 흐름: 상대 선수의 최근 10경기 기록(S.recentO). 기록일 뿐 다음 경기 결과에 영향을 주지는 않는다(엔진에 '흐름' 효과 없음). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'), require('../../web/src/engine.js'));
  else factory(root.KBOLeague, root.KBOEngine);
})(typeof self !== 'undefined' ? self : this, function (LG, Engine) {
  'use strict';
  const { League } = LG;
  const proto = League.prototype;
  const W = { BB: 0.69, HBP: 0.72, '1B': 0.89, ROE: 0.89, '2B': 1.27, '3B': 1.62, HR: 2.1 }, WSCALE = 1.25, PA_G = 4.2;   // ⚠ 선형 가중치(득점 가치) 근사 — 비교용

  /* ---------- 최근 10경기 기록(상대 선수 포함) ---------- */
  /* 우리 불펜 최근 3일 등판(의료센터 '연투 제한' 탭): 가능 여부는 restInfo(피로 35 미만) 하나로만 판정 */
  proto.myPenUse = function () {
    const S = this.S, t = S.userTeam, set = S.teams[t].set, rot = new Set(set.rotation), rec = this._recO().p, bp = set.bullpen;
    const role = id => bp.closer === id ? '마무리' : bp.setup.includes(id) ? '셋업' : bp.long.includes(id) ? '롱릴리프' : '중간';
    return this.players(t).filter(p => p.type === 'P' && p.active && !rot.has(p.id) && !this.isInj(p)).map(p => {
      const ap = (rec[p.id] || []).filter(a => a[0] >= S.day - 3 && a[0] < S.day), days3 = [3, 2, 1].map(k => { const a = ap.find(z => z[0] === S.day - k); return a ? a[1] : null; });
      let streak = 0; for (let k = 2; k >= 0 && days3[k] !== null; k--) streak++;
      const r = this.restInfo(p); return { p, role: role(p.id), days3, streak, fat: Math.round(Math.min(100, p.fat || 0)), r };
    }).sort((a, b) => b.fat - a.fat || (a.p.id < b.p.id ? -1 : 1));
  };
  /* 불펜 과부하 경고(표시 전용): 최근 7일 구원 피로 누적 ÷ 같은 기간 회복량. 기준(가용 1명 이하 또는 110% 이상)은 AI 구단 하루 상태의 하위 약 10%에 해당(측정값). 등판 규칙·자동 운용은 바꾸지 않는다 */
  proto.penWarn = function () {
    const S = this.S, t = S.userTeam, pen = this.myPenUse(), rec = this._recO().p, n = pen.length, avail = pen.filter(x => x.r.days === 0).length;
    let add = 0, cap = 0; for (const x of pen) { for (const a of rec[x.p.id] || []) if (a[0] >= S.day - 7 && a[0] < S.day && a[1] > 0) add += 5 + 5 * a[1]; cap += 7 * 8 * (this._trainRec ? this._trainRec(x.p) : 1); }
    const ai = Object.keys(S.teams).filter(o => o !== t).map(o => { const r = new Set(S.teams[o].set.rotation || []); return this.players(o).filter(p => p.type === 'P' && p.active && !r.has(p.id) && !this.isInj(p)).length; }), aiAvg = ai.length ? ai.reduce((a, b) => a + b, 0) / ai.length : 0;
    const load = cap ? add / cap : 0, on = S.phase === 'regular' && n > 0 && (avail <= 1 || load >= 1.1);
    return { on, n, avail, load: Math.round(load * 100) / 100, aiAvg: Math.round(aiAvg * 10) / 10, why: avail <= 1 ? `오늘 등판 가능한 구원 ${avail}명` : `최근 7일 구원 피로 누적이 회복량의 ${Math.round(load * 100)}%` };
  };
  proto._recO = function () { const S = this.S; if (!S.recentO || S.recentO.y !== S.year) S.recentO = { y: S.year, b: {}, p: {} }; return S.recentO; };
  const _merge = proto.mergeTracking;
  proto.mergeTracking = function (dest) {
    if (!dest && this._eng && this.S.phase === 'regular') { try {
      const tr = this._eng.tracking(), R = this._recO(), P = this.S.players, d = this.S.day, U = this.S.userTeam;
      for (const id in tr.bat) { const x = tr.bat[id], p = P[id]; if (!p || p.team === U || !x.PA) continue; const h = (x['1B'] || 0) + (x['2B'] || 0) + (x['3B'] || 0) + (x.HR || 0), ab = x.PA - (x.BB || 0) - (x.HBP || 0) - (x.SF || 0); (R.b[id] || (R.b[id] = [])).push([d, ab, h, (x['1B'] || 0) + 2 * (x['2B'] || 0) + 3 * (x['3B'] || 0) + 4 * (x.HR || 0), (x.BB || 0) + (x.HBP || 0), x.PA, x.HR || 0]); if (R.b[id].length > 10) R.b[id].shift(); }
      for (const id in tr.pit) { const x = tr.pit[id], p = P[id]; if (!p || !(x.outs || x.BF)) continue; /* 우리 투수도 기록(의료센터 연투 표) */ (R.p[id] || (R.p[id] = [])).push([d, x.outs || 0, x.R || 0]); if (R.p[id].length > 10) R.p[id].shift(); }
    } catch (e) { /* 기록 실패는 진행에 영향 없음 */ } }
    return _merge.call(this, dest);
  };

  /* ---------- 선발 예상(순수 계산 — 상태를 바꾸지 않는다) ---------- */
  // team 의 로테이션을 오늘부터 앞으로 굴려 days(경기일 배열)의 선발 id. 로테이션이 깨져 있으면(부상·2군) 그날 이후는 null(미정)
  proto._rotProject = function (t, days) {
    const S = this.S, set = S.teams[t] && S.teams[t].set, rot = set && set.rotation ? set.rotation.slice() : [], n = rot.length, out = {};
    const ok = id => { const p = S.players[id]; return p && p.team === t && p.active && !this.isInj(p); };
    if (n < 1 || !rot.every(ok) || !days.length) { for (const d of days) out[d] = null; return out; }
    const last = {}; for (const id of rot) last[id] = S.players[id].lastStart === undefined ? -99 : S.players[id].lastStart;
    let idx = (set.rotIdx || 0) % n; const end = Math.max(...days), want = new Set(days);
    for (let j = S.day; j <= end; j++) {
      const g = (S.schedule[j] || []).find(x => x[0] === t || x[1] === t); if (!g) continue;
      let ri = idx, pick = -1; for (let k = 0; k < n; k++, ri = (ri + 1) % n) if (j - last[rot[ri]] >= 4) { pick = ri; break; }
      if (pick < 0) { if (t === S.userTeam) pick = idx; else { pick = 0; for (let k = 1; k < n; k++) if (last[rot[k]] < last[rot[pick]]) pick = k; } }   /* 내 팀 = prepareUserGame, 상대 = _aiRotPick 과 같은 규칙 */
      if (want.has(j)) out[j] = rot[pick];
      last[rot[pick]] = j; idx = (pick + 1) % n;
    }
    return out;
  };
  proto.oppScopeN = function () { const lv = this.investLv ? this.investLv('scout') : 0; return lv >= 3 ? 3 : lv >= 1 ? 2 : 1; };
  /* 다음 등판 거르기: 다음 경기 선발로 예정된 투수의 차례를 건너뛴다(순번만 한 칸 넘김 — 휴식 4일 규칙은 그대로) */
  proto.skipStart = function () {
    const S = this.S, t = S.userTeam, set = S.teams[t].set, n = (set.rotation || []).length, nx = this._myNext(1)[0];
    if (!nx || n < 2 || !['regular', 'post'].includes(S.phase)) return { ok: false, why: '다음 경기가 없습니다.' };
    const before = this._rotProject(t, [nx.d])[nx.d]; if (!before) return { ok: false, why: '로테이션에 등판할 수 없는 투수가 있어 먼저 정리해야 합니다.' };
    const save = set.rotIdx; set.rotIdx = (set.rotation.indexOf(before) + 1) % n;
    const after = this._rotProject(t, [nx.d])[nx.d];
    if (!after || after === before) { set.rotIdx = save; return { ok: false, why: '4일 이상 쉰 다른 선발이 없어 거를 수 없습니다.' }; }
    return { ok: true, skipped: before, next: after, d: nx.d };
  };
  /* 로테이션 투수별 다음 등판일(앞으로 days 일 안) */
  proto.rotNextStarts = function (days) {
    const S = this.S, t = S.userTeam, ds = [], sch = S.schedule || [];
    for (let j = S.day; j < sch.length && j < S.day + (days || 14); j++) if ((sch[j] || []).some(x => x[0] === t || x[1] === t)) ds.push(j);
    const pr = ds.length ? this._rotProject(t, ds) : {}, out = {}; for (const d of ds) { const id = pr[d]; if (id && out[id] === undefined) out[id] = d; } return out;
  };
  proto._myNext = function (k) { const S = this.S, U = S.userTeam, out = []; for (let j = S.day; j < (S.schedule || []).length && out.length < k; j++) { const g = (S.schedule[j] || []).find(x => x[0] === U || x[1] === U); if (g) out.push({ d: j, home: g[0], away: g[1], opp: g[0] === U ? g[1] : g[0] }); } return out; };
  /* 처음 예상한 선발을 저장(분석 범위에 들어온 날) → 경기 뒤 실제와 비교 */
  proto._oppPred = function () { const S = this.S; if (!S.oppPred || S.oppPred.y !== S.year) S.oppPred = { y: S.year, m: {}, hist: [] }; return S.oppPred; };
  proto._oppPredScan = function () {
    const S = this.S; if (S.phase !== 'regular' && S.phase !== 'preseason') return; this._aiRotFix(); const R = this._oppPred(), nx = this._myNext(this.oppScopeN());
    nx.forEach((g, k) => { if (R.m[g.d]) return; const pr = this._rotProject(g.opp, [g.d])[g.d]; R.m[g.d] = { opp: g.opp, id: pr || null, dist: k }; });
  };
  const _pd = proto.playDay;
  proto.playDay = function (live) { const r = _pd.call(this, live); try { this._oppPredScan(); } catch (e) { /* 진행 우선 */ } return r; };
  /* 하루가 끝나면(부상·1군 변동 반영 뒤) 상대 구단 로테이션의 빈 칸을 바로 채운다 — 다음 경기 때 채우던 것을 앞당긴 것(같은 규칙)이라 다음 경기 선발 발표가 실제와 같아진다 */
  proto._aiRotFix = function () { const S = this.S; for (const t in S.teams) { if (t === S.userTeam) continue; const set = S.teams[t].set; if (!set) continue; const ok = id => { const p = S.players[id]; return p && p.team === t && p.active && !this.isInj(p); }; if (!set.rotation || set.rotation.length < 5 || !set.rotation.every(ok)) this.repairSettings(t); } };
  const _fu = proto.finishUserGame;
  proto.finishUserGame = function (ctx) {
    const S = this.S, d = S.day, side = ctx && ctx.userSide === 'home' ? 'away' : 'home', sp = ctx && ctx.live && ctx.live.staff[side] && ctx.live.staff[side].sp, opp = ctx && ctx.live ? (side === 'home' ? ctx.live.home : ctx.live.away) : null;
    const r = _fu.call(this, ctx);
    try { if (S.phase === 'regular' || S.phase === 'regular_done') { const R = this._oppPred(), m = R.m[d]; if (m && sp) { R.hist.push({ d, opp, pred: m.id, act: sp.id, dist: m.dist }); if (R.hist.length > 200) R.hist.shift(); } delete R.m[d]; for (const k in R.m) if (+k < d) delete R.m[k]; this._oppPredScan(); } } catch (e) { /* 진행 우선 */ }
    return r;
  };
  proto.oppAccuracy = function () { const R = this._oppPred(), h = R.hist, by = [0, 1, 2].map(k => { const a = h.filter(x => x.dist === k); return { n: a.length, hit: a.filter(x => x.pred && x.pred === x.act).length }; }); return { n: h.length, hit: h.filter(x => x.pred && x.pred === x.act).length, by, last: h.slice(-6) }; };

  /* ---------- 리포트 ---------- */
  const ops3 = v => v === null || v === undefined || !isFinite(v) ? '-' : (v >= 1 ? v.toFixed(3) : v.toFixed(3).replace(/^0/, ''));
  proto._probOps = function (pb) { const ob = pb.BB + pb.HBP + pb['1B'] + pb['2B'] + pb['3B'] + pb.HR, ab = Math.max(0.01, 1 - pb.BB - pb.HBP), sl = (pb['1B'] + 2 * pb['2B'] + 3 * pb['3B'] + 4 * pb.HR) / ab; return ob + sl; };
  proto._probVal = function (pb) { let v = 0; for (const k in W) v += (pb[k] || 0) * W[k]; return v; };   // 타석당 가중 출루값(wOBA 분자 근사)
  proto._seasonBat = function (id) { const x = this.S.stats && this.S.stats.bat && this.S.stats.bat[id]; if (!x || !x.PA) return null; const h = (x['1B'] || 0) + (x['2B'] || 0) + (x['3B'] || 0) + (x.HR || 0), ab = x.PA - (x.BB || 0) - (x.HBP || 0) - (x.SF || 0), ob = (h + (x.BB || 0) + (x.HBP || 0)) / Math.max(1, x.PA), tb = (x['1B'] || 0) + 2 * (x['2B'] || 0) + 3 * (x['3B'] || 0) + 4 * (x.HR || 0); return { pa: x.PA, avg: ab ? h / ab : 0, ops: ob + (ab ? tb / ab : 0), hr: x.HR || 0 }; };
  proto._seasonPit = function (id) { const x = this.S.stats && this.S.stats.pit && this.S.stats.pit[id]; if (!x || !x.outs) return null; return { ip: Math.floor(x.outs / 3) + (x.outs % 3 ? ' ' + x.outs % 3 + '/3' : ''), ra9: Math.round(x.R * 27 / x.outs * 100) / 100, k9: Math.round((x.K || 0) * 27 / x.outs * 10) / 10, gs: x.GS || 0, ipgs: x.GS ? Math.round(x.outs / 3 / Math.max(1, x.GS) * 10) / 10 : null }; };
  proto._recent10 = function (id) { const a = (this._recO().b[id]) || []; if (!a.length) return null; let ab = 0, h = 0, tb = 0, ob = 0, pa = 0, hr = 0; for (const x of a) { ab += x[1]; h += x[2]; tb += x[3]; ob += x[4]; pa += x[5]; hr += x[6] || 0; } return { g: a.length, avg: ab ? h / ab : 0, ops: (pa ? (h + ob) / pa : 0) + (ab ? tb / ab : 0), ab, hr }; };
  const pseudoP = (lb, hand) => ({ id: 'lg' + hand, name: 'lg', hand, pls: 1, p: { k: lb.k, bb: lb.bb, hbp: lb.hbp, hr: lb.hr, babip: lb.babip } });
  proto._splitOps = function (id, park) { const E = this.engine(), b = E.batById[id]; if (!b) return null; const lb = this.S.calib.lb, dm = [0, 1]; const f = h => this._probOps(E.paProbs(b, pseudoP(lb, h), dm, park)); return { L: f('L'), R: f('R') }; };

  /* 시리즈: 다음 내 경기부터 같은 상대와 이어지는 경기들 */
  proto.oppSeries = function () {
    const nx = this._myNext(6); if (!nx.length) return null; const opp = nx[0].opp, home = nx[0].home, games = [];
    for (const g of nx) { if (g.opp !== opp || g.home !== home) break; games.push(g); }
    return { opp, home, games };
  };
  proto.oppReport = function () {
    const S = this.S; if (!(S.phase === 'regular' || S.phase === 'preseason')) return null; const se = this.oppSeries(); if (!se) return null;
    if (S.phase === 'regular') this._aiRotFix();   // 상대 로테이션 빈 칸은 그 팀의 다음 경기 전에 어차피 같은 규칙으로 채워진다 — 미리 채워 두고 계산
    const E = this.engine(), U = S.userTeam, opp = se.opp, park = se.home, nScope = this.oppScopeN(), mine = this._myNext(nScope).map(g => g.d);
    const days = se.games.map(g => g.d), predO = this._rotProject(opp, days), predM = this._rotProject(U, days);
    const pit = id => { const p = S.players[id]; if (!p) return null; const st = this._seasonPit(id); return { id, ko: p.ko, hand: p.throws || null, ovr: this.ovr(p), ra9: st ? st.ra9 : null, ipgs: st && st.ipgs ? st.ipgs : null, gs: st ? st.gs : 0, rest: p.lastStart === undefined || p.lastStart < 0 ? null : S.day - p.lastStart }; };
    const games = se.games.map((g, k) => { const known = mine.includes(g.d), k0 = mine.indexOf(g.d), o = known && predO[g.d] ? pit(predO[g.d]) : null, m = predM[g.d] ? pit(predM[g.d]) : null;
      return { d: g.d, k, today: g.d === S.day, opp: known ? (o ? Object.assign(o, { restAt: o.rest === null ? null : o.rest + (g.d - S.day) }) : null) : null, scope: known ? (k0 === 0 ? 'fixed' : 'pred') : 'out', mine: m }; });
    // 팀 정보
    const st = this.standings(), so = st.find(x => x.team === opp), sm = st.find(x => x.team === U), last = (S.results || []).filter(r => r.home === opp || r.away === opp).slice(-10).map(r => { const a = r.home === opp ? r.rh : r.ra, b = r.home === opp ? r.ra : r.rh; return a > b ? 'W' : a < b ? 'L' : 'D'; });
    const rsR = st.slice().sort((a, b) => b.rs - a.rs).findIndex(x => x.team === opp) + 1, raR = st.slice().sort((a, b) => a.ra - b.ra).findIndex(x => x.team === opp) + 1;
    const h2 = (S.h2h && S.h2h[U] && S.h2h[U][opp]) || [0, 0, 0];
    const team = { opp, home: park === U ? 'home' : 'away', park, rank: so ? so.rank : null, w: so ? so.w : 0, l: so ? so.l : 0, d: so ? so.d : 0, gb: so && sm ? ((so.w - sm.w) - (so.l - sm.l)) / 2 : 0, h2h: h2, last, rsRank: rsR, raRank: raR };
    // 상대 타선(출전 확률 순)
    const bats = this.hitters(opp, true).map(p => { const b = E.batById[p.id], pr = b && b.stints && b.stints[0] ? b.stints[0][3] : 0; return { p, pr }; }).filter(x => x.pr > 0).sort((a, b) => b.pr - a.pr).slice(0, 10);
    const lineup = bats.map(({ p, pr }) => { const s = this._seasonBat(p.id), r10 = this._recent10(p.id), sp = this._splitOps(p.id, park); const trend = r10 && s && r10.ab >= 20 && s.pa >= 60 ? (r10.avg - s.avg >= 0.06 ? 'up' : r10.avg - s.avg <= -0.06 ? 'down' : '') : '';
      return { id: p.id, ko: p.ko, pos: p.pos, hand: p.bats || null, pr: Math.round(pr * 100), ops: s ? s.ops : null, hr: s ? s.hr : 0, vsL: sp ? sp.L : null, vsR: sp ? sp.R : null, r10, trend }; });
    const hands = { L: lineup.slice(0, 9).filter(x => x.hand === 'L').length, R: lineup.slice(0, 9).filter(x => x.hand === 'R').length, S: lineup.slice(0, 9).filter(x => x.hand === 'S').length };
    // 상대 불펜
    const dec0 = S.pendingDay === S.day ? 0 : 1, staff = E.staff(opp, Math.min(144, 1 + S.day)), rel = staff.filter(x => x.relief_ip > 1), rw = rel.reduce((a, x) => a + x.relief_ip, 0) || 1, rec = this._recO().p;
    const pen = rel.map(x => { const p = S.players[x.id]; if (!p) return null; const f = p.fat || 0, ap = (rec[x.id] || []).filter(a => a[0] >= S.day - 3 && a[0] < S.day); const days3 = [3, 2, 1].map(k => { const a = ap.find(z => z[0] === S.day - k); return a ? a[1] : 0; });
      const avail = games.map(g => { const ff = Math.max(0, f - 8 * (g.d - S.day + dec0)); return ff < 35; });
      return { id: x.id, ko: p.ko, hand: p.throws || null, share: Math.round(x.relief_ip / rw * 100), fat: Math.round(f), days3, avail, ra9: (this._seasonPit(x.id) || {}).ra9 }; }).filter(Boolean).sort((a, b) => b.share - a.share);
    const penOut = pen.filter(x => !x.avail[0]);
    // 매치업 · 추천 라인업 (분석 범위 안 경기만)
    const match = games.map(g => g.opp ? this._matchup(g, park) : null);
    return { team, series: { games, n: se.games.length, home: park === U }, scope: nScope, lv: this.investLv ? this.investLv('scout') : 0, acc: this.oppAccuracy(), lineup, hands, pen, penOut, match, park: (S.calib.pf && S.calib.pf[park]) || null };
  };
  /* 매치업: 내 라인업(오늘이면 오늘 타순) 9명과 벤치 타자의 그 선발 상대 예상 OPS·득점 가치. 교체 제안: 같은 수비 위치를 맡을 수 있는 벤치 타자가
     (공격 가치 차 + 수비 차)로 경기당 0.05점 이상 나을 때, 최대 3명 */
  proto._matchup = function (g, park) {
    const S = this.S, E = this.engine(), U = S.userTeam, set = S.teams[U].set, osp = E.pitById[g.opp.id]; if (!osp) return null;
    const tn = g.today && this.tonightOf ? this.tonightOf() : null, cur = (tn ? tn.lineup : set.lineup).map(x => ({ id: x.id, pos: x.pos })); if (cur.length !== 9) return null;
    const dm = [0, 1], val = id => { const b = E.batById[id]; if (!b) return null; const pb = E.paProbs(b, osp, dm, park); return { ops: this._probOps(pb), v: this._probVal(pb), plat: (() => { const u0 = Engine.platoonUnit(b.hand, osp.hand), u = u0 === null ? null : u0 * (b.pls || 1) * (osp.pls || 1); return u === null ? '' : u >= 0.25 ? 'good' : u <= -0.3 ? 'bad' : 'even'; })() }; };
    const row = x => { const p = S.players[x.id], v = val(x.id), s = this._seasonBat(x.id); return v ? { id: x.id, ko: p ? p.ko : x.id, pos: x.pos, hand: p ? p.bats : null, ops: s ? s.ops : null, exp: v.ops, v: v.v, plat: v.plat } : null; };
    const rows = cur.map(row).filter(Boolean);
    const inL = new Set(cur.map(x => x.id)), bench = this.hitters(U, true).filter(p => !inL.has(p.id) && !this.isInj(p) && E.batById[p.id]);
    const can = (q, pos) => pos === 'DH' || q.pos === pos || this.posExp(q, pos) >= 20 || (pos !== 'C' && this.posExp(q, pos) > 0);
    const defv = (q, pos) => pos === 'DH' ? 0 : (this.defRuns(q, pos) - this.fitPenalty(q, pos)) / 144;
    const next = cur.map(x => ({ ...x })), swaps = [], used = new Set();
    for (let it = 0; it < 3; it++) {
      let best = null;
      next.forEach((x, i) => { const p0 = S.players[x.id], v0 = val(x.id); if (!p0 || !v0) return; if (swaps.some(s => s.i === i)) return;
        for (const q of bench) { if (used.has(q.id) || !can(q, x.pos)) continue; const v1 = val(q.id); if (!v1) continue; const gain = (v1.v - v0.v) / WSCALE * PA_G + defv(q, x.pos) - defv(p0, x.pos); if (gain >= 0.05 && (!best || gain > best.gain)) best = { i, out: x.id, in: q.id, pos: x.pos, gain, outOps: v0.ops, inOps: v1.ops }; } });
      if (!best) break; used.add(best.in); next[best.i] = { id: best.in, pos: best.pos }; swaps.push(best);
    }
    const sw = swaps.map(s => ({ i: s.i, pos: s.pos, gain: Math.round(s.gain * 100) / 100, out: { id: s.out, ko: S.players[s.out].ko, exp: s.outOps }, in: { id: s.in, ko: S.players[s.in].ko, exp: s.inOps, hand: S.players[s.in].bats } }));
    return { rows, swaps: sw, lineup: next, gain: Math.round(swaps.reduce((a, s) => a + s.gain, 0) * 100) / 100, canApply: !!(g.today && this.userGameToday && this.userGameToday() && sw.length), src: tn ? 'tonight' : 'set' };
  };
  /* 추천 라인업을 오늘 경기에만 적용(저장 라인업·프리셋은 그대로) */
  proto.oppApplyToday = function () {
    const r = this.oppReport(); if (!r) return '리포트가 없습니다.'; const k = r.series.games.findIndex(g => g.today), m = k >= 0 ? r.match[k] : null;
    if (!m || !m.canApply) return '오늘 적용할 추천 라인업이 없습니다.'; if (!this.setTonight(m.lineup)) return '라인업을 적용할 수 없습니다.'; return null;
  };
  proto.oppOps3 = ops3;
});
