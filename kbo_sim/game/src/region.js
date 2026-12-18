/* KBO 감독 모드: 지역 스카우팅 + 공개 명단 밖 후보
 *  - 고교 후보를 6개 권역(서울 · 경기·인천·강원 · 충청 · 대구·경북 · 부산·경남·울산 · 호남·제주)으로 나눈다(학교 소재지: data/school_home.csv). 대학 후보는 권역과 별도(전국 스카우트·대학 담당이 본다).
 *  - 학년마다 공개 명단(120명) 밖 고교 후보를 권역당 2명(12명) 더 만든다. 이들은 화면·언론 예상에 나오지 않고, 그 권역을 맡은 내 스카우트가 찾아야(발견) 관심 목록·드래프트 표에 나온다.
 *  - 스카우트는 권역마다 인맥(★1~4, 출신 권역 ★4)이 있다. 권역을 맡기면 그 권역 고교 후보만 관찰한다(해외 관찰은 안 함). 맡은 권역의 후보는 관찰 오차가 인맥·파악도만큼 줄어든다.
 *  - 권역 파악도(0~100%): 맡긴 주마다 쌓이고(인맥이 높을수록 빨리), 해가 바뀌면 절반으로 준다. 내 구단 연고 권역은 +15%.
 *  - 발견 확률(주마다, 후보 1명당): 1 − Π(1 − (0.02 + 0.015 × 인맥 + 0.06 × 파악도)), 내년 후보는 ×0.25. 집중 방문(0.3억, 권역당 주 1회)은 그 주 확률 ×2.5 + 파악도 1주분.
 *  - AI 구단: 명단 밖 후보를 '아는지'를 구단·선수마다 고정 확률(0.25 + 스카우트 수준 + 연고 권역 0.25)로 정하고, 아는 후보만 지명한다.
 * 모든 수치는 ⚠ 게임 설정(ASSUMPTIONS.md). 실제 1차 지명(연고 지명)은 폐지됐고, 연고 권역 가산은 지역 정보망을 흉내 낸 설정이다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'), require('../../web/src/engine.js'));
  else factory(root.KBOLeague, root.KBOEngine);
})(typeof self !== 'undefined' ? self : this, function (LG, Engine) {
  'use strict';
  const { League, rngFor, clamp, KO } = LG;
  const proto = League.prototype;
  const idn = id => parseInt(String(id).replace(/\D/g, '')) || 0;
  const REG = [{ k: 'seoul', n: '서울' }, { k: 'gg', n: '경기·인천·강원' }, { k: 'cc', n: '충청' }, { k: 'dg', n: '대구·경북' }, { k: 'bs', n: '부산·경남·울산' }, { k: 'hn', n: '호남·제주' }];
  const RN = Object.fromEntries(REG.map(r => [r.k, r.n]));
  // 공개 명단 학교(scout.js HS) → 권역. 학교 소재지는 data/school_home.csv(북일=천안, 유신=수원, 세광=청주, 충훈=안양)
  const SCH = { 경남고: 'bs', 광주제일고: 'hn', 대구상원고: 'dg', 부산고: 'bs', 성남고: 'seoul', 북일고: 'cc', 장충고: 'seoul', 덕수고: 'seoul', 휘문고: 'seoul', 유신고: 'gg', 세광고: 'cc', 충암고: 'seoul', 인천고: 'gg', 청주고: 'cc', 마산용마고: 'bs', 전주고: 'hn', 대전고: 'cc', 배재고: 'seoul', 충훈고: 'gg', 경기고: 'seoul' };
  // 명단 밖 후보의 학교(같은 csv의 다른 학교)
  const UNL_SCH = { seoul: ['서울고', '신일고', '배명고', '선린인터넷고', '중앙고', '경동고'], gg: ['강릉고', '야탑고', '부천고', '제물포고', '원주고', '평택라온고'], cc: ['공주고', '대전제일고'], dg: ['경북고', '대구고', '포항제철고', '경주고', '구미도개고'], bs: ['부산공고', '부경고', '마산고', '김해고', '울산공고', '양산물금고'], hn: ['광주동성고', '광주진흥고', '군산상고', '화순고', '제주고', '순천효천고'] };
  const HOME = { Lions: 'dg', Giants: 'bs', Dinos: 'bs', Tigers: 'hn', Eagles: 'cc', Bears: 'seoul', Twins: 'seoul', Heroes: 'seoul', Landers: 'gg', Wiz: 'gg' };
  const UNL_PER = 2, UNL_TILT = -0.3, FAM_WK = 1 / 12, HOME_FAM = 0.15, SWEEP_COST = 0.3, SWEEP_MUL = 2.5;
  const r1 = v => Math.round(v * 10) / 10;

  proto.regions = () => REG.slice();
  proto.regionName = k => RN[k] || (k === 'univ' ? '대학' : k === 'abroad' ? '해외' : '전국');
  proto.teamHomeRegion = t => HOME[t] || null;
  const regionOf = p => { if (!p || !p.pro || p.fpool) return null; if (p.pro.univ) return 'univ'; return p.pro.reg || SCH[p.pro.school] || null; };
  proto.regionOf = function (p) { return regionOf(p); };
  proto.scKnown = function (p) { return !(p && p.pro && p.pro.unl) || !!p.signed || (p.team !== 'DRAFT') || !!(this.S.scFound && this.S.scFound[p.id]); };

  /* ---------------- 명단 밖 후보 생성 ---------------- */
  proto._addUnl = function (c) {
    if (!c || c.unl) return; const S = this.S, r = rngFor(S.seed, c.y, 7500), r3 = rngFor(S.seed, c.y, 7510); c.unl = [];
    REG.forEach((R, ri) => { for (let j = 0; j < UNL_PER; j++) {
      const p = this.makeRookie(r, (ri + j) % 2 === 0 ? 'B' : 'P', undefined, { hidR: r3, tilt: UNL_TILT, age: r.random() < 0.25 ? 19 : 18 }); p.rookie = c.y + 1;
      const L = UNL_SCH[R.k]; p.pro = { school: L[Math.floor(r.random() * L.length)], univ: false, cls: c.y === S.year ? 1 : 2, reg: R.k, unl: true }; c.ids.push(p.id); c.unl.push(p.id);
    } });
  };
  const gen0 = proto._genClass;
  proto._genClass = function (year) { const c = gen0.call(this, year); this._addUnl(c); return c; };
  const ens0 = proto.ensureProspects;
  proto.ensureProspects = function () {
    const S = this.S, carry = S.prospects2 && S.prospects2.y === S.year && (!S.prospects || S.prospects.y !== S.year) ? S.prospects2.unl : null;
    const out = ens0.call(this);
    if (S.prospects && S.prospects.y === S.year && !S.prospects.unl) { if (carry) S.prospects.unl = carry.slice(); else if (!this.dr()) this._addUnl(S.prospects); }   // 내년 후보 → 올해 후보로 넘어갈 때 명단 밖 표시 유지 · 구 저장 파일은 한 번 보충
    if (S.prospects2 && !S.prospects2.unl) this._addUnl(S.prospects2);
    if (S.scFound) for (const id of Object.keys(S.scFound)) { const p = S.players[id]; if (!p || p.team !== 'DRAFT') delete S.scFound[id]; }   // 지명·은퇴로 빠진 후보 정리
    return out;
  };
  const pl0 = proto.prospectList, pl20 = proto.prospectList2;
  proto.prospectList = function () { return pl0.call(this).filter(p => this.scKnown(p)); };   // 화면·언론·자동 관찰용: 아직 못 찾은 명단 밖 후보는 빠진다
  proto.prospectList2 = function () { return pl20.call(this).filter(p => this.scKnown(p)); };
  proto.unlistedAll = function () { const S = this.S, out = []; for (const c of [S.prospects, S.prospects2]) if (c && c.unl) for (const id of c.unl) { const p = S.players[id]; if (p && p.team === 'DRAFT' && !p.signed) out.push(p); } return out; };   // 엔진용(진짜 목록)

  /* ---------------- 스카우트 인맥 · 배정 ---------------- */
  proto.scoutNet = function (s, R) {
    if (!s) return 0; if (!s.net) { const r = rngFor(this.S.seed, idn(s.id) + (String(s.id).length * 1000), 7530), home = REG[Math.floor(r.random() * REG.length)].k; s.home = home; s.net = {}; for (const x of REG) s.net[x.k] = x.k === home ? 4 : 1 + Math.floor(r.random() * 3); }
    return R ? (s.net[R] || 1) : s.net;
  };
  proto.setScoutRegion = function (id, R) {
    const sc = (this.S.scouts || []).find(x => x.id === id); if (!sc) return '스카우트를 찾을 수 없습니다.'; if (R && !RN[R]) return '알 수 없는 권역입니다.';
    if (R) { sc.reg = R; sc.focus = 'auto'; this.scoutNet(sc); } else delete sc.reg; sc.ptr = 0; this.invalidate && this.invalidate(); return null;
  };
  const foc0 = proto.setScoutFocus;
  proto.setScoutFocus = function (id, f) { const e = foc0.call(this, id, f); if (!e && f && f !== 'auto') { const sc = (this.S.scouts || []).find(x => x.id === id); if (sc) delete sc.reg; } return e; };   // 담당(고교·대학·투수 등)을 정하면 권역 배정은 풀린다(둘 중 하나)
  proto._regOk = (sc, p) => { if (!sc.reg) return true; return !!p.pro && !p.pro.univ && regionOf(p) === sc.reg; };   // 권역을 맡은 스카우트는 그 권역 고교 후보만 관찰
  proto._regMul = function (sc, p) { if (!sc.reg || this.regionOf(p) !== sc.reg) return 1; return Math.max(0.7, 1 - 0.04 * this.scoutNet(sc, sc.reg) - 0.12 * this.regionFam(sc.reg)); };
  const fcap0 = proto.scoutFCap;
  proto.scoutFCap = function (s) { return s && s.reg ? 0 : fcap0.call(this, s); };

  /* ---------------- 파악도 · 주간 발견 ---------------- */
  proto._regState = function () {
    const S = this.S; let st = S.scReg; if (!st) st = S.scReg = { y: S.year, f: {}, wk: {}, sw: {} };
    if (st.y !== S.year) { for (const k of Object.keys(st.f)) st.f[k] = r1(st.f[k] * 50) / 100; st.y = S.year; st.wk = {}; st.sw = {}; }   // 해가 바뀌면 파악도 절반
    return st;
  };
  proto.regionFam = function (R) { const st = this._regState(); return clamp((st.f[R] || 0) + (HOME[this.S.userTeam] === R ? HOME_FAM : 0), 0, 1); };
  proto._regOpen = function () { const S = this.S, d = this.dr(); return S.phase === 'regular' && !(d && d.y === S.year); };   // 드래프트 전 정규시즌에만
  proto._regChance = function (sc, R, mul) { return Math.min(0.95, (0.02 + 0.015 * this.scoutNet(sc, R) + 0.06 * this.regionFam(R)) * (mul || 1)); };
  proto._regFind = function (p, sc, how) {
    const S = this.S; S.scFound = S.scFound || {}; if (S.scFound[p.id]) return false; S.scFound[p.id] = { y: S.year, d: S.day, by: sc.id, how };
    const st = S.scStat = S.scStat || { p: 0, f: 0, cost: 0, done: [], found: [] }; (st.unl = st.unl || []).push(p.id);
    if (this.scoutWatchList().length < 24) this.scoutWatch(p.id);
    this._scoutObserve(p.id, sc, 800 + Math.floor(S.day / 7), 0);
    const pos = p.type === 'B' ? (p.pos === 'C' ? '포수' : '야수') : (p.role === 'SP' ? '선발형 투수' : '구원형 투수');
    this._scoutNews(`지역 스카우트 보고(${RN[this.regionOf(p)]}): ${sc.name} 스카우트가 공개 명단에 없는 ${p.pro.school} ${p.ko}(${p.age}세 ${pos}${p.pro.cls === 2 ? ' · 내년 후보' : ''})를 찾았습니다${how === 'sweep' ? ' — 집중 방문' : ''}`);
    return true;
  };
  proto._regRoll = function (R, mul, tag) {
    const S = this.S, scs = (S.scouts || []).filter(s => s.reg === R); if (!scs.length) return 0; const week = Math.floor(S.day / 7); let n = 0;
    for (const p of this.unlistedAll()) {
      if (this.regionOf(p) !== R || (S.scFound && S.scFound[p.id])) continue;
      const cm = p.pro.cls === 2 ? 0.25 : 1, miss = scs.reduce((a, s) => a * (1 - this._regChance(s, R, mul) * cm), 1), rr = rngFor(S.seed, S.year, idn(p.id) * 31 + week, tag);
      if (rr.random() < 1 - miss) { const best = scs.slice().sort((a, b) => this.scoutNet(b, R) - this.scoutNet(a, R))[0]; if (this._regFind(p, best, mul > 1 ? 'sweep' : 'week')) n++; }
    }
    return n;
  };
  proto._regWeek = function () {
    const S = this.S; if (!this._regOpen() || !(S.scouts || []).some(s => s.reg)) return 0; const st = this._regState();
    for (const s of S.scouts) if (s.reg && RN[s.reg]) { st.f[s.reg] = Math.min(1, (st.f[s.reg] || 0) + FAM_WK * (0.6 + 0.1 * this.scoutNet(s, s.reg))); st.wk[s.reg] = (st.wk[s.reg] || 0) + 1; }
    let n = 0; for (const R of REG) n += this._regRoll(R.k, 1, 7520); return n;
  };
  const day0 = proto._scoutDay;
  proto._scoutDay = function () { day0.call(this); const S = this.S; if (S.phase === 'regular' && S.scouts && S.scouts.length && S.day && S.day % 7 === 0) this._regWeek(); };
  proto.regionSweepCost = () => SWEEP_COST;
  proto.regionSweepOk = function (R) {
    const S = this.S; if (!RN[R]) return '알 수 없는 권역입니다.'; if (!this._regOpen()) return '집중 방문은 드래프트 전 정규시즌에만 할 수 있습니다.';
    if (!(S.scouts || []).some(s => s.reg === R)) return '이 권역을 맡은 스카우트가 없습니다.'; const st = this._regState(); if (st.sw[R] === Math.floor(S.day / 7)) return '이번 주에는 이미 집중 방문했습니다.'; return null;
  };
  proto.regionSweep = function (R) {
    const e = this.regionSweepOk(R); if (e) return e; const bad = this._scoutSpend(SWEEP_COST); if (bad) return bad; const S = this.S, st = this._regState(), week = Math.floor(S.day / 7);
    st.sw[R] = week; const best = S.scouts.filter(s => s.reg === R).sort((a, b) => this.scoutNet(b, R) - this.scoutNet(a, R))[0]; st.f[R] = Math.min(1, (st.f[R] || 0) + FAM_WK * (0.6 + 0.1 * this.scoutNet(best, R)));
    const n = this._regRoll(R, SWEEP_MUL, 7525); if (!n) this._scoutNews(`집중 방문(${RN[R]}): 새로 찾은 명단 밖 후보는 없었습니다. 파악도 ${Math.round(this.regionFam(R) * 100)}%`);
    this.invalidate && this.invalidate(); return null;
  };

  /* ---------------- 화면용 요약(진짜 값 없음: 못 찾은 후보는 '수'도 보여주지 않는다) ---------------- */
  proto.regionBoard = function () {
    const S = this.S, scs = S.scouts || [], d = this.dr(), live = d && d.live && !d.done && d.y === S.year, list = live ? d.pool.map(id => S.players[id]).filter(p => p && this.scKnown(p)) : this.prospectList(), list2 = this.prospectList2();   // 드래프트 중에는 올해 후보가 지명 풀에 있다
    const rows = REG.map(R => {
      const pub = list.filter(p => !p.pro.unl && this.regionOf(p) === R.k), mine = list.concat(list2).filter(p => p.pro.unl && this.regionOf(p) === R.k), who = scs.filter(s => s.reg === R.k);
      const st = this._regState();
      return { k: R.k, n: R.n, pub: pub.length, found: mine.length, fam: Math.round(this.regionFam(R.k) * 100), home: HOME[S.userTeam] === R.k, wk: st.wk[R.k] || 0,
        scouts: who.map(s => ({ id: s.id, name: s.name, net: this.scoutNet(s, R.k), home: s.home === R.k })), cands: pub.concat(mine), swept: st.sw[R.k] === Math.floor((S.day || 0) / 7), schools: Array.from(new Set(pub.map(p => p.pro.school))) };
    });
    const univ = list.filter(p => p.pro && p.pro.univ).length, uniScouts = scs.filter(s => !s.reg && (s.focus === 'univ' || !s.focus || s.focus === 'auto')).map(s => s.name);
    const fN = (this.foreignPoolList ? this.foreignPoolList() : []).length, fScouts = scs.filter(s => !s.reg && (s.focus === 'foreign' || !s.focus || s.focus === 'auto')).map(s => s.name);
    return { rows, univ: { n: univ, scouts: uniScouts }, abroad: { n: fN, scouts: fScouts }, open: this._regOpen(), free: scs.filter(s => !s.reg).map(s => s.name) };
  };

  /* ---------------- 드래프트: 아는 후보만 지명 ---------------- */
  proto._aiKnows = function (t, p) {
    if (!p || !p.pro || !p.pro.unl) return true; const S = this.S, R = this.regionOf(p), r = rngFor(S.seed, idn(p.id), Engine.TEAMS.indexOf(t) + 1, 7540);
    return r.random() < 0.25 + (this.aiScoutQ ? this.aiScoutQ(t) : 0.2) + (HOME[t] === R ? 0.25 : 0);
  };
  const bd0 = proto.buildDraft;
  proto.buildDraft = function () { const out = bd0.apply(this, arguments), d = this.dr(); if (d && d.board && !d.joined) d.board = d.board.filter(id => this.scKnown(this.S.players[id])); return out; };
  const fin0 = proto.finishSeasonDraft;
  if (fin0) proto.finishSeasonDraft = function () {
    const S = this.S, d = this.dr(), was = d && !d.done; const out = fin0.apply(this, arguments);
    if (was && d && d.done) { const un = d.picks.filter(x => { const p = S.players[x.id]; return p && p.pro && p.pro.unl; }); if (un.length) { const mine = un.filter(x => x.team === S.userTeam).length, known = un.filter(x => S.scFound && S.scFound[x.id] || x.team === S.userTeam).length;
      this._scoutNews(`드래프트 결산: 공개 명단 밖 고교 후보 ${un.length}명이 지명됐습니다(우리 지명 ${mine}명 · 우리 스카우트가 미리 찾은 후보 ${known}명). ${un.filter(x => x.team !== S.userTeam).slice(0, 3).map(x => `${KO[x.team] || x.team} ${S.players[x.id].ko}`).join(', ')}`); } }
    return out;
  };
});
