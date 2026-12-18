/* KBO 감독 모드: 구단 투자 센터 (장기 시설 투자)
 *
 * 원칙: 투자하지 않으면(기본) 모든 규칙과 결과가 이전과 똑같다. 투자 효과는 기존 장치의 '곱셈 보정'으로만 들어가며 아래 수치는 모두 ⚠ 가정값이다
 * (실제 구단 투자 규모·효과 근거 데이터가 없으므로 게임 균형용 가정).
 *
 *  프로젝트 5개 × 5단계(투자 심화 세분화, 2026-12-03). 한 번에 한 단계씩 착공, 분할 착공(⌈비용÷12억⌉ 시즌) → 마지막 분할금 다음 개막 때 완공. 아래 3단계 설명은 이전 체계(참고).
 *   훈련 시설      훈련으로 얻는 성장 보정(_trainEff) ×1.05 / ×1.10 / ×1.15
 *   의무·재활 센터  내 선수 부상 복귀 기간 ×0.95 / ×0.90 / ×0.85(모든 부상 경로), 시즌 중 무작위 부상·재부상 확률 ×0.96 / ×0.92 / ×0.88
 *   스카우팅·데이터  스카우트 고용 한도 +1 / +2 / +2(그리고 3단계는 스카우트 주간 관찰 +1건)
 *   육성 시설      내 선수 성장 계산의 '출전 비중'에 +0.04 / +0.08 / +0.12 (경기에 못 나온 젊은 선수의 성장 둔화를 완화), 완공 후 1·2년차 0%, 3년차 40%, 4년차 70%, 5년차부터 100%(시차 T+3 이후 점진 발현)
 *   팬 경험(구장·마케팅) 시즌 기본 관중 +0.7% / +1.4% / +2.2% (구장 수용 한계까지만 반영)
 *  비용(억): 훈련·의무·스카우팅·육성 8/16/28, 팬 경험 10/20/34 — 착공 시 한 번에 올해 행사 비용(evCost)으로 계상 → 구단 손익(목표·이사회 평가)에 반영.
 *  연 유지비: 완공된 단계에 낸 누적 투자액의 5%를 매 시즌 개막 때 행사 비용으로 계상.
 *  투자 예산: 한 재정 연도에 쓸 수 있는 착공 비용은 '손실 허용 한도(이사회 승인 가능한 적자)'의 80%까지.
 * 선수 연봉·경쟁균형세·FA 여유자금(선수단 예산)은 직접 바꾸지 않는다(투자 비용은 손익에만 들어감).
 *  수익형 투자 분리(로드맵 B, 2026-12-03): 팬 경험·마케팅(관중) / 좌석·프리미엄석(객단가) / MD·식음(1인당 사업 수입). 구장이 찬 구단은 좌석·MD, 빈 구단은 마케팅이 빨리 회수된다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { League, clamp } = LG;
  const proto = League.prototype;
  const r1 = v => Math.round(v * 10) / 10;
  const MAXLV = 5, UPKEEP = 0.05, BUDGET_K = 0.8, INST = 12;   /* 5단계(체감) · 분할 착공: 공사 기간 = ⌈단계 비용 ÷ 12억⌉ 시즌(연 분할금 ≤ 12억) — 투자 심화 1단계 세분화 */
  const PROJ = {
    train: { n: '훈련 시설', icon: '🏋️', cost: [6, 10, 16, 24, 34], desc: '훈련 센터의 효과를 키웁니다. 훈련으로 얻는 연말 성장 보정이 커집니다. ⚠ 훈련 센터에서 집중 분야를 정해야 효과가 있습니다(기본 훈련만 하면 0).', eff: null },
    med: { n: '의무·재활 센터', icon: '🩺', cost: [6, 10, 16, 24, 34], desc: '전용 재활·치료 시설로 모든 부상(시즌 중 부상·감독 결정·이야기 속 부상)의 복귀 기간을 줄이고, 시즌 중 무작위 부상과 조기 복귀 재부상 확률을 낮춥니다.', eff: null },
    scout: { n: '스카우팅·데이터 센터', icon: '🔭', cost: [6, 10, 16, 24, 34], desc: '스카우트를 더 많이 둘 수 있고, 3단계에서는 스카우트당 주간 관찰이 늘어납니다.', eff: null },
    farm: { n: '육성 시설(2군·유소년)', icon: '🌱', cost: [6, 10, 16, 24, 34], desc: '경기에 못 나온 젊은 선수의 성장 둔화를 완화합니다. 실제 사례처럼 효과가 늦게 나타납니다(완공 후 1·2년차 0%, 3년차 40%, 4년차 70%, 5년차부터 100%).', eff: null },
    fan: { n: '팬 경험·마케팅(관중)', icon: '🏟️', cost: [7, 12, 19, 29, 41], desc: '시즌 기본 관중을 늘립니다. 빈 좌석이 많은 구단에 맞고, 구장이 이미 꽉 차 있으면 효과가 막힙니다.', eff: null },
    seat: { n: '좌석·프리미엄석(객단가)', icon: '💺', cost: [8, 13, 20, 30, 42], desc: '일반석 일부를 테이블석·스카이박스 같은 프리미엄석으로 바꿔 관중 1인당 입장 수입(객단가)을 올립니다. 좌석 수는 조금 줄고, 객단가 효과는 좌석 점유율이 높을수록 커집니다(빈 좌석이 많으면 프리미엄석도 덜 팔림).', eff: null },
    event: { n: '공연·대관 시설', icon: '🎤', cost: [8, 13, 20, 30, 42], desc: '비시즌·경기 없는 날 공연·행사 대관으로 수입을 냅니다. 관중과 무관한 고정 수입. 구단이 구장 대관 수익권을 가진 경우에만 지을 수 있습니다(보도로 확인된 구단만).', eff: null },
    md: { n: 'MD·식음(F&B) 매장', icon: '🛍️', cost: [8, 13, 20, 30, 42], desc: '구장 매장·식음 시설을 늘려 관중 1인당 사업 수입을 올립니다. 관중 수에 비례하므로 관중이 많을수록 회수가 빠릅니다.', eff: null },
  };
  /* 단계 효과(체감): 최대 효과 대비 비율 0·0.32·0.56·0.75·0.89·1.0, 최대 = 이전 3단계 효과 × 1.3 → 새 1~3단계 ≈ 이전 1~3단계(기존 저장 그대로 이어짐) */
  const ORDER = ['train', 'med', 'scout', 'farm', 'fan', 'seat', 'md', 'event'], MULT = { train: [1, 1.062, 1.109, 1.146, 1.174, 1.195], med: [1, 0.950, 0.913, 0.883, 0.861, 0.844] }, DUR = [1, 0.938, 0.891, 0.854, 0.826, 0.805], RAMP = [0, 0, 0.4, 0.7, 1], FARM = [0, 0.050, 0.087, 0.117, 0.139, 0.156], FAN = [0, 0.012, 0.026, 0.043, 0.063, 0.088], SLOTS = [0, 1, 2, 2, 3, 3], OBS = [0, 0, 0, 1, 1, 2];
  const pc = v => (v * 100).toFixed(1).replace(/\.0$/, '');
  /* 수익형 투자 분리(로드맵 B, ⚠ 게임 설정 — 실측 근거 없음, 목표: 구단 상황에 맞는 수익형 투자는 3~6시즌에 회수)
   *  좌석·프리미엄석: 객단가 +P × (좌석 점유율)²(꽉 찬 구장일수록 프리미엄석이 팔림), 좌석 수 −C(일반석 전환)
   *  MD·식음: 관중 1인당 사업 수입 = 객단가 × R(관중 수에 비례, 객단가 인상률을 따라 명목 성장) */
  const SEATP = [0, 0.0144, 0.0296, 0.048, 0.0686, 0.0924], SEATC = [0, 0.004, 0.008, 0.012, 0.016, 0.02], MDR = [0, 0.010, 0.0215, 0.0355, 0.0527, 0.0733], EVT = [0, 2.2, 4.3, 6.1, 7.6, 8.8];   /* 대관: 연 수입(억, ⚠ 게임 설정) */
  const EFF = { train: l => l ? `훈련 성장 보정 ×${MULT.train[l].toFixed(3)}` : '없음', med: l => l ? `부상 확률 −${pc(1 - MULT.med[l])}% · 복귀 기간 −${pc(1 - DUR[l])}%` : '없음', scout: l => l ? `스카우트 한도 +${SLOTS[l]}${OBS[l] ? ` · 주간 관찰 +${OBS[l]}` : ''}` : '없음', farm: l => l ? `성장 출전 보정 +${FARM[l].toFixed(3)}(완공 후 점진 발현)` : '없음', fan: l => l ? `기본 관중 +${pc(FAN[l])}%` : '없음', seat: l => l ? `객단가 최대 +${pc(SEATP[l])}%(점유율² 비례) · 좌석 −${pc(SEATC[l])}%` : '없음', md: l => l ? `관중 1인당 사업 수입 +객단가의 ${pc(MDR[l])}%` : '없음', event: l => l ? `대관 수입 연 +${EVT[l]}억` : '없음' };
  for (const k of ORDER) PROJ[k].eff = Array.from({ length: MAXLV + 1 }, (_, l) => EFF[k](l));
  const instYears = c => Math.max(1, Math.ceil(c / INST - 1e-9));
  /* 한계 효용: 다음 단계가 더하는 효과(숫자)와 1억당 값 */
  const VAL = { train: l => (MULT.train[l] - 1) * 100, med: l => (1 - MULT.med[l]) * 100, scout: l => SLOTS[l] + OBS[l], farm: l => FARM[l] * 100, fan: l => FAN[l] * 100, seat: l => SEATP[l] * 100, md: l => MDR[l] * 100, event: l => EVT[l] }, UNIT = { train: '%p 성장 보정', med: '%p 부상 확률', scout: '(한도+관찰)', farm: '%p 출전 보정', fan: '%p 관중', seat: '%p 객단가(만석 기준)', md: '%p 1인당 사업 수입', event: '억 대관 수입' };
  proto.investMarginal = function (k, lv) { if (lv >= MAXLV) return null; const c = PROJ[k].cost[lv], d = VAL[k](lv + 1) - VAL[k](lv); return { cost: c, years: instYears(c), per: r1(c / instYears(c)), delta: Math.round(d * 100) / 100, perEok: Math.round(d / c * 1000) / 1000, unit: UNIT[k] }; };
  proto.investProjects = function () { return PROJ; };
  proto.investOrder = function () { return ORDER.slice(); };
  proto._instYears = function (c) { return instYears(c); };
  /* 구단별 투자 저장소: 내 구단 = S.invest, AI 구단 = S.aiInv[t](리그 시설 경쟁, 로드맵 E). 감독이 구단을 옮기면 서로 맞바꾼다(시설은 구단 것) */
  const blank = t => ({ team: t, eff: {}, queue: {}, paid: {}, spent: {}, log: [], inst: {}, since: {}, cond: {}, spec: {}, mode: 'full' });
  proto._inv = function (create) { const S = this.S; if (!S.invest && create) S.invest = blank(S.userTeam); if (S.invest && !S.invest.team) S.invest.team = S.userTeam; return S.invest || null; };
  proto._invT = function (t, create) { const S = this.S; if (t === undefined || t === S.userTeam) return this._inv(create); const A = S.aiInv = S.aiInv || {}; if (!A[t] && create) A[t] = blank(t); return A[t] || null; };
  proto.invLvT = function (k, t) { if (this._invOff && this._invOff[k] && (t === undefined || t === this.S.userTeam)) return 0; const I = this._invT(t, false); return I && I.eff[k] ? I.eff[k] : 0; };
  proto.investLv = function (k) { const I = this._inv(false); return I && I.eff[k] ? I.eff[k] : 0; };
  /* 노후화(로드맵 D): 시설 상태 0~100, 효과 = 기본 효과 × (0.5 + 0.5 × 상태/100). 유지비를 절반만 내면(감축) 매 개막 −12, 보수하면 100으로 */
  proto.invCond = function (k, t) { const I = this._invT(t, false); return I && I.cond && I.cond[k] !== undefined ? I.cond[k] : 100; };
  const cf = (L, k, t) => 0.5 + 0.5 * L.invCond(k, t) / 100;
  /* 특화(로드맵 D): 3단계부터 갈래 선택 — 훈련: 타격 연구소(bat)/피칭 랩(pit), 의무: 재활(rehab)/예방(prev). 고른 쪽 효과 ×1.3, 반대쪽 ×0.8 */
  const SPEC = { train: { bat: '타격 연구소', pit: '피칭 랩' }, med: { rehab: '재활 중심', prev: '예방 중심' } }, SP_UP = 1.3, SP_DN = 0.8;
  proto.investSpecDefs = function () { return SPEC; };
  proto.invSpec = function (k, t) { const I = this._invT(t, false); return I && I.spec && I.spec[k] && this.invLvT(k, t) >= 3 ? I.spec[k] : null; };
  const syn = (L, t) => ({ farm: L.invLvT('scout', t) >= 3 && L.invLvT('farm', t) >= 3 ? 1.1 : 1, md: L.invLvT('fan', t) >= 3 && L.invLvT('md', t) >= 3 ? 1.1 : 1 });   /* 시너지: 스카우팅+육성 3단계 = 맞춤 육성(육성 ×1.1), 팬 경험+MD 3단계 = 관람 경험(MD ×1.1) */
  /* 구단 t의 시설 효과(공통): 노후화·특화·시너지 반영. p = 선수(훈련 특화 판정용) */
  proto.invEffT = function (k, t, p) {
    const lv = this.invLvT(k, t), c = cf(this, k, t), sp = this.invSpec(k, t);
    if (k === 'train') { const m = MULT.train[lv] - 1, w = sp && p ? ((sp === 'bat') === (p.type === 'B') ? SP_UP : SP_DN) : 1; return 1 + m * c * w; }
    if (k === 'med') return 1 - (1 - MULT.med[lv]) * c * (sp === 'prev' ? SP_UP : sp === 'rehab' ? SP_DN : 1);
    if (k === 'dur') { const l2 = this.invLvT('med', t), c2 = cf(this, 'med', t), s2 = this.invSpec('med', t); return 1 - (1 - DUR[l2]) * c2 * (s2 === 'rehab' ? SP_UP : s2 === 'prev' ? SP_DN : 1); }
    if (k === 'farm') return FARM[lv] * c * syn(this, t).farm;
    if (k === 'fan') return FAN[lv] * c;
    if (k === 'seat') return { p: SEATP[lv] * c, c: SEATC[lv] };
    if (k === 'md') return MDR[lv] * c * syn(this, t).md;
    if (k === 'event') return EVT[lv] * c;
    if (k === 'scout') return { slots: Math.max(0, SLOTS[lv] - (lv && c < 0.8 ? 1 : 0)), obs: Math.max(0, (OBS[lv] || 0) - (lv && c < 0.7 ? 1 : 0)) };
    return 0;
  };
  proto.investMult = function (k, p) { if (this._invOff && this._invOff[k]) return 1; return MULT[k] ? this.invEffT(k, this.S.userTeam, p) : 1; };   // _invOff: 성과 회계의 '투자 안 했다면' 계산용 임시 스위치 · p: 훈련 특화(타격/투구) 판정
  proto.investDur = function () { return this.invEffT('dur', this.S.userTeam); };
  proto.investRampT = function (k, t) { const I = this._invT(t, false); if (!I || !I.eff[k]) return 0; const since = I.since && I.since[k]; if (since === undefined) return 1; const s = Math.max(1, this.S.year - since + 1); return RAMP[Math.min(s, 5) - 1]; };   // 완공 후 몇 번째 시즌인지에 따른 도달률(육성 시설)
  proto.investRamp = function (k) { return this.investRampT(k, this.S.userTeam); };
  proto.investFarm = function () { if (this._invOff && this._invOff.farm) return 0; return this.invEffT('farm', this.S.userTeam) * this.investRamp('farm'); };
  proto.investSlots = function () { return this.invEffT('scout', this.S.userTeam).slots; };
  proto.investObs = function () { return this.invEffT('scout', this.S.userTeam).obs; };
  proto.investFan = function () { return this.invEffT('fan', this.S.userTeam); };
  const lvOf = (L, k, t) => L.invLvT(k, t);
  proto.investSeat = function (t) { t = t || this.S.userTeam; return lvOf(this, 'seat', t) ? this.invEffT('seat', t) : { p: 0, c: 0 }; };
  proto.investMDRate = function (t) { t = t || this.S.userTeam; return lvOf(this, 'md', t) ? this.invEffT('md', t) : 0; };
  proto.investEventRev = function (t) { t = t || this.S.userTeam; return lvOf(this, 'event', t) ? this.invEffT('event', t) : 0; };
  { const o = proto.finCap; proto.finCap = function (t, year) { const c = o.apply(this, arguments), s = this.investSeat(t); return s.c ? Math.round(c * (1 - s.c)) : c; }; }
  { const o = proto.finPriceMult; proto.finPriceMult = function (t, year) { const m = o.apply(this, arguments), s = this.investSeat(t); if (!s.p || this._seatBusy) return m; this._seatBusy = true; try { const fill = Math.min(1, this.finAtt(t) / Math.max(1, this.finCap(t))); return m * (1 + s.p * fill * fill); } finally { this._seatBusy = false; } }; }
  proto.investMDGain = function (t) { t = t || this.S.userTeam; const r = this.investMDRate(t); if (!r || !this.finReady()) return 0; const f = this.S.fin.teams[t], rem = Math.max(0, 72 - f.games); return (f.mdAcc || 0) + rem * this.finAtt(t) * f.price * r; };   /* 시즌 MD·식음 추가 수입 = 진행분 + 남은 홈 경기 × 현재 관중 × 객단가 × R */
  { const o = proto._finGame; proto._finGame = function (home) { const r = o.apply(this, arguments); try { const rr = this.investMDRate(home); if (rr && this.finReady()) { const f = this.S.fin.teams[home]; f.mdAcc = (f.mdAcc || 0) + this.finAtt(home) * f.price * rr; } } catch (e) { /* 진행 우선 */ } return r; }; }
  { const o = proto.finPreview; proto.finPreview = function (t) { const v = o.apply(this, arguments), g = this.investMDGain(t), e = this.investEventRev(t); if (g) { v.other += g; v.rev += g; v.op += g; v.mdInv = g; } if (e) { v.other += e; v.rev += e; v.op += e; v.evtInv = e; } return v; }; }
  { const o = proto.settleFinance; proto.settleFinance = function () { const r = o.apply(this, arguments); try { for (const t in this.S.fin.teams) this.S.fin.teams[t].mdAcc = 0; } catch (e) { /* 진행 우선 */ } return r; }; }
  proto.investBudget = function () { const S = this.S, t = S.userTeam; return this.finReady() ? r1(BUDGET_K * this.finAllowed(t)) : 0; };
  proto.investSpent = function () { const I = this._inv(false); return I ? r1(I.spent[this._finYear()] || 0) : 0; };
  proto.investUpkeepT = function (t, full) { const I = this._invT(t, false); if (!I) return 0; let s = 0; for (const k of ORDER) if (I.eff[k]) s += PROJ[k].cost.slice(0, I.eff[k]).reduce((a, b) => a + b, 0); return r1(s * UPKEEP * (!full && I.mode === 'cut' ? 0.5 : 1)); };   /* 유지비 감축(D): 절반만 내고 노후화 */
  proto.investUpkeep = function (full) { return this.investUpkeepT(this.S.userTeam, full); };   /* 완공된 단계 비용 합의 5%(공사 중 분할금은 제외) */   // 완공된 단계에 낸 누적 투자액의 5%
  proto.investRows = function () {
    const I = this._inv(false), budget = this.investBudget(), left = r1(budget - this.investSpent());
    return ORDER.map(k => { const lv = this.investLv(k), pend = I && I.queue[k] ? I.queue[k] : null, base = lv, nextLv = (pend || lv) + 1, cost = nextLv <= MAXLV ? PROJ[k].cost[nextLv - 1] : null; return { key: k, n: PROJ[k].n, icon: PROJ[k].icon, desc: PROJ[k].desc, lv, pend, effNow: PROJ[k].eff[lv], effNext: nextLv <= MAXLV ? PROJ[k].eff[nextLv] : null, cost: pend ? null : cost, canBuy: !pend && lv < MAXLV, paid: I ? r1(I.paid[k] || 0) : 0, left, max: MAXLV, inst: I && I.inst && I.inst[k] && pend ? Object.assign({}, I.inst[k]) : null, marg: pend ? null : this.investMarginal(k, lv), lock: this.investLock(k), cond: lv ? this.invCond(k) : null, spec: this.invSpec(k), specs: SPEC[k] && lv >= 3 ? SPEC[k] : null, repair: lv ? this.investRepairCost(k) : 0 }; });
  };
  /* 수익형 투자의 연간 수입 변화(표시용, 읽기 전용): 현재 단계 → lvB, 72경기 전체를 지금 관중·객단가로 환산 */
  proto.investGain = function (k, lvB, t) {
    const S = this.S; t = t || S.userTeam; if (!this.finReady() || !['fan', 'seat', 'md', 'event'].includes(k)) return null; const f = S.fin.teams[t], A = S.aiInv, had = t === S.userTeam ? !!S.invest : !!(A && A[t]), I = this._invT(t, true), lvA = I.eff[k] || 0;
    const snap = () => { const g = f.games, gt = f.gate, ma = f.mdAcc; f.games = 0; f.gate = 0; f.mdAcc = 0; try { return this.finPreview(t); } finally { f.games = g; f.gate = gt; f.mdAcc = ma; } };
    const fanA = this.invEffT('fan', t), v0 = snap(), am = f.attMult; let v1;
    try { I.eff[k] = lvB; if (k === 'fan') f.attMult = (am || 1) * (1 + this.invEffT('fan', t)) / (1 + fanA); v1 = snap(); }
    finally { if (lvA) I.eff[k] = lvA; else delete I.eff[k]; f.attMult = am; if (!had) { if (t === S.userTeam) S.invest = null; else delete S.aiInv[t]; } }
    return { rev: r1(v1.rev - v0.rev), gate: r1(v1.gate - v0.gate), other: r1(v1.other - v0.other), att: v1.att - v0.att, cap: v1.cap - v0.cap };
  };
  /* 회수 기간: 이번 단계 비용 ÷ (연 수입 증가 − 늘어나는 유지비). 성적·관중이 지금과 같다는 가정 */
  proto.investPayback = function (k, t) { const lv = this.invLvT(k, t); if (lv >= MAXLV) return null; const g = this.investGain(k, lv + 1, t); if (!g) return null; const cost = PROJ[k].cost[lv], net = r1(g.rev - cost * UPKEEP); return Object.assign(g, { cost, net, years: net > 0 ? Math.round(cost / net * 10) / 10 : null }); };
  proto.investEstimate = function (k, lv) {   // 수익형 투자의 다음 단계 효과·회수 기간(표시용)
    if (!['fan', 'seat', 'md', 'event'].includes(k) || !this.finReady() || lv !== this.investLv(k) + 1) return '';
    const g = this.investPayback(k), sg = v => (v >= 0 ? '+' : '') + v; if (!g) return '';
    const pv = this.finPreview(this.S.userTeam), parts = [`관중 ${sg(g.att.toLocaleString())}명/경기`]; if (g.cap) parts.push(`좌석 ${g.cap.toLocaleString()}석`); parts.push(`입장 ${sg(g.gate)}억`); if (g.other) parts.push(`사업 ${sg(g.other)}억`);
    return `지금 관중(${pv.att.toLocaleString()}/${pv.cap.toLocaleString()}석, 점유율 ${Math.round(pv.att / pv.cap * 100)}%) 기준 연 수입 ${sg(g.rev)}억(${parts.join(' · ')}) − 유지비 ${r1(g.cost * UPKEEP)}억 → ${g.years ? `회수 약 <b>${g.years}시즌</b>` : '<b>회수 불가</b>(수입이 유지비보다 작음)'}`;
  };
  /* 잠금: 대관 시설은 구장 대관 수익권이 보도로 확인된 구단만(그 밖은 '미확인'·'아니오') */
  proto.investLock = function (k, t) { t = t || this.S.userTeam; if (k !== 'event') return null; const r = this.stadRef ? this.stadRef(t) : null; if (!r) return '구장 계약 자료가 없습니다.'; return r.event === '예' ? null : r.event === '아니오' ? `${r.park}은(는) ${r.owner}가 대관을 운영합니다(구단 대관 수익권 없음).` : `${r.park}의 구단 대관 수익권이 확인되지 않아 지을 수 없습니다(자료 확인 전).`; };
  proto.investCheck = function (k) {
    const S = this.S, t = S.userTeam, P = PROJ[k]; if (!P) return '알 수 없는 프로젝트입니다.'; if (!this.finReady()) return '재정 정보가 없습니다.'; const lk = this.investLock(k); if (lk) return lk;
    if (S.phase === 'post') return '포스트시즌 중에는 착공할 수 없습니다.';
    const I = this._inv(false), lv = this.investLv(k); if (I && I.queue[k]) { const it = I.inst && I.inst[k]; return it && it.left > 0 ? `이미 공사 중입니다(남은 분할금 ${it.left}회 · ${it.left + 1}시즌 뒤 개막 완공).` : '이미 공사 중입니다. 다음 시즌 개막 때 완공됩니다.'; } if (lv >= MAXLV) return '이미 최고 단계입니다.';
    const cost = P.cost[lv], first = r1(cost / instYears(cost)), left = r1(this.investBudget() - this.investSpent()); if (first > left + 1e-9) return `올해 투자 예산이 부족합니다(첫 분할금 ${first}억 · 남은 예산 ${left}억).`; return null;
  };
  proto.investBuy = function (k) {
    const bl = this.investCheck(k); if (bl) return bl; const S = this.S, t = S.userTeam, f = S.fin.teams[t], I = this._inv(true), lv = this.investLv(k), cost = PROJ[k].cost[lv], y = this._finYear(), n = instYears(cost), per = r1(cost / n);
    f.evCost = r1((f.evCost || 0) + per); I.queue[k] = lv + 1; I.paid[k] = r1((I.paid[k] || 0) + per); I.spent[y] = r1((I.spent[y] || 0) + per); (I.inst = I.inst || {})[k] = { n, left: n - 1, per, cost };
    I.log.unshift({ y: S.year, d: S.day, ph: S.phase, text: `${PROJ[k].n} ${lv + 1}단계 착공 (${cost}억${n > 1 ? `, ${n}시즌 분할 · 연 ${per}억` : ''})` }); if (I.log.length > 20) I.log.length = 20;
    this._news(`구단 투자: ${PROJ[k].n} ${lv + 1}단계 착공 — ${n > 1 ? `총 ${cost}억을 ${n}시즌에 나눠 냅니다(올해 ${per}억), ${n}시즌 뒤 개막 때 완공` : `${cost}억(올해 손익에 반영), 다음 시즌 개막 때 완공`}`); this.invalidate(); return null;
  };
  proto._investApply = function () {   // 새 시즌 개막: 공사 완료 + 연 유지비 + 팬 경험(관중 보정)
    const S = this.S, I = this._inv(false); if (!I) return; const f = S.fin && S.fin.teams && S.fin.teams[S.userTeam], done = [];
    I.since = I.since || {}; const y = this._finYear ? this._finYear() : S.year;
    for (const k of Object.keys(I.queue)) { const it = I.inst && I.inst[k];
      if (it && it.left > 0) { it.left--; if (f) f.evCost = r1((f.evCost || 0) + it.per); I.paid[k] = r1((I.paid[k] || 0) + it.per); I.spent[y] = r1((I.spent[y] || 0) + it.per); done.push(`${PROJ[k].n} ${I.queue[k]}단계 분할금 ${it.per}억 납부(공사 중)`); continue; }   /* 분할 착공: 남은 분할금이 있으면 이번 개막에 내고 공사 계속 */
      if (!I.eff[k]) I.since[k] = S.year; I.eff[k] = I.queue[k]; done.push(`${PROJ[k].n} ${I.eff[k]}단계 완공`); delete I.queue[k]; if (I.inst) delete I.inst[k]; }
    if (f) { const up = this.investUpkeep(); if (up > 0) f.evCost = r1((f.evCost || 0) + up); this._invAge(I, done); const fan = this.investFan(); if (fan > 0) f.attMult = (f.attMult || 1) * (1 + fan); }
    if (done.length) { I.log.unshift({ y: S.year, d: 0, ph: 'preseason', text: done.join(', ') }); this._news(`구단 투자: ${done.join(', ')}`); }
    this.invalidate();
  };
  /* 감독이 구단을 옮기면: 내 시설은 이전 구단(AI) 것으로 남고, 새 구단의 시설(AI가 지은 것)을 이어받는다 */
  proto._investReset = function () { const S = this.S, I = S.invest, A = S.aiInv = S.aiInv || {}; if (I && I.team && I.team !== S.userTeam) A[I.team] = I; const N = A[S.userTeam] || null; if (N) { delete A[S.userTeam]; N.team = S.userTeam; N.log = N.log || []; N.paid = N.paid || {}; N.spent = N.spent || {}; } S.invest = N; };
  /* 노후화(D): 유지비 감축이면 완공 시설 상태 −12(하한 20). 보수 비용 = (100 − 상태)% × 그 시설 누적 비용 × 30% */
  const AGE = 12, COND_MIN = 20, REPAIR_K = 0.3;
  proto._invAge = function (I, done) { if (!I || I.mode !== 'cut') return; I.cond = I.cond || {}; for (const k of Object.keys(I.eff)) { const c0 = I.cond[k] !== undefined ? I.cond[k] : 100, c1 = Math.max(COND_MIN, c0 - AGE); I.cond[k] = c1; if (done && c0 >= 60 && c1 < 60) done.push(`${PROJ[k].n} 노후화(상태 ${c1})`); } };
  proto.investRepairCost = function (k, t) { const I = this._invT(t, false); if (!I || !I.eff[k]) return 0; const c = this.invCond(k, t); return c >= 100 ? 0 : r1((100 - c) / 100 * PROJ[k].cost.slice(0, I.eff[k]).reduce((a, b) => a + b, 0) * REPAIR_K); };
  proto.investRepair = function (k) { const S = this.S; if (S.phase === 'post') return '포스트시즌 중에는 보수할 수 없습니다.'; const I = this._inv(false), c = this.investRepairCost(k); if (!c) return '보수할 필요가 없습니다.'; const left = r1(this.investBudget() - this.investSpent()); if (c > left + 1e-9) return `올해 투자 예산이 부족합니다(보수 ${c}억 · 남은 예산 ${left}억).`;
    const f = S.fin.teams[S.userTeam], y = this._finYear(); f.evCost = r1((f.evCost || 0) + c); I.spent[y] = r1((I.spent[y] || 0) + c); I.cond[k] = 100; I.log.unshift({ y: S.year, d: S.day, ph: S.phase, text: `${PROJ[k].n} 보수 (${c}억)` }); if (I.log.length > 20) I.log.length = 20; this._news(`구단 투자: ${PROJ[k].n} 보수 — ${c}억, 시설 상태 100으로 회복`); this.invalidate(); return null; };
  proto.investSetMode = function (m) { if (m !== 'full' && m !== 'cut') return '잘못된 값입니다.'; const I = this._inv(true); I.mode = m; this.invalidate(); return null; };
  proto.investMode = function () { const I = this._inv(false); return I && I.mode === 'cut' ? 'cut' : 'full'; };
  /* 특화(D): 3단계 이상에서 갈래 선택. 처음 선택은 무료, 바꾸면 3단계 비용의 30% */
  proto.investSpecCost = function (k) { const I = this._inv(false); return I && I.spec && I.spec[k] ? r1(PROJ[k].cost[2] * 0.3) : 0; };
  proto.investSetSpec = function (k, sp) { const S = this.S; if (!SPEC[k] || !SPEC[k][sp]) return '잘못된 값입니다.'; if (this.investLv(k) < 3) return '3단계부터 특화할 수 있습니다.'; const I = this._inv(true); I.spec = I.spec || {}; if (I.spec[k] === sp) return null; const c = this.investSpecCost(k);
    if (c) { const left = r1(this.investBudget() - this.investSpent()); if (c > left + 1e-9) return `올해 투자 예산이 부족합니다(전환 ${c}억 · 남은 예산 ${left}억).`; const f = S.fin.teams[S.userTeam], y = this._finYear(); f.evCost = r1((f.evCost || 0) + c); I.spent[y] = r1((I.spent[y] || 0) + c); }
    I.spec[k] = sp; I.log.unshift({ y: S.year, d: S.day, ph: S.phase, text: `${PROJ[k].n} 특화: ${SPEC[k][sp]}${c ? ` (전환 ${c}억)` : ''}` }); if (I.log.length > 20) I.log.length = 20; this.invalidate(); return null; };

  /* ---------------- 투자 성과 회계(1단계): '투자하지 않았다면'과 비교한 이번 시즌 효과 ----------------
   *  의무: 부상마다 단축된 복귀 일수(정확) + 무작위 부상 확률 감소로 피한 부상(기대값 = 발생 건수 × (1/배수 − 1), 추정)
   *  훈련·육성: 연말 성장을 같은 난수로 '투자 효과를 뺀 복제본'에 다시 계산해 OVR 차이(정확)
   *  팬 경험: 관중 보정을 뺀 재정 예측과의 차이(정확) · 스카우팅: 늘어난 자리·주간 관찰로 한 관찰 건수(정확) */
  proto._invAcct = function () { const S = this.S, I = this._inv(false); if (!I) return null; const A = I.acct = I.acct || {}; return A[S.year] || (A[S.year] = { med: { saved: 0, n: 0, randN: 0, randDays: 0 }, grow: { train: 0, farm: 0, n: 0 }, scout: { slot: 0, cap: 0 } }); };
  proto._invMedDays = function (p, days0, mine, rand) {   // 모든 부상 경로의 복귀 기간: 의무·재활 센터가 있으면 단축(내 선수만)
    if (!mine) { const t = p && p.team; if (!t || !this.S.aiInv || !this.S.aiInv[t] || !this.invLvT('med', t)) return days0; const d = this.invEffT('dur', t); return Math.max(1, Math.round(days0 * d)); }   /* AI 구단 의무 센터(로드맵 E) */ const dur = this.investDur ? this.investDur() : 1, days = dur !== 1 ? Math.max(1, Math.round(days0 * dur)) : days0, A = this.investLv('med') ? this._invAcct() : null;   /* 운영 예산 감축이면 dur > 1(기간 증가) */
    if (A) { const dB = this._investDurBase ? this._investDurBase() : dur; A.med.saved += days0 - (dB < 1 ? Math.max(1, Math.round(days0 * dB)) : days0);   /* 성과 보고서는 시설 몫만 */ A.med.n++; if (rand) { A.med.randN++; A.med.randDays += days; } } return days;
  };
  const ovrF = (L, p) => { const C = L.S.calib; return p.type === 'B' ? 50 + 10 * (L._runsB(p) - C.bMean) / C.bSd : 50 + 10 * (L._runsP(p) - C.pMean) / C.pSd; };   // 반올림 전 OVR(작은 효과가 정수 반올림에 묻히지 않게)
  proto._invGrowthCF = function (p, mkRng, share) {   // 연말 성장 직전: 투자 효과를 뺀 복제본 2개의 성장 결과(같은 난수)
    if (!this.investLv('train') && !this.investLv('farm')) return null; const run = (off, sh) => { const q = JSON.parse(JSON.stringify(p)); this._invOff = off; try { this.progress(q, mkRng(), sh); } finally { this._invOff = null; } return ovrF(this, q); };
    const own = this.opsDevOwn ? this.opsDevOwn() : 0;   /* 운영 예산(육성 코치진) 자체 효과는 시설 몫이 아니므로 '투자 안 했다면'에도 남긴다 */
    return { none: run({ train: true, farm: true }, own ? clamp(share + own, 0, 1) : share), noTrain: run({ train: true }, this.investFarm() !== 0 ? clamp(share + this.investFarm(), 0, 1) : share) };
  };
  proto._invGrowthDone = function (p, cf) { if (!cf) return; const A = this._invAcct(); if (!A) return; const o = ovrF(this, p); A.grow.train += o - cf.noTrain; A.grow.farm += cf.noTrain - cf.none; A.grow.n++; };
  { const orig = proto._scoutObserve; proto._scoutObserve = function (id, sc, week, i) { const ok = orig.apply(this, arguments);   // 스카우팅 센터: 늘어난 자리(기본 한도 밖 스카우트)·주간 관찰 +1로 한 관찰 집계
      if (ok && this.investLv('scout')) { const A = this._invAcct(), idx = (this.S.scouts || []).indexOf(sc); if (A) { if (idx >= 3) A.scout.slot++; else if (this.investObs() && i === this.scoutCap(sc) - 1) A.scout.cap++; } } return ok; }; }
  proto.investReport = function (year) {   // 화면용: 시설별 이번 시즌 효과(완공된 시설만)
    const S = this.S, I = this._inv(false); if (!I) return null; const y = year || S.year, A = (I.acct || {})[y] || null, rows = [], t = S.userTeam;
    if (this.investLv('med')) { const m = A ? A.med : { saved: 0, n: 0, randN: 0, randDays: 0 }, mult = this.investMult('med'), avoidN = m.randN * (1 / mult - 1), avoidD = m.randN ? avoidN * (m.randDays / m.randN / this.investDur()) : 0;
      rows.push({ k: 'med', main: `부상 이탈 −${m.saved}일`, sub: `부상 ${m.n}건의 복귀 단축(정확)${m.randN ? ` + 무작위 부상 약 ${avoidN.toFixed(1)}건·${Math.round(avoidD)}일 예방(추정)` : ''}` }); }
    if (this.investLv('train') || this.investLv('farm')) { const g = A ? A.grow : { train: 0, farm: 0, n: 0 };
      if (this.investLv('train')) { const set = this._trainShares && this.players(t).some(p => this._trainEff && this._trainEff(p).mult > 1); rows.push({ k: 'train', main: g.n ? `연말 성장 ${g.train >= 0 ? '+' : ''}${r1(g.train)} OVR` : '연말 성장 때 정산', sub: set ? '훈련 집중 설정의 보너스를 키우는 중' : '⚠ 지금은 훈련 집중 설정이 없어 효과 0 — 훈련 센터에서 집중 분야를 정하세요' }); }
      if (this.investLv('farm')) rows.push({ k: 'farm', main: g.n ? `연말 성장 ${g.farm >= 0 ? '+' : ''}${r1(g.farm)} OVR` : '연말 성장 때 정산', sub: `완공 후 효과 도달률 ${Math.round(this.investRamp('farm') * 100)}%` }); }
    if (this.investLv('fan') && this.finReady()) { const f = S.fin.teams[t], fan = this.investFan(), pv = this.finPreview(t); f.attMult = (f.attMult || 1) / (1 + fan); this._finCache = null; let pv0; try { pv0 = this.finPreview(t); } finally { f.attMult = (f.attMult || 1) * (1 + fan); this._finCache = null; }
      rows.push({ k: 'fan', main: `관중 +${(pv.att - pv0.att).toLocaleString()}명/경기`, sub: `입장 수입 +${r1(pv.gate - pv0.gate)}억(시즌 예상)${pv.att >= pv.cap * 0.995 ? ' · 구장이 꽉 차 효과가 막혀 있음' : ''}` }); }
    if ((this.investLv('seat') || this.investLv('md')) && this.finReady()) { const pv = this.finPreview(t);
      if (this.investLv('seat')) { this._invOff = { seat: true }; let pv0; try { pv0 = this.finPreview(t); } finally { this._invOff = null; } rows.push({ k: 'seat', main: `입장 수입 ${pv.gate - pv0.gate >= 0 ? '+' : ''}${r1(pv.gate - pv0.gate)}억(시즌 예상)`, sub: `객단가 +${pc(this.investSeat().p * Math.min(1, pv.att / pv.cap) ** 2)}% · 좌석 ${(pv.cap - pv0.cap).toLocaleString()}석 · 관중 ${(pv.att - pv0.att).toLocaleString()}명/경기` }); }
      if (this.investLv('md')) rows.push({ k: 'md', main: `사업 수입 +${r1(pv.mdInv || 0)}억(시즌 예상)`, sub: `관중 1인당 객단가의 ${pc(this.investMDRate())}% · 진행분 ${r1(this.S.fin.teams[t].mdAcc || 0)}억` }); }
    if (this.investLv('scout')) { const s = A ? A.scout : { slot: 0, cap: 0 }; rows.push({ k: 'scout', main: `추가 관찰 ${s.slot + s.cap}건`, sub: `늘어난 스카우트 자리 ${s.slot}건 + 주간 관찰 +1 ${s.cap}건(올해)` }); }
    return rows.map(r => Object.assign(r, { n: PROJ[r.k].n, icon: PROJ[r.k].icon }));
  };
  /* 착공의 기회비용: 올해 손익 감소 → 시즌 말 이사회 재정 평가(약정 예산 안·초과) → 내년 허용 적자(=FA 여유자금) 변화 예상 */
  proto.investImpact = function (k) {   // 재정 평가 규칙(budget.js): 약정 예산 안 +1 · 초과 −6 (예전: 흑자 +2 · 적자 −1 · 허용 초과 −6)
    const S = this.S, t = S.userTeam, P = PROJ[k], lv = this.investLv(k); if (!P || lv >= MAXLV || !this.finReady()) return null; const cost = r1(P.cost[lv] / instYears(P.cost[lv])), f = S.fin.teams[t], pv = this.finPreview(t), op0 = pv.op, op1 = op0 - cost, allow = this.finAllowed(t);   /* 올해 부담 = 첫 분할금 */
    const ex = f.boardExtra || 0, td = this._finTrustRule ? (op => op + allow + ex >= 0 ? 1 : -6) : (op => op >= 0 ? 2 : (-op > allow ? -6 : -1)), d0 = td(op0), d1 = td(op1), per = allow / (0.5 + f.trust / 100) / 100;   // 신뢰도 1점당 허용 적자(= FA 여유자금) 변화
    return { cost, op0: r1(op0), op1: r1(op1), room0: r1(op0 + allow + ex), room1: r1(op1 + allow + ex), trust0: d0, trust1: d1, fa: r1((d1 - d0) * per), upkeep: r1(cost * UPKEEP) };   /* room: 약정 예산 여유 */
  };   // 다른 구단으로 옮기면 투자 기록은 이전 구단 것이라 초기화

  /* 참고 자료(사용자 제공, ⚠ 원출처 대조 전): 구단별 2군·재활 훈련 시설과 리그 관중 추이. 게임 규칙에는 쓰지 않고 화면 안내에만 쓴다. */
  const FAC = {
    Twins: ['LG 챔피언스파크(경기 이천)', '약 1,200억 원', '국내 최대 규모 복합 육성 단지, 실내 돔 연습장, 재활센터, 숙소'],
    Landers: ['SSG 퓨처스필드(인천 강화)', '약 450억 원(부지+공사)', '1군 문학구장과 같은 규격·흙의 내야 연습장, 실내 훈련장, 숙소 2개 동'],
    Eagles: ['서산 전용연습구장(충남 서산)', '약 360억 원 이상(초기 260억 + 제2구장 100억)', '정규 구장 2면, 야간 조명, 실내 연습장, 3군(육성군)·재활군 분리 운영'],
    Lions: ['경산 볼파크(경북 경산)', '약 300억 원대(초기 건립 및 수차례 리모델링)', '국내 최초 현대식 2군 합숙·훈련 시설, BB아크(육성 프로그램)·재활 시스템'],
    Tigers: ['함평 기아 챌린저스 필드(전남 함평)', '약 250억 원(이후 야간조명·제2구장 추가)', '주경기장·보조경기장 2면, 50m×50m 대형 실내연습장, 재활 트레이닝실'],
    Giants: ['상동 야구장(경남 김해)', '약 250억 원', '주경기장, 실내연습장, 경기운영관, 숙소 및 웨이트·재활 시설'],
    Bears: ['이천 베어스파크', '수십~수백억 원대(리모델링·첨단 트래킹 장비)', ''],
    Dinos: ['마산구장 리모델링 활용', '수십~수백억 원대(리모델링·첨단 트래킹 장비)', ''],
    Wiz: ['익산 국가대표 야구훈련장(지자체 협약)', '수십~수백억 원대(리모델링·첨단 트래킹 장비)', ''],
    Heroes: ['고양 국가대표 야구훈련장(임대)', '수십~수백억 원대(리모델링·첨단 트래킹 장비)', ''],
  };
  const LEAGUE_ATT = [['총 관중', '약 1,088만 명', '1,231만 2,519명', '1,277만 551명'], ['경기당 평균 관중', '약 15,122명', '17,101명', '17,737명'], ['공식 좌석 점유율', '약 81.4%', '약 83.2%', '85.4%'], ['총 매진 경기', '221경기', '331경기', '345경기']];
  proto.investFacilities = function () { const out = {}; for (const t of Object.keys(FAC)) out[t] = { name: FAC[t][0], cost: FAC[t][1], note: FAC[t][2] }; return out; };
  proto.investLeagueAtt = function () {
    const S = this.S, t = S.userTeam, f = S.fin && S.fin.teams && S.fin.teams[t];
    return { table: LEAGUE_ATT, mine: f ? (() => { const att = this.finAtt(t); return { att, cap: this.finCap(t), occ: Math.round(att / this.finCap(t) * 1000) / 10, dem: Math.round(this._dem(f)) }; })() : null };
  };
});
