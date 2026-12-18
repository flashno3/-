/* AI 구단의 운영 성향과 구단 간 트레이드: 세계가 살아 있도록 AI 구단끼리도 시즌 중에 선수를 맞바꾼다(80일차부터 마감 전 2대1 보강 포함 — _aiDeadlineDay).
 *  - 성향(우승 도전/균형/리빌딩)은 시즌 시작(전력 순위)과 시즌 중간(60일차 실제 순위)에 정한다. 우승 도전 구단은 현재 전력을, 리빌딩 구단은 젊은 선수를 선호한다.
 *  - 트레이드는 1대1 맞교환만: 같은 유형(타자/투수·선발/구원·포수), 시장 가치 ±15% 이내, 양쪽 구단의 경쟁균형세 상한·보유 인원 유지, 외국인·부상자·영구결번 후보·팀 핵심(구단 WAR 상위 3명)은 제외.
 *  - 빈도(⚠ 가정): 시즌 최대 8건, 구단당 최대 2건, 10~104일차(마감 110일 전). 규칙·확률은 실제 KBO 트레이드 빈도 자료 없이 설정한 값이다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'), require('../../web/src/engine.js'));
  else factory(root.KBOLeague, root.KBOEngine);
})(typeof self !== 'undefined' ? self : this, function (LG, Engine) {
  'use strict';
  const { proto, rngFor, clamp, TEAMS, KO0, news, ROSTER_MAX } = LG.OFFC;
  const STYLE = { contend: '우승 도전', balance: '균형', rebuild: '리빌딩' };
  const MAX_SEASON = 8, MAX_TEAM = 2;
  proto.aiStyleName = k => STYLE[k] || STYLE.balance;
  proto.aiStyle = function (t) { const m = this.S.aiStyle; return (m && m[t] && m[t].k) || 'balance'; };
  /* 전력(1군 상위 26명 WAR 합)이나 실제 순위로 성향 갱신(내 구단 제외) */
  proto._aiStyleUpdate = function (mode) {
    const S = this.S, st = mode === 'rank' ? this.standings() : null; const strength = t => this.players(t).filter(p => !this.isInj(p)).map(p => this.war(p)).sort((a, b) => b - a).slice(0, 26).reduce((a, x) => a + x, 0);
    const ranks = TEAMS.map(t => ({ t, v: st ? -st.find(x => x.team === t).rank : strength(t) })).sort((a, b) => b.v - a.v), m = S.aiStyle = S.aiStyle || {};
    ranks.forEach((x, i) => { if (x.t === S.userTeam) return; const k = i < 3 ? 'contend' : i >= 7 ? 'rebuild' : 'balance'; m[x.t] = { k, y: S.year, how: mode === 'rank' ? '시즌 중 순위' : '시즌 전 전력', rank: i + 1 }; });
  };
  const young = p => p.age <= 25, vet = p => p.age >= 29;
  proto._aiTradeOk = function (p) {   // 트레이드 대상 선수 조건
    const S = this.S; if (p.foreign || p.retired || this.isInj(p) || p.sub || p.rehab || p.team === 'MIL') return false;
    if ((p.moveY || 0) === S.year) return false;   // 올해 이미 이적한 선수
    if (this.faLocked && this.faLocked(p)) return false;   // 이적 FA 계약 후 1년 양도 금지
    if (p.mil && p.mil.st === 'sangmu27') return false;   // 상무 합격자(입대 예정)는 트레이드하지 않는다
    if (this.legendBound && this.legendBound(p, p.team)) return false;   // 영구결번 후보(구단 상징)는 보내지 않는다
    return true;
  };
  proto._aiCore = function (t) { return new Set(this.players(t).sort((a, b) => this.war(b) - this.war(a)).slice(0, 3).map(p => p.id)); };
  proto._aiSwap = function (A, B, pa, pb, why) {
    const S = this.S, ia = pa.active, ib = pb.active;
    this.removeFromTeam(A, pa.id); this.removeFromTeam(B, pb.id);
    pa.team = B; pb.team = A; S.teams[B].ids.push(pa.id); S.teams[A].ids.push(pb.id); pa.active = ia; pb.active = ib; pa.lockUntil = 0; pb.lockUntil = 0; pa.moveY = pb.moveY = S.year; delete pa.aiGs; delete pb.aiGs;
    this._engDirty = true; this._f2dirty = true; this.refreshTeam(A); this.refreshTeam(B);
    const pos = p => p.type === 'P' ? (p.role === 'SP' ? '선발' : '구원') : p.pos, rec = { y: S.year, d: S.day, a: A, b: B, pa: { id: pa.id, ko: pa.ko, age: pa.age, pos: pos(pa) }, pb: { id: pb.id, ko: pb.ko, age: pb.age, pos: pos(pb) }, why };
    (S.aiTrades = S.aiTrades || []).unshift(rec); if (S.aiTrades.length > 40) S.aiTrades.length = 40;
    this._lnews(`구단 간 트레이드: ${KO0[A] || A} ${pa.ko}(${rec.pa.pos}·${pa.age}세) ↔ ${KO0[B] || B} ${pb.ko}(${rec.pb.pos}·${pb.age}세) — ${why}`);
    return rec;
  };
  /* 맞교환 후보 쌍(점수 순): AI 트레이드와 이적 소문(rumors.js)이 같이 쓴다 */
  proto._aiTradePairs = function (A, B) {   // A: 우승 도전(현재 전력 선호), B: 리빌딩(젊은 선수 선호)
    const S = this.S, coreA = this._aiCore(A), coreB = this._aiCore(B);
    const cand = (t, core, pred) => this.players(t).filter(p => this._aiTradeOk(p) && !core.has(p.id) && pred(p));
    const ya = cand(A, coreA, p => young(p) && this.marketValue(p) >= 1.0).sort((a, b) => this.marketValue(b) - this.marketValue(a)).slice(0, 8), vb = cand(B, coreB, p => vet(p) && this.marketValue(p) >= 1.0 && this.war(p) >= 0.5).sort((a, b) => this.war(b) - this.war(a)).slice(0, 10);
    const pairs = []; for (const pa of ya) for (const pb of vb) {
      if (pa.type !== pb.type) continue; if (pa.type === 'P' ? (pa.role === 'SP') !== (pb.role === 'SP') : (pa.pos === 'C') !== (pb.pos === 'C')) continue;
      const va = this.marketValue(pa), vbv = this.marketValue(pb), ratio = va / vbv; if (ratio < 0.85 || ratio > 1.15) continue;
      if (this.war(pb) < this.war(pa) + 0.3) continue;   // A는 당장의 전력이 나아져야 한다
      { const ca = this._capTrade(A, [pb], [pa]), cb = this._capTrade(B, [pa], [pb]); if (ca.over || cb.over || ca.under || cb.under) continue; }   /* 하한 아래로 내려가는 교환도 하지 않는다 */   // 상한을 넘기는 방향의 교환은 하지 않는다(정산과 같은 계산 — 현재 연봉 근사는 계약금이 큰 선수에서 어긋났다: 2029 두산 원태인 트레이드로 초과)
      pairs.push({ pa, pb, s: Math.abs(1 - ratio) - 0.05 * (this.war(pb) - this.war(pa)) });
    }
    pairs.sort((x, y) => x.s - y.s); return pairs;
  };
  proto._aiTradeTry = function (A, B, r) {
    const pairs = this._aiTradePairs(A, B); if (!pairs.length) return null; const pick = pairs[Math.min(pairs.length - 1, Math.floor(r.random() * Math.min(3, pairs.length)))];
    return this._aiSwap(A, B, pick.pa, pick.pb, `${KO0[A] || A}(우승 도전)은 즉시 전력을, ${KO0[B] || B}(리빌딩)은 젊은 선수를 택했습니다`);
  };
  /* 마감 전 보강(균형 재검토 B3, ⚠ 게임 설정): 80~104일차, 5위 이내인 우승 도전 구단이 리빌딩 구단의 즉시 전력 베테랑(29세+, WAR 1.5 이상, 팀 핵심 제외) 1명을
     젊은 선수(25세 이하) 2명과 바꾼다. 젊은 선수 중 1명은 베테랑과 같은 유형(타자/투수·선발/구원·포수 여부). 시장 가치 합 ÷ 베테랑 가치 0.95~1.3(리빌딩 구단이 덤을 받음),
     베테랑 WAR − 두 선수 WAR 합 ≥ 0.5(당장의 전력 상승), 양쪽 경쟁균형세 상한·하한, 리빌딩 구단 보유 한도. 시즌 한도(8건)·구단당 한도(2건)는 1대1 트레이드와 같이 센다. 시즌 최대 3건. */
  const DL = { from: 80, rank: 5, war: 1.5, gain: 0.5, vLo: 0.95, vHi: 1.3, max: 3 };
  proto.aiDeadlineTerms = function () { return Object.assign({}, DL); };
  proto._aiDeadlinePairs = function (A, B) {
    const S = this.S, coreA = this._aiCore(A), coreB = this._aiCore(B), mv = p => this.marketValue(p);
    if (S.teams[B].ids.length + 1 > ROSTER_MAX) return [];
    const cand = (t, core, pred) => this.players(t).filter(p => this._aiTradeOk(p) && !core.has(p.id) && pred(p));
    const ya = cand(A, coreA, p => young(p) && mv(p) >= 0.5).sort((a, b) => mv(b) - mv(a)).slice(0, 8), vb = cand(B, coreB, p => vet(p) && this.war(p) >= DL.war).sort((a, b) => this.war(b) - this.war(a)).slice(0, 6);
    const same = (a, b) => a.type === b.type && (a.type === 'P' ? (a.role === 'SP') === (b.role === 'SP') : (a.pos === 'C') === (b.pos === 'C')), out = [];
    for (const pb of vb) for (let i = 0; i < ya.length; i++) for (let j = 0; j < ya.length; j++) { if (i === j) continue; const pa = ya[i], pa2 = ya[j];
      if (!same(pa, pb) || (same(pa2, pb) && j < i)) continue;   // pa = 같은 유형(대표), 둘 다 같은 유형이면 한 순서만
      const ratio = (mv(pa) + mv(pa2)) / mv(pb), gain = this.war(pb) - this.war(pa) - this.war(pa2); if (ratio < DL.vLo || ratio > DL.vHi || gain < DL.gain) continue;
      { const ca = this._capTrade(A, [pb], [pa, pa2]), cb = this._capTrade(B, [pa, pa2], [pb]); if (ca.over || cb.over || ca.under || cb.under) continue; }
      out.push({ pa, pa2, pb, s: Math.abs(1.1 - ratio) - 0.05 * gain }); }
    out.sort((x, y) => x.s - y.s); return out;
  };
  proto._aiSwap2 = function (A, B, pa, pa2, pb, why) {
    const S = this.S, act = [pa.active, pa2.active, pb.active];
    for (const p of [pa, pa2]) this.removeFromTeam(A, p.id); this.removeFromTeam(B, pb.id);
    pa.team = pa2.team = B; pb.team = A; S.teams[B].ids.push(pa.id, pa2.id); S.teams[A].ids.push(pb.id); [pa.active, pa2.active, pb.active] = act;
    for (const p of [pa, pa2, pb]) { p.lockUntil = 0; p.moveY = S.year; delete p.aiGs; }
    this._engDirty = true; this._f2dirty = true; this.refreshTeam(A); this.refreshTeam(B);
    const pos = p => p.type === 'P' ? (p.role === 'SP' ? '선발' : '구원') : p.pos, info = p => ({ id: p.id, ko: p.ko, age: p.age, pos: pos(p) }), rec = { y: S.year, d: S.day, a: A, b: B, pa: info(pa), pa2: info(pa2), pb: info(pb), why, dl: true };
    (S.aiTrades = S.aiTrades || []).unshift(rec); if (S.aiTrades.length > 40) S.aiTrades.length = 40;
    this._lnews(`구단 간 트레이드(마감 전 보강): ${KO0[A] || A} ${pa.ko}(${rec.pa.pos}·${pa.age}세)·${pa2.ko}(${rec.pa2.pos}·${pa2.age}세) ↔ ${KO0[B] || B} ${pb.ko}(${rec.pb.pos}·${pb.age}세) — ${why}`);
    if (this.lgNews) try { this.lgNews('트레이드', `${KO0[A]}·${KO0[B]} 마감 전 트레이드 — ${pa.ko}·${pa2.ko} ↔ ${pb.ko}`, `${KO0[A]}이(가) 젊은 선수 ${pa.ko}(${rec.pa.pos}·${pa.age}세)·${pa2.ko}(${rec.pa2.pos}·${pa2.age}세)를 내주고 ${KO0[B]}의 ${pb.ko}(${rec.pb.pos}·${pb.age}세)를 받아 가을야구 경쟁에 나섰습니다.`, { teams: [A, B], imp: 2 }); } catch (e) { /* 기사 실패는 진행에 영향 없음 */ }
    return rec;
  };
  proto._aiDeadlineDay = function (d, T) {
    const S = this.S; if (d < DL.from || S.aiDeadlineOff) return null; T.dl = T.dl || 0; if (T.dl >= DL.max || T.n >= MAX_SEASON) return null;
    const r = rngFor(S.seed, S.year, d, 7710); if (r.random() > 0.6) return null; const st = this.standings(), rk = t => st.find(x => x.team === t).rank, ai = TEAMS.filter(t => t !== S.userTeam);
    const buyers = ai.filter(t => this.aiStyle(t) === 'contend' && rk(t) <= DL.rank && (T.by[t] || 0) < MAX_TEAM), sellers = ai.filter(t => this.aiStyle(t) === 'rebuild' && (T.by[t] || 0) < MAX_TEAM);
    for (const A of buyers) for (const B of sellers) { const pr = this._aiDeadlinePairs(A, B); if (!pr.length) continue; const pk = pr[Math.min(pr.length - 1, Math.floor(r.random() * Math.min(3, pr.length)))];
      const rec = this._aiSwap2(A, B, pk.pa, pk.pa2, pk.pb, `${KO0[A] || A}(${rk(A)}위)은 가을야구를 위해 즉시 전력을, ${KO0[B] || B}(리빌딩)은 젊은 선수 2명을 택했습니다`); T.n++; T.dl++; T.by[A] = (T.by[A] || 0) + 1; T.by[B] = (T.by[B] || 0) + 1; return rec; }
    return null;
  };
  proto._aiTradeDay = function (d) {
    const S = this.S; if (S.phase !== 'regular') return;
    if (d === 0 || !S.aiStyle) this._aiStyleUpdate('power'); else if (d === 60) this._aiStyleUpdate('rank');
    if (d < 10 || d > 104 || d % 5 !== 0) return;
    const T = S.aiTradeSeason = S.aiTradeSeason && S.aiTradeSeason.y === S.year ? S.aiTradeSeason : { y: S.year, n: 0, by: {} };
    if (T.n >= MAX_SEASON) return; { const dr = this._aiDeadlineDay(d, T); if (dr) return dr; }   /* 마감 전 보강(80일차~)이 먼저, 별도 난수 */
    const r = rngFor(S.seed, S.year, d, 7700); if (r.random() > 0.5) return;
    const ai = TEAMS.filter(t => t !== S.userTeam), buyers = ai.filter(t => this.aiStyle(t) === 'contend' && (T.by[t] || 0) < MAX_TEAM), sellers = ai.filter(t => this.aiStyle(t) === 'rebuild' && (T.by[t] || 0) < MAX_TEAM);
    if (!buyers.length || !sellers.length) return;
    for (let k = 0; k < 6; k++) {
      const A = buyers[Math.floor(r.random() * buyers.length)], B = sellers[Math.floor(r.random() * sellers.length)];
      const rec = this._aiTradeTry(A, B, r); if (rec) { T.n++; T.by[A] = (T.by[A] || 0) + 1; T.by[B] = (T.by[B] || 0) + 1; return rec; }
    }
  };
});
