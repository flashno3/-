/* 세이버메트릭스(선수 기록 화면): 게임 시즌 기록(S.stats 1군 / S.stats2 2군)에서 리그 평균을 그때그때 계산해 지표를 만든다.
 *  - 타자: wOBA·wRC+·OPS+·ISO·BABIP·K%·BB%·BB/K·도루 성공률·타격/주루/수비 득점·WAR
 *  - 투수: ERA·FIP·K%·BB%·K−BB%·WHIP·피BABIP·K/9·BB/9·HR/9·WAR
 *  - 공식은 FanGraphs 정의를 따른다([wOBA](https://library.fangraphs.com/offense/woba/), [wRC+](https://library.fangraphs.com/offense/wrc/),
 *    [FIP](https://library.fangraphs.com/pitching/fip/), [WAR](https://library.fangraphs.com/misc/war/)). 리그 상수(평균·FIP 상수·구장)는 이 게임 리그 기록에서 계산.
 *  ⚠ 단순화(ASSUMPTIONS.md '세이버 지표'):
 *    wOBA 가중치는 엔진 능력치 환산과 같은 값(BB .69·HBP .72·1B .88·2B 1.24·3B 1.56·HR 2.0, FanGraphs 계열), 표시는 리그 평균 = 리그 출루율이 되게 맞춤. wOBA 척도 1.2(득점 환산).
 *    구장 보정은 소속 구단 홈구장 득점 계수의 절반(원정 절반은 리그 평균 구장) — 시즌 중 이적은 현재 소속 기준.
 *    수비 득점 = 능력치 기반 수비 득점(defRuns, 600타석 기준) × 타석/600, 포지션 보정 = FanGraphs 162경기 값 × 144/162 × 타석/600(주 포지션 기준).
 *    대체 선수 수준: 타자 0.0031승/타석, 투수 9이닝당 선발 0.12·구원 0.03승(FanGraphs 방식, KBO 별도 값 없음). 득점→승 환산 RPW = 9×(리그 실점/이닝)×1.5+3.
 *    ERA 는 엔진의 자책점 집계(실책 출루·포일·진루 실책·실책 연장 이닝 반영)로 계산 — 실제 KBO보다 비자책 비율이 약간 낮다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto } = LG.OFFC;
  const W = { BB: 0.69, HBP: 0.72, '1B': 0.88, '2B': 1.24, '3B': 1.56, HR: 2.0 }, WSCALE = 1.2, SB_R = 0.2, CS_R = -0.41;
  const POSADJ = { C: 12.5, SS: 7.5, '2B': 2.5, '3B': 2.5, CF: 2.5, LF: -7.5, RF: -7.5, '1B': -12.5, DH: -17.5 };   /* FanGraphs 포지션 보정(162경기 득점) */
  const REPL_B = 0.0031, REPL_SP = 0.12, REPL_RP = 0.03;
  const LOW = new Set(['K%B', 'ERA', 'FIP', 'BB%P', 'WHIP', 'BABIPP', 'BB/9', 'HR/9']);   /* 낮을수록 좋은 지표(백분위 뒤집기) */
  const z = x => x || 0;
  const bH = c => z(c['1B']) + z(c['2B']) + z(c['3B']) + z(c.HR), bAB = c => z(c.PA) - z(c.BB) - z(c.HBP) - z(c.SF);
  const src = (S, farm) => (farm ? S.stats2 : S.stats);
  proto.erComplete = function (year) { const e = this.S.erYear; return e !== undefined && e !== null && (year === undefined ? this.S.year : year) >= e; };
  /* 리그 상수(같은 날·같은 기록 묶음이면 캐시) */
  proto.saberLg = function (farm) {
    const S = this.S, st = src(S, farm), key = `${S.year}|${S.day}|${farm ? 2 : 1}|${Object.keys(st.bat).length}|${Object.keys(st.pit).length}`;
    const cache = this._sbLg || (this._sbLg = {}); if (cache.key === key && cache[farm ? 'f' : 'm']) return cache[farm ? 'f' : 'm'];
    if (cache.key !== key) { this._sbLg = { key }; this._sbPct = null; }
    const T = { PA: 0, AB: 0, H: 0, '1B': 0, '2B': 0, '3B': 0, HR: 0, BB: 0, HBP: 0, SF: 0, K: 0, SB: 0, CS: 0 };
    for (const c of Object.values(st.bat)) for (const k in T) T[k] += k === 'AB' ? bAB(c) : k === 'H' ? bH(c) : z(c[k]);
    const Pt = { outs: 0, R: 0, ER: 0, K: 0, BB: 0, HBP: 0, HR: 0, BF: 0, H: 0 };
    for (const c of Object.values(st.pit)) for (const k in Pt) Pt[k] += z(c[k]);
    const od = T.AB + T.BB + T.HBP + T.SF, raw = od ? (W.BB * T.BB + W.HBP * T.HBP + W['1B'] * T['1B'] + W['2B'] * T['2B'] + W['3B'] * T['3B'] + W.HR * T.HR) / od : 0;
    const obp = od ? (T.H + T.BB + T.HBP) / od : 0, slg = T.AB ? (T['1B'] + 2 * T['2B'] + 3 * T['3B'] + 4 * T.HR) / T.AB : 0, ip = Pt.outs / 3;
    const ra9 = ip ? Pt.R * 9 / ip : 0, era = ip ? Pt.ER * 9 / ip : 0, cFIP = ip ? era - (13 * Pt.HR + 3 * (Pt.BB + Pt.HBP) - 2 * Pt.K) / ip : 3.2;
    const pfs = Object.keys(S.teams).map(t => (S.calib.pf[t] || {}).runs || 1), pfMean = pfs.reduce((a, b) => a + b, 0) / Math.max(1, pfs.length);
    const lg = { T, P: Pt, raw, k: raw ? obp / raw : 1, obp, slg, rpa: T.PA ? Pt.R / T.PA : 0, ra9, era, cFIP, ip, pfMean, rpw: 9 * (ip ? Pt.R / ip : 0.55) * 1.5 + 3,
      wsb: (T['1B'] + T.BB + T.HBP) ? (SB_R * T.SB + CS_R * T.CS) / (T['1B'] + T.BB + T.HBP) : 0, babip: (T.AB - T.K - T.HR + T.SF) ? (T.H - T.HR) / (T.AB - T.K - T.HR + T.SF) : 0, farm: !!farm };
    this._sbLg[farm ? 'f' : 'm'] = lg; return lg;
  };
  proto._sbPark = function (p, lg) { if (lg.farm) return 1; const pf = (this.S.calib.pf[p.team] || {}).runs; return pf ? (pf / lg.pfMean + 1) / 2 : 1; };
  /* 타자 지표. c: 카운터(없으면 시즌 기록) */
  proto.saberB = function (p, farm, c) {
    const S = this.S; c = c || src(S, farm).bat[p.id]; if (!c || !c.PA) return null; const lg = this.saberLg(farm), pf = this._sbPark(p, lg);
    const ab = bAB(c), h = bH(c), od = ab + z(c.BB) + z(c.HBP) + z(c.SF), tb = z(c['1B']) + 2 * z(c['2B']) + 3 * z(c['3B']) + 4 * z(c.HR);
    const raw = od ? (W.BB * z(c.BB) + W.HBP * z(c.HBP) + W['1B'] * z(c['1B']) + W['2B'] * z(c['2B']) + W['3B'] * z(c['3B']) + W.HR * z(c.HR)) / od : 0;
    const avg = ab ? h / ab : 0, obp = od ? (h + z(c.BB) + z(c.HBP)) / od : 0, slg = ab ? tb / ab : 0, bd = ab - z(c.K) - z(c.HR) + z(c.SF);
    const wraa = (raw - lg.raw) / WSCALE * c.PA, bat = wraa + (1 - pf) * lg.rpa * c.PA;   /* 구장 보정 타격 득점 */
    const wrc = lg.rpa ? ((wraa / c.PA + lg.rpa) + (lg.rpa - pf * lg.rpa)) / lg.rpa * 100 : 100;
    const run = SB_R * z(c.SB) + CS_R * z(c.CS) - lg.wsb * (z(c['1B']) + z(c.BB) + z(c.HBP));
    const pos = p.pos || 'DH', dfn = (this.defRuns ? this.defRuns(p, pos) : 0) * c.PA / 600, padj = (POSADJ[pos] || 0) * (144 / 162) * c.PA / 600, repl = REPL_B * lg.rpw * c.PA;
    const sbA = z(c.SB) + z(c.CS);
    return { PA: c.PA, wOBA: raw * lg.k, 'wRC+': wrc, 'OPS+': lg.obp && lg.slg ? 100 * (obp / lg.obp + slg / lg.slg - 1) / pf : 100, ISO: slg - avg, BABIP: bd > 0 ? (h - z(c.HR)) / bd : null,
      'K%': z(c.K) / c.PA, 'BB%': z(c.BB) / c.PA, 'BB/K': c.K ? z(c.BB) / c.K : null, 'SB%': sbA ? z(c.SB) / sbA : null, sbA,
      bat, run, def: dfn + padj, WAR: (bat + run + dfn + padj + repl) / lg.rpw, pf };
  };
  /* 투수 지표 */
  proto.saberP = function (p, farm, c) {
    const S = this.S; c = c || src(S, farm).pit[p.id]; if (!c || !c.outs) return null; const lg = this.saberLg(farm), pf = this._sbPark(p, lg), ip = c.outs / 3;
    const fip = (13 * z(c.HR) + 3 * (z(c.BB) + z(c.HBP)) - 2 * z(c.K)) / ip + lg.cFIP, bf = z(c.BF), bd = bf - z(c.K) - z(c.HR) - z(c.BB) - z(c.HBP);
    const erOk = this.erComplete(), era = erOk && c.ER !== undefined ? z(c.ER) * 9 / ip : null;
    const fipR9 = (fip + (lg.ra9 - lg.era)) / pf, gs = z(c.GS), g = z(c.G) || (gs ? gs : 1), spShare = c.G ? gs / g : (p.role === 'SP' ? 1 : 0);
    const repl = (REPL_SP * spShare + REPL_RP * (1 - spShare)) * ip / 9, war = (lg.ra9 - fipR9) / lg.rpw * ip / 9 + repl;
    return { IP: ip, ERA: era, FIP: fip, 'K%': bf ? z(c.K) / bf : null, 'BB%': bf ? z(c.BB) / bf : null, 'K-BB%': bf ? (z(c.K) - z(c.BB)) / bf : null, WHIP: (z(c.H) + z(c.BB)) / ip,
      BABIP: bd > 0 ? (z(c.H) - z(c.HR)) / bd : null, 'K/9': z(c.K) * 9 / ip, 'BB/9': z(c.BB) * 9 / ip, 'HR/9': z(c.HR) * 9 / ip, WAR: war, RA9: z(c.R) * 9 / ip, pf };
  };
  /* 백분위 기준 집단: 1군 타자 타석 ≥ max(10, 1.5 × 팀 경기 수) · 투수 아웃 ≥ max(9, 1.5 × 팀 경기 수) (게임 설정) */
  proto.saberPool = function (type, farm) {
    const S = this.S, key = (this._sbLg && this._sbLg.key) + type + (farm ? 'f' : 'm'); this.saberLg(farm);
    if (this._sbPct && this._sbPct[key]) return this._sbPct[key];
    const st = src(S, farm), g = farm ? 20 : Math.max(1, ...this.standings().map(x => x.w + x.l + x.d));
    const min = Math.max(type === 'B' ? 10 : 9, Math.round(1.5 * g)), vals = {};
    for (const id of Object.keys(type === 'B' ? st.bat : st.pit)) {
      const p = S.players[id], c = (type === 'B' ? st.bat : st.pit)[id]; if (!p || !c || (type === 'B' ? c.PA : c.outs) < min) continue;
      const m = type === 'B' ? this.saberB(p, farm, c) : this.saberP(p, farm, c); if (!m) continue;
      for (const k in m) if (typeof m[k] === 'number' && isFinite(m[k])) (vals[k] || (vals[k] = [])).push(m[k]);
    }
    for (const k in vals) vals[k].sort((a, b) => a - b);
    const out = { vals, min, n: Math.max(0, ...Object.values(vals).map(a => a.length)) }; (this._sbPct || (this._sbPct = {}))[key] = out; return out;
  };
  /* 백분위(0~100, 높을수록 좋음). 집단이 10명 미만이면 null */
  proto.saberPct = function (type, k, v, farm) {
    if (v === null || v === undefined || !isFinite(v)) return null; const pool = this.saberPool(type, farm), a = pool.vals[k]; if (!a || a.length < 10) return null;
    let lo = 0, hi = a.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (a[mid] < v) lo = mid + 1; else hi = mid; } let eq = lo; while (eq < a.length && a[eq] === v) eq++;
    const pct = (lo + (eq - lo) / 2) / a.length * 100, low = LOW.has(k + (k === 'K%' || k === 'BB%' || k === 'BABIP' ? type : '')) || LOW.has(k);
    return Math.round(low ? 100 - pct : pct);
  };
});
