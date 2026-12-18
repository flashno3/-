/* 외국인 입찰(V327, ⚠ 수치는 모두 게임 설정): 신규 외국인은 대부분 상한(일반 100만 달러 = 14억)을 요구해 금액 경쟁이 성립하지 않는다.
 *  그래서 FA 시장이 열려 있는 동안 외국인 계약은 즉시 확정이 아니라 '제시'다. 첫 제시 뒤 5일째에 선수가 받은 제시 중 하나 또는 해외 리그를 고른다.
 *  선수 점수 = 제시 총액(상한 이하) × 보장 비중 계수(0.85 + 0.3 × 보장/총액) × 역할(빈 자리) × 구단 매력(직전 순위·시장 규모) × 스카우트 관계 × 원소속.
 *  해외 리그 점수 = 요구액 × (0.95 + 0.006 × (OVR − 60) + 0.004 × 시장 경과일), 0.85~1.15.
 *  선택 확률 = 점수^10 / 합. 옵션은 결산 때 성적(WAR 3 이상 전액, 0이면 0)에 따라 지급되고, 못 받은 옵션은 보수에서 빠진다.
 *  AI 구단도 같은 규칙으로 빈자리마다 한 명에게 제시한다(V326 기준선·추정치 그대로). 시장 마감 때 남은 제시는 바로 결정하고, 그래도 빈 AI 자리는 예전처럼 채운다.
 *  S.fbOff = true 이면 예전(즉시 계약) 방식. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, TEAMS, clamp, rngFor, KO0, news, ROSTER_MAX, ACTIVE_MAX } = LG.OFFC;
  const FB = { wait: 5, K: 10, g0: 0.85, g1: 0.3, sp: [1.06, 0.94], rp: [1.04, 0.97], bat: [1.06, 0.94], rank: 0.06, mkt: 0.03, relObs: 0.015, relMax: 0.06, relAI: 0.03, own: 1.03, ovs0: 0.95, ovsO: 0.006, ovsD: 0.004, ovsLo: 0.85, ovsHi: 1.15, optWar: 3, gAI: [0.7, 0.2], gUser: 0.8 };
  const idn = id => parseInt(String(id).replace(/\D/g, '')) || 0, r1 = x => Math.round(x * 10) / 10;
  proto.fbTerms = function () { return Object.assign({}, FB); };
  proto.fbOn = function () { const S = this.S, m = S.faMkt; return !S.fbOff && !!m && !m.closed; };
  const fo = m => m.fo || (m.fo = {});
  proto.fbOffers = function (id) { const m = this.S.faMkt; return (m && m.fo && m.fo[id]) || null; };
  proto.fbMine = function (id) { const e = this.fbOffers(id); return e ? e.offers.find(o => o.t === this.S.userTeam) || null : null; };
  proto.fbPend = function (t, aq) { const m = this.S.faMkt; if (!m || !m.fo) return 0; let n = 0; for (const id in m.fo) { const p = this.S.players[id]; if (p && !!p.aq === !!aq && m.fo[id].offers.some(o => o.t === t)) n++; } return n; };
  /* 선수 입장의 구성 요소 */
  proto._fbRole = function (t, p) {
    const o = this.ovr(p), mine = this.players(t).filter(q => q.id !== p.id);
    if (p.type === 'P') { const sp = p.role === 'SP', better = mine.filter(q => q.type === 'P' && (q.role === 'SP') === sp && this.ovr(q) > o).length; return sp ? (better < 4 ? FB.sp[0] : FB.sp[1]) : (better < 3 ? FB.rp[0] : FB.rp[1]); }
    return mine.some(q => q.type === 'B' && q.pos === p.pos && this.ovr(q) >= o) ? FB.bat[1] : FB.bat[0];
  };
  proto._fbAppeal = function (t) {
    const S = this.S, done = S.results && S.results.length && S.phase === 'offseason', st = done ? this.standings() : null, rk = st ? (st.find(x => x.team === t) || { rank: 5.5 }).rank : 5.5;
    const F = S.fin && S.fin.teams, avg = F ? TEAMS.reduce((a, x) => a + ((F[x] && F[x].rev0) || 0), 0) / TEAMS.length : 0, rv = F && F[t] && avg > 0 ? F[t].rev0 / avg : 1;
    return 1 + FB.rank * (5.5 - rk) / 4.5 + FB.mkt * clamp((rv - 1) / 0.3, -1, 1);
  };
  proto._fbRel = function (t, p) {
    if (!(this.hiddenForeign && this.hiddenForeign(p))) return 1;
    if (t !== this.S.userTeam) return 1 + FB.relAI;
    const by = (p.fsc && p.fsc.by) || {}, n = Object.values(by).reduce((a, b) => a + (b.n || 0), 0); return 1 + Math.min(FB.relMax, FB.relObs * n);
  };
  proto.fbParts = function (p, t, sal, opt) {
    const tot = sal + opt, g = FB.g0 + FB.g1 * (tot > 0 ? sal / tot : 0), role = this._fbRole(t, p), app = this._fbAppeal(t), rel = this._fbRel(t, p), own = p.faInfo && p.faInfo.from === t ? FB.own : 1;
    return { tot, g, role, app, rel, own, score: tot * g * role * app * rel * own };
  };
  proto._fbOvs = function (p) { const m = this.S.faMkt, d = m ? m.day : 0; return this.askSalary(p) * clamp(FB.ovs0 + FB.ovsO * (this.ovr(p) - 60) + FB.ovsD * d, FB.ovsLo, FB.ovsHi); };
  /* 제시 유효성: 보유 자리·상한·로스터·보류권 */
  proto._fbValid = function (p, t, tot) { return !!this.S.teams[t] && this.S.teams[t].ids.length < ROSTER_MAX && this.foreignOK(t, p) && tot <= this.foreignCap(p, t) + 1e-9 && !this._noReturn(p, t) && !this._rsvBlock(p, t); };
  proto.fbMin = function (p, t) { return r1(Math.min(this.askSalary(p), this.foreignCap(p, t))); };
  /* 선택 확률: hypo = { t, sal, opt } 이면 그 구단의 제시를 바꿔 넣고 계산 */
  proto.fbOdds = function (p, hypo) {
    const e = this.fbOffers(p.id), offers = (e ? e.offers.slice() : []).filter(o => !hypo || o.t !== hypo.t); if (hypo) offers.push(hypo);
    const list = offers.filter(o => this._fbValid(p, o.t, o.sal + o.opt)).map(o => ({ t: o.t, s: this.fbParts(p, o.t, o.sal, o.opt).score })), ovs = this._fbOvs(p);
    if (!list.length) return [];
    const mx = Math.max(ovs, ...list.map(x => x.s)), w = x => Math.pow(x / mx, FB.K), tot = list.reduce((a, x) => a + w(x.s), 0) + w(ovs);
    return list.map(x => ({ t: x.t, pct: w(x.s) / tot * 100 })).concat([{ t: 'OVS', pct: w(ovs) / tot * 100 }]).sort((a, b) => b.pct - a.pct);
  };
  proto._fbPut = function (t, p, sal, opt) {
    const m = this.S.faMkt, F = fo(m), e = F[p.id] || (F[p.id] = { dl: m.day + FB.wait, offers: [] });
    e.offers = e.offers.filter(o => o.t !== t); e.offers.push({ t, sal: r1(sal), opt: r1(opt), d: m.day }); return e;
  };
  /* 감독 제시: offer = { sal, opt } 또는 { salary } 또는 없음(요구액·보장 80%) */
  proto.fbUserOffer = function (p, offer) {
    const S = this.S, t = S.userTeam, cap = this.foreignCap(p, t), min = this.fbMin(p, t), cur = this.fbMine(p.id);
    let sal, opt; if (offer && typeof offer === 'object' && offer.opt !== undefined) { sal = +offer.sal; opt = +offer.opt; } else { const tot = offer && typeof offer === 'object' && offer.salary ? +offer.salary : min; sal = r1(tot * FB.gUser); opt = r1(tot - sal); }
    if (!(sal >= 0 && opt >= 0)) return '제시 금액을 확인하세요.'; const tot = r1(sal + opt);
    if (tot > cap + 1e-9) return `총액(보장+옵션) ${tot.toFixed(1)}억이 상한 ${cap.toFixed(1)}억을 넘습니다.`;
    if (tot + 1e-9 < min) return `${p.ko}의 요구액은 ${min.toFixed(1)}억입니다.`;
    if (!cur && this.foreignOf(t).filter(x => !!x.aq === !!p.aq).length + this.fbPend(t, p.aq) >= (p.aq ? 1 : 3)) return p.aq ? '아시아쿼터 자리(1명)에 이미 계약했거나 제시 중인 선수가 있습니다.' : '일반 외국인 3자리가 계약·제시 중인 선수로 모두 찼습니다. 제시를 철회하거나 교체 계약을 이용하세요.';
    const e = this._fbPut(t, p, sal, opt); news(this, `${p.aq ? '아시아쿼터' : '외국인'} ${p.ko}에게 제시 — 총 ${tot.toFixed(1)}억(보장 ${sal.toFixed(1)} + 옵션 ${opt.toFixed(1)}), ${Math.max(0, e.dl - S.faMkt.day)}일 뒤 결정`); return null;
  };
  proto.fbWithdraw = function (id) { const m = this.S.faMkt, e = m && m.fo && m.fo[id]; if (!e) return false; const n = e.offers.length; e.offers = e.offers.filter(o => o.t !== this.S.userTeam); if (!e.offers.length) delete m.fo[id]; return e.offers.length !== n || !m.fo[id]; };
  /* 결정 */
  proto._fbSign = function (t, p, o) {
    const S = this.S, tot = r1(o.sal + o.opt), user = t === S.userTeam; this._doSign(t, p, 1, tot); p.contract.opt = o.opt; p.contract.gsal = o.sal; p.contract.optY = S.year + (S.phase === 'offseason' ? 1 : 0);
    if (user) { this._foreignJoin(p); if (this._foreignIn) this._foreignIn(p); news(this, `${p.aq ? '아시아쿼터' : '외국인'} ${p.ko} 계약 — 우리 제시를 택했습니다(총 ${tot.toFixed(1)}억 = 보장 ${o.sal.toFixed(1)} + 옵션 ${o.opt.toFixed(1)}, 1년)`); }
    else {
      if (S.phase !== 'offseason') { p.reg1 = true; const rp = this.startPool(t); this.autoActive(t, rp.length >= ACTIVE_MAX ? rp : null); this.assignUsage(t); if (S.year === 2027) p.assumed = true; }
      const tx = `${p.aq ? '아시아쿼터' : '외국인'} ${p.ko} → ${KO0[t] || t} (총 ${tot.toFixed(1)}억, 1년)`; if (this._faFeedAdd) this._faFeedAdd('sign', tx, p.id); news(this, tx);
    }
  };
  proto._fbDecide = function (id) {
    const S = this.S, m = S.faMkt, e = m.fo[id], p = S.players[id]; if (!p || p.team !== 'FA' || !e) { delete m.fo[id]; return null; }
    const odds = this.fbOdds(p); delete m.fo[id]; const mineHad = e.offers.some(o => o.t === S.userTeam); if (!odds.length) { if (mineHad) news(this, `${p.ko}에 대한 제시는 조건이 맞지 않아 무효가 됐습니다(보유 자리·상한 확인).`); return null; }
    const r = rngFor(S.seed, S.year, idn(p.id), 7560 + m.day).random() * 100; let acc = 0, pick = odds[odds.length - 1]; for (const x of odds) { acc += x.pct; if (r < acc) { pick = x; break; } }
    const out = { id, to: pick.t, n: e.offers.length, odds };
    if (pick.t === 'OVS') { S.fa = (S.fa || []).filter(x => x !== id); p.ovs = { y: S.year, d: m.day }; const tx = `${p.aq ? '아시아쿼터' : '외국인'} ${p.ko}이(가) 해외 리그 구단과 계약했습니다(KBO ${e.offers.length}개 구단 제시)`; if (this._faFeedAdd) this._faFeedAdd('sign', tx, p.id); news(this, tx); }
    else this._fbSign(pick.t, p, e.offers.find(o => o.t === pick.t));
    if (mineHad && pick.t !== S.userTeam) news(this, `${p.ko}은(는) ${pick.t === 'OVS' ? '해외 리그' : KO0[pick.t] || pick.t}을(를) 택했습니다 — 우리 제시는 밀렸습니다.`);
    /* 결정 기록(입찰 결과 화면): 시장 구분(mk: 개막 전 pre · 오프시즌 off), 제시 목록(총액·보장 비율), 고른 쪽 확률, 우리 제시 */
    { const my = e.offers.find(o => o.t === S.userTeam), pm = x => { const r = odds.find(y => y.t === x); return r ? Math.round(r.pct * 10) / 10 : 0; };
      (S.fbLog = S.fbLog || []).unshift({ y: S.year, mk: S.phase === 'offseason' ? 'off' : 'pre', d: m.day, id, ko: p.ko, aq: !!p.aq, to: pick.t, n: e.offers.length, mine: mineHad, pct: pm(pick.t), offers: e.offers.map(o => ({ t: o.t, tot: r1(o.sal + o.opt), g: o.sal + o.opt > 0 ? Math.round(o.sal / (o.sal + o.opt) * 100) : 100 })), my: my ? { tot: r1(my.sal + my.opt), g: my.sal + my.opt > 0 ? Math.round(my.sal / (my.sal + my.opt) * 100) : 100, pct: pm(S.userTeam) } : null });
      if (S.fbLog.length > 120) S.fbLog.length = 120; }
    return out;
  };
  /* AI 제시: 빈자리마다 한 명(V326 후보 순서) */
  proto._fbAI = function (d) {
    const S = this.S, m = S.faMkt, r = rngFor(S.seed, S.year, 7550 + d), F = fo(m);
    for (const t of TEAMS.filter(x => x !== S.userTeam).sort(() => r.random() - 0.5)) for (const aq of [false, true]) {
      let vac = (aq ? 1 : 3) - this.foreignOf(t).filter(x => !!x.aq === aq).length - this.fbPend(t, aq);
      for (let k = 0; vac > 0 && k < 4; k++) {
        const bar = this.aiForeignBar(t, aq), own = x => !!(x.faInfo && x.faInfo.from === t), sc = x => { const e = this.aiFEst(x, t); return e + (own(x) && e >= bar ? 1000 : 0); };
        const c = this.faList().filter(x => x.foreign && !x.deep && !!x.aq === aq && !(F[x.id] && F[x.id].offers.some(o => o.t === t)) && !this._noReturn(x, t) && this.foreignOK(t, x) && this.foreignSignable(x, t) && !this._rsvBlock(x, t)).sort((a, b) => sc(b) - sc(a))[0];
        if (!c || this.foreignCap(c, t) < (aq ? 1 : 2)) break;
        const tot = Math.min(this.foreignCap(c, t), Math.max(this.askSalary(c), aq ? 2 : 6)), gs = FB.gAI[0] + FB.gAI[1] * r.random(), sal = r1(tot * gs);
        this._fbPut(t, c, sal, r1(tot - sal)); vac--;
      }
    }
  };
  proto._fbDay = function (d) {
    if (!this.fbOn()) return; const m = this.S.faMkt; this._fbAI(d);
    let lost = false; for (const id of Object.keys(m.fo || {})) if (m.fo[id] && m.fo[id].dl <= d) { const o = this._fbDecide(id); if (o && o.odds.some(x => x.t === this.S.userTeam) && o.to !== this.S.userTeam) lost = true; }
    if (lost && this.gmOn && this.gmOn('foreign') && this._gmForeignFill) try { this._gmForeignFill(); } catch (e) { /* 진행 우선 */ }   /* 위임 단장은 제시가 밀리면 바로 다음 후보에게 제시 */
  };
  proto._fbResolveAll = function () { const S = this.S, m = S.faMkt; if (!m || !m.fo || S.fbOff) return; for (const id of Object.keys(m.fo)) this._fbDecide(id); };
  /* 옵션 지급: 결산 시점(정규시즌 이후)은 그 시즌 실제 기록 WAR, 그 전 손익 예상은 절반 지급으로 본다 */
  /* 구단의 외국인 옵션 현황: 선수별 옵션·지금 WAR·지급 비율(확정 여부). fOptUnpaid 와 같은 식 */
  /* 옵션 기준 WAR = 그 시즌 정규시즌 실제 기록 WAR(saber.js, FanGraphs 방식). war(p)는 능력치로 환산한 가치라 성적 옵션 기준으로 쓰지 않는다(V327 배포본의 오류 수정) */
  proto.fSeasonWar = function (p) { const x = p.type === 'B' ? (this.saberB && this.saberB(p)) : (this.saberP && this.saberP(p)); return x && isFinite(x.WAR) ? x.WAR : 0; };
  proto.fOptInfo = function (t) {
    const S = this.S, rows = []; let max = 0, unpaid = 0;
    for (const p of this.foreignOf(t)) { const c = p.contract, o = c && c.opt; if (!(o > 0)) continue; const fin = c.optY === S.year && S.phase !== 'regular' && S.phase !== 'preseason', w = c.optY === S.year ? this.fSeasonWar(p) : 0, f = fin ? clamp(w / FB.optWar, 0, 1) : 0.5;
      max += o; unpaid += o * (1 - f); rows.push({ id: p.id, ko: p.ko, aq: !!p.aq, gsal: c.gsal !== undefined ? c.gsal : r1(c.salary - o), opt: o, war: Math.round(w * 100) / 100, prog: clamp(w / FB.optWar, 0, 1), paid: r1(o * f), fin }); }
    return { max: r1(max), unpaid: Math.round(unpaid * 10) / 10, paid: r1(max - Math.round(unpaid * 10) / 10), rows, war: FB.optWar };
  };
  proto.fOptUnpaid = function (t) { return this.fOptInfo(t).unpaid; };
  /* 결산 기록: 결산 직전(실제 WAR 기준) 옵션 지급 내역을 남기고, 재정 기록 행에도 미지급액을 적는다 */
  { const o = proto.settleFinance; if (o) proto.settleFinance = function () {
    const S = this.S, snap = {}; try { for (const t of TEAMS) { const i = this.fOptInfo(t); if (i.max > 0) snap[t] = i; } } catch (e) { /* 진행 우선 */ }
    const r = o.apply(this, arguments);
    try { if (Object.keys(snap).length) { const h = S.fin && S.fin.hist && S.fin.hist[S.fin.hist.length - 1]; if (h && h.year === S.year) for (const t in snap) if (h.teams[t]) h.teams[t].optUnpaid = snap[t].unpaid;
      const mine = snap[S.userTeam]; (S.optLog = S.optLog || []).unshift({ y: S.year, lg: Object.fromEntries(Object.entries(snap).map(([t, i]) => [t, { max: i.max, paid: i.paid }])), mine: mine ? { max: mine.max, paid: mine.paid, rows: mine.rows.map(x => ({ ko: x.ko, opt: x.opt, war: x.war, paid: x.paid })) } : null }); if (S.optLog.length > 5) S.optLog.length = 5; } } catch (e) { /* 진행 우선 */ }
    return r; }; }
  /* 재정 예상 손익: 연봉(contract.salary)은 보장+옵션 총액이므로 못 받을 옵션만큼 보수에서 뺀다 */
  { const o = proto.finPreview; if (o) proto.finPreview = function (t) { const v = o.apply(this, arguments); const u = this.fOptUnpaid ? this.fOptUnpaid(t) : 0; if (u > 0) { v.pay -= u; v.op += u; v.optRef = u; } return v; }; }
});
