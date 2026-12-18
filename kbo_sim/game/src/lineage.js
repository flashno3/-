/* 지도자 계보(장기 L3): 은퇴한 '가상 선수'가 코치로 돌아오고, 나중에 감독이 되면 계보(사단)가 생긴다.
 *  실존 인물의 미래 경력(코치·감독 취임)은 만들지 않는다 — 대상은 게임이 만든 가상 선수(identity.js isVirtual)뿐.
 *  - 지도자 전향(⚠ 게임 설정): 은퇴한 가상 선수 중 한 구단 5시즌 이상 또는 구단 WAR 대용 5 이상이면 50% 확률로 코치 시장에 나온다.
 *    보직은 선수 시절(투수 → 투수, 포수·유격수·2루수·중견수 → 수비·주루, 그 밖 타자 → 타격), 전문 분야 능력은 전성기 OVR이 높을수록 조금 높다.
 *    친정(가장 오래 뛴 구단)에서 코치를 하면 그 분야 능력 +3으로 친다(구단 사정을 아는 효과 ⚠).
 *  - 제자: 내가 감독일 때 내 구단에서 3시즌 이상 뛴 선수. 제자가 코치·감독이 되면 '○○ 사단'으로 묶인다.
 *  - AI 감독 교체(⚠ 게임 설정, 게임 속 결과): 8위 이하 3시즌 연속이거나, 3시즌 이상 맡은 감독의 팀이 8위 이하면 50% 확률로 교체.
 *    후임 = 리그 코치(시장·각 구단) 중 '육성관리+전문 분야' 평가가 가장 높은 지도자 출신 가상 코치(친정 구단 +5 가산). 없으면 가상 인물을 새로 만든다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, clamp, news, KO0 } = LG.OFFC;
  const K = { minYears: 5, minWar: 5, coachP: 0.5, almaBonus: 3, discYears: 3, fireDark: 3, fireTenure: 3, fireP: 0.5, almaPick: 5 };
  proto.lineageTerms = function () { return Object.assign({}, K); };
  const LN = L => (L.S.lineage = L.S.lineage || { disc: {}, mgrLog: [], coachFrom: {} });
  /* 감독(나) 재임 연도 → 구단 */
  proto._myYears = function () { const m = {}; for (const h of this.S.history || []) m[h.year] = h.userTeam; for (const a of this.S.annals || []) m[a.y] = a.team; return m; };
  proto.discipleYears = function (p) { const m = this._myYears(); return (p.seasons || []).filter(x => m[x.y] && m[x.y] === x.t).length; };
  proto._almaOf = function (p) { const n = {}; for (const x of p.seasons || []) if (x.t && x.t !== 'MIL' && x.t !== 'ABR') n[x.t] = (n[x.t] || 0) + 1; const dh = p.dh || {}; if (dh.dt) n[dh.dt] = (n[dh.dt] || 0) + 0.5; const k = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; return k ? { t: k, n: Math.floor(n[k]) } : null; };
  proto._coachFromPlayer = function (p, r) {
    const S = this.S, C = S.coach; if (!C) return null; const role = p.type === 'P' ? '투수' : ['C', 'SS', '2B', 'CF'].includes(p.pos) ? '수비·주루' : '타격', al = this._almaOf(p);
    const c = this._mkCoach(r, role, { origin: 'alumni', age: p.age + 1, name: p.ko, src: `${p.ko} 선수 출신(게임 속 은퇴 선수)` });
    const peak = Math.max(this.ovr(p), ...((p.ovrHist || []).map(h => h.o))), up = clamp(Math.round((peak - 55) * 0.3), 0, 8); for (const f of c.spec) c[f] = clamp(c[f] + up, 25, 85); c.mgmt = clamp(c.mgmt + Math.round(up / 2), 25, 85);
    c.pid = p.id; c.alma = al ? al.t : null; c.disc = this.discipleYears(p) >= K.discYears ? this.mgrName() : null; c.salary = this.coachSalary(c);
    C.list[c.id] = c; C.market.push(c.id); LN(this).coachFrom[p.id] = c.id; if (c.disc) (LN(this).disc[p.id] = { name: p.ko, coach: c.id, y: S.year }); return c;
  };
  /* 오프시즌: 은퇴한 가상 선수의 지도자 전향, AI 감독 교체 */
  proto._lineageYear = function (retired) {
    const S = this.S; if (!S.coach || S.lineageOff) return; const out = [];
    for (const p of retired) { if (!this.isVirtual || !this.isVirtual(p)) continue; const al = this._almaOf(p), lw = al && this.legendWar ? this.legendWar(p, al.t) : 0;
      if (!((al && al.n >= K.minYears) || lw >= K.minWar)) continue; if (rngFor(S.seed, S.year, 9700, parseInt(p.id.slice(1))).random() >= K.coachP) continue;
      const c = this._coachFromPlayer(p, rngFor(S.seed, S.year, 9701, parseInt(p.id.slice(1)))); if (c) out.push(c); }
    for (const c of out) { if (c.disc) news(this, `지도자 계보: 제자 ${c.name}(은퇴), ${c.role} 코치로 지도자 길에 나섰습니다 — 코치 시장에서 영입할 수 있습니다.`); else if (c.alma === S.userTeam) news(this, `지도자 계보: 우리 구단 출신 ${c.name}, ${c.role} 코치로 코치 시장에 나왔습니다.`); }
    this._aiMgrChange();
  };
  proto._mgrScore = function (c, t) { const sp = c.spec && c.spec.length ? c.spec.reduce((a, f) => a + c[f], 0) / c.spec.length : 45; return (c.mgmt || 45) + 0.5 * sp + (c.alma === t ? K.almaPick : 0); };
  proto._aiMgrChange = function () {
    const S = this.S, C = S.coach, st = this.standings(), ln = LN(this);
    for (const t of Object.keys(S.teams)) { if (t === S.userTeam) continue; const m = C.mgr[t]; if (!m || m.user) continue; const rank = (st.find(x => x.team === t) || {}).rank || 5, b = S.fans && S.fans[t], dark = b ? b.dark : 0, ten = S.year - (m.since || 2027) + 1;
      if (!(dark >= K.fireDark || (ten >= K.fireTenure && rank >= 8))) continue; if (rngFor(S.seed, S.year, 9702, Object.keys(S.teams).indexOf(t)).random() >= K.fireP) continue;
      const pool = Object.values(C.list).filter(c => c.origin === 'alumni' && c.age <= 62 && c.role !== undefined && !Object.values(C.mgr).some(x => x.coach === c.id)).sort((a, b) => this._mgrScore(b, t) - this._mgrScore(a, t));
      const nx = pool[0]; let name, info;
      if (nx) { if (nx.team) { C.teams[nx.team] = C.teams[nx.team].filter(x => x !== nx.id); C.delta[nx.team] = (C.delta[nx.team] || 0) - nx.salary; } C.market = C.market.filter(x => x !== nx.id); nx.team = null; nx.mgrOf = t; name = nx.name; info = { coach: nx.id, pid: nx.pid, disc: nx.disc || null, alma: nx.alma }; }
      else { const r = rngFor(S.seed, S.year, 9703, Object.keys(S.teams).indexOf(t)), tmp = this._mkCoach(r, '총괄', { origin: 'virtual' }); name = tmp.name; info = { coach: null }; }
      const old = m.name; C.mgr[t] = Object.assign({ name, src: '', virtual: true, since: S.year + 1 }, info); ln.mgrLog.push({ y: S.year, t, old, name, disc: info.disc || null, alma: info.alma || null }); if (ln.mgrLog.length > 40) ln.mgrLog.shift();
      news(this, `감독 교체(게임 속 결과): ${KO0[t] || t} ${old} 감독 퇴진 → ${name} 신임 감독${info.disc ? ` — ${info.disc} 감독의 제자, '${info.disc} 사단' 첫 감독` : info.alma === t ? ' — 구단 출신' : ''}`);
      if (info.disc && this.story) this.story('lineage', `제자 ${name}, ${KO0[t] || t} 감독 취임 — 이제 맞수`, 3);
    }
  };
  /* 친정 효과: 코치 평가(분야 최고 65% + 차순위 35%) 계산 때 친정 코치는 +3 */
  { const o = proto.coachRating; if (o) proto.coachRating = function (t, f) { if (!this.S.coach) return o.apply(this, arguments); const v = this.coachesOf(t).map(c => c[f] + (c.alma === t && c.origin === 'alumni' ? K.almaBonus : 0)).sort((a, b) => b - a); if (!v.length) return 40; return 0.65 * v[0] + 0.35 * (v.length > 1 ? v[1] : 40); }; }
  /* 은퇴자 잡기: 오프시즌 시작 전 현역 가상 선수 목록 → 이후 은퇴한 선수 */
  { const o = proto.startOffseason; proto.startOffseason = function () { const S = this.S, before = Object.values(S.players).filter(p => !p.retired).map(p => p.id); const r = o.apply(this, arguments);
    try { this._lineageYear(before.map(id => S.players[id]).filter(p => p && p.retired)); } catch (e) { /* 진행 우선 */ } return r; }; }
  /* 시장 갱신이 팀 없는 코치를 지우므로, 감독이 된 지도자 출신은 보존 */
  { const o = proto.refreshCoachMarket; if (o) proto.refreshCoachMarket = function () { const C = this.S.coach, keep = C ? Object.values(C.list).filter(c => c.mgrOf) : []; const r = o.apply(this, arguments); for (const c of keep) C.list[c.id] = c; return r; }; }
  /* 계보 보기 */
  proto.lineageInfo = function () {
    const S = this.S, C = S.coach || { list: {}, mgr: {}, teams: {} }, me = this.mgrName(), ln = LN(this), H = S.h2h || {};
    const disc = Object.values(C.list).filter(c => c.disc === me).map(c => ({ id: c.id, name: c.name, role: c.role, team: c.team, mgrOf: c.mgrOf || null, alma: c.alma }));
    const mgrs = Object.keys(C.mgr).filter(t => t in S.teams).map(t => { const m = C.mgr[t]; const h = H[S.userTeam] && H[S.userTeam][t]; return { t, name: m.name, user: !!m.user, disc: m.disc || null, alma: m.alma || null, since: m.since || null, vs: m.disc === me && h ? h.slice() : null }; });
    const alumni = Object.values(C.list).filter(c => c.origin === 'alumni' && c.alma === S.userTeam).map(c => ({ id: c.id, name: c.name, role: c.role, team: c.team, market: (C.market || []).includes(c.id) }));
    return { me, disc, mgrs, alumni, log: ln.mgrLog.slice(-10) };
  };
});
