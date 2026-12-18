/* 예산 약정과 집행 평가(투자 심화 1-a).
 *  [왜 손익이 아닌가] KBO 구단의 영업손익은 모기업·계열사 광고·후원 매출 규모에 따라 0 근처로 맞춰지는 구조라 경영 성과 지표로 보기 어렵다.
 *   (그 이유로 흔히 세무·회계 정책이 거론되지만 구단별로 공식 확인된 사실이 아니므로 게임 규칙의 근거로 쓰지 않는다 — 화면에는 '해석'으로만 소개)
 *  [사실로 쓰는 값] 2025 감사보고서 금액: 매출, 특수관계자(모기업·계열사) 매출 비중(= 모기업·계열사 광고·후원 수입), 영업비용 구성.
 *  [약정 예산] 시즌 지출 한도 = 자체 수입(입장·중계 분배·MD 등·행사·포스트시즌 배당) + 모기업·계열사 광고·후원 약정 + 이사회 승인 적자 한도(기존 허용 적자) + 추가 승인(boardExtra).
 *  [평가] 약정 안 운영 +1 · 초과 −6 · 자체 수입 비중이 전년보다 1%p 이상 오르면 +1(수익화 보상). 손익이 흑자인지 적자인지는 보지 않는다.
 *  [재량 예산] 투자 착공 예산(허용 적자의 80%)에 자체 수입 비중 변화 배수 clamp(1 + 3×(현재 − 시작), 0.7, 1.5)를 곱한다 — 수익화가 될수록 이사회가 재량을 넓힌다.
 *  [추가 지원 요청] 연 1회(오프시즌·개막 전). 승인 확률은 게임 안 상태로만: 기본 0.35 + 직전 시즌 순위(5위 이내 +0.15, 8위 이하 −0.10) + 관중 추세(+0.10)
 *     − 예산 초과 이력(최근 3시즌 1회당 −0.15) + 리빌딩 계약 중(+0.10) − 요청 규모(작년 매출 대비 비율 × 3), 0.05~0.85. 승인 → 올해 추가 승인 예산, 거절 → 신뢰도 −1.
 *     + 기존 계약 사유(+0.30 × 부족분 비율): FA 시장이 열린 시점(새 게임 시작·오프시즌 FA 개장)의 FA 여유자금 부족분 = 이사회가 이미 승인한 계약으로 생긴 부족분.
 *       요청액 중 min(그 시점 부족분, 지금 부족분)만큼만 가산되므로 그 뒤 감독이 FA·트레이드로 만든 적자에는 붙지 않고, 부족분을 0으로 되돌리는 데까지만 돕는다.
 *     10개 구단에 같은 규칙(현재 요청 주체는 감독 구단). 모든 수치는 ⚠ 게임 설정. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, clamp, news, KO0 } = LG.OFFC;
  const r1 = x => Math.round(x * 10) / 10, LOSS = 0.03;
  const K = { inside: 1, over: -6, selfUp: 1, selfStep: 0.01, autoK: 3, autoMin: 0.7, autoMax: 1.5, askMax: 0.08, askBase: 0.35, askContract: 0.30 };
  proto.budgetTerms = function () { return Object.assign({}, K); };
  /* 자체 수입 비중(구단별 시작값 = 1 − 2025 감사보고서 특수관계자 매출 비중) */
  proto.selfRatio0 = function (t) { const f = this.S.fin.teams[t]; return f.self0 !== undefined ? f.self0 : (f.self0 = Math.round((1 - (f.par || 0.3)) * 1000) / 1000); };
  proto.selfRatioPrev = function (t) { const f = this.S.fin.teams[t]; return f.selfPrev !== undefined ? f.selfPrev : this.selfRatio0(t); };
  /* 올해 약정 예산(진행 중 예상치) */
  proto.budgetPlan = function (t) {
    t = t || this.S.userTeam; const f = this.S.fin.teams[t]; if (!f) return null; const v = this.finPreview(t);
    const self = v.gate + v.other + v.bc + v.ev, par = v.par, allow = this.finAllowed(t), extra = f.boardExtra || 0, env = self + par + allow + extra, spend = v.pay + v.opex + v.evc + v.cbt;
    return { self: r1(self), par: r1(par), allow: r1(allow), extra: r1(extra), env: r1(env), spend: r1(spend), room: r1(env - spend), ok: spend <= env + 1e-9, ratio: self + par > 0 ? self / (self + par) : 0, ratio0: this.selfRatio0(t), ratioPrev: this.selfRatioPrev(t), parKnown: !!f.parKnown };
  };
  /* 재정 평가(off_finance.settleFinance 에서 호출): 손익(op) 대신 약정 예산 집행 */
  proto._finTrustRule = function (t, f, op, v, div, bonus) {
    const allow = f.lastRev * LOSS * (0.5 + f.trust / 100), extra = f.boardExtra || 0, over = -(op + allow + extra);   // 지출 − 약정 = −(손익 + 승인 적자 + 추가 승인)
    const self = v.gate + v.other + v.bc + v.ev + (div || 0), par = v.par + (bonus || 0), ratio = self + par > 0 ? self / (self + par) : 0, prev = this.selfRatioPrev(t);
    const d1 = over > 1e-9 ? K.over : K.inside, d2 = ratio - prev >= K.selfStep ? K.selfUp : 0;
    (this._finEv = this._finEv || {})[t] = { over: r1(over), env: r1(op + allow + extra + 0), ratio: Math.round(ratio * 1000) / 1000, prev: Math.round(prev * 1000) / 1000, d1, d2 };
    f.selfPrev = Math.round(ratio * 1000) / 1000;
    if (over > 1e-9) { const h = f.overHist = (f.overHist || []).concat([this.S.year]); if (h.length > 6) h.shift(); }
    return d1 + d2;
  };
  { const o = proto.settleFinance; proto.settleFinance = function () { this._finEv = {}; const r = o.apply(this, arguments); try { const row = this.S.fin.hist[this.S.fin.hist.length - 1]; if (row && row.year === this.S.year) for (const t in this._finEv) if (row.teams[t]) Object.assign(row.teams[t], { bud: this._finEv[t] }); } catch (e) { /* 진행 우선 */ } return r; }; }
  /* 투자 재량 예산: 자체 수입 비중 변화 배수 */
  proto.autonomyMult = function (t) { t = t || this.S.userTeam; const f = this.S.fin && this.S.fin.teams[t]; if (!f) return 1; return clamp(1 + K.autoK * (this.selfRatioPrev(t) - this.selfRatio0(t)), K.autoMin, K.autoMax); };
  { const o = proto.investBudget; if (o) proto.investBudget = function () { return Math.round(o.apply(this, arguments) * this.autonomyMult() * 10) / 10; }; }
  /* 추가 지원 요청 */
  proto.supportOdds = function (amt, t) {
    t = t || this.S.userTeam; const S = this.S, f = S.fin.teams[t], h = S.fin.hist || [], last = h.length ? h[h.length - 1].teams[t] : null, prev = h.length > 1 ? h[h.length - 2].teams[t] : null, why = [];
    let p = K.askBase; why.push(`기본 ${Math.round(K.askBase * 100)}%`);
    if (last && last.rank) { const dr = last.rank <= 5 ? 0.15 : last.rank >= 8 ? -0.10 : 0; if (dr) { p += dr; why.push(`직전 시즌 ${last.rank}위 ${dr > 0 ? '+' : ''}${Math.round(dr * 100)}%p`); } }
    if (last && prev && last.att && prev.att && last.att > prev.att) { p += 0.10; why.push('관중 증가 +10%p'); }
    const ov = (f.overHist || []).filter(y => y >= S.year - 2).length; if (ov) { p -= 0.15 * ov; why.push(`최근 3시즌 예산 초과 ${ov}회 −${15 * ov}%p`); }
    if (this.rebuildOn && (this.rebuildOn(S.year) || this.rebuildOn(S.year + 1))) { p += 0.10; why.push('리빌딩 계약 +10%p'); }
    const sz = amt / Math.max(1, f.lastRev); p -= sz * 3; why.push(`요청 규모(작년 매출의 ${(sz * 100).toFixed(1)}%) −${Math.round(sz * 300)}%p`);
    const cs = this.supportContractShort(t); if (cs > 0 && amt > 0) { const cover = Math.min(cs, amt), b = K.askContract * cover / amt; p += b; why.push(`기존 계약으로 인한 부족분 ${r1(cover)}억 +${Math.round(b * 100)}%p`); }
    return { p: clamp(p, 0.05, 0.85), why, max: r1(f.lastRev * K.askMax), contractShort: cs };
  };
  const seasonKey = S => S.phase === 'offseason' ? S.year + 1 : S.year;
  proto._supportSnap = function () {   // FA 시장이 열릴 때(감독이 새 계약을 맺기 전) 내 구단 FA 여유자금 부족분을 기록
    const S = this.S, t = S.userTeam, f = S.fin && S.fin.teams && S.fin.teams[t]; if (!f || !this.faRoom) return;
    try { f.shortOpen = { y: seasonKey(S), v: r1(Math.max(0, -this.faRoom(t))) }; } catch (e) { /* 진행 우선 */ }
  };
  proto.supportContractShort = function (t) {   // 기존 계약 사유가 붙는 금액 = min(FA 개장 시점 부족분, 지금 부족분)
    t = t || this.S.userTeam; const S = this.S, f = S.fin && S.fin.teams[t]; if (t !== S.userTeam || !f || !f.shortOpen || f.shortOpen.y !== seasonKey(S)) return 0;
    return r1(Math.max(0, Math.min(f.shortOpen.v, -this.faRoom(t))));
  };
  { const o = proto.openFAMarket; if (o) proto.openFAMarket = function () { const r = o.apply(this, arguments); if (this.S.phase === 'offseason') this._supportSnap(); return r; }; }
  { const oc = LG.League.create; LG.League.create = function () { const L = oc.apply(this, arguments); if (L && L._supportSnap) L._supportSnap(); return L; }; }
  proto.supportAskCheck = function () {
    const S = this.S, f = S.fin && S.fin.teams[S.userTeam]; if (!f) return '재정 정보가 없습니다.';
    if (S.phase !== 'offseason' && S.phase !== 'preseason') return '추가 지원 요청은 오프시즌·개막 전에만 할 수 있습니다.';
    const key = S.phase === 'offseason' ? S.year + 1 : S.year; if (f.askY === key) return `${key}시즌 지원 요청은 이미 했습니다(연 1회).`; return null;
  };
  proto.supportAsk = function (amt) {
    const S = this.S, t = S.userTeam, f = S.fin.teams[t], e = this.supportAskCheck(); if (e) return { ok: false, msg: e };
    const o = this.supportOdds(amt, t); amt = r1(amt); if (!(amt > 0) || amt > o.max) return { ok: false, msg: `요청액은 0억 초과, 작년 매출의 ${Math.round(K.askMax * 100)}%(${o.max}억) 이하입니다.` };
    const key = S.phase === 'offseason' ? S.year + 1 : S.year; f.askY = key; const win = rngFor(S.seed, key, 9300).random() < o.p;
    const rec = { y: key, amt, p: Math.round(o.p * 100), ok: win }; (f.askHist = f.askHist || []).push(rec); if (f.askHist.length > 10) f.askHist.shift();
    if (win) { f.boardExtra = r1((f.boardExtra || 0) + amt); news(this, `추가 지원 승인: 모기업·이사회가 ${key}시즌 운영 예산 ${amt}억 증액을 승인했습니다(승인 확률 ${rec.p}%).`); return { ok: true, win, msg: `승인 — 올해 약정 예산 +${amt}억` }; }
    f.trust = clamp(Math.round((f.trust - 1) * 10) / 10, 0, 100); news(this, `추가 지원 거절: ${amt}억 증액 요청이 받아들여지지 않았습니다(승인 확률 ${rec.p}%, 이사회 신뢰도 −1).`);
    return { ok: true, win, msg: `거절 — 이사회 신뢰도 −1` };
  };
});
