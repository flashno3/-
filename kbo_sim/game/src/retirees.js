/* KBO 감독 모드: 은퇴·방출 근황(경쟁작 비교 차용 7)
 *  - 새 시즌 시작 때 은퇴·이탈 선수는 저장에서 지워지므로(off_season.js), 지우기 직전에 짧은 기록(S.retLog)을 남긴다.
 *  - 대상: KBO 1군 기록이 있는 선수(게임 안 시즌 기록 또는 실제 데이터 입단 정보). 미지명 후보·2군 전용 기록만 있는 선수는 빼고 최근 400명까지.
 *  - 진로:
 *    · 지도자 전향(lineage.js L3, 가상 선수): 코치 시장 → 구단 코치 → 감독까지 지금 상태를 그대로 보여준다.
 *    · 실존 선수: '은퇴'만 기록한다 — 실존 인물의 미래 경력(해설·코치 등)은 만들지 않는다.
 *    · 외국인: 'KBO를 떠남'.
 *    · 가상 선수(코치가 아닌 경우): 해설위원 / 아마추어 지도자 / 스카우트 / 야구계를 떠남 중 하나(⚠ 게임 설정, 표시 전용 — 능력·재정·난수 흐름에 영향 없음).
 *      해설위원은 KBO 8시즌 이상·전성기 OVR 60 이상만 후보. 정해진 난수열(시드·연도·선수)로 고르므로 다시 열어도 같다.
 *  - 방출 뒤 한 시즌 미계약으로 은퇴한 경우 '방출 후 미계약' 표시. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor } = LG.OFFC;
  const MAX = 400;
  const peakOf = (L, p) => { let m = 0; try { m = L.ovr(p); } catch (e) { m = 0; } for (const h of p.oh || []) if (h && h.o > m) m = h.o; return Math.round(m); };
  proto._retPath = function (p, info) {
    const S = this.S, ln = S.lineage || {}, cid = ln.coachFrom && ln.coachFrom[p.id];
    if (cid) return { k: 'coach', cid };
    if (p.foreign) return { k: 'leftF' };
    if (!this.isVirtual || !this.isVirtual(p)) return { k: 'real' };
    const r = rngFor(S.seed, S.year, 9750, parseInt(String(p.id).replace(/\D/g, '').slice(-7) || '0', 10)).random();
    if (info.seasons >= 8 && info.peak >= 60 && r < 0.4) return { k: 'tv' };
    if (info.seasons >= 3 && r < 0.7) return { k: 'amateur' };
    if (info.seasons >= 3 && r < 0.85) return { k: 'scout' };
    return { k: 'left' };
  };
  proto._retCapture = function () {
    const S = this.S, log = S.retLog = S.retLog || [], have = new Set(log.map(x => x.id)), U = S.userTeam;
    for (const id in S.players) {
      const p = S.players[id]; if (!p || !(p.retired || p.team === 'RET') || have.has(id)) continue;
      const kbo = (p.seasons || []).filter(x => x.t && x.t !== 'MIL' && x.t !== 'ABR' && !x.farmOnly); if (!kbo.length && !p.dh) continue;
      const n = {}; for (const x of kbo) n[x.t] = (n[x.t] || 0) + 1; if (p.dh && p.dh.dt && !n[p.dh.dt]) n[p.dh.dt] = 0.5;
      const alma = Object.keys(n).sort((a, b) => n[b] - n[a])[0] || null, last = kbo.length ? kbo[kbo.length - 1].t : (p.dh && p.dh.dt) || null;
      const seasons = this.kboSeasons ? Math.max(kbo.length, this.kboSeasons(p)) : kbo.length, peak = peakOf(this, p), info = { seasons, peak };
      const path = this._retPath(p, info);
      log.push({ id, y: S.year, name: p.ko, age: p.age, pos: p.type === 'P' ? (p.role === 'SP' ? '선발' : '구원') : p.pos, alma, last, seasons, peak, real: !(this.isVirtual && this.isVirtual(p)), foreign: !!p.foreign,
        cut: !!(p.faInfo && p.faInfo.cut), mine: kbo.some(x => x.t === U) || alma === U, mineT: U, hof: (S.hof || []).some(h => h.id === id), path });
    }
    if (log.length > MAX) log.splice(0, log.length - MAX);
  };
  { const o = proto.startNewSeason; proto.startNewSeason = function () { try { this._retCapture(); } catch (e) { /* 기록 실패는 진행에 영향 없음 */ } return o.apply(this, arguments); }; }
  const PL = { real: '은퇴', leftF: 'KBO를 떠남', tv: '해설위원', amateur: '아마추어 지도자(고교·대학)', scout: '스카우트', left: '야구계를 떠남' };
  /* 지금 근황: 코치 출신은 코치 기록(S.coach)에서 현재 상태를 읽는다 */
  proto.retireeNews = function (mineOnly) {
    const S = this.S, C = S.coach || { list: {}, market: [] }, KO0 = LG.OFFC.KO0 || {};
    return (S.retLog || []).filter(x => !mineOnly || x.mine).slice().reverse().map(x => {
      let now = PL[x.path.k] || '은퇴', kind = x.path.k; if (x.cut && (kind === 'real' || kind === 'leftF')) now = '방출 후 미계약';
      if (x.path.k === 'coach') { const c = C.list[x.path.cid];
        now = !c ? '코치 계약 종료' : c.mgrOf ? `${KO0[c.mgrOf] || c.mgrOf} 감독` : c.team ? `${KO0[c.team] || c.team} ${c.role} 코치` : (C.market || []).includes(c.id) ? `코치 시장(${c.role})` : '코치 계약 종료'; }
      return Object.assign({}, x, { now, kind, note: x.path.k === 'coach' ? '지도자 계보' : ['tv', 'amateur', 'scout', 'left'].includes(x.path.k) ? '게임 설정 근황' : '' });
    });
  };
});
