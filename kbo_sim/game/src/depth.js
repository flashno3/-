/* KBO 감독 모드: 뎁스 차트와 포지션 공백 → 스카우트 추천 연결
 *  - depthPlan(t): 올해부터 3년 뒤까지 포지션별 예상 주전·백업. 내 선수 능력은 지금 OVR + 화면에 보이는 스카우트 추정 상한(p.scout.ceil)만 쓴다.
 *    진짜 정점(p.peak)·숨은 원석 여부는 쓰지 않는다(정답 누설 금지). 진짜 정점은 '아직 성장 중인 선수인가(p.peak 존재)'만 본다 — 화면의 잠재력 표시와 같은 조건.
 *  - 해마다 빠지는 선수: FA 자격 예상 + 계약 만료(국내 선수), 입대(상무 합격·지원·입대 시한), 은퇴 확률 누적 50% 이상. 외국인은 '재계약 미정' 표시만 하고 남긴다.
 *  - 리그 기준: 10개 구단의 올해 능력순 주전 평균. 기준보다 얼마나 낮은지로 공백 정도(여유·보통·약함·공백)를 정한다.
 *  - 드래프트 필요도(draftNeeds)는 '인원 부족'과 '내년~3년 뒤 전력 공백' 중 큰 값.
 *  - depthFit(p): 후보의 스카우트 추정치(scoutEst)만으로 '몇 년 주전 가능·즉시 백업'을 판정한다.
 * 성장·노쇠 전망 계수는 게임 성장 모델을 2개 시드 × 4시즌 돌려 잰 평균(⚠ 전망 근사, 실제 성장과 다를 수 있음). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto } = LG.OFFC, clamp = LG.clamp;
  const SHOW = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
  const FORD = ['C', 'SS', 'CF', '2B', '3B', 'RF', 'LF', '1B'];   // 주전을 정하는 순서(대체 선수가 귀한 자리 먼저)
  const SLOTS = SHOW.concat(['SP', 'RP']);
  const SLOT_KO = { C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수', SP: '선발진', RP: '불펜' };
  /* 성장·노쇠 전망(⚠ 게임 성장 모델 실측 평균, 2개 시드 × 4시즌 약 1만 명·년):
   *  26세 이하이고 아직 성장 중이면 Δ = −0.15 + 0.39 × (스카우트 추정 상한 − OVR) ÷ max(1, 28 − 나이), 상한 위로는 올리지 않음
   *  성장 정보가 없으면 나이 평균(23세 이하 +0.6, 24세 +0.9, 25~26세 +1.3), 27세부터 나이별 평균 하락 */
  const GRO = [-0.15, 0.39], AGE_UP = a => a <= 23 ? 0.6 : a === 24 ? 0.9 : 1.3;
  const AGE_D = { 27: -1.2, 28: -1.4, 29: -1.8, 30: -2.0, 31: -2.3, 32: -2.5, 33: -2.9, 34: -3.4 };
  const stepO = (o, a, c) => {
    if (a <= 26) { if (c === null || c === undefined) return o + AGE_UP(a); const d = GRO[0] + GRO[1] * Math.max(0, c - o) / Math.max(1, 28 - a); return Math.min(o + d, Math.max(c, o)); }
    return o + (AGE_D[a] !== undefined ? AGE_D[a] : -3.5);
  };
  const projFrom = (o, age, c, k) => { let x = o; for (let i = 0; i < k; i++) x = stepO(x, age + i, c); return x; };
  /* 은퇴 확률: off_growth.js retireChance 와 같은 식(전망 나이·OVR로 계산하려고 옮겨 둠 — tests_depth.js 가 일치 여부를 확인) */
  const retireP = (a, o) => { if (a >= 48) return 1; if (a < 35) return 0; let c = a >= 42 ? 0.35 + 0.1 * (a - 42) : 0.07 * (a - 34); c += o < 45 ? 0.25 : o < 50 ? 0.1 : 0; c -= o >= 70 ? 0.4 : o >= 65 ? 0.3 : o >= 60 ? 0.2 : o >= 55 ? 0.1 : 0; return clamp(c, 0.02, 0.97); };
  proto._depthRetireP = retireP;
  const SANGMU_MAX_AGE = 27;
  const baseYear = S => S.phase === 'offseason' ? S.year + 1 : S.year;   // 지금 기준 '올해(다가오는) 시즌'
  /* 보이는 정보만으로 된 성장 상한: 아직 성장 중(p.peak 있음)인 국내 선수의 스카우트 추정 상한 */
  const visCeil = p => (p.peak !== undefined && p.scout && !p.foreign) ? p.scout.ceil : null;
  /* 선수 한 명의 해마다 전망: k = 0(올해)~3. { o, out(빠짐 사유 또는 null), tag(표시용) } */
  proto._depthLine = function (p, t) {
    const S = this.S, Y0 = baseYear(S), o0 = this.ovr(p), c = visCeil(p), out = [];
    let alive = 1; const m = p.mil || {};
    let enl = null, enlTag = '';   // 입대 예상 연월(연×12+월-1)
    if (p.team === 'MIL') { enl = (p.milReturn || 0) - 18; enlTag = '복무 중'; }
    else if (!p.foreign && m.st === 'sangmu27' && Y0 <= 2027) { enl = 2027 * 12 + 2; enlTag = '상무 합격(2027.3 입대)'; }
    else if (!p.foreign && m.st === 'apply') { enl = S.year * 12 + 11; enlTag = '상무 지원 중(합격 시 입대)'; }
    else if (!p.foreign && m.st === 'pending' && p.age >= SANGMU_MAX_AGE) { enl = S.year * 12 + 11; enlTag = '입대 시한'; }
    const ret = enl !== null ? (p.team === 'MIL' ? p.milReturn : enl + 18) : null;
    for (let k = 0; k <= 3; k++) {
      const Y = Y0 + k, a = p.age + k, o = projFrom(o0, p.age, c, k); let why = null, tag = '';
      if (k > 0) alive *= 1 - retireP(a - 1, projFrom(o0, p.age, c, k - 1));
      if (enl !== null && enl <= Y * 12 + 5 && ret > Y * 12 + 5) why = enlTag === '복무 중' ? `복무 중(전역 ${Math.floor(ret / 12)}.${ret % 12 + 1})` : enlTag;
      else if (enl !== null && p.team === 'MIL' && ret <= Y * 12 + 5) tag = '전역 복귀';
      else if (enl !== null && k === 0 && p.team !== 'MIL') tag = enlTag;
      if (!why && k > 0 && alive < 0.5) why = '은퇴 가능성';
      const yrs = p.contract ? p.contract.years : 1;
      if (!why && p.foreign) { if (k >= yrs) tag = '외국인 재계약 미정'; }
      else if (!why && p.fa && k >= yrs && p.fa.svc + yrs >= this.faReq(p)) why = `FA 자격 예상(${Y0 + yrs - 1} 시즌 뒤)`;
      else if (!why && p.fa && k === 0 && yrs <= 1 && p.fa.svc + 1 >= this.faReq(p)) tag = 'FA 예정';
      out.push({ k, Y, a, o: Math.round(o * 10) / 10, why, tag });
    }
    return out;
  };
  /* 한 해의 뎁스: ents = [{ p, o, tag }] → { pos: { st, bk[], yg } , SP: [5], RP: [7] } */
  proto._depthYear = function (ents) {
    const B = ents.filter(e => e.p.type === 'B'), P = ents.filter(e => e.p.type === 'P'), used = new Set(), res = {};
    for (const ps of FORD) {
      let best = null, bs = -1e9;
      for (const e of B) { if (used.has(e.p.id)) continue; const l = this.fitLevel(e.p, ps); if (l < 1) continue; const s = e.o - (l === 1 ? 1.5 : 0); if (s > bs) { bs = s; best = e; } }
      if (best) used.add(best.p.id); res[ps] = { st: best, bk: [], yg: null };
    }
    for (const ps of SHOW) {
      const r = res[ps], c = B.filter(e => e !== r.st && this.fitLevel(e.p, ps) >= 1).sort((a, b) => (used.has(a.p.id) - used.has(b.p.id)) || b.o - a.o);
      r.bk = c.slice(0, 2); const shown = new Set(r.bk.map(e => e.p.id));
      r.yg = c.filter(e => !shown.has(e.p.id) && e.p.age <= 23).sort((a, b) => b.o - a.o)[0] || null;
      r.n = c.length + (r.st ? 1 : 0);
    }
    { const dh = B.filter(e => !used.has(e.p.id)).sort((a, b) => b.o - a.o); res.DH = { st: dh[0] || null, bk: dh.slice(1, 2), yg: null, n: dh.length }; }   // 지명타자: 수비 주전을 뺀 가장 강한 타자(표시만, 필요도 계산에는 넣지 않음)
    const sp = P.filter(e => e.p.role === 'SP').sort((a, b) => b.o - a.o), rp = P.filter(e => e.p.role !== 'SP').sort((a, b) => b.o - a.o);
    res.SP = { list: sp.slice(0, 5), more: sp.slice(5, 8), n: sp.length }; res.RP = { list: rp.slice(0, 7), more: rp.slice(7, 9), n: rp.length };
    return res;
  };
  const slotStr = (d, s) => s === 'SP' ? avgN(d.SP.list, 5) : s === 'RP' ? avgN(d.RP.list, 6) : d[s].st ? d[s].st.o : 0;
  const avgN = (l, n) => { let x = 0; for (let i = 0; i < n; i++) x += l[i] ? l[i].o : 30; return x / n; };   // 빈 자리는 OVR 30(대체 선수 수준)으로 계산
  /* 리그 기준: 10개 구단 올해 능력순 뎁스의 자리별 평균 */
  proto.depthRef = function () {
    const S = this.S, key = `${S.year}|${S.phase}|${S.day}`; if (this._dref && this._dref.key === key) return this._dref.v;
    const v = {}; for (const s of SLOTS) v[s] = 0; const TE = Object.keys(S.teams);
    for (const t of TE) { const d = this._depthYear(this.players(t).map(p => ({ p, o: this.ovr(p) }))); for (const s of SLOTS) v[s] += slotStr(d, s) / TE.length; }
    for (const s of SLOTS) v[s] = Math.round(v[s] * 10) / 10;
    this._dref = { key, v }; return v;
  };
  const LVL = d => d >= 3 ? 'good' : d >= -3 ? 'avg' : d >= -8 ? 'weak' : 'gap';
  /* 내 구단(기본) 뎁스 계획: years[k] = { Y, d(뎁스), str{slot}, lvl{slot} }, risk{slot} = { need(0~1), worst, k } */
  proto.depthPlan = function (t) {
    const S = this.S; t = t || S.userTeam; const key = `${t}|${S.year}|${S.phase}|${S.day}|${(S.off && S.off.step) || ''}|${S.teams[t].ids.join(',')}|${(S.mil || []).length}`;
    if (this._dplan && this._dplan.key === key) return this._dplan.v;
    const ps = this.players(t).concat(Object.values(S.players).filter(p => p.team === 'MIL' && p.milTeam === t));
    const lines = new Map(ps.map(p => [p.id, this._depthLine(p, t)])), ref = this.depthRef(), years = [];
    for (let k = 0; k <= 3; k++) {
      const ents = []; for (const p of ps) { const l = lines.get(p.id)[k]; if (l.why || (k === 0 && p.team === 'MIL')) continue; ents.push({ p, o: l.o, tag: l.tag, line: l }); }
      const d = this._depthYear(ents), str = {}, lvl = {};
      for (const s of SLOTS) { str[s] = Math.round(slotStr(d, s) * 10) / 10; lvl[s] = s !== 'SP' && s !== 'RP' && !d[s].st ? 'gap' : LVL(str[s] - ref[s]); }
      years.push({ k, Y: baseYear(S) + k, d, str, lvl });
    }
    const W = [0.6, 1, 0.85, 0.7], risk = {};   // 올해는 이미 굴러가는 시즌이라 가중을 낮춘다(드래프트·FA는 내년부터 효과) ⚠ 가중 설정
    for (const s of SLOTS) { let need = 0, k0 = 0; for (const y of years) { const v = W[y.k] * clamp((ref[s] - y.str[s]) / 15, 0, 1); if (v > need) { need = v; k0 = y.k; } } risk[s] = { need: Math.round(need * 100) / 100, k: k0, worst: years[k0].lvl[s], Y: years[k0].Y }; }
    const out = { t, ref, years, risk, lines, order: SLOTS.slice().sort((a, b) => risk[b].need - risk[a].need) };
    this._dplan = { key, v: out }; return out;
  };
  { const _inv = proto.invalidate; proto.invalidate = function () { this._dplan = null; return _inv.apply(this, arguments); }; }   // 로스터·능력 변화 시 전망 다시 계산
  proto.depthSlots = () => SLOTS.slice();
  proto.depthSlotKo = s => SLOT_KO[s] || s;
  /* 왜 비는지 한 줄: 올해 주전이 그 해에 빠지는 이유 */
  proto.depthWhy = function (s, plan) {
    plan = plan || this.depthPlan(); const r = plan.risk[s], y0 = plan.years[0], yk = plan.years[r.k];
    if (r.need <= 0) return '';
    if (s === 'SP' || s === 'RP') { const gone = (s === 'SP' ? y0.d.SP.list : y0.d.RP.list.slice(0, 6)).filter(e => { const l = plan.lines.get(e.p.id)[r.k]; return l && l.why; }); const miss = s === 'SP' ? Math.max(0, 5 - yk.d.SP.list.length) : 0;
      return `${yk.Y} ${SLOT_KO[s]} 평균 ${yk.str[s]} (리그 ${plan.ref[s]})${gone.length ? ` · 빠지는 선수: ${gone.map(e => `${e.p.ko}(${plan.lines.get(e.p.id)[r.k].why})`).join(', ')}` : ''}${miss ? ` · 선발 ${miss}자리 빔` : ''}`; }
    const st0 = y0.d[s].st, stk = yk.d[s].st;
    if (!stk) return `${yk.Y} ${SLOT_KO[s]}를 맡을 선수가 없습니다.`;
    const l0 = st0 ? plan.lines.get(st0.p.id)[r.k] : null;
    if (st0 && l0 && l0.why) return `${st0.p.ko}이(가) ${l0.why.replace(/\(.*$/, '')}(으)로 빠지면 ${yk.Y} 주전은 ${stk.p.ko}(${Math.round(stk.o)}) — 리그 평균 ${Math.round(plan.ref[s])}`;
    return `${yk.Y} 예상 주전 ${stk.p.ko}(${Math.round(stk.o)}) — 리그 평균 ${Math.round(plan.ref[s])}${r.k > 0 && st0 && st0.p.id === stk.p.id && stk.o < st0.o - 0.5 ? ' · 하락 예상' : ''}`;
  };
  /* 후보·외부 선수 한 명이 내 뎁스 어디에 들어가는가(스카우트 추정치만 사용). 결과 없으면 null
   *  kind: 'start'(그 해 예상 주전보다 낫다) · 'backup'(입단 첫해 백업 이상) · 'long'(3년 안엔 아니지만 추정 상한이 리그 평균 근처 이상, 공백 큰 자리만) · null */
  const slotOf = p => p.type === 'P' ? (p.role === 'SP' ? 'SP' : 'RP') : (SHOW.includes(p.pos) ? p.pos : null);
  proto.depthSlotOf = slotOf;
  proto.depthFit = function (p, plan) {
    if (!p) return null; const s = slotOf(p); if (!s) return null; plan = plan || this.depthPlan();
    const e = p.team === 'DRAFT' ? this.scoutEst(p) : null; if (p.team === 'DRAFT' && !e) return null;
    const o0 = e ? e.o : this.ovr(p), c = e ? e.ceil : visCeil(p), Y0 = baseYear(this.S), join = p.team === 'DRAFT' ? Math.max(Y0, p.rookie || Y0 + 1) : Y0;
    const r = plan.risk[s]; let best = null;
    for (const y of plan.years) {
      if (y.Y < join) continue; const o = projFrom(o0, p.age, c, y.Y - Y0);
      const cur = s === 'SP' ? (y.d.SP.list[4] ? y.d.SP.list[4].o : 30) : s === 'RP' ? (y.d.RP.list[5] ? y.d.RP.list[5].o : 30) : (y.d[s].st ? y.d[s].st.o : 0);
      const bk = s === 'SP' || s === 'RP' ? cur - 4 : (y.d[s].bk[0] ? y.d[s].bk[0].o : 0);
      if (o >= cur + 0.5 && (o >= plan.ref[s] - 6 || r.need >= 0.3)) {   // 공백이 큰 자리는 리그 평균에 못 미쳐도 지금 주전보다 나으면 '주전 가능'
        best = { s, kind: 'start', Y: y.Y, o: Math.round(o), need: r.need }; break; }
      if (!best && y.Y === join && o >= bk + 0.5) best = { s, kind: 'backup', Y: y.Y, o: Math.round(o), need: r.need };
    }
    if (!best && r.need >= 0.2 && c !== null && c !== undefined) { const yl = plan.years[3], cur = s === 'SP' ? (yl.d.SP.list[4] ? yl.d.SP.list[4].o : 30) : s === 'RP' ? (yl.d.RP.list[5] ? yl.d.RP.list[5].o : 30) : (yl.d[s].st ? yl.d[s].st.o : 0);
      if (c >= Math.max(cur + 3, plan.ref[s] - 2)) best = { s, kind: 'long', Y: yl.Y + 1, o: Math.round(c), need: r.need }; }   // 3년 안엔 못 미쳐도 추정 상한이 리그 평균 근처 이상이면 장기 주전 후보
    if (!best) return null;
    best.txt = best.kind === 'long' ? `장기 ${SLOT_KO[s]} 주전 후보(추정 상한 ${best.o})` : best.kind === 'start' ? (s === 'SP' ? `${best.Y} 선발 로테이션 진입 가능` : s === 'RP' ? `${best.Y} 필승조 경쟁` : `${best.Y} ${SLOT_KO[s]} 주전 가능`) : `입단 첫해(${best.Y}) ${SLOT_KO[s]} 백업`;
    best.hot = r.need >= 0.3; return best;
  };
  /* 자리별 추천: 이번·다음 드래프트 후보 중 이 자리에 들어갈 선수. 관찰한 후보 먼저(주전 가능 → 빠른 해 → 추정 점수), 미관찰 후보는 공개 기본 평가로 '관찰 추천' */
  proto.depthRecs = function (s, plan, n) {
    plan = plan || this.depthPlan(); const out = [];
    for (const p of (this.prospectAll ? this.prospectAll() : [])) { if (slotOf(p) !== s) continue; const f = this.depthFit(p, plan); if (!f) continue; out.push({ p, f, e: this.scoutEst(p), obs: !!(p.sc && p.sc.by && Object.keys(p.sc.by).length) }); }
    out.sort((a, b) => (b.obs - a.obs) || (b.f.kind === 'start') - (a.f.kind === 'start') || (a.f.kind === 'long') - (b.f.kind === 'long') || a.f.Y - b.f.Y || b.e.score - a.e.score);   // 관찰한 후보 먼저, 미관찰은 공개 기본 평가로만(관찰 추천)
    return out.slice(0, n || 3);
  };
  /* FA 시장에서 이 자리에 맞는 선수(시장이 열려 있을 때만). 능력은 시장 화면에 보이는 OVR */
  proto.depthFaFor = function (s) {
    const S = this.S, ids = S.fa || []; const l = ids.map(id => S.players[id]).filter(p => p && p.team === 'FA' && slotOf(p) === s && !(this.hiddenForeign && this.hiddenForeign(p)));
    return l.sort((a, b) => this.ovr(b) - this.ovr(a)).slice(0, 3);
  };

  /* ---------------- 언론 예상 지명 순번(드래프트 전, 학년별) ----------------
   * 공개 기본 평가(p.scout: 현재 능력·성장 상한 기본값, scoutScore)만으로 매긴 순위 → 라운드·라운드 안 위치(1~3번째 상, 4~7 중, 8~10 하, ⚠ 구간 설정).
   * 진짜 능력·AI 구단의 자체 스카우팅은 섞지 않는다(그래서 실제 지명과 다를 수 있음). 11라운드 × 구단 수를 넘으면 '지명권 밖'.
   * 내 평가 순위(userScore: 내 스카우트 관찰 추정, 미관찰은 공개 평가)가 언론보다 1.5라운드(⚠ 설정) 이상 앞서면 저평가, 뒤지면 고평가 주의. */
  const MOCK_GAP = 1.5;
  proto.mockDraft = function (cls) {
    const S = this.S, list = (cls === 2 ? this.prospectList2() : this.prospectList()).filter(p => !(p.pro && p.pro.unl)), nt = Object.keys(S.teams).length, R = (this.dr() && this.dr().rounds) || 11;
    const key = `${S.year}|${S.day}|${S.phase}|${cls}|${list.length}|${S.scoutObs || 0}`; this._mock = this._mock || {}; if (this._mock[cls] && this._mock[cls].key === key) return this._mock[cls].v;
    const byPub = list.slice().sort((a, b) => this.scoutScore(b) - this.scoutScore(a) || (a.id < b.id ? -1 : 1)), byMe = list.slice().sort((a, b) => this.userScore(b) - this.userScore(a) || (a.id < b.id ? -1 : 1));
    const me = new Map(byMe.map((p, i) => [p.id, i + 1])), v = new Map(), slot = k => { if (k > nt * R) return { rd: null, tier: null, label: '지명권 밖' }; const rd = Math.ceil(k / nt), i = k - (rd - 1) * nt, tier = i <= Math.round(nt * 0.3) ? '상' : i <= Math.round(nt * 0.7) ? '중' : '하'; return { rd, tier, label: `${rd}R ${tier}` }; };
    byPub.forEach((p, i) => { const pub = i + 1, mine = me.get(p.id), obs = !!(p.sc && p.sc.by && Object.keys(p.sc.by).length), d = (pub - mine) / nt, a = slot(pub), b = slot(mine);
      v.set(p.id, Object.assign({ rank: pub, my: mine, obs, myLabel: b.rd ? `${b.rd}R급` : '지명권 밖', val: obs && d >= MOCK_GAP ? 'under' : obs && -d >= MOCK_GAP ? 'over' : null }, a)); });
    this._mock[cls] = { key, v }; return v;
  };
  proto.mockOf = function (p) { if (!p || p.team !== 'DRAFT' || !p.pro || p.signed) return null; const S = this.S, dd = this.dr(); if (dd && dd.pool && dd.pool.includes(p.id)) return null; return this.mockDraft(p.pro.cls === 2 ? 2 : 1).get(p.id) || null; };

  /* ---------------- 스카우트 보고서 요약(결론 먼저 + 능력 범위 + 스카우트 회의) ----------------
   * 모두 화면에 보이는 값만: 스카우트 추정(scoutEst), 관찰 잡음이 섞인 세부 능력(scoutReport), 공개 기본 평가(p.scout), 내 뎁스 전망.
   * 20–80 등급은 추정치를 5단위로 반올림, 미래 가치 범위 = 상한 추정 ± 오차. 파악도 = 1 − 상한 오차 ÷ 처음 오차(16) (⚠ 표시용 설정).
   * 결론: 내 평가 순위로 예상 지명 라운드를 잡아 5R 이내 '지명 추천', 9R 이내 '지명 검토', 그 뒤 '하위 라운드 후보', 지명권 밖 '지명 비추천'(⚠ 구간 설정). */
  const r5 = v => clamp(Math.round(v / 5) * 5, 20, 80);
  const PRO = { 컨택: '공을 맞히는 능력이 또래보다 낫다', 선구: '공을 고르는 눈이 좋다', 파워: '힘이 좋아 장타 잠재력이 있다', 타구질: '강한 타구를 자주 만든다', 장타: '장타를 칠 줄 안다', 주력: '발이 빠르다', 수비: '수비 범위가 넓다', 구위: '공에 힘이 있어 삼진을 잡는다', 제구: '제구가 안정적이다', 피홈런: '큰 타구를 잘 허용하지 않는다', 타구억제: '약한 타구를 유도한다', 체력: '많은 이닝을 버틸 체력이 있다' };
  const CON = { 컨택: '헛스윙이 많다', 선구: '공을 고르는 눈이 아직 부족하다', 파워: '힘이 부족하다', 타구질: '타구가 약하다', 장타: '장타력은 아직 거의 없다', 주력: '발이 느린 편이다', 수비: '수비 범위가 좁다', 구위: '구위가 약해 삼진이 적다', 제구: '제구가 흔들린다', 피홈런: '장타를 자주 맞는다', 타구억제: '강한 타구를 자주 맞는다', 체력: '체력이 약해 긴 이닝이 어렵다' };
  proto.depthProj = (o, age, c, k) => projFrom(o, age, c, k);
  proto.scoutBrief = function (p) {
    const S = this.S, e = this.scoutEst(p); if (!e) return null; const rp = this.scoutReport(p), m = this.mockOf(p), Y0 = baseYear(S), nt = Object.keys(S.teams).length, d = this.dr();
    const R = (d && d.rounds) || 11; let myAbs;
    if (m) myAbs = m.my; else if (d && d.pool && d.pool.includes(p.id)) { const pool = d.pool.map(id => S.players[id]).filter(q => q && (!this.scKnown || this.scKnown(q))).sort((a, b) => this.userScore(b) - this.userScore(a)); myAbs = d.pick + pool.findIndex(q => q.id === p.id) + 1; } else myAbs = null;
    const rd = myAbs && myAbs <= nt * R ? Math.ceil(myAbs / nt) : null;
    const verdict = e.n === 0 ? { k: 'need', t: '관찰 필요', s: '언론 예상 순위만 공개' } : !rd ? { k: 'no', t: '지명 비추천', s: '지명권 밖 평가' } : rd <= 5 ? { k: 'go', t: '지명 추천', s: `${rd}라운드 이내` } : rd <= 9 ? { k: 'maybe', t: '지명 검토', s: `${rd}라운드 전후` } : { k: 'late', t: '하위 라운드 후보', s: `${rd}라운드 이후` };
    const advice = []; if (m && m.val === 'under' && m.rd && rd) advice.push(`언론 예상 ${m.label} — ${rd}~${m.rd}라운드 사이에서 노려볼 만함`); else if (m && m.val === 'under' && !m.rd && rd) advice.push(`언론은 지명권 밖으로 봄 — ${rd}라운드 이후 늦게 노려볼 만함`);
    if (m && m.val === 'over') advice.push(`언론 예상 ${m.label}보다 낮게 봄 — 그 순번엔 과함`); if (e.n > 0 && e.conf === '낮음') advice.push('정보 부족 — 추가 관찰 권장');
    const pros = rp.strengths.map(k => `${PRO[k] || k + ' 강점'}(${k} 상위)`), cons = rp.weaknesses.map(k => `${CON[k] || k + ' 보완 필요'}(${k} 하위)`);
    if (e.n > 0 && e.ceil - e.o >= 25 && p.age <= 19) pros.push(`성장 여지가 크다(상한 추정 ${e.cLo}~${e.cHi})`);
    if (e.n > 0 && e.o < 35) cons.push(`지금 당장 1군에서 쓰기엔 이르다(현재 ${e.oLo}~${e.oHi})`); if (e.n > 0 && e.ceil < 45) cons.push('성장 상한이 높게 보이진 않는다'); if (e.ceilSd >= 12) cons.push('정보가 적어 평가 폭이 넓다');
    const plan = this.depthPlan(), f = this.depthFit(p, plan), s = slotOf(p); let role = null;
    if (f) role = { t: f.kind === 'start' ? '주전 경쟁형' : f.kind === 'backup' ? '백업형' : '장기 육성형', s: f.txt + (f.hot ? ' · 공백이 큰 자리' : '') };
    else if (s) { const y = plan.years[3], st = s === 'SP' || s === 'RP' ? null : y.d[s].st; role = { t: '2군 육성형', s: st ? `${SLOT_KO[s]} ${st.p.ko}(${Math.round(st.o)})이(가) ${y.Y}까지 주전 전망 — 당장 자리는 없음` : `${SLOT_KO[s]} 경쟁에서 아직 밀리는 전망` }; }
    const ranges = e.n >= 1 ? rp.subs.map(([k, v]) => ({ k, v, lo: clamp(Math.round(v - rp.sd), 20, 80), hi: clamp(Math.round(v + rp.sd), 20, 80) })) : [];
    const vo = this.scoutVoices(p), scouts = (S.scouts || []).map(sc => { const b = p.sc && p.sc.by && p.sc.by[sc.id], v = vo.find(x => x.sid === sc.id), st = this.scoutStyle(sc); return { sid: sc.id, name: sc.name, sty: st.label, n: b ? b.n : 0, est: b && b.n ? Math.round(b.mc / b.n * 10) / 10 : null, k: v ? (v.stake || v.k) : null, text: v ? v.text : null }; });
    const J = p.team === 'DRAFT' ? Math.max(Y0 + 1, p.rookie || Y0 + 1) : Y0, path = [];
    for (let k = 0; k <= 4; k++) { const Y = J + k, kk = Y - Y0; const yy = plan.years.find(x => x.Y === Y), lvl = !yy || !s ? null : s === 'SP' ? (yy.d.SP.list[4] ? yy.d.SP.list[4].o : 30) : s === 'RP' ? (yy.d.RP.list[5] ? yy.d.RP.list[5].o : 30) : (yy.d[s].st ? yy.d[s].st.o : null);
      const pm = projFrom(e.o, p.age, e.ceil, kk), pl = projFrom(e.o, p.age, Math.max(e.o, e.ceil - e.ceilSd), kk), ph = projFrom(e.o, p.age, e.ceil + e.ceilSd, kk);
      path.push({ Y, o: Math.round(pm * 10) / 10, lo: Math.round(Math.min(pm, pl, ph) * 10) / 10, hi: Math.round(Math.max(pm, pl, ph) * 10) / 10, bar: lvl === null ? null : Math.round(lvl * 10) / 10 }); }
    const multi = scouts.filter(x => x.n >= 1).length >= 2;
    return { e, now: r5(e.o), fv: r5(e.ceil), fvLo: r5(e.ceil - e.ceilSd), fvHi: r5(e.ceil + e.ceilSd), know: Math.round(clamp(1 - e.ceilSd / 16, 0, 1) * 100), verdict, advice, pros, cons, role, ranges, sd: rp.sd, scouts, pub: { ceil: Math.round(p.scout.ceil), label: m ? m.label : null }, path, slot: s, slotKo: s ? SLOT_KO[s] : '', multi, hot: !!(f && f.hot), mock: m, fit: f };
  };
  /* 드래프트 필요도: 인원 부족과 뎁스 공백(내년~3년 뒤) 중 큰 값. 반환 형식은 기존과 같다 */
  const _needs = proto.draftNeeds;
  const GMAP = { C: ['C'], IF: ['1B', '2B', '3B', 'SS'], OF: ['LF', 'CF', 'RF'], SP: ['SP'], RP: ['RP'] };
  proto.draftNeeds = function () {
    const base = _needs.call(this); let plan; try { plan = this.depthPlan(); } catch (e) { return base; }
    for (const g in base) { const dn = Math.max(...GMAP[g].map(s => plan.risk[s].need)), need = Math.round(Math.max(base[g].need, dn) * 100) / 100; base[g].need = need; base[g].depth = Math.round(dn * 100) / 100; base[g].level = need >= 0.3 ? 'high' : need >= 0.12 ? 'mid' : 'low'; base[g].slots = GMAP[g].filter(s => plan.risk[s].need >= 0.12); }
    return base;
  };
  /* 육성 파이프라인(Stove Office 비교 차용 4): 자리별 현재 주전 + 내 구단 24세 이하 국내 선수(군 복무 포함)와 '1군 예상 연도'.
   *  1군 예상 연도 = depthPlan(보이는 정보만: 지금 OVR + 스카우트 추정 상한)에서 처음으로 주전·백업(투수는 선발 5·불펜 7) 안에 드는 해. 3년 뒤까지 없으면 null(4년+).
   *  자리 배정: 타자는 그 해 뎁스에서 맡은 자리, 없으면 주포지션(지명타자는 수비 적합도가 가장 높은 자리), 투수는 선발/구원 역할. 정답(진짜 정점)은 쓰지 않는다. */
  proto.pipeline = function (t) {
    const S = this.S; t = t || S.userTeam; const plan = this.depthPlan(t), Y0 = plan.years[0].Y;
    const ps = this.players(t).concat(Object.values(S.players).filter(p => p.team === 'MIL' && p.milTeam === t)).filter(p => p.age <= 24 && !p.foreign);
    const where = (p, d) => {
      if (p.type === 'P') { if (d.SP.list.some(e => e.p.id === p.id)) return { s: 'SP', r: '선발' }; if (d.RP.list.some(e => e.p.id === p.id)) return { s: 'RP', r: '불펜' }; return null; }
      for (const s of SHOW) { const x = d[s]; if (x.st && x.st.p.id === p.id) return { s, r: '주전' }; } for (const s of SHOW) { if (d[s].bk.some(e => e.p.id === p.id)) return { s, r: '백업' }; } return null;
    };
    const home = p => { if (p.type === 'P') return p.role === 'SP' ? 'SP' : 'RP'; if (SHOW.includes(p.pos)) return p.pos; let b = '1B', bl = -1; for (const s of SHOW) { const l = this.fitLevel(p, s); if (l > bl) { bl = l; b = s; } } return b; };
    const out = {}; for (const s of SLOTS) { const d0 = plan.years[0].d; out[s] = { s, ko: SLOT_KO[s], cur: s === 'SP' ? d0.SP.list.slice(0, 2).map(e => e.p) : s === 'RP' ? d0.RP.list.slice(0, 2).map(e => e.p) : d0[s].st ? [d0[s].st.p] : [], lvl: plan.risk[s].worst, list: [] }; }
    for (const p of ps) {
      let first = null; for (const y of plan.years) { const w = where(p, y.d); if (w) { first = { Y: y.Y, k: y.k, s: w.s, r: w.r }; break; } }
      const s = first ? first.s : home(p), line = plan.lines.get(p.id) || [];
      out[s].list.push({ p, id: p.id, ko: p.ko, age: p.age, o: this.ovr(p), c: visCeil(p), Y: first ? first.Y : null, r: first ? first.r : null, now: !!(first && first.k === 0 && p.active), mil: p.team === 'MIL', o3: line[3] ? line[3].o : null });
    }
    for (const s of SLOTS) out[s].list.sort((a, b) => (a.Y === null) - (b.Y === null) || (a.Y || 0) - (b.Y || 0) || b.o - a.o);
    return { Y0, slots: out, n: ps.length };
  };
});
