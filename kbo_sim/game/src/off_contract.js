(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'), require('../../web/src/engine.js'));
  else factory(root.KBOLeague, root.KBOEngine);
})(typeof self !== 'undefined' ? self : this, function (LG, Engine) {
  'use strict';
  /* [오프시즌 분할] 오프시즌 계약·FA 시장가·구단 충성도 — 원본 offseason.js 순서 그대로. 공용 심볼은 off_common.js(LG.OFFC). */
  const { proto, clamp, TEAMS, FA_END, BONUS_SHARE, rngFor, news, FOREIGN_NEW, FOREIGN_RAISE } = LG.OFFC;
  /* ---------------- 오프시즌 ---------------- */
  proto.askSalary = function (p) { return Math.max(this.minSal(), Math.round(this.price(p) * (p.age >= 34 ? 0.9 : 1.12) * 10) / 10); };
  /* ---------------- FA 시장가·제시(계약금 포함) ----------------
   * 시장가(mv) = 연 보수(계약금 + 연봉 합계 ÷ 계약 연수). FA 승인 선수 풀에서 가치 순위(WAR + 최근 연봉 평균의 10%)를 매겨 실제 FA 계약 분포로 환산한다.
   * 2025·2026 FA 계약(연 보수): 1위권 25~28억 · 상위 10% 20억 · 20% 16.5억 · 35% 13억 · 중간 10억 · 65% 7.5억 · 80% 5억 · 하위 2.5억.
   * 선수는 제시 연 보수(= (계약금 + 연봉 × 연수) ÷ 연수)가 요구액 이상일 때만 응한다. 요구액 = 시장가 × 이적 프리미엄(원소속 외 +4%) × 경쟁(관심 구단당 +1.5%, 최대 4곳)
   * × 계약 기간 보정(선호 기간보다 짧으면 연 4%↑) × 시장 경과 할인(시즌 중 하루 0.4%↓, 최대 30%). 계약금은 계약 시 한 번에 지급(현금), 경쟁균형세는 연 평균 보수로 계산. */
  const FA_CURVE = [[0, 28], [0.1, 21], [0.2, 17], [0.35, 13], [0.5, 10], [0.65, 7.5], [0.8, 5], [1, 2.5]];
  const faCurve = q => { for (let i = 1; i < FA_CURVE.length; i++) if (q <= FA_CURVE[i][0]) { const a = FA_CURVE[i - 1], b = FA_CURVE[i]; return a[1] + (b[1] - a[1]) * (q - a[0]) / (b[0] - a[0]); } return FA_CURVE[FA_CURVE.length - 1][1]; };
  proto._fvScore = function (p) { const a = p.age, f = a <= 29 ? 1.12 : a <= 31 ? 1 : Math.max(0.55, 1 - 0.07 * (a - 31)); return Math.max(0, this.war(p)) * f + 0.1 * this._salAvg(p); };   // 가치 = WAR × 나이 보정(젊을수록 가산, 32세부터 감가) + 최근 연봉 평균의 10%
  proto._prefYears = function (p) { const a = p.age; return a <= 34 ? 4 : a <= 37 ? 3 : a <= 40 ? 2 : 1; };
  proto._priceClass = function (final) {   // FA 승인 선수 풀의 시장가 산정(final=true 이면 확정)
    const pool = this.faList().filter(p => p.faInfo && p.faInfo.grade && !p.foreign && !p.faInfo.mvFinal).sort((a, b) => this._fvScore(b) - this._fvScore(a)), n = pool.length;
    pool.forEach((p, i) => { p.faInfo.mv = Math.round(faCurve(n > 1 ? i / (n - 1) : 0) * 10) / 10; if (final) p.faInfo.mvFinal = true; });
  };
  proto.faMV = function (p) { if (!p.faInfo || !p.faInfo.grade || p.foreign) return null; if (p.faInfo.mv === undefined) this._priceClass(false); return p.faInfo.mv; };
  /* FA 자격자의 1년 재계약 요구액: 리그 FA 자격자 중 가치 순위 상위 27%가 시장에 나온다고 보고 시장가 곡선에 대입(재계약은 시장가의 80%) */
  /* 1년 재계약 연봉: 현재 연봉에서 시장 요구액(가치)으로 부분 조정 — 오르면 60%, 내리면 40%만 반영(연봉 급등락 완화) */
  /* ---------------- 구단 충성도(0~100) ----------------
     근속(해당 구단 등록 시즌 수 `p.tn`), 입단 구단(드래프트 지명 구단 = 현 구단), 연고 출신(고교 소재지가 구단 연고, 지역 연고 학교 표), 원클럽 이력, 베테랑 가산으로 산정.
     충성도 55 초과분은 원소속 구단과의 계약에서 요구액 할인(최대 12%)으로 반영(재계약 요구액은 절반 적용). 선수 평가 점수에서도 원소속 가산을 키운다. */
  proto.loyalty = function (p, t) {
    t = t || p.team; if (p.foreign || !t || t === 'FA' || !(t in this.S.teams)) { if (!(p.faInfo && p.faInfo.from)) return null; t = p.faInfo.from; }
    const dh = p.dh || {}, tn = p.tnTeam === t ? (p.tn || 0) : 0, own = dh.dt === t, items = [];
    let v = 40; if (tn > 0) { const a = Math.min(7, tn) * 4 + Math.min(3, Math.max(0, tn - 7)); v += a; items.push(['근속 ' + tn + '년', a]); }
    if (own) { v += 8; items.push(['입단 구단(' + (dh.y || '') + ' 지명)', 8]); if (dh.one) { v += 5; items.push(['원클럽 이력', 5]); } }
    if (this._hometown(p, t)) { v += 8; items.push(['연고 출신(' + dh.school + ')', 8]); }
    if (own && p.age >= 33) { v += 3; items.push(['베테랑', 3]); }
    if (p.loyAdj && t === p.team) { v += p.loyAdj; items.push(['최근 대우(면담·출전)', p.loyAdj]); }
    if (p.arcLoy && t === p.team) for (const x of p.arcLoy) { const age = this.S.year - x.y, a = Math.round(x.v * (age <= 0 ? 1 : age === 1 ? 0.8 : age === 2 ? 0.5 : 0)); if (a) { v += a; items.push(['이야기: ' + x.t, a]); } }   // ⚠ 스토리 아크의 선택이 몇 해에 걸쳐 재계약·FA 협상에 반영(해마다 약해짐)
    return { team: t, v: clamp(Math.round(v), 0, 100), items };
  };
  proto._hometown = function (p, t) { const h = (this.S.schoolHome || {})[p.dh && p.dh.school]; return !!(h && h.includes(t)); };   // 고교 소재 지역이 해당 구단 연고
  proto.loyDiscount = function (p, t) { const l = this.loyalty(p, t); if (!l || l.team !== (t || p.team)) return 0; const lb = this.legendBound && this.legendBound(p, l.team); return Math.max(0, Math.min(lb ? 0.2 : 0.12, (l.v - 55) * 0.0027 + (lb ? 0.06 : 0))); };   // 영구결번 후보는 원구단 잔류 할인이 더 크다(⚠ 최대 20%)
  /* 프랜차이즈 스타: 이 구단(t)의 충성도가 70 이상이고 가치(WAR 1.0 이상)가 높은 국내 선수가 이 구단에서 FA로 나왔을 때.
     구단은 이사회를 강하게 설득해 예산을 넘겨서라도 붙잡으려 한다 — 내 팀은 이사회 설득 성공 확률↑·신뢰도 하락↓, AI 구단은 여유자금이 모자라도(부족분이 비용의 45% 이내) 특별 승인으로 우선 입찰한다. */
  proto.faStar = function (p, t) {
    if (!p || p.foreign || p.team !== 'FA' || !p.faInfo || !t || p.faInfo.from !== t) return null;
    const lb = this.legendBound ? this.legendBound(p, t) : null; if (!lb && this.war(p) < 1.0) return null;   // 영구결번 후보(한 구단 선수, 구단 WAR 회색선 이상)는 충성도와 관계없이 프랜차이즈 스타
    const l = this.loyalty(p, t); if ((!l || l.team !== t || l.v < 70) && !lb) return null; const v = Math.max(l && l.team === t ? l.v : 0, lb ? 70 : 0); return { v, s: clamp((v - 70) / 30, lb ? 0.6 : 0, 1), legend: lb || null };
  };
  /* 재계약(비FA) 요구액: 현재 연봉에서 올해 가치 기준 요구액 쪽으로 올릴 땐 0.6·내릴 땐 0.4만큼 이동하되, 한 해 인상은 +100%(×2)까지로 제한한다.
     이전에는 한 시즌 WAR가 튀면 ×3 이상을 요구하고 그 인상이 다음 해 기준이 돼 리그 상위 40명 평균 연봉이 3년 만에 +33%(상한의 97%)까지 쌓였다. 상한 ×2에서 5년 +19%(연 3.5%)로 완만해진다. ⚠ 한도 값은 실제 인상률 자료가 없는 보정값. */
  proto._blendAsk = function (p) { const cur = p.contract.salary, ask = this.askSalary(p) * (1 + (this._teamFactor ? this._teamFactor(p) : 0)), v = cur + (ask > cur ? 0.6 : 0.4) * (ask - cur); return Math.max(this.minSal(), Math.round(Math.max(Math.min(v, cur * 2 + 0.2), cur * 0.7) * 10) / 10); };   // 팀 성적 보정(가을야구 실패 시 삭감 방향)·삭감 한도 −30%
  proto.resignAsk = function (p) {
    const ld = 1 - 0.5 * this.loyDiscount(p, p.team), base = Math.max(this.minSal(), Math.round(this._blendAsk(p) * ld * 10) / 10); if (p.foreign || !this.faEligible(p)) return base;
    const sc = this._fvScore(p); let n = 0, rank = 0; for (const t of TEAMS) for (const q of this.players(t)) if (!q.foreign && this.faEligible(q)) { n++; if (this._fvScore(q) > sc) rank++; }
    const mv = faCurve(Math.min(1, rank / Math.max(1, 0.27 * n)));
    /* FA 자격자는 올해 성적에 비례한 시장가(0.8 × FA 시장가 곡선)를 요구한다. 성적이 나쁘면 요구가 현재 연봉보다 낮아질 수 있다(삭감 한도 −30%, 팀 성적 보정은 개인이 뛰어나지 않을 때만) */
    const cur = p.contract.salary, mk = 0.8 * mv * ld * (1 + (this._teamFactor ? this._teamFactor(p) : 0)); return Math.max(this.minSal(), Math.round((mk < cur ? Math.max(mk, cur * 0.7) : mk) * 10) / 10);
  };
  const faDecayAt = d => 1 - Math.min(0.3, 0.0015 * d + 0.00004 * d * d);   // 미계약 기간이 길수록 요구액 하락이 가속: 30일 -8%, 60일 -23%, 75일 -30%(한도)
  proto._marketDecay = function () { const S = this.S, m = S.faMkt; return m ? faDecayAt(m.day) : S.phase === 'offseason' ? 1 : faDecayAt(FA_END) * (1 - Math.min(0.2, 0.003 * (S.day || 0))); };   // 개막 후에는 추가로 -0.3%/일(최대 -20%)
  proto.faTerms = function (p, t, noAdj) {
    const S = this.S; t = t || S.userTeam; const info = p.faInfo, graded = !!(info && info.grade) && !p.foreign, decay = this._marketDecay() * (noAdj || !this._negAdj ? 1 : this._negAdj(p, t));   // 협상 중 호감도 보정(±7%)
    if (!graded) { const ask = Math.round(this.askSalary(p) * decay * 10) / 10; return { graded: false, pref: 1, maxYears: 1, mv: ask, ext: false, comp: 1, req: () => Math.max(this.minSal(), ask) }; }
    const mv = this.faMV(p), pref = this._prefYears(p), ext = info.from !== t;
    let n = 0; for (const x of TEAMS) if (x !== t && x !== S.userTeam && this.faRoom(x) >= mv && this.cbtPay(x, this.S.phase === 'offseason') + mv < this.cbtCap() * 0.97) n++;
    const comp = info.grade === 'C' ? 1 : 1 + 0.015 * Math.min(4, n), disc = ext ? 0 : this.loyDiscount(p, t), base = mv * decay * (ext ? (this._hometown(p, t) ? 1.0 : 1.04) : 1 - disc) * comp;
    return { graded: true, pref, maxYears: 4, mv, ext, comp, disc, req: y => Math.round(base * (1 + 0.04 * Math.max(0, pref - y)) * (1 - 0.02 * Math.max(0, y - pref)) * 100) / 100 };
  };
  /* 요구 조건에 맞춘 기본 제시(계약금 35%): 연봉은 올림해서 요구액을 넘긴다 */
  proto.faDefaultOffer = function (p, t, years) {
    const tm = this.faTerms(p, t), y = clamp(years || tm.pref, 1, tm.maxYears), total = tm.req(y) * y;
    if (!tm.graded) return { years: 1, salary: Math.ceil(tm.req(1) * 10) / 10, bonus: 0 };
    const bonus = y >= 2 ? Math.round(total * BONUS_SHARE * 10) / 10 : 0, salary = Math.ceil(((total - bonus) / y) * 10 - 1e-9) / 10;   // 계약금은 2년 이상 계약에만(단년 계약은 연봉만)
    return { years: y, salary, bonus };
  };
  proto.faEvaluate = function (p, offer, t) {
    const tm = this.faTerms(p, t), y = Math.round(offer.years), sal = +offer.salary, bon = +offer.bonus || 0;
    if (!(y >= 1 && y <= tm.maxYears)) return { ok: false, msg: tm.graded ? `계약 기간은 1~${tm.maxYears}년이어야 합니다.` : 'FA 자격이 없는 선수는 1년 계약만 가능합니다.' };
    if (!(sal >= this.minSal() - 1e-9)) return { ok: false, msg: `연봉은 최소 ${this.minSal()}억입니다.` };
    if (bon < 0 || (!tm.graded && bon > 0)) return { ok: false, msg: tm.graded ? '계약금은 0 이상이어야 합니다.' : '자격이 없는 선수에게는 계약금을 줄 수 없습니다.' };
    if (bon > 0 && y < 2) return { ok: false, msg: '계약금은 2년 이상 계약에만 줄 수 있습니다. 단년 계약은 연봉만 제시하세요.' };
    const per = (bon + sal * y) / y, req = tm.req(y);
    if (bon > 0.7 * (bon + sal * y)) return { ok: false, msg: '계약금은 총액의 70%를 넘을 수 없습니다.', per, req, tm };
    if (per + 1e-9 < req) return { ok: false, msg: `거절: 제시 총액 ${(per * y).toFixed(1)}억(연 ${per.toFixed(1)}억 × ${y}년)이 요구액 ${(req * y).toFixed(1)}억(연 ${req.toFixed(1)}억)에 못 미칩니다.${per >= req * 0.9 ? ' 근접합니다.' : ''}`, per, req, tm };
    return { ok: true, per, req, tm, y, sal, bon };
  };
  proto._aiDeal = function (t, p) {   // AI 구단의 영입 조건(선호 기간, 요구액 그대로, 계약금 35%) — 여유자금·상한 안이면 계약
    if (this._noReturn && this._noReturn(p, t)) return null;   // 보류선수 명단에서 제외한 선수는 그 오프시즌에 원소속 복귀 불가
    const tm = this.faTerms(p, t), o = this.faDefaultOffer(p, t, tm.pref), per = (o.bonus + o.salary * o.years) / o.years;
    if (this.cbtPay(t, this.S.phase === 'offseason') + per * (this.S.calib.cbtK || 1) > this.cbtCap() * 0.97) return null;
    const cost = o.salary + o.bonus / o.years + this.faCompCost(p, t), room = this.faRoom(t), star = this.faStar(p, t);   // 외부 FA 영입 시 보상금도 예산에 반영
    if (room < cost) { if (!star || cost - room > 0.45 * cost) return null; return Object.assign({ per, tm, special: Math.round((cost - room) * 10) / 10 }, o); }   // 프랜차이즈 스타: 이사회 특별 승인(예산 초과 허용)
    return Object.assign({ per, tm }, o);
  };
  /* 입단 경로를 사람이 읽기 쉬운 짧은 표현으로(예: 2라운드 지명 · FA 영입 · 외국인 영입 · 트레이드 영입(KIA)). 옛 저장 파일의 표기('외국인 선수 계약')도 변환 */
  proto.fromLabel = function (p) {
    const h = p.myFrom && p.myFrom.how; if (!h) return ''; const m = /^드래프트 (\d+)라운드 지명$/.exec(h); if (m) return `${m[1]}라운드 지명`;
    if (/^트레이드\(/.test(h)) return h.replace(/^트레이드\((.*)\)$/, '트레이드 영입($1)'); if (h === '외국인 선수 계약') return p.aq ? '아시아쿼터 영입' : '외국인 영입'; if (h === '부상 대체 외국인') return '대체 외국인 영입'; return h;
  };
  proto._fromText = function (p) { const l = this.fromLabel(p); return l ? ` (${l})` : ''; };   // 기록 소식에 붙는 입단 경로 표기

  /* AI 구단 연말 방출(보류선수 명단 제외): 실제 KBO는 매년 국내 소속 선수 약 44명을 보류 명단에서 제외(2026 등록 621명 중 568명 보류 — kbo_reserve_excluded_2027.csv)하고, 대부분 30세 이상·저능력·출전이 적은 선수다.
   *  이전에는 AI 구단이 FA 자격 없는 국내 선수를 능력과 관계없이 항상 재계약해 저능력 선수가 35세 은퇴 판정까지 남았다(고참 타자 평균 OVR 45→31).
   *  확률 = K × 나이(26~29세 0.25·30~32세 0.6·33세+ 1) × 능력(OVR 48 이상 0 → 38 이하 1) × 출전(출전 비중 0.7 이상 0 → 0.3 이하 1). 같은 유형(타자/투수) 국내 선수가 CUT.minType 이하면 방출하지 않고, 구단당 연 CUT.max명까지. ⚠ 계수는 게임 설정(실제 인원에 맞춘 보정) */
  const CUT = { k: 0.8, max: 8, minType: 38 };
  proto._aiCut = function (p, t, o, cutN) {
    const S = this.S, a = p.age; if (p.foreign || a < 26 || p.compHold || (cutN[t] || 0) >= CUT.max) return false;
    const of = clamp((48 - o) / 10, 0, 1); if (!of) return false;
    const sf = clamp((0.7 - this.playShare(p)) / 0.4, 0, 1); if (!sf) return false;
    const af = a >= 33 ? 1 : a >= 30 ? 0.6 : 0.25;
    if (this.players(t).filter(q => q.type === p.type && !q.foreign).length <= CUT.minType) return false;
    return rngFor(S.seed, S.year, 34, parseInt(p.id.slice(1)) || 1).random() < CUT.k * af * of * sf;
  };
  /* 외국인 재계약 1+1(2년 차 구단 옵션, V331). 근거: KBO 2018-09-11 제5차 이사회 — '신규 외국인선수의 다년 계약은 허용되지 않으며, 입단 2년 차부터 재계약 시 다년 계약을 허용'.
     실제 사례는 대부분 1+1(2년 차는 구단 옵션): NC 데이비슨(2024-11) 2025 150만$ → 2026 170만$ 구단 옵션, 롯데 마차도(2020-12) 65만$ → 80만$, 포기 시 5만$.
     게임: 계약이 끝난 외국인과 시장에 나가기 전 재계약할 때만 1+1을 맺을 수 있다(시장에서 다시 계약하면 방출 후 재입단과 같이 신규로 보아 1년만).
       1년 차 = 재계약 연봉, 2년 차 = 1년 차 × 1.1(⚠ 게임 설정, 실제 +13%·+23%), 포기 바이아웃 = 2년 차 연봉의 6%(⚠ 마차도 5/80 기준).
       시즌이 끝나면 구단이 정한다 — 행사: 2년 차 연봉으로 1년 계약(선수는 거절할 수 없음, 일반 외국인 합산 상한 안이어야 함) · 포기: 바이아웃을 다음 시즌 보수에 넣고 일반 재계약 절차로(재협상·방출).
       시즌 중 방출해도 옵션은 포기로 보아 바이아웃이 붙는다. contract.tOpt = { y: 옵션 시즌, sal: 2년 차 연봉, buy: 바이아웃 } */
  const TOPT = { up: 1.1, buy: 0.06 }, r1c = x => Math.round(x * 10) / 10;
  proto.tOptTerms = function () { return Object.assign({}, TOPT); };
  proto.tOptDue = function (p) { const o = p && p.contract && p.contract.tOpt; return o && o.y === this.S.year + 1 ? o : null; };   /* 이번 시즌 뒤 결정할 옵션 */
  proto.tOptQuote = function (p, s1) { const k = p.aq ? 'aq' : 'gen', b = FOREIGN_NEW[k], s2 = r1c(s1 * TOPT.up), cap2 = Math.max(b, s1 + FOREIGN_RAISE[k]); return { s1: r1c(s1), s2: Math.min(s2, r1c(cap2)), buy: r1c(Math.min(s2, cap2) * TOPT.buy) }; };
  proto._tOptFinY = function () { const ph = this.S.phase; return ph === 'offseason' || ph === 'post' || ph === 'post_done' ? this.S.year + 1 : this.S.year; };
  proto._tOptDrop = function (p, t, why) {   /* 옵션 포기: 바이아웃을 구단 보수에 반영 */
    const S = this.S, o = this.tOptDue(p); if (!o) return 0; delete p.contract.tOpt; const f = S.fin && S.fin.teams[t];
    if (f && o.buy > 0) f.dead = (f.dead || []).concat([{ year: this._tOptFinY(), amt: o.buy, who: `${p.ko}(구단 옵션 포기 바이아웃)` }]);
    (S.tOptLog = S.tOptLog || []).unshift({ y: S.year, t, id: p.id, ko: p.ko, act: 'drop', sal: o.sal, buy: o.buy, why: why || '' }); if (S.tOptLog.length > 60) S.tOptLog.length = 60;
    if (t === S.userTeam) news(this, `${p.ko} 구단 옵션 포기(바이아웃 ${o.buy}억)`); return o.buy;
  };
  proto._tOptRoom = function (p, t, sal) { return p.aq || !this.foreignRoom || sal <= this.foreignRoom(t, p.id, p) + 1e-9; };
  proto._tOptUse = function (p, t) {   /* 옵션 행사 */
    const S = this.S, o = this.tOptDue(p); if (!o) return '결정할 구단 옵션이 없습니다.'; if (!this._tOptRoom(p, t, o.sal)) return `일반 외국인 합산 상한(${this.foreignRoom(t, p.id, p)}억 남음)을 넘어 옵션을 행사할 수 없습니다.`;
    p.contract = this._newContract(p, o.sal, 1); p.salHist = (p.salHist || []).slice(-2).concat([o.sal]);
    (S.tOptLog = S.tOptLog || []).unshift({ y: S.year, t, id: p.id, ko: p.ko, act: 'use', sal: o.sal, buy: o.buy }); if (S.tOptLog.length > 60) S.tOptLog.length = 60; return null;
  };
  proto._tOptSet = function (p, s1) { const q = this.tOptQuote(p, s1); p.contract.tOpt = { y: this.S.year + 2, sal: q.s2, buy: q.buy }; return q; };
  proto.tOptExercise = function (id) {   /* 내 구단: 오프시즌 결산 단계에서 옵션 행사 */
    const S = this.S, p = S.players[id], off = S.off; if (!off || !off.rep.expiring.includes(id)) return '재계약 대상이 아닙니다.';
    const o = this.tOptDue(p), e = this._tOptUse(p, S.userTeam); if (e) return e; off.rep.expiring = off.rep.expiring.filter(x => x !== id); news(this, `${p.ko} 구단 옵션 행사 (${o.sal}억, 1년)`); return null;
  };
  proto.resign1p1 = function (id) {   /* 내 구단: 계약 만료 외국인과 1+1 재계약(요구액 그대로) */
    const S = this.S, p = S.players[id], off = S.off; if (!off || !off.rep.expiring.includes(id)) return '재계약 대상이 아닙니다.'; if (!p.foreign) return '1+1 구단 옵션은 외국인 재계약에만 있습니다.';
    const s1 = this.resignAsk(p); this._tOptDrop(p, S.userTeam, '1+1 재계약'); p.contract = this._newContract(p, s1, 1); const q = this._tOptSet(p, s1); p.salHist = (p.salHist || []).slice(-2).concat([q.s1]);
    off.rep.expiring = off.rep.expiring.filter(x => x !== id); news(this, `${p.ko} 1+1 재계약 (${q.s1}억, 2년 차 ${q.s2}억 구단 옵션 · 포기 시 ${q.buy}억)`); return null;
  };
  proto.release = function (t, id, exercise) {
    const S = this.S, p = S.players[id]; if (!p || p.team !== t) return;
    if (p.sub) delete p.sub; if (p.rehab) delete p.rehab;
    if (this.tOptDue(p)) this._tOptDrop(p, t, '방출');   /* 1+1 옵션 포기 → 바이아웃 */
    p.faInfo = { from: t, grade: exercise && !p.foreign ? this.faGrade(p, t) : null, prev: p.contract.salary, year: S.year + 1 };   // FA 자격이 있으면 등급·보상 정보를 남긴다(year = 이 FA가 뛰게 될 시즌)
    S.teams[t].ids = S.teams[t].ids.filter(x => x !== id); p.active = false; p.team = 'FA'; p.contract = { salary: this.askSalary(p), years: 1 };
    S.fa = S.fa || []; S.fa.push(id); this.invalidate(); if (t === S.userTeam) this.repairSettings(t);
  };
  proto.removeFromTeam = function (t, id) { const S = this.S; if (!S.teams[t]) { if (S.fteams && S.fteams[t]) S.fteams[t].ids = S.fteams[t].ids.filter(x => x !== id); else S.mil = (S.mil || []).filter(x => x !== id); return; } S.teams[t].ids = S.teams[t].ids.filter(x => x !== id); };

  proto.startOffseason = function () {
    { const S0 = this.S; for (const id of S0.fa || []) { const q = S0.players[id]; if (q && q.team === 'FA' && q.faInfo && q.faInfo.grade && (q.faInfo.year || 2027) <= S0.year) { q.faInfo.staleGrade = q.faInfo.grade; q.faInfo.grade = null; } } }   /* 미계약으로 한 시즌을 넘긴 FA: 전년도 FA 등급(보상) 해제 ⚠ 가정 */
    const S = this.S, r = rngFor(S.seed, S.year, 31), user = S.userTeam, rep = { prog: [], retired: [], expiring: [] };
    if (this._subEnd) this._subEnd();   // 시즌이 끝나면 부상 대체 계약은 종료(FA 공시)
    const st = this.standings(); S.regStand = S.regStand || {}; S.regStand[S.year] = st.map(x => x.team); for (const y of Object.keys(S.regStand)) if (+y < S.year - 3) delete S.regStand[y];   // 정규시즌 최종 순위(다음 해 9월 드래프트 지명 순서)
    S.prevRank = {}; { const ch = S.post && S.post.champion, ru = S.post && S.post.runnerUp; let k = 3; for (const x of st) S.prevRank[x.team] = x.team === ch ? 1 : x.team === ru ? 2 : k++; }   // 전년도 성적(동률 해소용): 연도 구단순위는 우승 1위·준우승 2위, 나머지는 정규시즌 순서
    S.history.push({ year: S.year, champion: S.post ? S.post.champion : null, runnerUp: S.post ? S.post.runnerUp : null, userTeam: user, userRank: st.find(x => x.team === user).rank, userRec: st.find(x => x.team === user), top: st.slice(0, 5).map(x => x.team) });
    this.mergeTracking(); if (this._careerSnapshot) this._careerSnapshot();
    // 0) 경쟁균형세 정산(시즌 종료 시점 연봉 기준)
    { const log = this.settleCBT(), my = log.find(x => x.team === user);
      if (my.kind === 'over') news(this, `경쟁균형세: 연봉 ${my.pay}억이 상한 ${my.cap}억을 초과(${my.n}회 연속) → 야구발전기금 ${my.fee}억 납부${my.drop ? ', 다음 드래프트 1라운드 지명 9단계 하락' : ''}`);
      else if (my.kind === 'under') news(this, `경쟁균형세: 연봉 ${my.pay}억이 하한 ${my.fl}억에 미달(${my.n}회 연속) → 유소년 발전기금 ${my.fee}억 납부`);
    }
    const gs0 = this.goalStatus(); if (gs0) this._lastOp = gs0.profit.cur;   // 결산 직전 시즌 손익(목표 평가용)
    this.settleFinance();   // 시즌 재정 결산(CBT 정산과 같은 시점의 보수 기준)
    this._seasonReport();   // 시상·목표 평가·해임 판정
    if (this._challengeEval) { this._rivalSeason(); this._challengeEval(); }
    if (S.coach) this.refreshCoachMarket();   // 코치 시장 일부 교체
    // 1) 성장·노화
    for (const id in S.players) {
      const p = S.players[id]; if (p.retired || p.team === 'DRAFT') continue;
      const share = this.playShare(p); if (this._legendAccrue) this._legendAccrue(p, share);   // 영구결번 판정용 구단 WAR 누적(읽기 전용 기록)
      const pre = p.team === user ? { o0: this.ovr(p), s0: this.sub(p), a0: p.age, ps: Math.round(share * 100), trd: p.tr && p.tr.y === S.year ? p.tr.total : null } : null;   // 성장 공개 연출용 '성장 전' 기록(읽기 전용)
      const cfI = p.team === user && this._invGrowthCF ? this._invGrowthCF(p, () => rngFor(S.seed, S.year, 32, parseInt(id.slice(1))), share) : null;   /* 투자 성과 회계: 투자 효과를 뺀 성장(같은 난수) */
      this._histPlay = share;   /* 성적 이력(history.js)에는 실제 출전 비중만 기록 — 육성 시설 보정은 성장 계산에만 쓴다 */
      const d = this.progress(p, rngFor(S.seed, S.year, 32, parseInt(id.slice(1))), p.team === user && this.investFarm && this.investFarm() !== 0 ? clamp(share + this.investFarm(), 0, 1) : (p.team !== user && S.aiInv && S.aiInv[p.team] && this.invLvT('farm', p.team) ? clamp(share + this.invEffT('farm', p.team) * this.investRampT('farm', p.team), 0, 1) : share));   /* AI 구단 육성 시설(로드맵 E) */   /* 운영 예산 감축이면 음수 */
      this._histPlay = undefined;
      if (cfI) this._invGrowthDone(p, cfI);   // 육성 시설 투자: 내 선수의 출전 비중 보정(투자하지 않으면 그대로)
      if (p.team === user && this._trainRecord) this._trainRecord(p, d);   // 훈련 효과 분석용 기록(읽기 전용)
      if (p.team === user) { rep.prog.push(Object.assign({ id, d }, pre)); (p.ovrHist = p.ovrHist || []).push({ y: S.year + 1, o: this.ovr(p) }); if (p.ovrHist.length > 8) p.ovrHist.shift(); }
    }
    for (const x of rep.prog) { const p = S.players[x.id]; if (p && p.age <= 24 && x.d >= 5) this.story('train', `유망주 급성장: ${p.ko}(${p.age}세) OVR ${x.o0}→${this.ovr(p)} (+${x.d})`, 2); }
    // 2) 은퇴
    for (const id in S.players) {
      const p = S.players[id]; if (p.retired || p.team === 'DRAFT') continue;
      if (p.team === 'FA' && !p.foreign && p.faInfo && p.faInfo.cut && (p.faInfo.year || 0) <= S.year) { p.retired = true; S.fa = (S.fa || []).filter(x => x !== id); p.team = 'RET'; p.active = false; continue; }   /* 방출 뒤 한 시즌 동안 어느 구단과도 계약하지 못한 선수는 은퇴(⚠ 가정: 실제로는 대부분 현역 연장을 포기) */
      const under = p.team in S.teams && p.contract && p.contract.years > 1;   /* 계약 기간이 남은 소속 선수(이번 시즌 뒤에도 계약 연도가 남음): 실제 KBO에서 보장 계약 중 은퇴는 드묾 → 확률 10%로(⚠ 가정). 이전에는 나이·능력치만 봐서 다년 계약 1년 차 37~39세(양의지·문승원·김태군 등)가 한 오프시즌에 10명 안팎 은퇴했다 */
      if (rngFor(S.seed, S.year, 33, parseInt(id.slice(1))).random() < this.retireChance(p) * (under ? 0.1 : 1)) {
        p.retired = true; if (p.team !== 'FA') this.removeFromTeam(p.team, id); else S.fa = (S.fa || []).filter(x => x !== id);
        if (p.team === user) { rep.retired.push(id); news(this, `${p.ko}(${p.age}세) 은퇴`); if (this._hofCheck) this._hofCheck(p); if (this._retireCeremony) this._retireCeremony(p); } p.legClub = p.team; p.team = 'RET'; p.active = false;
      }
    }
    if (this._legendProcess) this._legendProcess();   // 은퇴 선수 영구결번 심의(구단당 연 1건)
    this._closeSeason();   // 1군 등록일수 → FA 자격 연수, 연봉 이력
    // 3) 계약 만료
    const cutN = {}, keepC = {};   /* B2 ②: 남는 돈이 있는 AI 구단(리빌딩 제외)은 핵심 선수(구단 국내 선수 WAR 상위 5명)를 증액 재계약으로 붙잡는다 — FA 신청 확률 × 0.6, 재계약 연봉 × 1.1 (aiinvest.js aiSpendTerms) */
    const keepOf = t => { if (keepC[t] !== undefined) return keepC[t]; const on = t !== user && this.aiPaySlack && this.aiPaySlack(t) > 0 && (this.aiStyle ? this.aiStyle(t) : 'balance') !== 'rebuild'; return (keepC[t] = on ? new Set(this.players(t).filter(q => !q.foreign).sort((x, y) => this.war(y) - this.war(x)).slice(0, 5).map(q => q.id)) : null); }; for (const t of TEAMS) keepOf(t);   /* 만료 처리 전에 구단별로 먼저 정한다 */
    const fBar = {}; if (this.aiForeignOn && this.aiForeignOn()) for (const t of TEAMS) if (t !== user) fBar[t] = [this.aiForeignBar(t, false), this.aiForeignBar(t, true)];   /* V326 AI 외국인 재계약 기준선(만료 처리 전 리그 평균 − 2, off_fa.js AIF) */
    for (const t of TEAMS) for (const id of S.teams[t].ids.slice()) {
      const p = S.players[id]; p.contract.years -= 1; if (p.contract.years > 0) continue;
      if (t === user) {   // 내 팀: 모든 계약이 1년이므로 FA 자격자·외국인·연봉 2억 이상·35세 이상만 직접 협상하고, 나머지는 시장 요구액(연봉 조정 반영)으로 자동 재계약
        if (p.foreign || this.faEligible(p) || p.contract.salary >= 2 || p.age >= 35) rep.expiring.push(id); else { const a = this._blendAsk(p); p.contract = this._newContract(p, a, 1); p.salHist = (p.salHist || []).slice(-2).concat([a]); rep.auto = (rep.auto || 0) + 1; }
        continue;
      }
      if (p.foreign && this.tOptDue(p)) {   /* AI 1+1 옵션: 재계약 기준선 이상이고 합산 상한 안이면 행사, 아니면 포기(바이아웃) 후 일반 절차 */
        const fb = fBar[t] ? fBar[t][p.aq ? 1 : 0] : null, good = fb !== null ? this.ovr(p) >= fb + (p.age > 35 ? 3 : 0) : this.ovr(p) >= (p.aq ? 45 : 56);
        if (good && !this._tOptUse(p, t)) continue; this._tOptDrop(p, t, good ? '합산 상한' : '기준 미달');
      }
      const o = this.ovr(p), elig = !p.foreign && this.faEligible(p);
      if (!elig && this._aiCut(p, t, o, cutN)) { this.release(t, id, false); p.faInfo.cut = true; cutN[t] = (cutN[t] || 0) + 1; (rep.cuts = rep.cuts || []).push(id); continue; }   /* AI 구단 연말 방출 */
      // 모든 비FA 계약은 1년. FA 자격자는 약 20~30%가 FA를 신청하고(가치가 높을수록 신청), 나머지는 1년 재계약. 미자격자·외국인은 구단이 재계약을 우선한다
      const kc = elig && keepOf(t) && keepOf(t).has(id), SK = kc ? this.aiSpendTerms() : null;
      const decl = elig ? clamp(0.12 + 0.07 * Math.max(0, this.war(p)) - (p.age >= 36 ? 0.05 : 0), 0.08, 0.5) * (kc ? SK.keep : 1) : 0, keepBase = p.foreign ? (fBar[t] ? this.aiForeignKeepP(p, fBar[t][p.aq ? 1 : 0]) : clamp(0.25 + (o - 40) * 0.025 - (p.age >= 34 ? 0.25 : 0), 0.08, 0.72)) : 1;   // FA 자격이 없는 선수는 시장에 나갈 수 없으므로 구단이 항상 재계약(보유권)
      const keep = r.random() >= decl && r.random() < keepBase;
      let ask = p.foreign ? this.askSalary(p) : this.resignAsk(p) * (kc ? SK.keepRaise : 1); if (kc) ask = Math.round(ask * 100) / 100; let fBlock = false; if (p.foreign) { const fc = this.foreignCap ? this.foreignCap(p, t) : Math.max(FOREIGN_NEW[p.aq ? 'aq' : 'gen'], p.contract.salary + FOREIGN_RAISE[p.aq ? 'aq' : 'gen']); if (ask * 0.93 > fc + 1e-9) fBlock = true; ask = Math.min(ask, fc); }   // 외국인: 합산 상한·아시아쿼터 인상 한도(foreigncap.js) — 요구가 상한을 크게 넘으면 재계약 불가
      const inc = Math.max(0, ask - this.cbtVal(p) * (S.calib.cbtK || 1)), over = inc > 0.05 && this.cbtPay(t, true) + inc > this.cbtCap() * 0.97;   // AI 구단은 상한을 넘기게 되는 증액 재계약은 하지 않는다(증액이 없으면 재계약)
      if (keep && over && !elig && !p.foreign) ask = p.contract.salary;   // 상한 때문에 증액할 수 없으면 현 연봉으로 재계약
      if (keep && !fBlock && (!over || (!elig && !p.foreign))) { p.contract = this._newContract(p, ask, 1); p.salHist = (p.salHist || []).slice(-2).concat([ask]); if (p.foreign && fBar[t] && this.ovr(p) >= fBar[t][p.aq ? 1 : 0] + 3 && p.age <= 32 && rngFor(S.seed, S.year, 7570, parseInt(String(id).replace(/\D/g, '')) || 0).random() < 0.35) this._tOptSet(p, ask); }   /* AI 1+1(⚠ 게임 설정): 기준선 +3 이상·32세 이하 재계약의 35% */ else { this.release(t, id, true); if (p.foreign && fBar[t]) p.noReturn = { t, y: S.year }; }   /* V326: 재계약하지 않은 AI 외국인은 이번 오프시즌 원소속 복귀 불가 */
    }
    if (rep.cuts && rep.cuts.length) { const cs = rep.cuts.map(x => S.players[x]); news(this, `보류선수 명단 제외(방출): AI 구단 국내 선수 ${cs.length}명 — ${cs.slice(0, 6).map(q => `${q.ko}(${(LG.OFFC.KO0[q.faInfo.from] || q.faInfo.from)}, ${q.age}세)`).join('·')}${cs.length > 6 ? ' 외' : ''}`); }
    if (this._mgrOffseason) this._mgrOffseason();   // 시즌 뒤 AI 구단 감독 교체(mgrseat.js)
    if (this._intlOffseason) this._intlOffseason();   // 11월 국제대회(프리미어12·아시안게임) — 병역 특례가 12월 입대 판단보다 먼저(intl.js)
    if (this._milOffseason) this._milOffseason();   // 12월 입대(병역, military.js)
    if (this._unrestVolDue) this._unrestVolDue();   // 임의해지 1년 경과 선수 → 자유계약선수
    S.phase = 'offseason'; S.off = { step: 'review', rep, year: S.year + 1, draft: null, fa: S.fa || [] };
    this.repairSettings(user); this.invalidate();
    return S.off;
  };
  proto.resign = function (id) {   // 재계약은 모두 1년(연봉 계약). FA 자격자가 여러 해 계약을 원하면 FA 시장에서 계약금을 포함해 협상한다
    const S = this.S, p = S.players[id], ask = this.resignAsk(p), off = S.off;
    if (!off || !off.rep.expiring.includes(id)) return '재계약 대상이 아닙니다.';
    if (this.tOptDue(p)) this._tOptDrop(p, S.userTeam, '재계약(옵션 대신)');
    p.contract = this._newContract(p, ask, 1); p.salHist = (p.salHist || []).slice(-2).concat([ask]); off.rep.expiring = off.rep.expiring.filter(x => x !== id); news(this, `${p.ko} 재계약 (${ask}억, 1년)`); return null;
  };
  proto.resignAll = function () { const off = this.S.off; if (!off) return 0; let n = 0; for (const id of off.rep.expiring.slice()) { const p = this.S.players[id]; if (p.foreign) continue; if (!this.resign(id)) n++; } return n; };   // 외국인을 제외한 전원을 1년 재계약
  proto.finishContracts = function () {   // 재계약하지 않은 선수는 FA 시장으로
    const S = this.S, off = S.off; if (this._releaseForeignPool) this._releaseForeignPool();   // 해외 후보군도 외국인 FA 시장에 합류
    for (const id of off.rep.expiring.slice()) {
      const p = S.players[id];
      if (p && !p.foreign && !this.faEligible(p)) {   // FA 자격이 없는 선수는 구단 보유권이 있어 시장에 나갈 수 없다 → 합의하지 못했으면 연봉조정(활동 3년 이상) 또는 구단 제시액 계약(3년 미만)
        if (this._arbSettle(id)) continue;
      }
      this.release(S.userTeam, id, true);
    }
    off.rep.expiring = []; off.fa = S.fa; this._priceClass(true); this.invalidate();   // 이번 FA 풀의 시장가 확정
  };

});
