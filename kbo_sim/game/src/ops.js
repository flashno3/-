/* 연간 운영 예산(투자 심화 1-b): 시설(한 번 짓는 투자)과 별개로 매년 정하는 예산 4개. 시설은 '그릇', 운영 예산은 '내용물'.
 *  수준 −1(감축)·0(기본)·1~3(증액). 기본(0)이면 비용·효과 모두 0 — 이전과 결과가 같다.
 *  비용(⚠ 게임 설정, 구단 규모 기준은 2025 감사보고서): 스태프형 3개 = 구단 직원급여(감사보고서) × 2.5% × 단계, 마케팅 = 작년 매출 × 0.5% × 단계. 감축은 같은 금액을 아낀다.
 *   비용은 시즌(재정 연도) 행사 비용으로 계상 → 약정 예산의 지출에 포함. 오프시즌에 정하면 다음 시즌 몫, 개막 뒤에는 바꿀 수 없다.
 *  2026-12-03 진단(한화 6시드): 처음 값(4%·−3%·+0.02·MD +1.5%)에서 마케팅이 비용보다 수입이 커 지배 전략, 스태프형은 너무 약해 조정.
 *  효과(⚠ 게임 설정, 단계당): 트레이닝·의무 — 부상 확률·복귀 기간 −5/−9/−12%(감축 +5%), 의무 센터 효과 ×1.15/1.28/1.38(감축 ×0.7) — 체감
 *   분석·스카우팅 — 1단계 스카우트 한도 +1, 2단계 +1·주간 관찰 +1, 3단계 +2·관찰 +1(감축: 관찰 −1)
 *   육성 코치진 — 성장 출전 보정 +0.03/+0.055/+0.075(감축 −0.03), 육성·훈련 시설 효과 ×1.15/1.28/1.38 — 체감
 *   마케팅·구장 운영 — 관중 +1.2/+2.0/+2.3%(체감, 빈 좌석이 있을 때)·MD 등 수입 +0.6%/단계(감축 −1.2%·−0.6%), 팬 경험 시설 효과 ×1.15/1.28/1.38 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, clamp, news } = LG.OFFC;
  const r1 = x => Math.round(x * 10) / 10;
  const OPS = {
    staff: { n: '트레이닝·의무 스태프', icon: '🩹', base: 'staff', k: 0.025, eff: lv => lv < 0 ? '부상 확률·복귀 기간 +5% · 의무 센터 효과 ×0.7' : lv === 0 ? '기본' : `부상 확률·복귀 기간 −${Math.round(-STF[lv] * 100)}% · 의무 센터 효과 ×${SYN[lv].toFixed(2)}` },
    data: { n: '분석·스카우팅팀', icon: '📊', base: 'staff', k: 0.025, eff: lv => lv < 0 ? '스카우트 주간 관찰 −1' : lv === 0 ? '기본' : lv === 1 ? '스카우트 한도 +1' : lv === 2 ? '스카우트 한도 +1 · 주간 관찰 +1' : '스카우트 한도 +2 · 주간 관찰 +1' },
    dev: { n: '육성 코치진', icon: '🧑‍🏫', base: 'staff', k: 0.025, eff: lv => lv < 0 ? '성장 출전 보정 −0.03 · 육성·훈련 시설 효과 ×0.7' : lv === 0 ? '기본' : `성장 출전 보정 +${DEV[lv].toFixed(3)} · 육성·훈련 시설 효과 ×${SYN[lv].toFixed(2)}` },
    mkt: { n: '마케팅·구장 운영', icon: '📣', base: 'rev', k: 0.005, eff: lv => lv < 0 ? '관중 −1.2% · MD 등 −0.6% · 팬 경험 시설 효과 ×0.7' : lv === 0 ? '기본' : `관중 +${(attOf(lv) * 100).toFixed(1)}%(빈 좌석이 있을 때) · MD 등 +${(0.6 * lv).toFixed(1)}% · 팬 경험 시설 효과 ×${SYN[lv].toFixed(2)}` } };
  const LV = [-1, 0, 1, 2, 3], ATT = { '-1': -0.012, 0: 0, 1: 0.012, 2: 0.020, 3: 0.023 };   /* 마케팅 관중 효과는 체감(빈 좌석이 있을 때) */
  const attOf = lv => ATT[lv] || 0;
  proto.opsDefs = function () { return OPS; };
  proto._ops = function (create) { const S = this.S; if (!S.ops && create) S.ops = { lv: { staff: 0, data: 0, dev: 0, mkt: 0 }, booked: {}, log: [] }; return S.ops || null; };
  proto.opsLv = function (k) { const O = this._ops(false); return O && O.lv[k] ? O.lv[k] : 0; };
  /* 체감(투자 심화 세분화): 단계가 오를수록 증가 폭이 줄어든다 — 시설 시너지 ×1.15/1.28/1.38, 트레이닝·의무 −5/−9/−12%, 육성 출전 보정 +0.03/+0.055/+0.075 */
  const SYN = { '-1': 0.7, 0: 1, 1: 1.15, 2: 1.28, 3: 1.38 }, STF = { '-1': 0.05, 0: 0, 1: -0.05, 2: -0.09, 3: -0.12 }, DEV = { '-1': -0.03, 0: 0, 1: 0.03, 2: 0.055, 3: 0.075 };
  const syn = lv => SYN[lv], stf = lv => 1 + STF[lv], devOf = lv => DEV[lv];
  proto.opsDevOwn = function () { return DEV[this.opsLv('dev')] || 0; };   /* 육성 코치진 자체 효과(시설 성과 회계에서 시설 몫과 분리) */
  proto.opsUnit = function (k, t) { t = t || this.S.userTeam; const f = this.S.fin && this.S.fin.teams[t]; if (!f) return 0; const D = OPS[k]; return r1(D.base === 'staff' ? ((f.parts && f.parts.staff) || 60) * D.k : f.lastRev * D.k); };
  proto.opsCost = function (lvs) { let c = 0; for (const k in OPS) c += this.opsUnit(k) * ((lvs || {})[k] !== undefined ? lvs[k] : this.opsLv(k)); return r1(c); };
  const fy = S => S.phase === 'offseason' ? S.year + 1 : S.year;
  proto.opsCheck = function () { const S = this.S; if (S.phase !== 'offseason' && S.phase !== 'preseason') return '운영 예산은 오프시즌·개막 전에만 바꿀 수 있습니다(시즌 중에는 고정).'; if (!this.finReady()) return '재정 정보가 없습니다.'; return null; };
  /* 수준 변경: 그 재정 연도에 이미 계상한 금액과의 차이만 행사 비용으로 더한다 */
  proto.setOps = function (k, lv) {
    const S = this.S; if (!OPS[k] || !LV.includes(lv)) return '잘못된 값입니다.'; const e = this.opsCheck(); if (e) return e;
    const O = this._ops(true), y = fy(S), f = S.fin.teams[S.userTeam], before = O.booked[y] || 0, old = O.lv[k] || 0; O.lv[k] = lv;
    if (k === 'mkt' && S.phase === 'preseason' && old !== lv) { f.attMult = (f.attMult || 1) * (1 + attOf(lv)) / (1 + attOf(old)); if (this._finCache) this._finCache = null; }   /* 개막 전 변경은 올 시즌 관중에 바로(개막 준비는 이미 지남) */ const now = this.opsCost(); f.evCost = r1((f.evCost || 0) + now - before); O.booked[y] = now;
    O.log.push({ y, k, lv }); if (O.log.length > 40) O.log.shift(); this.invalidate(); return null;
  };
  /* 개막: 이번 시즌 몫을 아직 계상하지 않았으면 현재 수준으로 계상 + 마케팅 관중 효과 */
  { const o = proto.newSeasonSetup; proto.newSeasonSetup = function () { const r = o.apply(this, arguments); try { const S = this.S, O = this._ops(false); if (O && S.fin && S.fin.teams[S.userTeam]) { const f = S.fin.teams[S.userTeam]; if (O.booked[S.year] === undefined) { const c = this.opsCost(); if (c) f.evCost = r1((f.evCost || 0) + c); O.booked[S.year] = c; } const m = this.opsLv('mkt'); if (m) f.attMult = (f.attMult || 1) * (1 + attOf(m)); } } catch (e) { /* 진행 우선 */ } return r; }; }
  /* 효과: 기존 시설 효과 함수에 시너지·자체 효과를 얹는다(기본 0이면 그대로) */
  { const o = proto.investMult; proto.investMult = function (k) { const m = o.apply(this, arguments);
      if (k === 'med') { const lv = this.opsLv('staff'); if (!lv) return m; return (1 - (1 - m) * syn(lv)) * stf(lv); }
      if (k === 'train') { const lv = this.opsLv('dev'); if (!lv) return m; return 1 + (m - 1) * syn(lv); }
      return m; }; }
  proto._investDurBase = proto.investDur;   /* 시설 몫만(성과 보고서용) */
  { const o = proto.investDur; proto.investDur = function () { const d = o.apply(this, arguments), lv = this.opsLv('staff'); if (!lv) return d; return (1 - (1 - d) * syn(lv)) * stf(lv); }; }
  { const o = proto.investFarm; proto.investFarm = function () { const v = o.apply(this, arguments), lv = this.opsLv('dev'); if (!lv) return v; return v * syn(lv) + devOf(lv); }; }
  { const o = proto.investFan; proto.investFan = function () { const v = o.apply(this, arguments), lv = this.opsLv('mkt'); if (!lv) return v; return v * syn(lv); }; }
  { const o = proto.investSlots; proto.investSlots = function () { const v = o.apply(this, arguments), lv = this.opsLv('data'); return v + (lv >= 3 ? 2 : lv >= 1 ? 1 : 0); }; }
  { const o = proto.investObs; proto.investObs = function () { const v = o.apply(this, arguments), lv = this.opsLv('data'); return v + (lv >= 2 ? 1 : lv < 0 ? -1 : 0); }; }
  { const o = proto.fanMD; if (o) proto.fanMD = function (t) { const v = o.apply(this, arguments); if (t !== this.S.userTeam) return v; const lv = this.opsLv('mkt'); return lv ? v * (1 + 0.006 * lv) : v; }; }
  /* 화면용 */
  proto.opsRows = function () { return Object.keys(OPS).map(k => ({ k, n: OPS[k].n, icon: OPS[k].icon, lv: this.opsLv(k), unit: this.opsUnit(k), cost: r1(this.opsUnit(k) * this.opsLv(k)), eff: OPS[k].eff(this.opsLv(k)), effs: LV.map(l => ({ lv: l, eff: OPS[k].eff(l), cost: r1(this.opsUnit(k) * l) })) })); };
});
