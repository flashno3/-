/* KBO 감독 모드: 감독 계약(기간·계약금·연봉)·재계약 평가·자진 사퇴(몰입 3)
 *  실제 사례(보도): 신임 이범호(KIA, 2024.2) 2년 9억(계약금 3억·연봉 3억), 재계약 이범호(2024.11) 3년 26억(계약금 5억·연봉 5억·옵션 6억),
 *    박진만(삼성, 2025) 2+1년 최대 23억(계약금 5억·연봉 5억), 김원형(두산 신임, 2025.10) 2+1년 20억, 염경엽(LG, 2025.11, 통합우승 2회) 3년 30억(계약금 7억·연봉 21억·인센티브 2억).
 *  ⚠ 게임 설정: 첫 계약 2년(계약금 3·연봉 3), 다른 구단 제의 수락 3년(4·4), 재계약 평가는 계약 마지막 해 시즌 목표 평가 직후 이사회 신뢰도로
 *    70 이상 또는 우승 → 3년(5·5, 우승이면 7·7), 45 이상 → 2년(3·4), 미만 → 재계약 없음(계약 만료 퇴임). 협상 요구(연봉 +1억·1년 더)는 성공 확률 우수 60%·보통 35%, 실패 시 원안 + 신뢰도 −2.
 *    해임되면 남은 계약 기간 연봉을 받는다(잔여 연봉 지급 관행, 금액은 감독 개인 수입으로만 기록). 감독 연봉은 기존 구단 운영비에 포함된 것으로 보고 구단 재정에서 따로 빼지 않는다(재정 수치 불변). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, news, KO0, rngFor, TEAMS } = LG.OFFC;
  const K = { first: { yrs: 2, bonus: 3, sal: 3 }, offer: { yrs: 3, bonus: 4, sal: 4 }, strong: { yrs: 3, bonus: 5, sal: 5 }, champ: { yrs: 3, bonus: 7, sal: 7 }, ok: { yrs: 2, bonus: 3, sal: 4 }, cutStrong: 70, cutOk: 45, askP: { strong: 0.6, ok: 0.35 }, askFail: -2 };
  proto.mgrKTerms = function () { return JSON.parse(JSON.stringify(K)); };
  const total = c => c.bonus + c.sal * c.yrs;
  /* 현재 계약(없으면 게임 시작 구단과 첫 계약을 만든다) */
  proto.mgrK = function () {
    const S = this.S; if (!S.mgrK) { S.mgrK = { hist: [] }; this._mgrKSign(S.userTeam, S.year, K.first, '신임 감독 첫 계약'); }
    const H = S.mgrK.hist; return { hist: H, cur: H[H.length - 1] || null };   /* 현재 계약 = 이력의 마지막(저장·불러오기 뒤에도 같은 객체) */
  };
  proto._mgrKSign = function (t, start, terms, how) {
    const c = { t, start, end: start + terms.yrs - 1, yrs: terms.yrs, bonus: terms.bonus, sal: terms.sal, how, served: [], sev: 0, endHow: null };
    c.total = total(c); this.S.mgrK.hist.push(c); return c;
  };
  proto._mgrKClose = function (why, sevYears) { const c = this.mgrK().cur; if (!c || c.endHow) return; c.endHow = why; c.sev = Math.max(0, sevYears || 0) * c.sal; };
  /* 감독 개인 수입: 계약금 + 지휘한 시즌 연봉 + 해임 시 잔여 연봉 */
  proto.mgrEarnings = function () { const M = this.mgrK(); return M.hist.reduce((a, c) => a + c.bonus + c.sal * c.served.length + c.sev, 0); };
  /* 재계약 전망(마지막 해 이사회 신뢰도 기준) */
  proto._mgrKTier = function (trust, champ) { return champ ? 'champ' : trust >= K.cutStrong ? 'strong' : trust >= K.cutOk ? 'ok' : 'no'; };
  proto.mgrKStatus = function () {
    const S = this.S, M = this.mgrK(), c = M.cur, f = S.fin && S.fin.teams[S.userTeam], tr = f ? f.trust : 50, left = c ? c.end - S.year + (/^(regular_done|post|offseason)/.test(S.phase) ? 0 : 1) : 0;
    return { c, left, last: !!c && c.end === S.year, trust: tr, tier: this._mgrKTier(tr, false), earn: this.mgrEarnings(), hist: M.hist.slice() };
  };
  proto._mgrKOfferTerms = function (tier) { return K[tier] ? Object.assign({}, K[tier]) : null; };
  /* 시즌 종료 평가 직후: 지휘한 시즌 기록 → 해임이면 잔여 연봉 → 마지막 해면 재계약 평가 */
  { const o = proto._seasonReport; proto._seasonReport = function () {
    const r = o.apply(this, arguments);
    try {
      const S = this.S, c = this.mgrK().cur; if (!c || c.t !== S.userTeam) return r;
      if (!c.served.includes(S.year)) c.served.push(S.year);
      if (S.fired && S.fired.year === S.year && !S.fired.done) { this._mgrKClose('해임', c.end - S.year); news(this, `감독 계약 해지 — 남은 ${c.end - S.year}년 연봉 ${c.sal * (c.end - S.year)}억은 구단이 지급합니다.`); return r; }
      if (c.end !== S.year) return r;
      const f = S.fin.teams[S.userTeam], champ = !!(S.post && S.post.champion === S.userTeam), tier = this._mgrKTier(f.trust, champ), base = this._mgrKOfferTerms(tier);
      if (!base) { this._mgrKClose('계약 만료', 0); S.fired = { year: S.year, trust: f.trust, done: false, why: '계약 만료' }; news(this, `감독 계약 만료 — 이사회가 재계약을 제의하지 않았습니다(신뢰도 ${f.trust}, 재계약 기준 ${K.cutOk}).`); return r; }
      const ask = { yrs: base.yrs + 1, bonus: base.bonus, sal: base.sal + 1 }, p = K.askP[tier === 'champ' ? 'strong' : tier];
      this._evAdd({ type: 'mgrk', ttl: 9999, def: 'accept', rec: 'accept', data: { tier, base, ask, p }, title: `${KO0[S.userTeam] || S.userTeam} 감독 재계약 제의`,
        text: `계약 마지막 해가 끝났습니다. 이사회(신뢰도 ${f.trust}${champ ? ', 우승' : ''})가 ${base.yrs}년 총액 ${total(base)}억(계약금 ${base.bonus}억·연봉 ${base.sal}억)을 제의했습니다.`,
        choices: [{ k: 'accept', label: `제의를 받아들인다 (${base.yrs}년 ${total(base)}억)`, hint: `${S.year + 1}~${S.year + base.yrs} 시즌` },
          { k: 'ask', label: `더 요구한다 (${ask.yrs}년 ${total(ask)}억)`, hint: `성공 ${Math.round(p * 100)}% · 실패하면 원안으로 계약하고 신뢰도 ${K.askFail}` },
          { k: 'leave', label: '재계약하지 않고 떠난다', hint: '다른 구단을 골라 새 출발(첫 계약 조건)' }] });
    } catch (e) { /* 진행 우선 */ }
    return r; }; }
  proto._evHooks = proto._evHooks || {};
  proto._evHooks.mgrk = function (e, k) {
    const S = this.S, c = this.mgrK().cur, d = e.data, y = S.year + 1, f = S.fin.teams[S.userTeam];
    if (!c || c.endHow) return '이미 처리됐습니다.';
    if (k === 'leave') { this._mgrKClose('재계약 거절', 0); S.fired = { year: S.year, trust: f.trust, done: false, why: '재계약 거절' }; return '재계약하지 않고 구단을 떠나기로 했습니다. 다음 구단을 고르세요.'; }
    let terms = d.base, msg;
    if (k === 'ask') { if (rngFor(S.seed, S.year, 4300).random() < d.p) { terms = d.ask; msg = '이사회가 요구를 받아들였습니다.'; } else { f.trust = Math.max(0, Math.round((f.trust + K.askFail) * 10) / 10); msg = `이사회가 원안을 고수했습니다(신뢰도 ${K.askFail}).`; } }
    this._mgrKClose('재계약', 0); this._mgrKSign(S.userTeam, y, terms, '재계약');
    return `${msg ? msg + ' ' : ''}${terms.yrs}년 총액 ${total(terms)}억(계약금 ${terms.bonus}억·연봉 ${terms.sal}억, ${y}~${y + terms.yrs - 1})에 재계약했습니다.`;
  };
  /* 다른 구단 제의 수락 → 제의 조건 / 해임·만료·사퇴 뒤 부임 → 첫 계약 조건 */
  { const o = proto._mgrOfferResolve; if (o) proto._mgrOfferResolve = function (e, k) { this._mgrKVia = k === 'accept' ? 'offer' : null; try { return o.apply(this, arguments); } finally { this._mgrKVia = null; } }; }
  { const o = proto.takeOverTeam; proto.takeOverTeam = function (t) {
    const S = this.S, M = this.mgrK(), old = S.userTeam, via = this._mgrKVia, ok = o.apply(this, arguments); if (!ok) return ok;
    try { const c = M.cur; if (c && !c.endHow) this._mgrKClose(via === 'offer' ? '다른 구단 이적' : '해임', via === 'offer' ? 0 : c.end - S.year);
      const start = /^(regular_done|post|offseason)/.test(S.phase) ? S.year + 1 : S.year, terms = via === 'offer' ? K.offer : K.first;
      const nc = this._mgrKSign(t, start, terms, via === 'offer' ? `${KO0[old] || old}에서 이적(제의 수락)` : '새 구단 부임');
      news(this, `${KO0[t] || t} 감독 계약: ${nc.yrs}년 총액 ${nc.total}억(계약금 ${nc.bonus}억·연봉 ${nc.sal}억, ${nc.start}~${nc.end})`); } catch (e) { /* 진행 우선 */ }
    return ok; }; }
  /* 자진 사퇴: 오프시즌(새 시즌 전)에만. 잔여 연봉 없음 */
  proto.mgrResignCheck = function () { const S = this.S; if (S.phase !== 'offseason') return '자진 사퇴는 오프시즌에만 할 수 있습니다.'; if (S.fired && !S.fired.done) return '이미 다음 구단을 고르는 중입니다.'; const c = this.mgrK().cur; if (!c || c.endHow) return '진행 중인 계약이 없습니다.'; return null; };
  proto.mgrResign = function () {
    const err = this.mgrResignCheck(); if (err) return err; const S = this.S, c = this.mgrK().cur, f = S.fin.teams[S.userTeam];
    this._mgrKClose('자진 사퇴', 0); S.fired = { year: S.year, trust: f.trust, done: false, why: '자진 사퇴' };
    if (S.events) for (const e of S.events.list) if (e.status === 'open' && e.type === 'mgrk') { e.status = 'done'; e.result = '자진 사퇴로 종결'; }
    news(this, `${KO0[S.userTeam] || S.userTeam} 감독 자진 사퇴 — 남은 계약(${c.end - S.year}년)은 포기합니다.`); this.invalidate(); return null;
  };
  /* 새 시즌: 열린 재계약 제의는 기본값(수락)으로 처리, 마지막 해 안내 */
  { const o = proto.startNewSeason; proto.startNewSeason = function () {
    try { const S = this.S; if (S.events) for (const e of S.events.list.slice()) if (e.status === 'open' && e.type === 'mgrk') this.resolveEvent(e.id, e.def, true); } catch (e) { /* 진행 우선 */ }
    const r = o.apply(this, arguments);
    try { const S = this.S, c = this.mgrK().cur; if (c && c.end === S.year && c.t === S.userTeam) news(this, `감독 계약 마지막 해 — 시즌 뒤 이사회 신뢰도 ${K.cutStrong} 이상(또는 우승)이면 3년, ${K.cutOk} 이상이면 2년 재계약 제의, 미만이면 계약 만료로 떠납니다.`); } catch (e) { /* 진행 우선 */ }
    return r; }; }
});
