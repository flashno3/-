/* 자금 조달과 장기 투자 승인(로드맵 C). 모든 수치는 ⚠ 게임 설정.
 *  [장기 대출] 한 번에 작년 매출의 10%까지, 잔액 합계 20%까지. 5년 원금 균등 상환 + 잔액 이자 연 4.5%(매 개막 행사 비용).
 *   빌린 해에는 그 금액만큼 약정 예산(지출 한도)과 투자 예산이 늘어난다 → 큰 투자(구장 증설 분담 등)를 약정 초과 없이 할 수 있지만 이후 5년 예산을 잠식.
 *   (참고 사실: 2025 감사보고서 NC 비고 '엔씨소프트 차입 이자비용 16.3억(영업외)' — 구단 차입 자체는 실제로 있다. 이율·한도는 근거 없음)
 *  [장기 투자 승인] 이사회에 3시즌 투자 계획(작년 매출의 15%까지)을 올린다. 승인 확률 = 추가 지원 요청과 같은 규칙(budget.js supportOdds, 1년 몫 기준).
 *   승인되면 3시즌 동안 해마다 1/3씩 약정 예산·투자 예산이 늘어난다. 그해 시설 투자·구장 분담 집행이 1/3의 70%에 못 미치면 시즌 말 신뢰도 −2(용도 미집행).
 *   거절되면 신뢰도 −1. 계획이 끝난 뒤 다시 올릴 수 있다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, clamp, news } = LG.OFFC;
  const r1 = x => Math.round(x * 10) / 10;
  const K = { loanMax: 0.10, loanCap: 0.20, yrs: 5, rate: 0.045, ltMax: 0.15, ltYrs: 3, ltUse: 0.7, ltPen: -2 };
  proto.fundTerms = function () { return Object.assign({}, K); };
  const fy = S => S.phase === 'offseason' ? S.year + 1 : S.year;
  const F = (L, t) => L.S.fin.teams[t || L.S.userTeam];
  proto.loanOut = function (t) { const f = F(this, t); return r1((f.loans || []).reduce((a, l) => a + l.left, 0)); };
  proto.loanPay = function (t, year) { const f = F(this, t); year = year || this.S.year + (this.S.phase === 'offseason' ? 1 : 0); let s = 0; for (const l of f.loans || []) if (l.left > 1e-9 && l.y0 < year) s += Math.min(l.left, l.amt / l.yrs) + l.left * l.rate; return r1(s); };
  proto.loanRoom = function (t) { const f = F(this, t); return r1(Math.max(0, Math.min(f.lastRev * K.loanMax, f.lastRev * K.loanCap - this.loanOut(t)))); };
  proto.loanCheck = function () { const S = this.S; if (!this.finReady()) return '재정 정보가 없습니다.'; if (S.phase !== 'offseason' && S.phase !== 'preseason') return '대출은 오프시즌·개막 전에만 받을 수 있습니다.'; return null; };
  proto.takeLoan = function (amt, t) {
    const S = this.S; t = t || S.userTeam; const e = this.loanCheck(); if (e) return e; amt = r1(+amt); const room = this.loanRoom(t); if (!(amt > 0) || amt > room + 1e-9) return `대출액은 0억 초과, ${room}억 이하입니다(한 번에 작년 매출의 10%, 잔액 합계 20%까지).`;
    const f = F(this, t), y = fy(S); (f.loans = f.loans || []).push({ y0: y, amt, left: amt, yrs: K.yrs, rate: K.rate }); f.boardExtra = r1((f.boardExtra || 0) + amt); (f.fundInv = f.fundInv || {})[y] = r1((f.fundInv[y] || 0) + amt);
    if (t === S.userTeam) news(this, `장기 대출: ${amt}억(${K.yrs}년 원금 균등 상환·연 이자 ${K.rate * 100}%). ${y}시즌 약정 예산·투자 예산 +${amt}억, ${y + 1}년부터 해마다 원리금 상환.`); this.invalidate(); return null;
  };
  /* 개막: 원리금 상환(행사 비용), 장기 투자 승인의 그해 몫 반영 */
  proto._fundSeason = function () {
    const S = this.S; if (!this.finReady()) return;
    for (const t of Object.keys(S.teams)) { const f = S.fin.teams[t]; if (!f) continue; let pay = 0;
      for (const l of f.loans || []) if (l.left > 1e-9 && l.y0 < S.year) { const pr = Math.min(l.left, l.amt / l.yrs); pay += pr + l.left * l.rate; l.left = r1(l.left - pr); }
      if (f.loans) f.loans = f.loans.filter(l => l.left > 1e-9); if (pay) { f.evCost = r1((f.evCost || 0) + pay); if (t === S.userTeam) news(this, `대출 원리금 상환: ${r1(pay)}억(남은 원금 ${this.loanOut(t)}억).`); }
      const P = f.lt; if (P && S.year >= P.y0 && S.year < P.y0 + P.yrs && !(P.done || {})[S.year]) { (P.done = P.done || {})[S.year] = 1; if (S.year !== P.firstY) { f.boardExtra = r1((f.boardExtra || 0) + P.per); (f.fundInv = f.fundInv || {})[S.year] = r1((f.fundInv[S.year] || 0) + P.per); } }
    }
  };
  { const o = proto.newSeasonSetup; proto.newSeasonSetup = function () { const r = o.apply(this, arguments); try { this._fundSeason(); } catch (e) { /* 진행 우선 */ } return r; }; }
  /* 투자 예산 = 기존(허용 적자 × 0.8 × 재량 배수) + 그해 대출·장기 승인 몫 */
  { const o = proto.investBudget; if (o) proto.investBudget = function () { const b = o.apply(this, arguments), f = this.finReady() ? F(this) : null; return f && f.fundInv ? r1(b + (f.fundInv[this._finYear()] || 0)) : b; }; }
  /* 장기 투자 승인 */
  proto.ltCheck = function () { const S = this.S, f = this.finReady() ? F(this) : null; if (!f) return '재정 정보가 없습니다.'; if (S.phase !== 'offseason' && S.phase !== 'preseason') return '장기 투자 승인은 오프시즌·개막 전에만 요청할 수 있습니다.'; const y = fy(S); if (f.lt && y < f.lt.y0 + f.lt.yrs) return `진행 중인 장기 투자 계획이 있습니다(${f.lt.y0}~${f.lt.y0 + f.lt.yrs - 1}).`; if (f.ltAskY === y) return `${y}시즌 장기 투자 승인은 이미 요청했습니다.`; return null; };
  proto.ltMax = function () { return r1(F(this).lastRev * K.ltMax); };
  proto.ltOdds = function (total) { return this.supportOdds ? this.supportOdds(total / K.ltYrs) : { p: 0.3, why: [] }; };
  proto.ltAsk = function (total) {
    const S = this.S, t = S.userTeam, f = F(this), e = this.ltCheck(); if (e) return { ok: false, msg: e }; total = r1(+total); if (!(total > 0) || total > this.ltMax() + 1e-9) return { ok: false, msg: `계획 금액은 0억 초과, ${this.ltMax()}억 이하입니다(작년 매출의 15%).` };
    const y = fy(S), o = this.ltOdds(total), win = rngFor(S.seed, y, 9310).random() < o.p; f.ltAskY = y;
    if (!win) { f.trust = clamp(Math.round((f.trust - 1) * 10) / 10, 0, 100); news(this, `장기 투자 계획 부결: ${total}억(${K.ltYrs}시즌) 계획을 이사회가 승인하지 않았습니다(승인 확률 ${Math.round(o.p * 100)}%, 신뢰도 −1).`); return { ok: true, win: false, msg: '부결 — 신뢰도 −1' }; }
    const per = r1(total / K.ltYrs); f.lt = { y0: y, yrs: K.ltYrs, per, total, firstY: y, done: { [y]: 1 }, miss: [] }; f.boardExtra = r1((f.boardExtra || 0) + per); (f.fundInv = f.fundInv || {})[y] = r1((f.fundInv[y] || 0) + per);
    news(this, `장기 투자 계획 승인: ${y}~${y + K.ltYrs - 1}시즌 해마다 ${per}억(총 ${total}억) — 약정 예산·투자 예산에 더해집니다. 그해 투자 집행이 ${Math.round(per * K.ltUse * 10) / 10}억에 못 미치면 신뢰도 ${K.ltPen}.`); this.invalidate(); return { ok: true, win: true, msg: `승인 — 해마다 +${per}억` };
  };
  /* 시즌 말: 장기 승인 몫 집행 점검(시설 착공·보수·특화 + 구장 분담) */
  proto.ltUsed = function (y, t) { t = t || this.S.userTeam; const I = this._invT ? this._invT(t, false) : null; return r1((I && I.spent ? I.spent[y] || 0 : 0) + (this.stadSpent ? this.stadSpent(y, t) : 0)); };
  { const o = proto._finTrustRule; if (o) proto._finTrustRule = function (t, f) { let d = o.apply(this, arguments); try { const P = f.lt, y = this.S.year; if (t === this.S.userTeam && P && y >= P.y0 && y < P.y0 + P.yrs) { const used = this.ltUsed(y, t); if (used < P.per * K.ltUse - 1e-9) { d += K.ltPen; P.miss.push(y); news(this, `장기 투자 계획 미집행: ${y}시즌 투자 집행 ${used}억 < 승인 몫 ${P.per}억의 70% → 이사회 신뢰도 ${K.ltPen}.`); } } } catch (e) { /* 진행 우선 */ } return d; }; }
  proto.fundInfo = function () { if (!this.finReady()) return null; const S = this.S, f = F(this), y = fy(S); return { loans: (f.loans || []).map(l => Object.assign({}, l)), out: this.loanOut(), room: this.loanRoom(), pay: this.loanPay(), lt: f.lt ? Object.assign({}, f.lt) : null, ltMax: this.ltMax(), ltUsed: f.lt ? this.ltUsed(S.year) : 0, fundY: (f.fundInv || {})[y] || 0, err: this.loanCheck(), ltErr: this.ltCheck(), y }; };
});
