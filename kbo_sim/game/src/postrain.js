/* 포지션 변경 훈련: 우리 구단 타자에게 새 수비 위치를 연습시킨다.
 *  - 훈련 경험(p.px[위치], 경기 환산)은 실전 선발 경험(p.gs)과 더해 포지션 숙련을 정한다(league.js posExp). 15 이상 → 소화 가능.
 *  - 훈련만으로 쌓을 수 있는 경험은 위치당 PX_CAP(25)까지. 주 포지션 전환은 경험 합계 45 이상 + 그 위치 실전 선발 15경기 이상.
 *  - 하루 경험 = 0.1 × 위치 난도 × (어려운→쉬운 위치 1.25) × (내야↔외야 0.8) × 나이 × 수비 코치 보정 × (2군 1.25)
 *  - 시즌(개막 전 포함) 중 매일 쌓이고, 부상 중엔 멈춘다. 새 시즌 캠프 때 훈련 중인 선수는 30일치를 한 번에 얻는다.
 *  - 수비 코치 능력이 높을수록 동시에 훈련할 수 있는 인원이 늘어난다(2~4명). 포수로의 전환은 대상에서 제외.
 *  ⚠ 난도·나이·속도 계수는 게임 가정(ASSUMPTIONS.md '포지션 변경 훈련'). AI 구단은 포지션 훈련을 하지 않는다(실전 출전으로만 적응).
 *  새로 소화 가능이 된 위치의 수비 능력은 실전 적응과 같은 값(범위 44·실책률 리그×1.25)에서 시작한다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { League, clamp } = LG;
  const proto = League.prototype;
  const r2 = v => Math.round(v * 100) / 100;
  const FAM = 15, MAIN = 45, MAIN_GS = 15, PX_CAP = 25, BASE = 0.1, CAMP_DAYS = 30, FARM_MUL = 1.25;
  const TARGETS = ['1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
  const DIFF = { '1B': 1.6, LF: 1.3, RF: 1.3, '3B': 1.0, '2B': 0.9, CF: 0.8, SS: 0.6 };
  const LVL = { C: 7, SS: 6, CF: 5, '2B': 5, '3B': 4, RF: 3, LF: 2, '1B': 1, DH: 0 };
  const IF = new Set(['1B', '2B', '3B', 'SS']), OF = new Set(['LF', 'CF', 'RF']);
  const KO = { C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수', DH: '지명타자' };

  proto.posTrainInfo = function () { return { FAM, MAIN, MAIN_GS, PX_CAP, CAMP_DAYS, targets: TARGETS.slice() }; };
  proto._posTrain = function () { const S = this.S; if (!Array.isArray(S.posTrain)) S.posTrain = []; return S.posTrain; };
  proto.posTrainLimit = function () { const c = this.coachRating ? this.coachRating(this.S.userTeam, 'defense') : 50; return clamp(2 + Math.floor((c - 50) / 12), 2, 4); };
  proto.posTrainList = function () { const S = this.S; return this._posTrain().filter(x => S.players[x.id] && S.players[x.id].team === S.userTeam); };
  proto.posTrainOf = function (id) { return this.posTrainList().find(x => x.id === id) || null; };
  proto._posAgeMul = function (age) { return age <= 24 ? 1.2 : age <= 29 ? 1 : age <= 33 ? 0.8 : 0.6; };
  /* 하루 훈련 경험과 그 구성(화면 설명용) */
  proto.posTrainRate = function (p, to) {
    const from = p.pos, parts = [['위치 난도', DIFF[to] || 1]];
    if ((LVL[from] || 0) > (LVL[to] || 0) && from !== 'DH') parts.push(['더 쉬운 위치로', 1.25]);
    if (from === 'DH' || (IF.has(from) && OF.has(to)) || (OF.has(from) && IF.has(to) && to !== '1B')) parts.push([from === 'DH' ? '수비 공백' : '내야↔외야', 0.8]);
    parts.push([`${p.age}세`, this._posAgeMul(p.age)]);
    const cf = this.trainCoach ? this.trainCoach('B', 'def') : { cf: 1, who: '-' }; parts.push([`수비 코치 ${cf.who}`, cf.cf]);
    if (!p.active) parts.push(['2군 반복 훈련', FARM_MUL]);
    return { v: parts.reduce((a, x) => a * x[1], BASE), parts: parts.map(x => [x[0], r2(x[1])]) };
  };
  /* 한 선수·한 위치의 현재 상태 */
  proto.posTrainState = function (p, to) {
    const gs = (p.gs && p.gs[to]) || 0, px = (p.px && p.px[to]) || 0, exp = gs + px, lv = this.fitLevel(p, to), rate = this.posTrainRate(p, to).v;
    const capLeft = Math.max(0, PX_CAP - px), toFit = lv >= 1 ? 0 : FAM - exp, fitDays = lv >= 1 ? 0 : toFit <= capLeft ? Math.ceil(toFit / rate) : null;
    const canMain = p.pos !== to && exp >= MAIN && gs >= MAIN_GS;
    return { to, gs, px: r2(px), exp: r2(exp), lv, rate: r2(rate), capLeft: r2(capLeft), fitDays, canMain, capped: capLeft <= 0 };
  };
  proto.posTrainCan = function (p, to) {
    const S = this.S; if (!p || p.team !== S.userTeam) return '우리 구단 선수가 아닙니다.'; if (p.type !== 'B') return '타자만 포지션 훈련을 할 수 있습니다.';
    if (!TARGETS.includes(to)) return to === 'C' ? '포수 전환은 포구·투수 리드 등 별도 기술이 필요해 훈련 대상에서 제외됩니다.' : '훈련할 수 없는 위치입니다.';
    if (p.pos === to) return '이미 주 포지션입니다.'; if (((p.px && p.px[to]) || 0) >= PX_CAP) return `훈련으로 익힐 수 있는 만큼(${PX_CAP}) 익혔습니다. 이제 실전 출전으로 경험을 쌓아야 합니다.`;
    return null;
  };
  proto.posTrainStart = function (id, to) {
    const S = this.S, p = S.players[id], err = this.posTrainCan(p, to); if (err) return err;
    const L = this._posTrain(), cur = L.find(x => x.id === id);
    if (!cur && this.posTrainList().length >= this.posTrainLimit()) return `동시에 훈련할 수 있는 인원(${this.posTrainLimit()}명)이 찼습니다. 수비 코치 능력이 높으면 늘어납니다.`;
    if (cur) { cur.to = to; cur.y = S.year; cur.d = S.day; } else L.push({ id, to, y: S.year, d: S.day });
    this._trainLog && this._trainLog(`${p.ko} 포지션 훈련 시작: ${KO[p.pos]} → ${KO[to]}`); return null;
  };
  proto.posTrainStop = function (id) {
    const S = this.S, L = this._posTrain(), i = L.findIndex(x => x.id === id); if (i < 0) return '포지션 훈련 중인 선수가 아닙니다.';
    const x = L.splice(i, 1)[0], p = S.players[id]; if (p && this._trainLog) this._trainLog(`${p.ko} 포지션 훈련 종료(${KO[x.to]})`); return null;
  };
  /* 주 포지션 전환: 경험 합계 45 이상 + 실전 선발 15경기 이상. 예전 주 포지션은 경험대로 소화 가능으로 남는다 */
  proto.posMainChange = function (id, to) {
    const S = this.S, p = S.players[id]; if (!p || p.team !== S.userTeam || p.type !== 'B') return '우리 구단 타자가 아닙니다.';
    const st = this.posTrainState(p, to); if (!st.canMain) return `주 포지션 전환에는 ${KO[to]} 경험 ${MAIN} 이상(현재 ${st.exp})과 실전 선발 ${MAIN_GS}경기 이상(현재 ${st.gs})이 필요합니다.`;
    const old = p.pos; p.pos = to; p.posHist = (p.posHist || []).concat([{ y: S.year, from: old, to }]);
    if (!p.fr[to]) p.fr[to] = { range: 44, err_reg: S.calib.fielding.lg.err[to] * 1.25 };
    const L = this._posTrain(), i = L.findIndex(x => x.id === id && x.to === to); if (i >= 0) L.splice(i, 1);
    this._news && this._news(`${p.ko}, 주 포지션을 ${KO[old] || old}에서 ${KO[to]}(으)로 바꿉니다`); this.invalidate(); return null;
  };
  proto._posGain = function (p, to, v) {
    const S = this.S, px = p.px = p.px || {}, before = this.fitLevel(p, to), add = Math.min(v, PX_CAP - (px[to] || 0)); if (add <= 0) return 0;
    px[to] = Math.round(((px[to] || 0) + add) * 1000) / 1000;
    if (before < 1 && this.fitLevel(p, to) >= 1) {
      if (!p.fr[to]) p.fr[to] = { range: 44, err_reg: S.calib.fielding.lg.err[to] * 1.25 };
      this._news && this._news(`포지션 훈련: ${p.ko}, 이제 ${KO[to]} 수비를 소화할 수 있습니다`);
    }
    this.invalidate(); return add;
  };
  proto._posTrainDay = function () {
    const S = this.S; if (S.phase !== 'regular' && S.phase !== 'preseason') return;
    for (const x of this.posTrainList()) {
      const p = S.players[x.id]; if (this.isInj(p)) continue;
      this._posGain(p, x.to, this.posTrainRate(p, x.to).v);
      if ((p.px[x.to] || 0) >= PX_CAP) { this.posTrainStop(p.id); this._news && this._news(`포지션 훈련: ${p.ko}의 ${KO[x.to]} 훈련이 끝났습니다 — 이제는 실전 출전으로 경험을 쌓아야 합니다`); }
    }
  };
  proto._posCamp = function () {
    for (const x of this.posTrainList()) { const p = this.S.players[x.id]; if (!this.isInj(p)) this._posGain(p, x.to, this.posTrainRate(p, x.to).v * CAMP_DAYS); }
  };
  /* 우리 구단 멀티 포지션 현황: 주 포지션 외에 소화 가능한 위치가 있는 타자 */
  proto.multiPosList = function () {
    return this.players(this.S.userTeam).filter(p => p.type === 'B').map(p => ({ p, alt: ['C'].concat(TARGETS).filter(q => q !== p.pos && this.fitLevel(p, q) >= 1) })).filter(x => x.alt.length);
  };
  { const o = proto._trainDay; proto._trainDay = function () { const r = o ? o.apply(this, arguments) : undefined; this._posTrainDay(); return r; }; }
  { const o = proto._campApply; proto._campApply = function () { const r = o ? o.apply(this, arguments) : undefined; this._posCamp(); return r; }; }
});
