/* 단장 위임(장기 2단계): 감독이 원하는 분야만 단장(구단 프런트)에게 맡긴다 — 반복 업무 피로와 '덜 챙기면 무너지는' 악순환을 줄인다.
 *  분야: 재계약(resign) · 외국인·아시아쿼터(foreign) · FA 영입(fa) · 드래프트(draft) · 로스터 정리(roster). 성향: 윈나우(win) · 균형(bal) · 리빌딩(rebuild).
 *  원칙 ① 단장은 감독이 화면에서 보는 정보로만 판단한다(국내 선수 OVR·WAR, 가상 외국인은 스카우트 추정 fEst, 드래프트는 빅보드) — 숨은 실제 능력을 보지 않는다.
 *       ② 기존 절차(resign·signFA·draftAutoRest)를 그대로 호출한다 — 예산·경쟁균형세·외국인 상한·FA 경쟁 입찰 규칙이 똑같이 적용된다.
 *       ③ 모든 결정은 이유와 함께 단장 보고서(S.gm.log)에 남긴다. 위임하지 않으면(기본) 아무것도 바뀌지 않는다.
 *  기준값(⚠ 게임 설정): 재계약 기준선 = 우리 국내 선수 상위 26번째 OVR(윈나우 −2, 36세 이상 +3, 리빌딩은 31세 이상 +4·26세 이하 −4, 그 밖 24세 이하 −3), 외국인 유지 = 다른 구단 외국인 평균 OVR −2(윈나우 −3), FA 목표 수 윈나우 5·균형 3·리빌딩 2(예산 안, FA 개장·마감 두 번) + 연봉 하한 미달 보강 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, ROSTER_MAX, KO0 } = LG.OFFC;
  const AREAS = { resign: '재계약', foreign: '외국인·아시아쿼터', fa: 'FA 영입', draft: '드래프트', roster: '로스터 정리', active: '1군 엔트리(개막 재편)' }, STYLES = { win: '윈나우', bal: '균형', rebuild: '리빌딩' };
  proto.gmAreas = function () { return AREAS; }; proto.gmStyles = function () { return STYLES; };
  proto.gm = function () { const S = this.S; return S.gm || { on: {}, style: 'bal', log: [] }; };
  proto._gmObj = function () { const S = this.S; return S.gm || (S.gm = { on: {}, style: 'bal', log: [] }); };
  proto.gmOn = function (k) { const g = this.S.gm; return !!(g && g.on && g.on[k]); };
  proto.setGm = function (k, v) { const g = this._gmObj(); if (k === 'style') { if (!STYLES[v]) return '알 수 없는 성향입니다.'; g.style = v; return null; } if (!AREAS[k]) return '알 수 없는 분야입니다.'; g.on[k] = !!v; return null; };
  proto._gmLog = function (area, text) { const S = this.S, g = this._gmObj(), y = S.phase === 'offseason' || area === 'draft' ? S.year + 1 : S.year; let e = g.log.find(x => x.y === y); if (!e) { e = { y, items: [] }; g.log.unshift(e); g.log.sort((a, b) => b.y - a.y); if (g.log.length > 6) g.log.length = 6; }   /* 9월 드래프트는 그 신인이 뛸 해(다음 오프시즌 보고서)로 묶는다 */ e.items.push({ area, text }); if (e.items.length > 60) e.items.shift(); };
  proto.gmReport = function (y) { const g = this.gm(); return y === undefined ? (g.log[0] || null) : (g.log.find(e => e.y === y) || null); };
  const top26 = (L, t) => { const a = L.players(t).filter(p => !p.foreign).map(p => L.ovr(p)).sort((x, y) => y - x); return a[Math.min(25, a.length - 1)] || 40; };
  /* 같은 등급(일반/아시아쿼터) 다른 구단 외국인 평균 OVR. V329: 예전에는 두 등급을 섞어 평균(약 60)을 냈다 → 아시아쿼터(평균 약 48)는 58 이상이어야 재계약돼 사실상 매년 교체됐고, 일반 외국인 기준은 낮아졌다(AI는 V326부터 등급별) */
  const lgForeignAvg = (L, t, aq) => { const a = []; for (const u of Object.keys(L.S.teams)) if (u !== t) for (const p of L.foreignOf(u)) if (!!p.aq === !!aq) a.push(L.ovr(p)); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : (aq ? 45 : 58); };
  const VIS_SD = 0.5;   /* V329 보수적 선택(⚠ 게임 설정): 후보 순서 = 추정치 − 0.5 × 추정 오차. 오차가 큰 추정치 중 최고값을 고르면 과대평가된 선수를 잡는다(측정: 위임 구단 아시아쿼터 제시 때 추정 − 실제 +10.6, AI +5.9). 스카우트 관찰이 쌓이면 오차가 줄어 자연히 덜 깎인다 */
  const vis = (L, p) => { const e = L.fEst ? L.fEst(p) : { exact: true, o: L.ovr(p) }; return e.exact ? e.o : e.o - VIS_SD * (e.sd || 0); };   // 감독에게 보이는 능력(가상 외국인은 스카우트 추정)

  /* ① 재계약: 오프시즌 시작 직후 만료 명단에서 결정(외국인은 외국인 분야가 켜져 있으면 그쪽 기준) */
  proto._gmResign = function () {
    const S = this.S, off = S.off, t = S.userTeam; if (!off || !off.rep) return; const st = this.gm().style, cut = top26(this, t) - (st === 'win' ? 2 : 0), fAvg = { g: lgForeignAvg(this, t, false), a: lgForeignAvg(this, t, true) };
    for (const id of off.rep.expiring.slice()) {
      const p = S.players[id]; if (!p) continue; const o = this.ovr(p);
      if (p.foreign) { if (!this.gmOn('foreign')) continue; const need = (p.aq ? fAvg.a : fAvg.g) - (st === 'win' ? 3 : 2), ask = this.askSalary(p), cap = this.foreignCap ? this.foreignCap(p, t) : ask;
        { const to = this.tOptDue && this.tOptDue(p); if (to) { if (o >= need) { const e = this.tOptExercise(id); this._gmLog('foreign', e ? `${p.ko} 구단 옵션 행사 실패: ${e}` : `${p.ko} 구단 옵션 행사(${to.sal}억, OVR ${o} ≥ 기준 ${need.toFixed(0)})`); if (!e) continue; } else this._gmLog('foreign', `${p.ko} 구단 옵션 포기(OVR ${o} < 기준 ${need.toFixed(0)}, 바이아웃 ${to.buy}억)`); } }   /* 1+1 옵션: 재계약 기준과 같은 기준으로 행사 */
        if (o >= need && ask <= cap + 1e-9 && p.age <= 35) { const e = this.resign(id); this._gmLog('foreign', e ? `${p.ko} 재계약 실패: ${e}` : `${p.ko} 재계약(OVR ${o} ≥ 기준 ${need.toFixed(0)})`); }
        else this._gmLog('foreign', `${p.ko} 재계약 안 함(OVR ${o}${o < need ? ` < 다른 구단 ${p.aq ? '아시아쿼터' : '일반 외국인'} 평균 기준 ${need.toFixed(0)}` : ''}${ask > cap + 1e-9 ? ' · 연봉 상한 초과' : ''}${p.age > 35 ? ' · 36세 이상' : ''}) → 시장에서 교체`); continue; }
      if (!this.gmOn('resign')) continue;
      let need = cut + (p.age >= 36 ? 3 : 0); if (st === 'rebuild') need += p.age >= 31 ? 4 : p.age <= 26 ? -4 : 0; else if (p.age <= 24) need -= 3;   /* 36세 이상은 기준선 +3 */
      const ask = this.resignAsk(p), inc = Math.max(0, ask - this.cbtVal(p)), capOk = !this.cbtCap || this.cbtPay(t, true) + inc <= this.cbtCap() * 0.98 || o >= cut + 8;
      if (o >= need && capOk) { const e = this.resign(id); this._gmLog('resign', e ? `${p.ko} 재계약 실패: ${e}` : `${p.ko}(${p.age}세·OVR ${o}) 재계약 ${ask}억`); }
      else this._gmLog('resign', `${p.ko}(${p.age}세·OVR ${o}) 재계약 안 함 — ${o < need ? `기준선 ${need.toFixed(0)} 미만` : '경쟁균형세 상한'}${this.faEligible(p) ? ' (FA 시장으로)' : ''}`);
    }
  };
  /* ② 외국인·아시아쿼터 빈자리 채우기: 스카우트 추정치가 높은 후보부터, 외국인 규정·상한·예산 안에서(기존 signFA) */
  proto._gmForeignFill = function () {
    const S = this.S, t = S.userTeam; let n = 0;
    for (const aq of [false, true]) for (let k = 0; k < 4; k++) {
      const have = this.foreignOf(t).filter(x => !!x.aq === aq).length + (this.fbPend ? this.fbPend(t, aq) : 0); if (have >= (aq ? 1 : 3)) break;
      const pool = this.faList().filter(x => x.foreign && !x.deep && !!x.aq === aq && this.foreignOK(t, x) && !(this.fbMine && this.fbMine(x.id)) && (!this.foreignSignable || this.foreignSignable(x, t))).sort((a, b) => vis(this, b) - vis(this, a));
      let done = false, why = ''; for (const c of pool.slice(0, 6)) { const e = this.signFA(c.id); if (e) why = e; if (!e) { const est = this.fEst ? this.fEst(c) : null; this._gmLog('foreign', `${aq ? '아시아쿼터' : '외국인'} ${c.ko} ${c.team === t ? '영입' : '제시'}(${est && !est.exact ? `추정 OVR ${Math.round(est.o)}±${est.sd}` : `OVR ${this.ovr(c)}`})`); n++; done = true; break; } }
      if (!done) { this._gmLog('foreign', `${aq ? '아시아쿼터' : '외국인'} 빈자리 채우지 못함(${why || (pool.length ? '조건에 맞는 후보·예산 부족' : '시장에 후보 없음')})`); break; }
    }
    return n;
  };
  /* ③ FA 영입: 성향별 목표(즉시 전력/균형/젊은 선수)를 여유자금·상한 안에서 기본 제시안으로 — 경쟁 입찰 규칙 그대로 */
  const PAY_K = { win: 1.25, bal: 1.1, rebuild: 0.95 };   /* ⚠ 2026-12-01 장기 측정: 상한 없이 영입하면 사용자 구단 연봉이 리그 평균의 1.3~1.5배로 불어 영업손실·신뢰도 하락 — 성향별 목표를 둔다(게임 설정) */
  proto._gmFA = function (second) {
    const S = this.S, t = S.userTeam, st = this.gm().style, maxN = st === 'win' ? 5 : st === 'bal' ? 3 : 2, cut = top26(this, t);   /* 예산이 허락하는 만큼 성향별 상한까지(2차: FA 마감 때 남은 선수) */
    const pool = this.faList().filter(p => !p.foreign && this.ovr(p) >= cut + (st === 'rebuild' ? 0 : 2) && (st !== 'rebuild' || p.age <= 29) && (st !== 'bal' || p.age <= 33)).sort((a, b) => (this.war(b) - (st === 'rebuild' ? 0.08 * b.age : 0)) - (this.war(a) - (st === 'rebuild' ? 0.08 * a.age : 0)));
    const TEAMS_ = Object.keys(S.teams), lgPay = TEAMS_.reduce((a, x) => a + this.payroll(x), 0) / TEAMS_.length, payCap = lgPay * PAY_K[st];   /* 성향별 연봉 총액 목표: 리그 평균 × (윈나우 1.25·균형 1.1·리빌딩 0.95) */
    let n = 0; for (const p of pool) { if (n >= maxN) break; if (this.payroll(t) + this.askSalary(p) > payCap) { this._gmLog('fa', `${p.ko}(OVR ${this.ovr(p)}) 영입 보류: 연봉 총액이 목표(리그 평균 ${lgPay.toFixed(0)}억 × ${PAY_K[st]} = ${payCap.toFixed(0)}억)를 넘음`); continue; } const e = this.signFA(p.id); if (!e) { const pend = S.faMkt && S.faMkt.pend && S.faMkt.pend[p.id]; this._gmLog('fa', pend ? `${p.ko}(${p.age}세·OVR ${this.ovr(p)}) 제안 — 경쟁 입찰 중` : `${p.ko}(${p.age}세·OVR ${this.ovr(p)}) FA 영입`); n++; } else if (/예산|상한|한도/.test(e)) { this._gmLog('fa', `${p.ko} 영입 보류: ${e}`); } }
    if (!n && !second) this._gmLog('fa', `영입 목표 없음(성향 ${STYLES[st]} 기준 · 기준선 OVR ${cut + (st === 'rebuild' ? 0 : 2)} 이상 국내 FA 없음 또는 예산 부족)`);
    // 경쟁균형세 하한 미달이면 하한까지 보강(AI 구단과 같은 규칙 — 미달 기금 납부 방지)
    { const nx = S.phase === 'offseason', fl = this.cbtFloor ? this.cbtFloor(S.year + (nx ? 1 : 0)) : null; for (let k = 0; fl !== null && k < 6 && this.cbtPay(t, nx) < fl * 1.03; k++) {   /* 다음 정산 시즌 하한 기준 */ const q = this.faList().filter(x => !x.foreign && !(x.faInfo && x.faInfo.grade && x.faInfo.from !== t && this._faCount(t) >= this.faExtLimit())).sort((a, b) => this.war(b) - this.war(a))[0]; if (!q || this.signFA(q.id)) break; n++; this._gmLog('fa', `${q.ko}(OVR ${this.ovr(q)}) 영입 — 연봉 하한(${fl.toFixed(1)}억) 미달 보강`); } }
    return n;
  };
  /* ⑤ 로스터 정리: 최소 인원(타자 24·투수 26) 보강, 한도 초과는 위약금이 적고 시장 가치가 낮은 선수부터 감독 방출과 같은 절차로(보상 후보·24세 이하 유망주 제외) */
  const GM_ROOM = 12;   /* ⚠ 시즌 종료 후 드래프트(11라운드)·외국인 교체 자리를 남기려고 FA 마감 뒤 보유 인원을 한도-12(118명)로 맞춘다 — AI 구단 평균 보유 인원(약 120명)과 비슷 */
  proto._gmRoster = function (cap) {
    const S = this.S, t = S.userTeam, lim = Math.min(ROSTER_MAX, cap || ROSTER_MAX); let add = 0, cut = 0;
    for (const kind of ['B', 'P']) while (this.players(t).filter(p => p.type === kind).length < (kind === 'B' ? 24 : 26)) { const p = this.faList().filter(x => x.type === kind && !x.foreign && !(x.faInfo && x.faInfo.grade && x.faInfo.from !== t)).sort((a, b) => this.askSalary(a) - this.askSalary(b) || this.war(b) - this.war(a))[0]; if (!p || this.signFA(p.id, { years: 1, salary: this.askSalary(p), bonus: 0 })) break; add++; this._gmLog('roster', `${p.ko} 영입(최소 인원 보강)`); }
    while (S.teams[t].ids.length > lim) { const soft = S.teams[t].ids.length <= ROSTER_MAX; const w = this.players(t).filter(x => !x.compHold && !(x.age <= 24 && !x.foreign) && (!soft || this.releaseCost(x.id).trust === 0))   /* 자리 확보(한도 이하)는 신뢰도 손실 없는 방출만, 한도 초과일 때만 위약금 큰 선수도 */.sort((a, b) => (this.releaseCost(a.id).total - this.releaseCost(b.id).total) * 2 + this.marketValue(a) - this.marketValue(b))[0]; if (!w) break; const c = this.releaseCost(w.id), r = this.releasePlayer(w.id); if (!r || r.ok === false) break; cut++; this._gmLog('roster', `${w.ko}(${w.age}세·OVR ${this.ovr(w)}) 방출(${lim < ROSTER_MAX ? `영입·드래프트 자리 확보 — 목표 ${lim}명` : `보유 한도 ${ROSTER_MAX}명`} · 위약금 ${c.total}억)`); }   /* 감독 방출과 같은 절차(위약금·신뢰도) */
    if (this.repairSettings) this.repairSettings(t); return { add, cut };
  };
  /* 시점 연결: 오프시즌 시작 → 재계약·외국인 유지 판단 / 드래프트 생성 → 자동 지명 / FA 시장 개장 → 외국인 빈자리·FA / FA 마감 → 로스터 정리 */
  const wrap = (name, after) => { const o = proto[name]; if (!o) return; proto[name] = function () { const r = o.apply(this, arguments); try { after.call(this, r); } catch (e) { /* 단장 처리 실패는 게임 진행에 영향 없음 */ } return r; }; };
  wrap('startOffseason', function () { if (this.gmOn('resign') || this.gmOn('foreign')) this._gmResign(); });
  wrap('buildDraft', function () { if (this.gmOn('draft') && this.S.off && this.S.off.draft && !this.S.off.draft.joined) { this.draftAutoRest(); this._gmLog('draft', '드래프트: 빅보드(스카우트 추정) 순으로 자동 지명'); } });
  wrap('openFAMarket', function () { if (this.gmOn('roster')) this._gmRoster(ROSTER_MAX - 8); if (this.gmOn('foreign')) this._gmForeignFill(); if (this.gmOn('fa')) this._gmFA(); });
  { const o = proto.closeFA; proto.closeFA = function () { const S = this.S, wasOpen = S.faMkt && !S.faMkt.closed; if (wasOpen && this.gmOn('foreign')) try { this._gmForeignFill(); } catch (e) { /* 진행 우선 */ } if (wasOpen && this.gmOn('fa')) try { this._gmFA(true); } catch (e) { /* 진행 우선 */ } const r = o.apply(this, arguments); if (this.gmOn('roster')) try { this._gmRoster(ROSTER_MAX - GM_ROOM); } catch (e) { /* 진행 우선 */ } return r; }; }
  /* ⑥-2 시즌 중 1군 관리(1군 엔트리 위임 시): AI 구단은 부상 복귀·전역·9월 확대 엔트리 때 1군을 다시 짠다 — 사용자 구단도 같은 시점에
   *  부상 처리 방식은 '대체+복귀'로 동작(복귀 선수가 1군 최저보다 나으면 올림), 확대·축소·전역 때 autoActive 재편 */
  { const o = proto.injAuto; proto.injAuto = function () { return this.gmOn && this.gmOn('active') ? 'full' : o.apply(this, arguments); }; }
  for (const name of ['_applyActiveMax', 'returnMilitary']) { const o = proto[name]; if (!o) continue; proto[name] = function () { const S = this.S, t = S.userTeam, amx = S.amx, before = this.gmOn('active') ? new Set(this.players(t).filter(p => p.active).map(p => p.id)) : null; const r = o.apply(this, arguments);
    if (before && S.phase !== 'offseason' && (name === 'returnMilitary' ? r && r.some(p => p.team === t) : S.amx !== amx)) try { this.autoActive(t); if (this.repairSettings) this.repairSettings(t); const up = this.players(t).filter(p => p.active && !before.has(p.id)); if (up.length) this._gmLog('active', `${name === 'returnMilitary' ? '전역 선수 복귀' : S.amx > amx ? '9월 확대 엔트리' : '엔트리 한도 복귀'} — 1군 재편: 올림 ${up.map(p => `${p.ko}(${this.ovr(p)})`).join(', ')}`); this.invalidate(); } catch (e) { /* 진행 우선 */ }
    return r; }; }
  /* ⑥ 1군 엔트리(개막 재편): AI 구단과 같은 기준(autoActive — 최적 라인업 9명 + 포수 2 + 벤치 5, 선발 5, 나머지 구원)으로 1군을 다시 짠다.
   *  2026-12-01 장기 진단: 위임해도 사용자 구단이 무너진 주원인 — 영입 선수가 2군에 남아 개막 1군에서 전력 상위 26명 중 6~7명이 빠져 있었음(AI는 매 시즌 재편) */
  proto._gmActive = function () {
    const S = this.S, t = S.userTeam, before = new Set(this.players(t).filter(p => p.active).map(p => p.id)); this.autoActive(t); if (this.repairSettings) this.repairSettings(t);
    const up = this.players(t).filter(p => p.active && !before.has(p.id)), down = this.players(t).filter(p => !p.active && before.has(p.id));
    if (up.length || down.length) this._gmLog('active', `개막 1군 재편: 올림 ${up.map(p => `${p.ko}(${this.ovr(p)})`).join(', ') || '없음'} · 내림 ${down.map(p => `${p.ko}(${this.ovr(p)})`).join(', ') || '없음'}`);
    else this._gmLog('active', '개막 1군 재편: 바꿀 선수 없음'); this.invalidate(); return { up: up.length, down: down.length };
  };
  /* 시장 마감: 입찰제에서는 마감 때 남은 제시가 한꺼번에 결정된다 → 위임 단장이 진 자리는 마감 뒤 남은 후보와 바로 계약해 채운다(AI 구단의 마감 보충 finishFA → _fillForeign 과 같은 시점). 예전에는 빈자리로 시즌을 시작할 수 있었다 */
  wrap('closeFA', function () { if (!this.gmOn('foreign')) return; const t = this.S.userTeam, F = this.foreignOf(t); if (F.filter(x => !x.aq).length >= 3 && F.filter(x => x.aq).length >= 1) return; this._gmLog('foreign', '시장 마감: 입찰 결과로 빈 외국인 자리를 남은 후보로 채웁니다'); this._gmForeignFill(); });
  wrap('newSeasonSetup', function () { if (this.gmOn('active')) this._gmActive(); });
  /* 지금 맡기기(화면 버튼): 현재 단계에서 할 수 있는 위임 업무를 바로 처리 */
  proto.gmRunNow = function () {
    const S = this.S, done = [];
    if (S.phase === 'offseason' && S.off && S.off.rep && S.off.rep.expiring.length && (this.gmOn('resign') || this.gmOn('foreign'))) { this._gmResign(); done.push('재계약'); }
    if (S.faMkt && !S.faMkt.closed) { if (this.gmOn('foreign')) { this._gmForeignFill(); done.push('외국인'); } if (this.gmOn('fa')) { this._gmFA(); done.push('FA'); } }
    if (this.gmOn('roster') && (!S.faMkt || S.faMkt.closed)) { this._gmRoster(); done.push('로스터'); }
    if (this.gmOn('active') && S.phase !== 'offseason') { this._gmActive(); done.push('1군 엔트리'); }
    this.invalidate(); return done;
  };
});
