/* 구단 색깔(장기 L4): 몇 시즌의 실제 운영이 구단 전통으로 굳는다. 감독이 바뀌어도 남고, 반대로 운영하면 서서히 바랜다.
 *  해마다(오프시즌 시작) 리그 10구단의 시즌 기록으로 5가지 색깔 점수를 매긴다 — 1위 +2, 2위 +1, 기존 점수는 ×0.8(⚠ 게임 설정):
 *   거포 군단 = 팀 홈런 · 기동력 야구 = 팀 도루 · 마운드 왕국 = 팀 실점 적은 순(이닝당) · 벌떼 야구 = 구원 이닝 비중 · 육성 명가 = 25세 이하 국내 선수 출전(타석+아웃카운트) 비중
 *   (팀 집계는 시즌 말 소속 기준 선수 기록 합 — 시즌 중 이적 선수는 새 구단으로 셈)
 *  점수 4 이상이면 '색깔'(가장 높은 것 = 대표 색깔). 효과(⚠): 대표 색깔에 맞는 FA 선수의 그 구단 제안 평가 ×1.02(연고 구단 가산과 같은 크기),
 *   팬층: 대표 색깔을 지킨 해(그해도 1·2위) 신규 팬 +1, 대표 색깔이 사라진 해 일반 팬 이탈 +1%p (fans.js 가 읽음). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, news, KO0 } = LG.OFFC;
  const r1 = x => Math.round(x * 10) / 10;
  const DEF = { power: { label: '거포 군단', fa: p => p.type === 'B' && (p.pos === '1B' || p.pos === 'DH' || p.pos === 'LF' || p.pos === 'RF' || p.pos === '3B') },
    speed: { label: '기동력 야구', fa: p => p.type === 'B' && (p.pos === 'CF' || p.pos === 'SS' || p.pos === '2B') },
    mound: { label: '마운드 왕국', fa: p => p.type === 'P' && p.role === 'SP' },
    pen: { label: '벌떼 야구', fa: p => p.type === 'P' && p.role !== 'SP' },
    youth: { label: '육성 명가', fa: p => p.age <= 27 } };
  const K = { decay: 0.8, top1: 2, top2: 1, on: 4, fa: 1.02, fanKeep: 1, fanLose: 0.01 };
  proto.colorDefs = function () { const o = {}; for (const k in DEF) o[k] = DEF[k].label; return o; };
  proto.colorTerms = function () { return Object.assign({}, K); };
  proto._colorMetrics = function () {
    const S = this.S, st = S.stats || { bat: {}, pit: {} }, M = {};
    for (const t of Object.keys(S.teams)) M[t] = { hr: 0, sb: 0, pa: 0, outs: 0, r: 0, rpOuts: 0, young: 0, all: 0 };
    for (const id of Object.keys(st.bat)) { const p = S.players[id], b = st.bat[id], m = p && M[p.team]; if (!m || !b) continue; m.hr += b.HR || 0; m.sb += b.SB || 0; m.pa += b.PA || 0; m.all += b.PA || 0; if (!p.foreign && p.age <= 25) m.young += b.PA || 0; }
    for (const id of Object.keys(st.pit)) { const p = S.players[id], q = st.pit[id], m = p && M[p.team]; if (!m || !q) continue; const o = q.outs || 0; m.outs += o; m.r += q.R || 0; m.all += o; if (!p.foreign && p.age <= 25) m.young += o; const gs = q.GS || 0, g = q.G || 0; m.rpOuts += g > 0 ? o * Math.max(0, g - gs) / g : 0; }
    const v = {}; for (const t in M) { const m = M[t]; v[t] = { power: m.hr, speed: m.sb, mound: m.outs ? -m.r / m.outs : -9, pen: m.outs ? m.rpOuts / m.outs : 0, youth: m.all ? m.young / m.all : 0 }; } return v;
  };
  proto.teamColor = function (t) {
    const S = this.S; t = t || S.userTeam; const c = (S.color || {})[t]; if (!c) return { pts: {}, list: [], main: null };
    const list = Object.keys(c.pts).filter(k => c.pts[k] >= K.on).sort((a, b) => c.pts[b] - c.pts[a]).map(k => ({ k, label: DEF[k].label, pts: r1(c.pts[k]) }));
    return { pts: Object.assign({}, c.pts), list, main: list[0] || null, hist: (c.hist || []).slice(), last: c.last || {} };
  };
  proto._colorYear = function () {
    const S = this.S; if (S.colorOff) return; const v = this._colorMetrics(), T = Object.keys(S.teams), C = S.color = S.color || {}, out = [];
    for (const t of T) { C[t] = C[t] || { pts: {}, hist: [], last: {} }; for (const k in DEF) C[t].pts[k] = r1((C[t].pts[k] || 0) * K.decay); C[t].last = {}; }
    for (const k in DEF) { const rk = T.slice().sort((a, b) => v[b][k] - v[a][k]); C[rk[0]].pts[k] = r1(C[rk[0]].pts[k] + K.top1); C[rk[0]].last[k] = 1; C[rk[1]].pts[k] = r1(C[rk[1]].pts[k] + K.top2); C[rk[1]].last[k] = 2; }
    for (const t of T) { const c = C[t], prev = c.main || null, now = this.teamColor(t).main; c.main = now ? now.k : null; c.kept = !!(now && prev === now.k && c.last[now.k]); c.lost = !!(prev && (!now || now.k !== prev)); c.prev = prev;
      c.hist.push({ y: S.year, main: c.main }); if (c.hist.length > 25) c.hist.shift();
      if (t === S.userTeam) { if (now && prev !== now.k) out.push(`우리 구단에 '${now.label}' 색깔이 생겼습니다`); else if (c.lost) out.push(`'${DEF[prev].label}' 색깔이 바랬습니다`); } }
    for (const x of out) news(this, `구단 색깔: ${x}.`);
  };
  /* 결산 뒤 색깔 갱신 → 팬층은 다음 결산 때 반영(fans.js 가 c.kept/c.lost 를 읽음) */
  { const o = proto.startOffseason; proto.startOffseason = function () { const r = o.apply(this, arguments); try { this._colorYear(); } catch (e) { /* 진행 우선 */ } return r; }; }
  proto.colorFit = function (p, t) { const c = this.teamColor(t); return c.main && DEF[c.main.k].fa(p) ? c.main : null; };
  { const o = proto._offerScore; if (o) proto._offerScore = function (p, t) { const v = o.apply(this, arguments); try { return this.colorFit(p, t) ? v * K.fa : v; } catch (e) { return v; } }; }
  /* 팬층 연동: 색깔 유지 → 신규 팬 +1, 대표 색깔 사라짐 → 일반 팬 이탈 +1%p */
  { const o = proto._fanStep; if (o) proto._fanStep = function (t, x) { const c = (this.S.color || {})[t], b = this.fanBase(t); const r = o.apply(this, arguments);
    try { if (c && c.kept) { b.n = r1(b.n + K.fanKeep); b.why.push(`'${DEF[c.main].label}' 색깔 유지로 새 팬`); } if (c && c.lost) { b.g = r1(b.g * (1 - K.fanLose)); b.why.push(`'${DEF[c.prev].label}' 색깔이 바래 일반 팬 이탈`); } } catch (e) { /* 진행 우선 */ } return r; }; }
  proto.colorRanking = function () { return Object.keys(this.S.teams).map(t => { const c = this.teamColor(t); return { t, main: c.main, list: c.list, me: t === this.S.userTeam }; }); };
});
