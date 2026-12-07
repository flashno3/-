(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'), require('../../web/src/engine.js'));
  else factory(root.KBOLeague, root.KBOEngine);
})(typeof self !== 'undefined' ? self : this, function (LG, Engine) {
  'use strict';
  /* [오프시즌 분할] 드래프트 — 원본 offseason.js 순서 그대로. 공용 심볼은 off_common.js(LG.OFFC). */
  const { proto, rngFor, news, ROSTER_MAX, KO0 } = LG.OFFC;
  /* ---------- 드래프트 ---------- */
  const DRAFT_ROUNDS = 11;   // 규약 제110조 ③ 11라운드까지 지명, ④ 구단은 반드시 대졸 예정 선수를 1명 이상 지명
  /* 대졸 예정 의무: 이 구단의 마지막 지명 차례인데 아직 대졸 예정자를 뽑지 않았으면 대졸 예정자만 지명할 수 있다(후보에 대졸이 남아 있을 때) */
  proto._draftUnivOnly = function (t) {
    const S = this.S, d = this.dr(), isU = id => { const p = S.players[id]; return !!(p && p.pro && p.pro.univ); };
    if (d.order.slice(d.pick + 1).includes(t)) return false;   // 아직 이 구단의 지명 차례가 남아 있다
    if (d.picks.some(x => x.team === t && isU(x.id))) return false;
    return d.pool.some(isU);
  };
  proto._draftIsUniv = function (id) { const p = this.S.players[id]; return !!(p && p.pro && p.pro.univ); };
  /* 지명 순서의 바탕: 순위 역순(st), 1라운드는 경쟁균형세 3회 연속 초과 구단을 9단계 내림(st1) — 지명권 예상 순번 계산과 공용 */
  /* [시즌 중 드래프트] 실제 KBO처럼 신인 드래프트는 정규시즌 막바지(9월 둘째 주 수요일)에 열리고, 지명 순서는 '전년도 정규시즌' 순위 역순이다.
   *  확인: 2026 드래프트(2025.9.17) = 2024 정규시즌 역순, 2027 드래프트(2026.9) = 2025 정규시즌 역순(포스트시즌 결과 아님). 첫 시즌(2027)의 '전년도'는 실제 2026 정규시즌 최종 순위(KBO 기록실).
   *  D = 드래프트 이름 연도(그 해 신인). D년 드래프트는 D−1년 9월에 열리고 D−2년 정규시즌 순위를 쓴다 */
  const REAL_REG = { 2026: ['Wiz', 'Lions', 'Tigers', 'Twins', 'Bears', 'Landers', 'Giants', 'Dinos', 'Eagles', 'Heroes'] };   // 2026 정규시즌 최종 1~10위(KBO 기록실 팀 순위)
  proto.regOrder = function (y) {   // y년 정규시즌 최종 순위(1위부터 팀 목록) — 시즌 종료 때 저장한 기록 → 실제 2026 → (구 저장) 전년도 성적 기록
    const S = this.S, T = Object.keys(S.teams); const ok = a => Array.isArray(a) && a.length === T.length && T.every(t => a.includes(t));
    if (S.regStand && ok(S.regStand[y])) return S.regStand[y].slice(); if (ok(REAL_REG[y])) return REAL_REG[y].slice();
    if (S.prevRank && y === S.year - 1 && T.every(t => S.prevRank[t])) return T.slice().sort((a, b) => S.prevRank[a] - S.prevRank[b]);   // ⚠ 구 저장 파일: 우승·준우승을 1·2위로 둔 기록이라 정규시즌 순위와 다를 수 있다
    return null;
  };
  proto.draftYearNext = function () {   // 다음에 열릴(또는 진행 중인) 드래프트의 이름 연도
    const S = this.S; if (S.phase === 'offseason') { const d = S.off && S.off.draft; if (!d) return S.draft && S.draft.y === S.year ? S.year + 2 : S.year + 1; return !d.joined && d.pick < d.order.length ? S.year + 1 : S.year + 2; }
    return S.draft && S.draft.y === S.year && S.draft.done ? S.year + 2 : S.year + 1;
  };
  proto._draftBase = function (D) {
    const S = this.S; if (D === undefined) D = this.draftYearNext(); const B = D - 2; let src = null, fixed = true;
    if (B < S.year) src = this.regOrder(B);
    if (!src) { src = this.standings().map(x => x.team); fixed = S.phase !== 'regular' && S.phase !== 'preseason'; }   // 올해 순위(시즌 중이면 예상)
    const st = src.slice().reverse(), st1 = st.slice();
    const drop = S.phase === 'offseason' ? D >= S.year + 1 : D === S.year + 1;   // 경쟁균형세 하락은 정산 직후 열리는 드래프트 1회
    if (drop) for (const t of st) if (S.cbt && S.cbt.drop && S.cbt.drop[t]) { const i = st1.indexOf(t); st1.splice(i, 1); st1.splice(Math.min(i + 9, st1.length), 0, t); }   // 경쟁균형세 3회 연속 초과: 1라운드 지명 9단계 하락
    return { st, st1, fixed };
  };
  proto.dr = function () { const S = this.S; return (S.off && S.off.draft) || (S.draft && S.draft.y === S.year ? S.draft : null) || null; };   // 진행 중이거나 올해 끝난 드래프트
  proto.draftDayIdx = function () {   // 드래프트 일차: 9월 8일 이후 첫 수요일(9월 둘째 주 수요일 무렵, ⚠ 실제는 2023.9.14 목·2024.9.11 수·2025.9.17 수). 그날 경기 전에 연다
    const S = this.S, len = (S.schedule && S.schedule.length) || 144; if (this._ddIdx && this._ddIdx.y === S.year && this._ddIdx.len === len && this._ddIdx.S === S) return this._ddIdx.d;
    const t = new Date(Date.UTC(S.year, 8, 8)); while (t.getUTCDay() !== 3) t.setUTCDate(t.getUTCDate() + 1); const tn = t.getTime();
    let d = len - 1; for (let k = 0; k < len; k++) if (this.dateOf(k).getTime() >= tn) { d = k; break; }
    this._ddIdx = { y: S.year, len, S, d }; return d;
  };
  proto._draftDue = function () { const S = this.S; return S.phase === 'regular' && S.day >= this.draftDayIdx() && !(S.draft && S.draft.y === S.year) && S.prospectsDone !== S.year && !!(S.prospects && S.prospects.y === S.year); };
  proto.startSeasonDraft = function () {   // 시즌 중 드래프트 개최(지명 순서 확정 → 지명은 draftPick / draftAiStep / draftAutoRest)
    const S = this.S, d = this.buildDraft(); news(this, `${S.year + 1} KBO 신인 드래프트 개최 — 지명 순서는 ${S.year - 1} 정규시즌 성적 역순, 11라운드`);
    if (this.gmOn && this.gmOn('draft')) { this.draftAutoRest(); this.finishSeasonDraft(); if (this._gmLog) this._gmLog('draft', '드래프트: 빅보드(스카우트 추정) 순으로 자동 지명'); }
    return d;
  };
  proto.finishSeasonDraft = function () {   // 시즌 중 드래프트 마감: 스카우트 정산 · 미지명자 정리. 지명 선수는 시즌이 끝나고 오프시즌에 팀에 합류한다
    const S = this.S, d = S.draft; if (!d || d.done) return false; if (d.pick < d.order.length) this.draftAutoRest();
    if (this._scoutSettle) this._scoutSettle(); for (const id of d.pool) { S.players[id].retired = true; S.players[id].team = 'RET'; } d.pool = []; d.done = true;
    S.scWatch = (S.scWatch || []).filter(w => { const q = S.players[w.id]; return q && q.team === 'DRAFT' && !q.signed; });
    const mine = d.picks.filter(x => x.team === S.userTeam).length; news(this, `${S.year + 1} 신인 드래프트 종료 — 우리 구단 ${mine}명 지명. 지명 선수는 시즌이 끝난 뒤 입단합니다`); this.invalidate(); return true;
  };
  proto._draftJoin = function (t, id) {   // 지명 선수 입단(보유 명단 합류)
    const S = this.S, p = S.players[id]; p.team = t; p.contract = { salary: this.minSal(), years: 1 }; S.teams[t].ids.push(id); delete p.signed; this.invalidate();
    if (S.teams[t].ids.length > ROSTER_MAX) { const worst = S.teams[t].ids.map(x => S.players[x]).filter(x => x.id !== id && !x.active).sort((a, b) => this.marketValue(a) - this.marketValue(b))[0]; if (worst) { if (t === S.userTeam) { /* 사용자 팀은 직접 정리 */ } else this._retireOrRelease(t, worst.id); } }
  };
  proto.buildDraft = function () {
    const S = this.S, r = rngFor(S.seed, S.year, 41); let pool = [];
    if (S.phase === 'offseason' && S.draft && S.draft.y === S.year) {   // 시즌 중에 끝난 드래프트: 지명 선수 입단 → 오프시즌 '신인 입단' 단계로 보여 준다
      const d = S.draft; if (!d.done) this.finishSeasonDraft(); for (const x of d.picks) { const p = S.players[x.id]; if (p && p.team === 'DRAFT' && p.signed) this._draftJoin(x.team, x.id); }
      d.joined = true; S.off.draft = d; S.draft = null; return d;
    }
    const live = S.phase !== 'offseason', D = live ? S.year + 1 : S.off.year;
    const pr = this.ensureProspects ? this.ensureProspects() : null;   // 시즌 시작 때 미리 공개된 후보 풀(스카우팅 대상)을 그대로 사용
    if (pr && pr.y === S.year) { pool = pr.ids.filter(id => S.players[id] && S.players[id].team === 'DRAFT'); S.prospects = null; S.prospectsDone = S.year; }
    else for (let i = 0; i < 120; i++) pool.push(this.makeRookie(r, i % 2 === 0 ? 'B' : 'P').id);   // 구 저장 파일·예외 시 기존 방식
    const { st, st1 } = this._draftBase(D), order = [];
    order.push(...st1); for (let k = 1; k < DRAFT_ROUNDS; k++) order.push(...st);   // 규약 제110조 ③: 11라운드
    const from = order.slice(); if (this._pkOrder) this._pkOrder(order, D, st.length);   /* 트레이드로 넘긴 지명권: 그 순번은 받은 구단이 지명(from = 원래 구단) */
    const dobj = { pool, order, from, pick: 0, picks: [], rounds: DRAFT_ROUNDS, board: this.userScore ? pool.slice().sort((a, b) => this.userScore(S.players[b]) - this.userScore(S.players[a])) : null };
    if (live) { dobj.live = true; dobj.y = S.year; dobj.D = D; dobj.day = S.day; S.draft = dobj; } else S.off.draft = dobj; return dobj;   // board: 드래프트 시작 시점 내 스카우트 평가 순위(드래프트 데이 해설용)
  };
  proto.draftOnClock = function () { const d = this.dr(); if (!d) return null; return d.pick < d.order.length ? d.order[d.pick] : null; };
  proto._draftTake = function (t, id) {
    const S = this.S, d = this.dr(), p = S.players[id]; d.pool = d.pool.filter(x => x !== id);
    if (d.live) p.signed = { t, y: S.year }; else { p.team = t; p.contract = { salary: this.minSal(), years: 1 }; S.teams[t].ids.push(id); }   // 시즌 중 지명: 시즌이 끝날 때까지 '입단 예정'
    const via = d.from && d.from[d.pick] && d.from[d.pick] !== t ? d.from[d.pick] : null;   // 양도받은 지명권
    d.picks.push(via ? { pick: d.pick + 1, team: t, id, via } : { pick: d.pick + 1, team: t, id }); d.pick++; this.invalidate();
    if (t === S.userTeam && this._scoutCarry) this._scoutCarry(p);
    if (t === S.userTeam) { p.myFrom = { y: S.year, how: `드래프트 ${Math.ceil(d.pick / 10)}라운드 지명` }; news(this, `드래프트 ${Math.ceil(d.pick / 10)}라운드: ${p.ko} 지명${via ? ` (${KO0[via] || via}에서 양도받은 지명권)` : ''}`); }
    if (!d.live && S.teams[t].ids.length > ROSTER_MAX) { const worst = S.teams[t].ids.map(x => S.players[x]).filter(x => x.id !== id && !x.active).sort((a, b) => this.marketValue(a) - this.marketValue(b))[0]; if (worst) { if (t === S.userTeam) { /* 사용자 팀은 직접 정리 */ } else this._retireOrRelease(t, worst.id); } }
  };
  proto._retireOrRelease = function (t, id) { const p = this.S.players[id]; this.removeFromTeam(t, id); p.retired = true; p.team = 'RET'; p.active = false; };
  proto.draftAiUntilUser = function () {   // 한 픽씩 진행(draftAiStep)과 같은 규칙·같은 난수라서 '건너뛰기'와 '발표 보기' 결과가 같다
    const S = this.S; for (let g = 0; g < 2000; g++) { const r = this.draftAiStep(); if (r.userTurn) return true; if (r.done) return false; } return false;
  };
  proto.draftPick = function (id) {
    const S = this.S, d = this.dr(); if (!d || this.draftOnClock() !== S.userTeam) return '아직 내 순서가 아닙니다.';
    if (!d.pool.includes(id)) return '이미 지명된 선수입니다.'; if (this.scKnown && !this.scKnown(S.players[id])) return '아직 파악하지 못한 선수입니다.'; if (this._draftUnivOnly(S.userTeam) && !this._draftIsUniv(id)) return '규약상 구단은 대졸 예정 선수를 1명 이상 지명해야 합니다. 마지막 지명에서는 대졸 예정 선수를 선택하세요.'; if (!d.live && S.teams[S.userTeam].ids.length >= ROSTER_MAX) return `보유 선수 ${ROSTER_MAX}명 제한입니다. 먼저 선수를 정리하세요.`;
    this._draftTake(S.userTeam, id); return null;
  };
  proto.draftAutoRest = function () {   // 내 순서도 자동 지명(추천 순)
    const S = this.S, d = this.dr(); if (!d) return;
    while (d.pick < d.order.length) { if (this.draftOnClock() === S.userTeam) { if (!d.live && S.teams[S.userTeam].ids.length >= ROSTER_MAX) { d.pick++; continue; } const uo = this._draftUnivOnly(S.userTeam), best = d.pool.filter(id => (!uo || this._draftIsUniv(id)) && (!this.scKnown || this.scKnown(S.players[id]))).map(id => ({ id, s: this.draftBoardScore ? this.draftBoardScore(S.players[id]) : this.userScore ? this.userScore(S.players[id]) : this.scoutScore(S.players[id]) })).sort((a, b) => b.s - a.s)[0]; if (best) this._draftTake(S.userTeam, best.id); else d.pick++; } else this.draftAiUntilUser(); }
  };
  proto.finishDraft = function () {
    const S = this.S, d = this.dr(); if (!d) return; if (this._scoutSettle) this._scoutSettle();   // 스카우트 적중률 정산(후보의 숨은 정점이 사라지기 전에)
    for (const id of d.pool) { S.players[id].retired = true; S.players[id].team = 'RET'; } d.pool = [];
  };

  /* 보유 한도(130명): 시즌 중 드래프트는 인원과 상관없이 11라운드를 지명하므로(실제 KBO도 같다) 오프시즌 입단 뒤 한도를 넘을 수 있다.
   *  새 시즌 개막 전까지 정리하지 않으면 시장 가치가 낮은 선수부터 방출(FA 공시)한다 — 신인 입단 화면에서 미리 알린다 */
  proto.rosterOver = function (t) { const S = this.S; t = t || S.userTeam; return Math.max(0, S.teams[t].ids.length - ROSTER_MAX); };
  proto._rosterTrimUser = function () {   // startNewSeason(off_season.js) 첫머리에서 호출
    const S = this.S, t = S.userTeam, out = [];
    while (S.teams[t].ids.length > ROSTER_MAX) { const w = this.players(t).filter(x => !x.compHold && !x.sub).sort((a, b) => this.marketValue(a) - this.marketValue(b))[0]; if (!w) break; this.release(t, w.id); out.push(w.ko); }
    if (out.length) news(this, `보유 선수 한도(${ROSTER_MAX}명) 초과로 개막 전 ${out.length}명 방출(시장 가치 낮은 순): ${out.join(', ')}`);
    return out.length;
  };
  /* 시즌 중 드래프트 날: 그날 경기 전에 드래프트를 연다. 화면 진행(draftUI)에서는 멈춰서 직접 지명하고, 일괄 진행·시뮬레이션에서는 내 지명도 빅보드 순 자동 */
  { const o = proto.playDay; proto.playDay = function () {
    const S = this.S; if (S.day < (S.schedule || []).length && this._draftDue()) this.startSeasonDraft();
    const d = S.draft; if (d && d.y === S.year && d.live && !d.done) { if (this.draftUI) return { status: 'draft', day: S.day }; this.draftAutoRest(); this.finishSeasonDraft(); }
    return o.apply(this, arguments);
  }; }
});
