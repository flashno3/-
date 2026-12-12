/* 해외 진출(포스팅·해외 FA)과 복귀(장기 L1). 근거: game/data/abroad_rules_2026.md
 *  [확인된 규칙] 포스팅 = KBO 7시즌 + 구단 허가 · MLB 이적료(보장액 누적 구간) 2,500만$까지 20% · 다음 2,500만$ 17.5% · 초과분 15% · 불발이면 이적료 없음·권리 유지(다음 오프시즌까지 재포스팅 불가)
 *   · 포스팅으로 나간 선수는 원소속 구단으로 복귀 · 해외 FA로 나간 선수는 복귀 때 FA 신분(모든 구단과 협상).
 *  [게임 설정 ⚠] 7시즌 = 데뷔 연도부터 센 시즌 수(1군 등록 145일 기준은 계산하지 않음) · 메이저리그 관심·보장액·계약 기간은 OVR 구간으로 정함(실제 사례 범위 참고:
 *   송성문 약 1,500만$·김하성 2,800만$·이정후 1억1,300만$) · 환율 1달러 = 1,400원 · 해외 시즌 결과(주전/백업/마이너)와 복귀 시점 · 복귀 계약(요구 연봉 4년)
 *   · AI 구단의 포스팅 허가(우승 도전 50%, 그 밖 80%) · 해외 FA 선택 확률. NPB 경로는 이적료 구조 미확인이라 넣지 않음.
 *  해외에 있는 선수: p.team = 'ABR', p.abroad = { y0, from, via, yrs, guar, fee, log } — 성장·노화는 계속(출전 비중 0.75 가정). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, clamp, news, KO0 } = LG.OFFC;
  const r1 = x => Math.round(x * 10) / 10;
  const usd = m => m >= 100 ? `${(m / 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}억 달러` : `${(Math.round(m * 1000) / 10).toLocaleString()}만 달러`;   /* m = 백만 달러 */
  const K = { seasons: 7, krw: 1400, age: 30, tiers: [
    { min: 75, guar: [60, 110], yrs: 6, deal: 0.95, ask: 0.6, star: 0.8 },
    { min: 68, guar: [15, 35], yrs: 4, deal: 0.8, ask: 0.6, star: 0.55 },
    { min: 64, guar: [4, 15], yrs: 2, deal: 0.5, ask: 0.35, star: 0.3 }], allowContend: 0.5, allowOther: 0.8, faAbroad: 0.4, retLen: 4, share: 0.75, reup: 0.6, call: 1, visit: 3, visitCost: 0.5, relMax: 10, relDisc: 0.015, relPri: 5 };
  proto.usdText = usd;
  proto.abroadTerms = function () { return JSON.parse(JSON.stringify(K)); };
  /* MLB 이적료(만 달러): 보장액 누적 구간 */
  proto.postingFee = function (guarM) { const g = guarM; return Math.round(1000 * (Math.min(g, 25) * 0.20 + Math.max(0, Math.min(g, 50) - 25) * 0.175 + Math.max(0, g - 50) * 0.15)) / 1000; };
  proto.feeKRW = function (feeM) { return r1(feeM * 1e6 * K.krw / 1e8); };   /* 억 원 */
  const tierOf = (L, p) => { const o = L.ovr(p); return K.tiers.find(x => o >= x.min) || null; };
  proto.kboSeasons = function (p) { const dh = p.dh || {}, s0 = (p.seasons || []).filter(x => x.t !== 'ABR')[0], y0 = dh.y || (s0 && s0.y) || null; return y0 ? this.S.year - y0 + 1 - ((p.abroadYrs) || 0) : 0; };
  proto.postEligible = function (p) { if (!p || p.foreign || p.retired || !(p.team in this.S.teams) || p.team === 'MIL') return '대상이 아닙니다.'; if (this.kboSeasons(p) < K.seasons) return `KBO ${K.seasons}시즌을 채워야 합니다(지금 ${this.kboSeasons(p)}시즌).`; if (p.noPostY && p.noPostY >= this.S.year) return '올해 포스팅이 불발돼 다음 오프시즌까지 다시 할 수 없습니다.'; if (!tierOf(this, p) || p.age > K.age) return '메이저리그 구단의 관심이 없습니다(나이·기량 기준, 게임 설정).'; return null; };
  proto.abroadList = function () { return Object.values(this.S.players).filter(p => p.team === 'ABR' && p.abroad); };
  const A = L => (L.S.abroad = L.S.abroad || { pend: {}, log: [] });
  /* 오프시즌 시작: 해외 선수 시즌 결과·복귀, 포스팅 요청 */
  proto._abroadYear = function () {
    const S = this.S; if (S.abroadOff) return; const st = A(this);
    for (const p of this.abroadList()) { const a = p.abroad, tr = tierOf(this, p) || K.tiers[2], r = rngFor(S.seed, S.year, 9600, parseInt(p.id.slice(1))).random();
      const res = r < tr.star ? '주전' : r < tr.star + 0.3 ? '백업' : '마이너'; a.log.push({ y: S.year, res }); p.abroadYrs = (p.abroadYrs || 0) + 1;
      if (this._abroadMine(p)) news(this, `해외 소식: ${p.ko}, ${S.year}시즌 ${res === '주전' ? '주전으로 활약' : res === '백업' ? '백업으로 출전' : '마이너리그에서 시즌'}(게임 속 결과) · 해외 ${a.log.length}/${a.yrs}시즌`);
      const n = a.log.length, minors = a.log.slice(-2).every(x => x.res === '마이너') && n >= 2, done = n >= a.yrs, rr = rngFor(S.seed, S.year, 9601, parseInt(p.id.slice(1))).random();
      if (done && a.log.filter(x => x.res === '주전').length * 2 >= n && p.age <= 32 && rr < K.reup) { a.yrs += 3; news(this, `해외 소식: ${p.ko}, 해외 구단과 3년 재계약(게임 속 결과)`); continue; }
      if (done || (minors && rr < 0.5) || p.age >= 36) this._abroadReturn(p);
    }
    for (const t of Object.keys(S.teams)) for (const p of this.players(t)) { if (this.postEligible(p)) continue; const tr = tierOf(this, p), r = rngFor(S.seed, S.year, 9602, parseInt(p.id.slice(1))).random(); if (r >= tr.ask) continue;
      if (t === S.userTeam) this._evAdd({ type: 'posting', ttl: 9999, def: 'deny', rec: 'allow', data: { id: p.id }, title: `${p.ko} 해외 진출(포스팅) 요청`, text: `${p.ko}(${p.age}세, KBO ${this.kboSeasons(p)}시즌) — 메이저리그 도전을 위해 포스팅을 요청했습니다. 허락하면 계약이 성사될 때 이적료가 구단 수입이 되고 선수는 떠납니다(불발이면 남음). 거절하면 선수의 마음이 상합니다.`,
        choices: [{ k: 'allow', label: '포스팅을 허락한다', hint: `계약 성사 시 이적료(보장액 구간별 15~20%) 수입 · 전력 이탈 · 나중에 우리 구단으로 복귀` }, { k: 'deny', label: '남아 달라고 설득한다', hint: '선수 충성도 −4 · 한 달간 의욕 저하' }] });
      else { const ok = rngFor(S.seed, S.year, 9603, parseInt(p.id.slice(1))).random() < ((this.aiStyle ? this.aiStyle(t) : 'balance') === 'contend' ? K.allowContend : K.allowOther); if (ok) st.pend[p.id] = { t, y: S.year }; }
    }
  };
  proto._evHooks = proto._evHooks || {};
  proto._evHooks.posting = function (e, k) { const S = this.S, p = S.players[e.data.id]; if (!p) return '대상 선수가 없습니다.'; if (k === 'allow') { A(this).pend[p.id] = { t: S.userTeam, y: S.year }; return `${p.ko}의 포스팅을 허락했습니다. 계약 협상 결과는 재계약 마감 때 나옵니다.`; }
    p.loyAdj = clamp((p.loyAdj || 0) - 4, -15, 15); p.mood = { v: -1, until: S.day + 30 }; return `${p.ko}에게 남아 달라고 했습니다(충성도 −4).`; };
  proto.requestPosting = function (id) { const S = this.S, p = S.players[id]; if (S.phase !== 'offseason') return '포스팅은 오프시즌에만 할 수 있습니다.'; if (!p || p.team !== S.userTeam) return '우리 선수만 포스팅할 수 있습니다.'; const e = this.postEligible(p); if (e) return e; if (A(this).pend[id]) return '이미 포스팅 중입니다.'; A(this).pend[id] = { t: S.userTeam, y: S.year, mine: true }; news(this, `${p.ko} 포스팅 공시 요청(구단 결정)`); this.invalidate(); return null; };
  /* 재계약 마감(30일 협상 끝): 포스팅 결과 · 해외 FA */
  proto._abroadResolve = function () {
    const S = this.S, st = A(this); if (S.abroadOff) return;
    for (const id of Object.keys(st.pend)) { const q = st.pend[id], p = S.players[id]; delete st.pend[id]; if (!p || p.team !== q.t) continue; const tr = tierOf(this, p); const r = rngFor(S.seed, S.year, 9604, parseInt(id.slice(1)));
      if (!tr || r.random() >= tr.deal) { p.noPostY = S.year + 1; news(this, `포스팅 불발: ${p.ko}(${KO0[q.t] || q.t}) — 계약 없이 잔류, 다음 오프시즌까지 재포스팅 불가`); st.log.push({ y: S.year, id, t: q.t, ok: false }); continue; }
      const guar = Math.round(tr.guar[0] + r.random() * (tr.guar[1] - tr.guar[0])), fee = this.postingFee(guar), krw = this.feeKRW(fee);
      this.removeFromTeam(q.t, id); p.team = 'ABR'; p.active = false; p.abroad = { y0: S.year + 1, from: q.t, via: 'posting', yrs: tr.yrs, guar, fee, log: [] };
      const f = S.fin && S.fin.teams[q.t]; if (f) f.evRev = r1((f.evRev || 0) + krw);
      st.log.push({ y: S.year, id, t: q.t, ok: true, guar, fee, krw }); news(this, `포스팅 성사: ${p.ko}(${KO0[q.t] || q.t}) 메이저리그 ${tr.yrs}년 보장 ${usd(guar)}(게임 속 계약) — 원소속 구단 이적료 ${usd(fee)}(약 ${krw}억 원)`);
      if (this._lnews) this._lnews(`${p.ko} 메이저리그 진출 — ${KO0[q.t] || q.t} 이적료 약 ${krw}억 원`);
    }
    for (const id of (S.fa || []).slice()) { const p = S.players[id]; if (!p || p.foreign || !p.faInfo || !p.faInfo.grade || p.age > K.age) continue; const tr = tierOf(this, p); if (!tr) continue;
      if (rngFor(S.seed, S.year, 9605, parseInt(id.slice(1))).random() >= K.faAbroad * tr.deal) continue; const r = rngFor(S.seed, S.year, 9606, parseInt(id.slice(1))), guar = Math.round(tr.guar[0] + r.random() * (tr.guar[1] - tr.guar[0]));
      S.fa = S.fa.filter(x => x !== id); const from = p.faInfo.from; p.team = 'ABR'; p.active = false; p.abroad = { y0: S.year + 1, from, via: 'fa', yrs: tr.yrs, guar, fee: 0, log: [] };
      st.log.push({ y: S.year, id, t: from, ok: true, guar, fee: 0, fa: true }); news(this, `해외 FA: ${p.ko}(전 ${KO0[from] || from}) 메이저리그 ${tr.yrs}년 ${usd(guar)}(게임 속 계약) — FA라 이적료 없음`); }
    if (st.log.length > 60) st.log.splice(0, st.log.length - 60);
  };
  /* 복귀: 포스팅 → 원소속 구단, 해외 FA → FA 시장 */
  proto._abroadReturn = function (p) {
    const S = this.S, a = p.abroad, t = a.from, rel = a.rel || 0, ask0 = this.askSalary(p), ask = a.via === 'posting' && t === S.userTeam && rel > 0 ? r1(Math.max(this.minSal ? this.minSal() : 0.3, ask0 * (1 - K.relDisc * rel))) : ask0; p.abroadDone = (p.abroadDone || []).concat([{ y0: a.y0, y1: S.year, via: a.via, log: a.log }]); delete p.abroad;
    if (a.via === 'posting' && S.teams[t]) {
      if (t === S.userTeam) { p.team = 'FA'; p.active = false; p.faInfo = { from: t, grade: null, prev: p.contract ? p.contract.salary : 0, ret: true }; p.retHold = t;
        this._evAdd({ type: 'abroadret', ttl: 9999, def: 'sign', rec: 'sign', data: { id: p.id, ask }, title: `${p.ko} 국내 복귀`, text: `해외에서 ${a.log.length}시즌을 마친 ${p.ko}(${p.age}세), 국내로 돌아옵니다. 포스팅으로 나갔던 선수라 우리 구단으로 복귀합니다(규정). 요구 조건: ${K.retLen}년 연봉 ${ask}억.`,
          choices: [{ k: 'sign', label: `${K.retLen}년 ${ask}억에 복귀 계약`, hint: '해외 경험을 쌓은 프랜차이즈 선수의 귀환' }, { k: 'pass', label: '복귀 권리를 포기한다', hint: '선수는 FA로 다른 구단과 계약할 수 있습니다(게임 설정) · 팬 반발' }] });
        news(this, `해외 복귀: ${p.ko}, 국내 복귀 결정 — 우리 구단과 복귀 협상`); return; }
      this._abroadSign(t, p, ask); news(this, `해외 복귀: ${p.ko}, 원소속 ${KO0[t] || t}와 ${K.retLen}년 ${ask}억 계약`); return;
    }
    if (rel >= K.relPri && S.teams[S.userTeam]) {   // 해외 FA 출신이라도 교류를 이어 온 구단에 먼저 연락(⚠ 게임 설정)
      p.team = 'FA'; p.active = false; p.faInfo = { from: t, grade: null, prev: p.contract ? p.contract.salary : 0, ret: true }; p.retHold = S.userTeam;
      this._evAdd({ type: 'abroadret', ttl: 9999, def: 'sign', rec: 'sign', data: { id: p.id, ask }, title: `${p.ko} 국내 복귀 — 우리 구단에 먼저 연락`, text: `해외에서 ${a.log.length}시즌을 마친 ${p.ko}(${p.age}세)이(가) 국내로 돌아옵니다. 해외 FA로 나가 원래는 모든 구단과 협상할 수 있지만, 그동안 교류를 이어 온 우리 구단에 먼저 연락해 왔습니다. 요구 조건: ${K.retLen}년 연봉 ${ask}억.`,
        choices: [{ k: 'sign', label: `${K.retLen}년 ${ask}억에 계약`, hint: '교류의 결실' }, { k: 'pass', label: '정중히 사양한다', hint: '선수는 FA 시장으로 갑니다' }] });
      news(this, `해외 복귀: ${p.ko}(해외 FA 출신), 교류해 온 우리 구단과 먼저 협상`); return; }
    p.team = 'FA'; p.active = false; p.faInfo = { from: t, grade: null, prev: p.contract ? p.contract.salary : 0, ret: true }; (S.fa = S.fa || []).includes(p.id) || S.fa.push(p.id); p.contract = { salary: ask, years: 1 };
    news(this, `해외 복귀: ${p.ko}(해외 FA 출신), FA 신분으로 국내 복귀 — 모든 구단과 협상 가능`);
  };
  proto._abroadSign = function (t, p, ask) { const S = this.S; S.fa = (S.fa || []).filter(x => x !== p.id); delete p.retHold; p.team = t; p.active = false; S.teams[t].ids.push(p.id); p.contract = { salary: ask, years: K.retLen }; if (t === S.userTeam) p.myFrom = { y: S.year, how: '해외 복귀' }; this.invalidate(); };
  proto._evHooks.abroadret = function (e, k) { const S = this.S, p = S.players[e.data.id]; if (!p || p.retHold !== S.userTeam) return '이미 처리됐습니다.';
    if (k === 'sign') { this._abroadSign(S.userTeam, p, e.data.ask); return `${p.ko} 복귀 계약(${K.retLen}년 ${e.data.ask}억).`; }
    delete p.retHold; (S.fa = S.fa || []).includes(p.id) || S.fa.push(p.id); p.contract = { salary: e.data.ask, years: 1 }; if (p.faInfo && p.faInfo.from !== S.userTeam) return `${p.ko}의 제안을 사양했습니다 — FA 시장으로.`; const f = S.fin && S.fin.teams[S.userTeam]; if (f && f.fl !== undefined) f.fl = Math.max(55, r1(f.fl - 3)); else if (f) f.fl = 97;
    return `${p.ko}의 복귀 권리를 포기했습니다 — FA 시장으로(팬 충성도 지수 −3).`; };
  { const o = proto.startOffseason; proto.startOffseason = function () { const r = o.apply(this, arguments); try { this._abroadYear(); } catch (e) { /* 진행 우선 */ } return r; }; }
  { const o = proto.finishContracts; proto.finishContracts = function () { try { for (const e of (this.S.events && this.S.events.list) || []) if (e.status === 'open' && (e.type === 'posting' || e.type === 'abroadret')) this.resolveEvent ? this.resolveEvent(e.id, e.def, true) : null; } catch (e) { /* 진행 우선 */ }
    const r = o.apply(this, arguments); try { this._abroadResolve(); } catch (e) { /* 진행 우선 */ } return r; }; }
  { const o = proto.playShare; if (o) proto.playShare = function (p) { return p && p.team === 'ABR' ? K.share : o.apply(this, arguments); }; }
  /* 교류(⚠ 게임 설정): 우리 출신(포스팅·해외 FA) 또는 해외 FA로 나간 선수에게 시즌마다 한 번 안부 연락(무료, 관계 +1) 또는 현지 방문·선물(0.5억, +3).
   *  효과: 포스팅 복귀 선수는 복귀 요구 연봉이 관계 1당 1.5% 낮아짐(최대 15%), 해외 FA 출신은 관계 5 이상이면 복귀 때 우리 구단과 먼저 협상. */
  proto._abroadMine = function (p) { const a = p && p.abroad; return !!a && (a.from === this.S.userTeam || (a.rel || 0) > 0); };
  proto.abroadCanContact = function (p) { const a = p && p.abroad; if (!a || p.team !== 'ABR') return '해외에서 뛰는 선수가 아닙니다.'; if (a.via === 'posting' && a.from !== this.S.userTeam) return '다른 구단의 포스팅 선수는 원소속 구단으로 복귀합니다(교류 대상 아님).'; if (a.cY === this.S.year) return '올 시즌에는 이미 연락했습니다.'; if ((a.rel || 0) >= K.relMax) return '이미 관계가 최고입니다.'; return null; };
  proto.abroadContact = function (id, kind) { const S = this.S, p = S.players[id], e = this.abroadCanContact(p); if (e) return e; const a = p.abroad, visit = kind === 'visit';
    if (visit) { const f = S.fin && S.fin.teams[S.userTeam]; if (f) f.evCost = r1((f.evCost || 0) + K.visitCost); }
    a.rel = Math.min(K.relMax, (a.rel || 0) + (visit ? K.visit : K.call)); a.cY = S.year; (a.cLog = a.cLog || []).push({ y: S.year, k: visit ? 'visit' : 'call' });
    news(this, visit ? `교류: ${p.ko}의 해외 구단을 찾아 응원하고 선물을 전했습니다(${K.visitCost}억) — 관계 ${a.rel}/${K.relMax}` : `교류: ${p.ko}에게 안부를 전했습니다 — 관계 ${a.rel}/${K.relMax}`); this.invalidate(); return null; };
  proto.abroadReturnInfo = function (p) { const a = p && p.abroad; if (!a) return null; const end = a.y0 + a.yrs - 1;   // 계약 마지막 시즌 → 그 시즌이 끝난 오프시즌에 복귀(해외 재계약·조기 복귀로 달라질 수 있음)
    return { end, back: end + 1, played: a.log.length, left: Math.max(0, a.yrs - a.log.length), rel: a.rel || 0, relMax: K.relMax, can: this.abroadCanContact(p), via: a.via, from: a.from }; };
  proto.abroadInfo = function () { const S = this.S, t = S.userTeam; return { out: this.abroadList().map(p => Object.assign({ id: p.id, name: p.ko, age: p.age, from: p.abroad.from, via: p.abroad.via, yrs: p.abroad.yrs, y0: p.abroad.y0, guar: p.abroad.guar, fee: p.abroad.fee, log: p.abroad.log.slice(), mine: p.abroad.from === t }, this.abroadReturnInfo(p))),
    elig: this.players(t).filter(p => !p.foreign && this.kboSeasons(p) >= K.seasons - 1 && tierOf(this, p)).map(p => ({ id: p.id, name: p.ko, age: p.age, ovr: this.ovr(p), seasons: this.kboSeasons(p), err: this.postEligible(p), pend: !!A(this).pend[p.id] })), log: A(this).log.slice(-10) }; };
});
