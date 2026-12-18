/* KBO 감독 모드: 선수단 위계·감독 지지도(FM Dynamics 위계 피라미드 차용, 몰입 2)
 *  - 영향력(내 구단 선수 전원, 매번 계산 — 저장 없음): 구단 근속(최대 10년 × 3) + 30세 이상 나이(최대 10) + 팀 연봉 상위(3위 이내 +12, 8위 이내 +6)
 *    + 구단 통산 가치(legendWar: 실제 KBO 기록 + 게임 기록, 20 이상 +10, 10 이상 +5 — FA로 옮겨 온 선수는 근속이 짧게 잡히므로 보완)
 *    + 시즌 가치(WAR 대용 3 이상 +10, 1.5 이상 +5) + 주장 +15 + 리더형 성격 +10 + 1군 등록 +5. 2군(1군 미등록)은 −10.
 *    순서대로 팀 리더 3명 / 매우 영향력 5명 / 영향력 8명 / 그 외(FM 4단 피라미드).
 *  - 감독 지지도(0~100): 50 + 최근 대우(충성도 보정 loyAdj × 2) + 컨디션(× 3) + 불만 단계(면담·요청 −10, 거부·태업 −20, 그보다 심하면 −30)
 *    + 영향력 상위(팀 리더·매우 영향력)인데 건강한 채 2군이면 −10 + 깨진 약속 1건당 −5(최대 −15). 모두 기존 값.
 *  - 효과: 라커룸 분위기(drama.js chemistry)에 '팀 리더 지지도' 항목 = (팀 리더 평균 지지도 − 50) / 5, ±6 안.
 *    팀 리더·매우 영향력 선수를 방출·트레이드하면 '라커룸 리더 이탈'(분위기 −4 / −2, 21일, 시즌 중).
 *  ⚠ 가중치·인원·효과 크기는 게임 설정(ASSUMPTIONS.md '선수단 위계·감독 지지도'). AI 구단에는 적용하지 않는다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, clamp, news } = LG.OFFC;
  const K = { lead: 3, high: 5, mid: 8, w: { lead: 3, high: 2, mid: 1, other: 0.5 }, chemDiv: 5, chemMax: 6, exitLead: -4, exitHigh: -2, exitDays: 21 };
  const TIER_KO = { lead: '팀 리더', high: '매우 영향력', mid: '영향력', other: '그 외' };
  const UNREST_PEN = { meeting: -10, request: -10, refused: -20, slack: -20 };
  proto.hierTerms = function () { return JSON.parse(JSON.stringify(K)); };
  proto.hierTierName = function (k) { return TIER_KO[k] || ''; };
  proto._hierInf = function (p, t, salRank) {
    const S = this.S, items = [], add = (l, v) => { if (v) items.push([l, v]); return v; }; let v = 0;
    const tn = p.tnTeam === t ? (p.tn || 0) : 0; v += add(`근속 ${tn}년`, Math.min(10, tn) * 3);
    { const lw = this.legendWar ? this.legendWar(p, t) : 0; if (lw >= 20) v += add(`구단 통산 가치 ${Math.round(lw)}`, 10); else if (lw >= 10) v += add(`구단 통산 가치 ${Math.round(lw)}`, 5); }
    if (p.age >= 30) v += add(`${p.age}세`, Math.min(10, Math.round((p.age - 29) * 1.5)));
    const sr = salRank[p.id]; if (sr !== undefined && sr < 3) v += add(`팀 연봉 ${sr + 1}위`, 12); else if (sr !== undefined && sr < 8) v += add(`팀 연봉 ${sr + 1}위`, 6);
    const w = this.war ? this.war(p) : 0; if (w >= 3) v += add('시즌 가치 3 이상', 10); else if (w >= 1.5) v += add('시즌 가치 1.5 이상', 5);
    if (S.captain === p.id) v += add('주장', 15); if (this.traitOf && this.traitOf(p) === 'leader') v += add('리더형', 10);
    v += p.active ? add('1군 등록', 5) : add('2군', -10);
    return { v, items };
  };
  proto._hierSup = function (p, tier) {
    const S = this.S, items = [], add = (l, v) => { v = Math.round(v * 10) / 10; if (v) items.push([l, v]); return v; }; let v = 50;
    if (p.loyAdj) v += add('최근 대우(면담·출전·약속)', p.loyAdj * 2);
    const md = p.mood && S.day < p.mood.until ? p.mood.v : 0; if (md) v += add('컨디션', md * 3);
    if (p.unrest) v += add('불만', UNREST_PEN[p.unrest.stage] !== undefined ? UNREST_PEN[p.unrest.stage] : -30);
    if ((tier === 'lead' || tier === 'high') && !p.active && !(p.inj && p.inj.days > 0) && (S.phase === 'regular' || S.phase === 'preseason')) v += add('영향력 있는데 2군', -10);
    if (p.brokenP) v += add(`깨진 약속 ${p.brokenP}건`, -5 * Math.min(3, p.brokenP));
    return { v: clamp(Math.round(v), 0, 100), items };
  };
  /* 위계 전체(내 구단) */
  proto.hierarchy = function (t) {
    const S = this.S; t = t || S.userTeam; const ps = this.players(t); if (!ps.length) return null;
    const sal = ps.slice().sort((a, b) => ((b.contract && b.contract.salary) || 0) - ((a.contract && a.contract.salary) || 0) || (a.id < b.id ? -1 : 1)), salRank = {}; sal.forEach((p, i) => { salRank[p.id] = i; });
    const rows = ps.map(p => ({ p, inf: this._hierInf(p, t, salRank) })).sort((a, b) => b.inf.v - a.inf.v || (a.p.id < b.p.id ? -1 : 1));
    rows.forEach((r, i) => { r.tier = i < K.lead ? 'lead' : i < K.lead + K.high ? 'high' : i < K.lead + K.high + K.mid ? 'mid' : 'other'; r.sup = this._hierSup(r.p, r.tier); });
    const avg = a => a.length ? Math.round(a.reduce((s, r) => s + r.sup.v, 0) / a.length) : null;
    const lead = rows.filter(r => r.tier === 'lead'), wsum = rows.reduce((s, r) => s + K.w[r.tier], 0), all = Math.round(rows.reduce((s, r) => s + K.w[r.tier] * r.sup.v, 0) / wsum);
    return { t, rows, lead: avg(lead), all, low: rows.filter(r => r.tier !== 'other' && r.sup.v < 40) };
  };
  /* 팀 리더·매우 영향력 선수의 방출·트레이드(내가 실행한 것): 실행 직전 위계로 판단 */
  proto._hierExit = function (before, ids, cause) {
    const S = this.S; for (const id of ids) { const tier = before[id], p = S.players[id]; if (!tier || !p || p.team === S.userTeam) continue;
      const v = tier === 'lead' ? K.exitLead : K.exitHigh, inSeason = S.phase === 'regular' || S.phase === 'preseason';
      if (inSeason) { (S.hierExit = S.hierExit || []).push({ v, until: S.day + K.exitDays, y: S.year, who: p.ko }); this._chemH = null; this._chem = null; this.invalidate(); }
      news(this, `라커룸: ${TIER_KO[tier]} ${p.ko}의 ${cause} — 선수단이 흔들립니다${inSeason ? `(라커룸 분위기 ${v}, ${K.exitDays}일)` : ''}`); }
  };
  const topIds = L => { const h = L.hierarchy(), m = {}; if (h) for (const r of h.rows) if (r.tier === 'lead' || r.tier === 'high') m[r.p.id] = r.tier; return m; };
  { const o = proto.releasePlayer; proto.releasePlayer = function (id) { let b = {}; try { b = topIds(this); } catch (e) { b = {}; } const r = o.apply(this, arguments); try { this._hierExit(b, [id], '방출'); } catch (e) { /* 진행 우선 */ } return r; }; }
  { const o = proto.executeTrade; proto.executeTrade = function (ai, give) { let b = {}; try { b = topIds(this); } catch (e) { b = {}; } const r = o.apply(this, arguments); try { this._hierExit(b, give || [], '트레이드'); } catch (e) { /* 진행 우선 */ } return r; }; }
  /* 라커룸 분위기에 위계 항목을 더한다(원래 계산 결과는 그대로 두고 새 객체로) */
  { const o = proto.chemistry; proto.chemistry = function () {
    const base = o.apply(this, arguments), S = this.S;
    /* 캐시 키에 위계 입력(대우·컨디션·불만·깨진 약속·1군·주장·로스터) 서명을 넣는다: 같은 날 면담·이벤트로 대우가 바뀌어도 예전 값이 남던 문제(저장 후 다시 계산한 값과 달랐음, V327 발견) */
    const sig = (() => { let a = (S.captain || '') + '|' + S.phase + '|'; for (const p of this.players(S.userTeam)) a += p.id + ':' + (p.loyAdj || 0) + ':' + (p.mood && S.day < p.mood.until ? p.mood.v : 0) + ':' + (p.unrest ? p.unrest.stage : '') + ':' + (p.brokenP || 0) + ':' + (p.active ? 1 : 0) + ':' + (p.inj && p.inj.days > 0 ? 1 : 0) + ';'; return a; })();
    if (this._chemH && this._chemH.base === base && this._chemH.day === S.day && this._chemH.sig === sig) return this._chemH.v;
    const items = base.items.slice(); let v = base.v; const add = (l, x) => { x = Math.round(x * 10) / 10; if (Math.abs(x) >= 0.5) { items.push([l, x]); v += x; } };
    try { const h = this.hierarchy(); if (h && h.lead !== null) add(`팀 리더 지지도 ${h.lead}`, clamp((h.lead - 50) / K.chemDiv, -K.chemMax, K.chemMax));
      const ex = (S.hierExit || []).filter(x => x.y === S.year && x.until > S.day); S.hierExit = ex; for (const x of ex) add(`팀 리더 이탈(${x.who})`, x.v); } catch (e) { /* 진행 우선 */ }
    const out = { v: clamp(Math.round(v), 0, 100), items }; out.tag = out.v >= 62 ? '최고' : out.v >= 55 ? '좋음' : out.v >= 45 ? '보통' : out.v > 35 ? '가라앉음' : '최악'; out.mood = out.v >= 62 ? 1 : out.v <= 35 ? -1 : 0;
    this._chemH = { base, day: S.day, sig, v: out }; return out; }; }
});
