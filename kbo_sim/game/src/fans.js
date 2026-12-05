/* 팬층 성장(장기 L2): 관중 수와 별개로 구단마다 '골수 팬·일반 팬·신규 팬' 규모가 해마다 쌓이고 빠진다. 2026년 = 100(지수).
 *  실제 팬 수 자료는 없으므로 인원(명)은 만들지 않고 지수만 쓴다. 시작 구성 35/50/15는 모든 구단 같음(⚠ 게임 설정, 구단별 근거 없음).
 *  해마다(시즌 결산 때) — 모든 수치 ⚠ 게임 설정:
 *   신규 유입 = 7 + 가을야구 5 + 우승 5 + 우리 출신 스타(시즌 WAR 3+, 최대 3명) 1.5씩
 *   신규 → 일반 30%(가을야구면 40%), 일반 → 골수 3%(+2년 연속 가을야구 3%, +프랜차이즈 스타 1명당 1.5%, 최대 3명)
 *   이탈: 신규 25%(+승률 .450 미만 15%), 일반 5%(+암흑기 2년째부터 4%, 입장권 가격 120% 이상 3%), 골수 6%(+암흑기 4년째부터 2%, 프랜차이즈 스타 이적 1명당 3%)
 *   암흑기 = 8위 이하 연속 시즌 수. 프랜차이즈 스타 = 그 구단 5시즌 이상 · 구단 WAR 대용 8 이상이거나 시즌 WAR 3 이상(외국인 제외).
 *  효과(시작 구성에서 0이 되도록):
 *   ① 잠재 관중 수요의 해마다 변화: 줄어들 때 골수 팬이 많으면 덜 줄고(감소폭 × (1 + 0.6 × (1 − 골수/35)), 0.6~1.4배), 늘어날 때 신규 팬이 많으면 더 는다(증가폭 × (1 + 0.8 × (신규/15 − 1)), 0.7~1.5배)
 *   ② 기타(MD 등) 수입 × (1 + 0.15 × (골수/35 − 1)), 0.9~1.15배 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, clamp, news, KO0 } = LG.OFFC;
  const r1 = x => Math.round(x * 10) / 10;
  const K = { c0: 35, g0: 50, n0: 15, nin: 7, ninPS: 5, ninCh: 5, ninStar: 1.5, n2g: 0.30, n2gPS: 0.10, g2c: 0.03, g2cPS2: 0.03, g2cFr: 0.015, nOut: 0.25, nOutLow: 0.15, gOut: 0.05, gOutDark: 0.04, gOutPrice: 0.03, cOut: 0.06, cOutDark: 0.02, cOutExit: 0.03, protK: 0.6, ampK: 0.8, mdK: 0.15 };
  proto.fanTerms = function () { return Object.assign({}, K); };
  const blank = () => ({ c: K.c0, g: K.g0, n: K.n0, dark: 0, ps: 0, fr: [], hist: [], why: [] });
  proto.fanBase = function (t) { const S = this.S; t = t || S.userTeam; const F = S.fans = S.fans || {}; if (!F[t]) F[t] = blank(); return F[t]; };
  proto.fanSize = function (t) { const b = this.fanBase(t); return r1(b.c + b.g + b.n); };
  proto._clubYears = function (p, t) { const n = (p.seasons || []).filter(x => x.t === t).length, dh = p.dh || {}, d = dh.dt === t && dh.one !== false && this._legendYears ? this._legendYears(p) : 0; return Math.max(n, d); };
  proto._fanFranchise = function (t) { return this.players(t).filter(p => !p.foreign && this._clubYears(p, t) >= 5 && ((this.legendWar ? this.legendWar(p, t) : 0) >= 8 || this.war(p) >= 3)).map(p => p.id); };
  proto._fanStars = function (t) { return this.players(t).filter(p => !p.foreign && this.war(p) >= 3 && (((p.dh || {}).dt === t) || (p.myFrom && /^드래프트|육성/.test(p.myFrom.how || '')) || ((p.seasons || []).length && (p.seasons || []).every(x => x.t === t || x.t === 'MIL')))).length; };
  /* 한 시즌 갱신(결산 때). 반환: 이유 목록 */
  proto._fanStep = function (t, o) {
    const b = this.fanBase(t), why = []; let { c, g, n } = b;
    const st = Math.min(3, o.stars), fr = Math.min(3, o.fr);
    const nin = K.nin + (o.ps ? K.ninPS : 0) + (o.ch ? K.ninCh : 0) + K.ninStar * st;
    const n2g = n * (K.n2g + (o.ps ? K.n2gPS : 0)), g2c = g * (K.g2c + (b.ps >= 2 ? K.g2cPS2 : 0) + K.g2cFr * fr);
    const nOut = n * (K.nOut + (o.wp < 0.45 ? K.nOutLow : 0)), gOut = g * (K.gOut + (b.dark >= 2 ? K.gOutDark : 0) + (o.pm >= 1.2 ? K.gOutPrice : 0)), cOut = c * (K.cOut + (b.dark >= 4 ? K.cOutDark : 0) + K.cOutExit * o.exits.length);
    if (o.ch) why.push('우승으로 새 팬 대거 유입'); else if (o.ps) why.push('가을야구로 새 팬 유입'); if (st) why.push(`우리 출신 스타 ${st}명이 팬을 모음`); if (b.ps >= 2) why.push(`${b.ps}년 연속 가을야구 — 일반 팬이 골수 팬으로`);
    if (fr) why.push(`프랜차이즈 스타 ${fr}명`); if (o.wp < 0.45) why.push('저조한 승률에 신규 팬 이탈'); if (b.dark >= 2) why.push(`암흑기 ${b.dark}년째 — 일반 팬 이탈`); if (b.dark >= 4) why.push('긴 암흑기에 골수 팬도 지침'); if (o.pm >= 1.2) why.push('입장권 가격 부담');
    for (const x of o.exits) why.push(`프랜차이즈 스타 ${x} 이탈`);
    b.n = r1(n + nin - n2g - nOut); b.g = r1(g + n2g - g2c - gOut); b.c = r1(c + g2c - cOut); b.why = why; return b;
  };
  proto.fanProt = function (t) { const b = this.fanBase(t); return clamp(1 + K.protK * (1 - b.c / K.c0), 0.6, 1.4); };
  proto.fanAmp = function (t) { const b = this.fanBase(t); return clamp(1 + K.ampK * (b.n / K.n0 - 1), 0.7, 1.5); };
  proto.fanMDMult = function (t) { const b = this.fanBase(t); return clamp(1 + K.mdK * (b.c / K.c0 - 1), 0.9, 1.15); };
  { const o = proto.fanMD; if (o) proto.fanMD = function (t) { const v = o.apply(this, arguments); try { if (this.S.fans && this.S.fans[t]) return v * this.fanMDMult(t); } catch (e) { /* 진행 우선 */ } return v; }; }
  /* 결산: 원래 결산의 수요 변화를 팬 구성으로 조절한 뒤 팬층 갱신 */
  { const o = proto.settleFinance; proto.settleFinance = function () {
    const S = this.S; if (!this.finReady || !this.finReady() || S.fansOff) return o.apply(this, arguments);
    const T = Object.keys(S.teams), pre = {}; for (const t of T) { const f = S.fin.teams[t]; if (f) pre[t] = { dem: this._dem(f), att0: f.att0, pm: f.pm || 1, prot: this.fanProt(t), amp: this.fanAmp(t) }; }
    const st = this.standings(), wpOf = t => { const r = S.rec[t]; return r[0] / Math.max(1, r[0] + r[1]); }, ps = S.post || null;
    const r = o.apply(this, arguments);
    try {
      for (const t of T) { const f = S.fin.teams[t], p0 = pre[t]; if (!f || !p0) continue;
        const adj = (x0, x1) => { const d = x1 - x0; return d < 0 ? x0 + d * p0.prot : x0 + d * p0.amp; };
        const cap = 2.2 * Math.max(f.cap, this.finCap(t, S.year + 1)); f.dem = Math.min(adj(p0.dem, f.dem), cap);
        f.att0 = Math.round(Math.min(Math.max(this.finCap(t, S.year + 1), f.cap), adj(p0.att0, f.att0)));
        const b = this.fanBase(t), rank = (st.find(x => x.team === t) || {}).rank || 5, inPS = !!(ps && ps.seeds && ps.seeds.includes(t)), ch = !!(ps && ps.champion === t);
        b.dark = rank >= 8 ? b.dark + 1 : 0; b.ps = inPS ? b.ps + 1 : 0;
        const exits = (b.fr || []).map(id => S.players[id]).filter(p => p && !p.retired && p.team !== t && p.team !== 'MIL').map(p => p.ko);
        const s0 = this.fanSize(t); this._fanStep(t, { ps: inPS, ch, wp: wpOf(t), pm: p0.pm, stars: this._fanStars(t), fr: this._fanFranchise(t).length, exits });
        b.fr = this._fanFranchise(t); b.hist.push({ y: S.year, c: b.c, g: b.g, n: b.n, size: this.fanSize(t), rank }); if (b.hist.length > 25) b.hist.shift();
        if (t === S.userTeam) { const s1 = this.fanSize(t), d = r1(s1 - s0); news(this, `팬층 결산 ${S.year}: 팬층 지수 ${s1}(${d >= 0 ? '+' : ''}${d}) · 골수 ${b.c} · 일반 ${b.g} · 신규 ${b.n}${b.why.length ? ` — ${b.why.slice(0, 3).join(', ')}` : ''}`); }
      }
    } catch (e) { /* 진행 우선 */ }
    return r;
  }; }
  /* 팬 여론: 사실(성적·암흑기·스타 이탈·가격·연속 가을야구)에서 바람을 고른다 */
  proto.fanVoice = function (t) {
    const S = this.S; t = t || S.userTeam; const b = this.fanBase(t), f = S.fin && S.fin.teams[t], out = [], h = b.hist[b.hist.length - 1];
    if (b.dark >= 3) out.push({ k: 'win', txt: `암흑기 ${b.dark}년 — "이제는 성적으로 보여 달라"` });
    if (b.why.some(x => /이탈$/.test(x) && /프랜차이즈/.test(x))) out.push({ k: 'keep', txt: '"우리 스타를 지켜라" — 프랜차이즈 스타 이탈에 대한 반발' });
    if (f && (f.pm || 1) >= 1.2) out.push({ k: 'price', txt: `입장권 가격(기준의 ${Math.round((f.pm || 1) * 100)}%)이 부담스럽다는 목소리` });
    if (b.ps >= 3) out.push({ k: 'title', txt: `${b.ps}년 연속 가을야구 — "가을야구는 기본, 이제는 우승"` });
    else if (h && h.rank <= 2 && b.ps) out.push({ k: 'more', txt: '상위권 성적에 기대감 상승' });
    if (this.teamColor) { const c = this.teamColor(t); if (c && c.main) out.push({ k: 'color', txt: `"${c.main.label}" 색깔을 지켜 달라` }); }
    if (!out.length) out.push({ k: 'calm', txt: '큰 불만 없이 지켜보는 분위기' });
    return out;
  };
  proto.fanInfo = function (t) { const S = this.S; t = t || S.userTeam; const b = this.fanBase(t); return { c: b.c, g: b.g, n: b.n, size: this.fanSize(t), dark: b.dark, ps: b.ps, why: b.why.slice(), hist: b.hist.slice(), prot: r1(this.fanProt(t) * 100) / 100, amp: r1(this.fanAmp(t) * 100) / 100, md: Math.round(this.fanMDMult(t) * 1000) / 1000, voice: this.fanVoice(t), fr: (b.fr || []).map(id => S.players[id]).filter(Boolean).map(p => p.ko) }; };
  proto.fanRanking = function () { return Object.keys(this.S.teams).map(t => ({ t, size: this.fanSize(t), c: this.fanBase(t).c, me: t === this.S.userTeam })).sort((a, b) => b.size - a.size); };
});
