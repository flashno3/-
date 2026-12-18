/* KBO 감독 모드: KBO 2차 드래프트(격년, 몰입 4)
 *  근거(KBO 보도자료 2025-11-19, 뉴시스 2025-03-28·11-18):
 *   - 격년 시행(2023 부활 → 2025 → 게임에서는 2027·2029…). 각 구단 보호선수 35명 외 소속·육성·군보류·육성군보류 선수가 대상.
 *   - 자동 제외: 입단 1~3년차, 입단 4년차 중 군보류·육성군보류 이력, 당해 FA, 외국인.
 *   - 3라운드까지, 정규시즌 하위 3개 구단은 최대 2명 추가 지명. 양도금 1R 4억·2R 3억·3R 2억·4R 이하 1억(지명 구단 → 원소속 구단).
 *   - 지명 선수는 다음 두 시즌 중 한 시즌에 1R 50일·2R 30일 이상 1군 등록(3R 이하 의무 없음). 부상자·치료재활 명단 30일 이상이면 예외.
 *  ⚠ 공식 보도자료로 확인되지 않은 부분(예고 기사 근거 또는 게임 설정): 라운드별 직전 시즌 성적 역순 지명, 지명 포기(패스) 가능, 한 구단에서 최대 4명까지 유출,
 *    AI 구단의 보호·지명 판단(평가 순 보호, 1군 경계선(국내 26번째 OVR) − 2 + 라운드 여유 이상만 지명 — 시드 4개에서 15~22명, 2025년 실제 17명), 입단 연도(KBO 선수 ID 앞 두 자리 = 등록 연도, 가상 신인은 입단 연도), 의무 등록 일수는 달력 일수로 센다, 위반 시 제재는 원문 미확인이라 표시만.
 *  흐름: 오프시즌 시작(홀수 해) → 보호선수 35명·지명 희망 목록 준비(기본 자동) → '계약 마무리'(finishContracts) 직후 실시 → 결과·의무 등록 현황. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, news, KO0 } = LG.OFFC;
  const K = { first: 2025, prot: 35, rounds: 3, extraTeams: 3, extra: 2, maxLoss: 4, fee: [4, 3, 2, 1, 1], reg: [50, 30, 0, 0, 0], injEx: 30, aiOff: -2, wishMax: 5 };
  proto.d2Terms = function () { return JSON.parse(JSON.stringify(K)); };
  proto.d2Year = function (y) { y = y === undefined ? this.S.year : y; return y >= K.first && (y - K.first) % 2 === 0; };
  /* 입단 연도: KBO 선수 ID 앞 두 자리(5d → 202d, 6d → 201d, 7d → 200d) — 데이터 590명의 드래프트 이력과 대조해 등록 연도 체계로 확인. 가상 신인은 입단 연도(rookie / 지명 연도 + 1) */
  proto.d2Entry = function (p) {
    const k = String(p.kid || ''); if (/^[567]\d{4}$/.test(k)) return { 5: 2020, 6: 2010, 7: 2000 }[k[0]] + +k[1];
    if (p.rookie) return p.rookie; if (p.dr && p.dr.y) return p.dr.y + 1; return null;
  };
  proto.d2Excl = function (p) {   /* 자동 제외 사유(없으면 null) */
    const S = this.S; if (p.foreign) return '외국인'; if (p.faInfo && p.faInfo.y === S.year) return '당해 FA';
    const e = this.d2Entry(p); if (e === null) return '입단 연도 미상(⚠ 보호)'; const yr = S.year - e + 1; if (yr <= 3) return `입단 ${yr}년차`;
    if (yr === 4) { const m = p.mil || {}; if (m.st === 'done' || m.st === 'serving' || p.team === 'MIL' || /^sangmu/.test(m.st || '')) return '입단 4년차 군보류 이력'; }
    return null;
  };
  /* 평가(보호·지명 판단용): 즉시 전력(OVR) + 26세 이하 성장 여지(스카우트 정점 − OVR)의 절반 − 34세 이상 나이 감점. 시장가치는 저연봉 선수가 모두 최저값이라 구분이 안 돼 쓰지 않는다(⚠ 게임 설정) */
  proto.d2Value = function (q) { const o = this.ovr(q), up = q.age <= 26 && q.scout && q.scout.ceil ? Math.max(0, q.scout.ceil - o) * 0.5 : 0, old = q.age >= 34 ? (q.age - 33) * 1.5 : 0; return Math.round((o + up - old) * 10) / 10; };
  /* AI 지명 기준: 그 구단 국내 선수 26번째 OVR(1군 경계선) + 라운드별 여유(1R +3, 2R +1, 3R 0, 추가 −1), 경쟁균형세 상한 안 */
  proto._d2Cut = function (t) { const o = this.players(t).filter(p => !p.foreign).map(p => this.ovr(p)).sort((a, b) => b - a); return o[Math.min(25, o.length - 1)] || 40; };
  const MARGIN = [1, 0, -1, -2, -2];
  proto.d2Eligible = function (t) { return this.players(t).filter(p => p.team === t && !p.retired && !this.d2Excl(p)); };
  proto.d2Protected = function (t) {
    const S = this.S, el = this.d2Eligible(t), byV = el.slice().sort((a, b) => this.d2Value(b) - this.d2Value(a) || (a.id < b.id ? -1 : 1));
    if (t !== S.userTeam || !S.d2 || !S.d2.prot) return byV.slice(0, K.prot).map(p => p.id);
    const ok = new Set(el.map(p => p.id)); return S.d2.prot.filter(id => ok.has(id)).slice(0, K.prot);   /* 한 번 직접 고치면 지정한 선수만 보호(자동 보충하면 뺀 선수가 다시 들어간다) */
  };
  proto.d2Pool = function (t) { const prot = new Set(this.d2Protected(t)); return this.d2Eligible(t).filter(p => !prot.has(p.id)).sort((a, b) => this.d2Value(b) - this.d2Value(a) || (a.id < b.id ? -1 : 1)); };
  proto.d2Order = function () {   /* 직전 정규시즌 성적 역순(⚠), 라운드별 참가 구단 */
    const st = this.standings().slice().sort((a, b) => b.rank - a.rank), all = st.map(x => x.team), low = all.slice(0, K.extraTeams), out = [];
    for (let r = 1; r <= K.rounds + K.extra; r++) out.push({ r, teams: r <= K.rounds ? all.slice() : low.slice() });
    return out;
  };
  /* 준비 */
  proto.d2SetProt = function (ids) { const S = this.S; if (!S.d2 || S.d2.stage !== 'prep') return '지금은 보호선수를 바꿀 수 없습니다.'; const el = new Set(this.d2Eligible(S.userTeam).map(p => p.id)); S.d2.prot = Array.from(new Set(ids)).filter(id => el.has(id)).slice(0, K.prot); return null; };
  proto.d2ToggleProt = function (id) { const S = this.S; if (!S.d2 || S.d2.stage !== 'prep') return '지금은 보호선수를 바꿀 수 없습니다.'; const cur = this.d2Protected(S.userTeam); if (cur.includes(id)) S.d2.prot = cur.filter(x => x !== id); else { if (cur.length >= K.prot) return `보호선수는 ${K.prot}명까지입니다. 먼저 한 명을 빼세요.`; S.d2.prot = cur.concat([id]); } return null; };
  proto.d2ToggleWish = function (id) { const S = this.S; if (!S.d2 || S.d2.stage !== 'prep') return '지금은 바꿀 수 없습니다.'; const w = S.d2.wish = S.d2.wish || []; const i = w.indexOf(id); if (i >= 0) w.splice(i, 1); else { if (w.length >= K.wishMax) return `희망 목록은 ${K.wishMax}명까지입니다.`; w.push(id); } return null; };
  { const o = proto.startOffseason; proto.startOffseason = function () { const r = o.apply(this, arguments);
    try { const S = this.S; if (this.d2Year(S.year) && !(S.d2 && S.d2.y === S.year)) { S.d2 = { y: S.year, stage: 'prep', prot: null, wish: [], picks: [] }; news(this, `${S.year} KBO 2차 드래프트 준비 — 보호선수 ${K.prot}명과 지명 희망 목록을 정하세요(오프시즌 화면, 정하지 않으면 가치 순 자동). '계약 마무리' 때 실시됩니다.`); } } catch (e) { /* 진행 우선 */ }
    return r; }; }
  /* 실시 */
  proto._d2Run = function () {
    const S = this.S, D = S.d2, U = S.userTeam; if (!D || D.stage !== 'prep' || D.y !== S.year) return null;
    const pools = {}, lost = {}, taken = new Set(); for (const t of Object.keys(S.teams)) { pools[t] = this.d2Pool(t); lost[t] = 0; }
    D.protSnap = this.d2Protected(U).slice(); const order = this.d2Order(), picks = []; let no = 0;
    for (const R of order) for (const t of R.teams) {
      const cands = Object.keys(pools).filter(o => o !== t && lost[o] < K.maxLoss).flatMap(o => pools[o].filter(p => !taken.has(p.id) && p.team === o));
      let pick = null;
      if (t === U) { const w = (D.wish || []).map(id => S.players[id]).filter(Boolean); pick = w.find(p => cands.includes(p)) || null; }
      else { const cut = this._d2Cut(t) + K.aiOff + MARGIN[R.r - 1], capOk = q => !this.cbtCap || !this.cbtPay || this.cbtPay(t, true) + (this.cbtVal ? this.cbtVal(q) : 0) <= this.cbtCap() * 0.98;
        pick = cands.filter(q => this.d2Value(q) >= cut && capOk(q)).sort((a, b) => this.d2Value(b) - this.d2Value(a) || (a.id < b.id ? -1 : 1))[0] || null; }
      if (!pick) { picks.push({ r: R.r, t, pass: true }); continue; }
      const from = pick.team, fee = K.fee[R.r - 1]; taken.add(pick.id); lost[from]++; no++;
      this.removeFromTeam(from, pick.id); pick.team = t; pick.active = false; S.teams[t].ids.push(pick.id); if (t === U) pick.myFrom = { y: S.year, how: `2차 드래프트(${KO0[from] || from})` };
      pick.d2 = { y: S.year, r: R.r, from, to: t, need: K.reg[R.r - 1], seasons: [S.year + 1, S.year + 2], days: {}, inj: {} };
      const a = S.fin && S.fin.teams[t], b = S.fin && S.fin.teams[from], label = `2차 드래프트 양도금(${pick.ko})`;
      if (a) a.dead = (a.dead || []).concat([{ year: this._finYear ? this._finYear() : S.year + 1, amt: fee, who: label }]); if (b) b.evRev = Math.round(((b.evRev || 0) + fee) * 10) / 10;
      picks.push({ r: R.r, no, t, id: pick.id, name: pick.ko, from, fee, pos: pick.type === 'P' ? '투수' : pick.pos, age: pick.age });
      if (this.note) this.note(pick, `${S.year} 2차 드래프트 ${R.r}라운드 — ${KO0[from] || from} → ${KO0[t] || t}`);
    }
    D.picks = picks; D.stage = 'done'; const mine = picks.filter(x => !x.pass && (x.t === U || x.from === U)); if (this.invalidate) this.invalidate();
    news(this, `${S.year} KBO 2차 드래프트: 총 ${no}명 지명${mine.length ? ' — ' + mine.map(x => x.t === U ? `${x.name} 영입(${KO0[x.from] || x.from}, ${x.r}R·${x.fee}억)` : `${x.name} 유출(→ ${KO0[x.t] || x.t}, +${x.fee}억)`).join(', ') : ' — 우리 구단 관련 지명 없음'}`);
    return picks;
  };
  { const o = proto.finishContracts; proto.finishContracts = function () { const r = o.apply(this, arguments); try { this._d2Run(); } catch (e) { /* 진행 우선 */ } return r; }; }
  /* 의무 등록(내 구단): 경기일마다 1군 등록·부상 일수(달력 일수)를 센다 */
  proto._d2Day = function () {
    const S = this.S; if (S.phase !== 'regular' && S.phase !== 'preseason') return; const d = S.day, len = S.schedule ? S.schedule.length : 0; if (d >= len) return;
    const span = d + 1 < len ? Math.max(1, Math.round((this.dateOf(d + 1) - this.dateOf(d)) / 864e5)) : 1;
    for (const p of this.players(S.userTeam)) { const o = p.d2; if (!o || !o.need || p.team !== o.to || !o.seasons.includes(S.year)) continue;
      if (p.active) o.days[S.year] = (o.days[S.year] || 0) + span; else if (p.inj && p.inj.days > 0) o.inj[S.year] = (o.inj[S.year] || 0) + span; }
  };
  { const o = proto.playDay; proto.playDay = function () { try { this._d2Day(); } catch (e) { /* 진행 우선 */ } return o.apply(this, arguments); }; }
  proto.d2Duty = function () {   /* 내 구단 의무 등록 현황 */
    const S = this.S; return this.players(S.userTeam).filter(p => p.d2 && p.d2.need && p.d2.to === S.userTeam).map(p => { const o = p.d2, best = Math.max(0, ...o.seasons.map(y => o.days[y] || 0)), inj = o.seasons.some(y => (o.inj[y] || 0) >= K.injEx);
      const done = best >= o.need || inj, over = S.year > o.seasons[1] || (S.year === o.seasons[1] && /^(regular_done|post|offseason)/.test(S.phase));
      return { p, r: o.r, need: o.need, best, cur: o.days[S.year] || 0, inj, done, st: done ? '충족' : over ? '미충족(규정 위반 — 제재 내용은 원문 미확인)' : `진행 중(${o.seasons[0]}~${o.seasons[1]} 중 한 시즌)` }; });
  };
});
