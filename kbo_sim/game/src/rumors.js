/* KBO 감독 모드: 이적 소문 피드(몰입 6)
 *  소문은 실제 게임 상태에서 나온다(정합성):
 *   - AI 구단 간(시즌 8~104일, 5일마다 AI 트레이드 판단 2일 전): 우승 도전 구단이 리빌딩 구단 선수와 실제로 맞교환을 검토할 수 있는 후보 쌍(_aiTradePairs, AI 트레이드와 같은 조건)에서 뽑는다 → '유력'(최상위 후보)·'관측'(그 밖 후보).
 *   - 우리 선수(10일마다): 우승 도전 AI 구단이 탐낼 만한 우리 선수(트레이드 가능·핵심 3명 밖·시장 가치 1억↑·WAR 0.5↑) → '관측'.
 *   - FA 시장(오프시즌): 실제 입찰 구단이 있는 상위 FA → '유력'.
 *   - 추측성 기사(⚠): AI 간 소문 차례 중 25%는 근거 없는 추측(후보 쌍과 무관한 선수) → '추측'.
 *  결과: 대상 선수가 관심 구단으로 옮기면 '성사', 다른 구단으로 가면 '다른 구단행', 기한(시즌 20일 / FA 마감)까지 그대로면 '무산'. 등급별 적중률을 공개한다.
 *  효과(⚠ 게임 설정): 우리 선수 소문 → 7일간 기분 −1(주장 제외, 더 나쁜 기분이 있으면 유지). 소문이 진행 중인 선수는 관심 구단·원소속 구단이 트레이드 평가에서 5% 높게 본다
 *   (우리가 그 선수를 데려오려면 더 줘야 하고, 우리 선수를 관심 구단에 보낼 때는 더 받는다). 소문 생성은 게임 난수와 다른 난수를 써서 AI 트레이드 결과를 바꾸지 않는다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, TEAMS, KO0 } = LG.OFFC;
  const K = { d0: 8, d1: 104, every: 5, off: 3, p: 0.6, fake: 0.25, mineEvery: 10, mineOff: 6, mineP: 0.35, win: 20, mood: -1, moodDays: 7, val: 1.05, faMax: 8, faPer: 2, keep: 80 };
  const jo = (n, a, b) => { const c = String(n).charCodeAt(String(n).length - 1); return n + ((c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28) ? a : b); };
  const CRED = { hi: '유력', mid: '관측', lo: '추측' };
  proto.rumTerms = function () { return JSON.parse(JSON.stringify(K)); };
  const R = L => { const S = L.S; return (S.rum = S.rum || { seq: 0, list: [] }); };
  const pos = p => p.type === 'P' ? (p.role === 'SP' ? '선발' : '구원') : p.pos;
  proto._rumAdd = function (o) {
    const S = this.S, M = R(this), p = S.players[o.pid]; if (!p) return null;
    if (M.list.some(x => !x.res && x.pid === o.pid)) return null;   /* 같은 선수 진행 중 소문은 하나만 */
    const r = Object.assign({ id: ++M.seq, y: S.year, d: S.day, ph: S.phase, from: p.team, name: p.ko, age: p.age, pos: pos(p), res: null }, o);
    M.list.unshift(r); while (M.list.length > K.keep) { const i = M.list.map(x => !!x.res).lastIndexOf(true); if (i < 0) break; M.list.splice(i, 1); }
    const A = KO0[r.a] || r.a, F = KO0[r.from] || r.from, head = r.kind === 'fa' ? `[이적설·${CRED[r.cred]}] FA ${r.name}, ${A} 등 ${r.n}개 구단 관심` : r.kind === 'mine' ? `[이적설·${CRED[r.cred]}] ${jo(A, '이', '가')} ${F} ${r.name}에 관심` : `[이적설·${CRED[r.cred]}] ${jo(A, '이', '가')} ${F} ${r.name} 영입 검토`;
    const body = r.kind === 'fa' ? `FA 시장에서 ${r.name}(${r.pos}·${r.age}세)을 두고 ${A}${r.n > 1 ? ' 등 여러 구단' : ''}이 조건을 제시한 것으로 전해졌습니다.` : r.cred === 'lo' ? `${A}의 보강 구상에 ${F} ${r.name}(${r.pos}·${r.age}세)이 거론된다는 추측이 나왔습니다. 구단 관계자 확인은 없습니다.` : `${A}(우승 도전)이 즉시 전력으로 ${F} ${r.name}(${r.pos}·${r.age}세)을 눈여겨보고 있다는 이야기가 나옵니다.`;
    if (this.lgNews) { const it = this.lgNews('이적설', head, body, { teams: [r.a, r.from].filter(t => t in S.teams), pid: r.pid, imp: r.kind === 'mine' ? 3 : 1 }); if (it) it.rum = r.id; }
    if (r.kind === 'mine' && p.team === S.userTeam && S.captain !== p.id && (!p.mood || p.mood.until < S.day || p.mood.v > K.mood)) { p.mood = { v: K.mood, until: S.day + K.moodDays }; r.mood = 1; if (this.invalidate) this.invalidate(); }
    return r;
  };
  /* 결과 판정 */
  proto._rumResolve = function (r, why) {
    const S = this.S, p = S.players[r.pid]; if (r.res) return;
    if (p && p.team !== r.from && p.team in S.teams) r.res = p.team === r.a || (r.kind === 'fa' && (r.bid || []).includes(p.team)) ? 'hit' : 'other';
    else if (why) r.res = 'miss';
    if (r.res) { r.rd = S.day; r.ry = S.year; r.to = p ? p.team : null; }
  };
  proto._rumTick = function (end) {
    const S = this.S, M = R(this); for (const r of M.list) { if (r.res) continue;
      const p = S.players[r.pid], moved = p && p.team !== r.from && p.team in S.teams;
      if (moved) { this._rumResolve(r); continue; }
      if (r.kind === 'fa') { if (end === 'fa') this._rumResolve(r, 'end'); continue; }
      if (end === 'season' || S.year !== r.y || (S.phase === 'regular' && S.day > r.d + K.win)) this._rumResolve(r, 'end'); }
  };
  /* 시즌 중 생성 */
  proto._rumDay = function () {
    const S = this.S; if (S.phase !== 'regular') return; const d = S.day; this._rumTick(); if (d < K.d0 || d > K.d1) return;
    const ai = TEAMS.filter(t => t !== S.userTeam);
    if (d % K.every === K.off) { const r = rngFor(S.seed, S.year, d, 8800); if (r.random() < K.p) {
      const buyers = ai.filter(t => this.aiStyle(t) === 'contend'), sellers = ai.filter(t => this.aiStyle(t) === 'rebuild');
      if (r.random() < K.fake) { const a = ai[Math.floor(r.random() * ai.length)], o = ai.filter(t => t !== a), b = o[Math.floor(r.random() * o.length)], core = this._aiCore(b);
        const c = this.players(b).filter(p => this._aiTradeOk(p) && !core.has(p.id) && this.marketValue(p) >= 1.0).sort((x, y) => (x.id < y.id ? -1 : 1)); const q = c[Math.floor(r.random() * c.length)];
        if (q) this._rumAdd({ kind: 'ai', cred: 'lo', a, pid: q.id }); }
      else { const combos = []; for (const A of buyers) for (const B of sellers) combos.push([A, B, r.random()]); combos.sort((x, y) => x[2] - y[2]);   /* 무작위 순서로 모든 조합을 보고 후보가 있는 첫 조합 */
        for (const [A, B] of combos) { const pr = this._aiTradePairs(A, B); if (!pr.length) continue; const k = Math.min(pr.length - 1, Math.floor(r.random() * Math.min(4, pr.length))); this._rumAdd({ kind: 'ai', cred: k === 0 ? 'hi' : 'mid', a: A, pid: pr[k].pb.id }); break; } } } }
    if (d % K.mineEvery === K.mineOff) { const r = rngFor(S.seed, S.year, d, 8810); if (r.random() < K.mineP) {
      const buyers = ai.filter(t => this.aiStyle(t) === 'contend'); if (!buyers.length) return; const A = buyers[Math.floor(r.random() * buyers.length)], U = S.userTeam, core = this._aiCore(U);
      const c = this.players(U).filter(p => this._aiTradeOk(p) && !core.has(p.id) && this.marketValue(p) >= 1.0 && this.war(p) >= 0.5).sort((x, y) => this.war(y) - this.war(x) || (x.id < y.id ? -1 : 1)).slice(0, 6);
      const q = c[Math.floor(r.random() * c.length)]; if (q) this._rumAdd({ kind: 'mine', cred: 'mid', a: A, pid: q.id }); } }
  };
  { const o = proto.playDay; proto.playDay = function () { try { this._rumDay(); } catch (e) { /* 진행 우선 */ } return o.apply(this, arguments); }; }
  { const o = proto.startOffseason; proto.startOffseason = function () { try { this._rumTick('season'); } catch (e) { /* 진행 우선 */ } return o.apply(this, arguments); }; }
  /* FA 시장: 실제 입찰에서 */
  proto._rumFA = function () {
    const S = this.S, m = S.faMkt; if (!m || m.closed || !m.bids) return; const M = R(this), y = S.year, mk = S.phase === 'offseason' ? 'off' : 'pre', n0 = M.list.filter(x => x.kind === 'fa' && x.y === y && x.mk === mk).length;   /* 개막 전 FA·오프시즌 FA 시장별 한도 */ if (n0 >= K.faMax) return; let n = 0;
    const fas = this.faList().filter(p => !p.foreign && (m.bids[p.id] || []).some(b => b.team !== S.userTeam)).sort((a, b) => this.war(b) - this.war(a) || (a.id < b.id ? -1 : 1));
    for (const p of fas) { if (n >= K.faPer || n0 + n >= K.faMax) break; if (M.list.some(x => x.kind === 'fa' && x.pid === p.id && x.y === y && x.mk === mk)) continue;
      const bid = [...new Set(m.bids[p.id].map(b => b.team).filter(t => t !== S.userTeam))].sort((a, b) => (a < b ? -1 : 1)), best = this._bestBid ? this._bestBid(p.id) : null, a = best && best.b && best.b.team !== S.userTeam ? best.b.team : bid[0];
      if (this._rumAdd({ kind: 'fa', cred: 'hi', a, bid, n: bid.length, pid: p.id, from: 'FA', mk })) n++; }
  };
  { const o = proto._postBids; if (o) proto._postBids = function () { const r = o.apply(this, arguments); try { this._rumFA(); } catch (e) { /* 진행 우선 */ } return r; }; }   /* 입찰이 들어온 그날(다음 날이면 대개 계약으로 끝난다) */
  { const o = proto.faAdvance; if (o) proto.faAdvance = function () { const r = o.apply(this, arguments); try { this._rumTick(); } catch (e) { /* 진행 우선 */ } return r; }; }
  { const o = proto.closeFA; if (o) proto.closeFA = function () { const r = o.apply(this, arguments); try { this._rumTick('fa'); } catch (e) { /* 진행 우선 */ } return r; }; }
  { const o = proto.finishFA; if (o) proto.finishFA = function () { const r = o.apply(this, arguments); try { this._rumTick('fa'); } catch (e) { /* 진행 우선 */ } return r; }; }
  /* 트레이드 평가: 진행 중 소문 대상은 관심 구단·원소속 구단이 5% 높게 본다 */
  proto.rumActive = function (pid) { const S = this.S; return (S.rum && S.rum.list || []).find(x => !x.res && x.pid === pid && x.kind !== 'fa') || null; };
  { const o = proto.tradeValue; proto.tradeValue = function (p, ai) { const v = o.apply(this, arguments); try { const r = p && this.S.rum && this.rumActive(p.id); if (r && (ai === r.a || ai === p.team)) return v * K.val; } catch (e) { /* 진행 우선 */ } return v; }; }
  /* 조회 */
  proto.rumors = function (f) { const S = this.S, l = (S.rum && S.rum.list) || []; return l.filter(x => !f || (f.open === undefined || !x.res === f.open) && (!f.mine || x.kind === 'mine' || x.a === S.userTeam || x.from === S.userTeam)); };
  proto.rumStats = function () { const l = ((this.S.rum && this.S.rum.list) || []).filter(x => x.res), out = {};
    for (const c of ['hi', 'mid', 'lo']) { const a = l.filter(x => x.cred === c); out[c] = { n: a.length, hit: a.filter(x => x.res === 'hit').length, other: a.filter(x => x.res === 'other').length, miss: a.filter(x => x.res === 'miss').length }; }
    return out; };
  proto.rumCredName = function (c) { return CRED[c] || c; };
});
