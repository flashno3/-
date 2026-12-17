/* 리그 시설 경쟁(로드맵 E): AI 구단도 감독 구단과 같은 규칙(비용·분할 착공·유지비·효과·구장 증설 협의)으로 투자한다. 모든 판단 수치는 ⚠ 게임 설정.
 *  오프시즌(결산 직후) 구단마다 최대 1건 착공:
 *   예산 = 허용 적자 × 0.8 × 재량 배수(내 구단과 같은 식). 직전 시즌 약정 예산을 넘긴 구단은 그해 투자하지 않는다.
 *   후보 점수: 수익형(팬 경험·좌석·MD·대관) = 6 ÷ 회수 기간(지금 관중 기준) · 의무 = 직전 5위 이내 0.9 / 그 밖 0.5 · 육성 = 6위 이하 1.0 / 그 밖 0.5 · 스카우팅 0.6
 *   (훈련 시설은 AI에 훈련 집중 설정이 없어 효과가 없으므로 고르지 않음), 구단·연도별 ±15% 변동, 점수 0.6 미만이면 쉬어 간다.
 *  구장 증설: 좌석 점유율 95% 이상 · 잠재 수요가 좌석의 1.15배 이상이면 분담 25%로 협의(1.3배 이상이면 4,000석).
 *  효과: 의무(부상 확률·기간) · 육성(성장 출전 보정) · 스카우팅(AI 스카우트 정확도 +0.04/단계) · 수익형(관중·객단가·MD·대관). 유지비는 항상 전액(노후화 없음). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, clamp, news } = LG.OFFC;
  const KO = LG.KO || {};
  const r1 = x => Math.round(x * 10) / 10;
  const K = { budK: 0.8, minScore: 0.6, rev: 6, medTop: 0.9, med: 0.5, farmLow: 1.0, farm: 0.5, scout: 0.6, noise: 0.15, occ: 0.95, dem: 1.15, dem4: 1.3, scoutQ: 0.04 };
  proto.aiInvTerms = function () { return Object.assign({}, K); };
  /* AI 구단의 '쓸 돈'(균형 재검토 B2, ⚠ 게임 설정): 성향별 목표 연봉 = FA 예산 × (우승 도전 0.92 · 균형 0.8 · 리빌딩 0.65), 남는 돈 = 목표 − 선수단 보수.
     남는 돈이 있으면 ① FA 경쟁 입찰 상한을 올리고(off_fa.js) ② 핵심 선수(구단 국내 선수 WAR 상위 5명)의 FA 이탈을 줄이며(증액 재계약, off_contract.js) ③ 시설 투자 예산에 남는 돈의 20%를 더한다(아래). */
  const PAYT = { contend: 0.92, balance: 0.8, rebuild: 0.65 }, SPEND = { bidUp: { contend: 0.1, balance: 0.06, rebuild: 0.03 }, keep: 0.6, keepRaise: 1.1, inv: 0.2 };
  proto.aiSpendTerms = function () { return { payT: Object.assign({}, PAYT), bidUp: Object.assign({}, SPEND.bidUp), keep: SPEND.keep, keepRaise: SPEND.keepRaise, inv: SPEND.inv }; };
  proto.aiSpendOn = function () { return this.S.aiSpendOff !== true; };
  /* FA 입찰 상한(B2 ①): 기본 상한(요구액 × 1.02~1.12 등)에 성향별 가산(우승 도전 +10%p · 균형 +6%p · 리빌딩 +3%p)을 더하되,
     남는 돈이 그 선수 연 보수보다 적으면 가산하지 않고, 가산분은 FA 여유자금·경쟁균형세 상한(97%) 안으로 자른다(기본 상한은 그대로). */
  proto.aiBidCeil = function (t, p, deal, ceil0) {
    const slack = this.aiPaySlack(t); if (!(slack >= deal.per)) return ceil0;
    const up = SPEND.bidUp[this.aiStyle ? this.aiStyle(t) : 'balance'] || SPEND.bidUp.balance, cost = deal.salary + deal.bonus / deal.years + this.faCompCost(p, t);
    const lim = Math.min(deal.per + Math.max(0, this.faRoom(t) - cost), (this.cbtCap() * 0.97 - this.cbtPay(t, this.S.phase === 'offseason')) / (this.S.calib.cbtK || 1));
    return Math.round(Math.max(ceil0, Math.min(ceil0 + deal.per * up, lim)) * 100) / 100;
  };
  proto.aiPaySlack = function (t) {
    const S = this.S; if (!this.aiSpendOn() || t === S.userTeam || !this.finReady() || !S.fin.teams[t]) return 0;
    const st = this.aiStyle ? this.aiStyle(t) : 'balance'; return r1(this.finBudget(t) * (PAYT[st] || PAYT.balance) - this.finPay(t));
  };
  proto.aiInvOn = function () { return this.S.aiInvOff !== true; };
  proto.setAiInv = function (on) { this.S.aiInvOff = !on; };
  const lastRank = (L, t) => { const h = L.S.fin.hist || [], r = h.length ? h[h.length - 1].teams[t] : null; return r ? r.rank : 5; };
  const lastOver = (L, t) => { const h = L.S.fin.hist || [], r = h.length ? h[h.length - 1].teams[t] : null; return !!(r && r.bud && r.bud.over > 0); };
  proto._aiInvChoose = function (t) {
    const S = this.S, P = this.investProjects(), I = this._invT(t, true), rk = lastRank(this, t), r = rngFor(S.seed, S.year, 9500, Object.keys(S.teams).indexOf(t)), out = [];
    for (const k of this.investOrder()) { if (k === 'train') continue; const lv = I.eff[k] || 0; if (lv >= 5 || I.queue[k] || this.investLock(k, t)) continue;
      let sc = 0; if (['fan', 'seat', 'md', 'event'].includes(k)) { const g = this.investPayback(k, t); sc = g && g.years ? K.rev / g.years : 0; }
      else if (k === 'med') sc = rk <= 5 ? K.medTop : K.med; else if (k === 'farm') sc = rk >= 6 ? K.farmLow : K.farm; else if (k === 'scout') sc = K.scout;
      sc *= 1 + K.noise * (2 * r.random() - 1); out.push({ k, sc, cost: P[k].cost[lv], lv }); }
    out.sort((a, b) => b.sc - a.sc); return out;
  };
  proto._aiInvYear = function () {
    const S = this.S; if (!this.finReady() || !this.aiInvOn()) return []; const done = [], y = S.year + 1;
    for (const t of Object.keys(S.teams)) { if (t === S.userTeam) continue; const f = S.fin.teams[t]; if (!f) continue;
      /* 구장 증설 */
      if (this.stadBlock && !this.stadBlock(t)) { const cap = this.finCap(t), occ = this.finAtt(t) / Math.max(1, cap), dr = this._dem(f) / Math.max(1, cap);
        const bud0 = r1(K.budK * this.finAllowed(t) * (this.autonomyMult ? this.autonomyMult(t) : 1));
        if (occ >= K.occ && dr >= K.dem && !lastOver(this, t)) { const seats = dr >= K.dem4 ? 4000 : 2000, st = this._stad(t), c0 = this.stadCost(seats, 0.25); if (st.add + seats <= this.stadTerms().MAX_ADD && c0.club / c0.build <= bud0 + 1e-9) { const res = this.stadAsk(seats, 0.25, t); done.push(`${KO[t] || t} 구장 증설 협의 ${res.win ? `승인(+${seats.toLocaleString()}석)` : '결렬'}`); if (res.win) continue; } } }   /* 증설 승인된 해에는 시설 착공 없음(분담금이 예산을 씀) */
      if (lastOver(this, t)) continue;
      const budget = r1(K.budK * this.finAllowed(t) * (this.autonomyMult ? this.autonomyMult(t) : 1) + SPEND.inv * Math.max(0, this.aiPaySlack(t))), c = this._aiInvChoose(t)[0];   /* 남는 돈의 20%를 시설 투자 예산에 더한다(B2) */ if (!c || c.sc < K.minScore) continue;
      const n = this._instYears(c.cost), per = r1(c.cost / n); if (per > budget + 1e-9) continue;
      const I = this._invT(t, true); I.queue[c.k] = c.lv + 1; I.inst[c.k] = { n, left: n - 1, per, cost: c.cost }; I.paid[c.k] = r1((I.paid[c.k] || 0) + per); I.spent[y] = r1((I.spent[y] || 0) + per); f.evCost = r1((f.evCost || 0) + per);
      done.push(`${KO[t] || t} ${this.investProjects()[c.k].n} ${c.lv + 1}단계`);
    }
    if (done.length) news(this, `리그 시설 투자(${y}시즌): ${done.join(' · ')}`);
    (S.aiInvLog = S.aiInvLog || []).push({ y, items: done }); if (S.aiInvLog.length > 15) S.aiInvLog.shift(); return done;
  };
  /* 개막: AI 구단 분할금·완공·유지비·팬 경험 관중 보정 */
  proto._aiInvSeason = function () {
    const S = this.S, A = S.aiInv; if (!A || !this.finReady()) return; const P = this.investProjects();
    for (const t of Object.keys(A)) { if (t === S.userTeam) continue; const I = A[t], f = S.fin.teams[t]; if (!f) continue; I.since = I.since || {};
      for (const k of Object.keys(I.queue)) { const it = I.inst && I.inst[k]; if (it && it.left > 0) { it.left--; f.evCost = r1((f.evCost || 0) + it.per); I.paid[k] = r1((I.paid[k] || 0) + it.per); I.spent[S.year] = r1((I.spent[S.year] || 0) + it.per); continue; }
        if (!I.eff[k]) I.since[k] = S.year; I.eff[k] = I.queue[k]; delete I.queue[k]; if (I.inst) delete I.inst[k]; }
      const up = this.investUpkeepT(t, true); if (up > 0) f.evCost = r1((f.evCost || 0) + up); const fan = this.invEffT('fan', t); if (fan > 0) f.attMult = (f.attMult || 1) * (1 + fan);
    }
  };
  { const o = proto.startOffseason; proto.startOffseason = function () { const r = o.apply(this, arguments); try { this._aiInvYear(); } catch (e) { /* 진행 우선 */ } return r; }; }
  { const o = proto.newSeasonSetup; proto.newSeasonSetup = function () { const r = o.apply(this, arguments); try { this._aiInvSeason(); } catch (e) { /* 진행 우선 */ } return r; }; }
  /* AI 스카우팅 센터: 추정 정확도 +0.04/단계 */
  { const o = proto.aiScoutQ; if (o) proto.aiScoutQ = function (t) { const q = o.apply(this, arguments), lv = this.invLvT ? this.invLvT('scout', t) : 0; return lv ? Math.round(Math.min(0.5, q + K.scoutQ * lv) * 1000) / 1000 : q; }; }
  /* 리그 시설 순위(화면용) */
  proto.facilityRanking = function () {
    const S = this.S, P = this.investProjects(); return Object.keys(S.teams).map(t => { const I = this._invT(t, false), lv = I ? Object.keys(I.eff).reduce((a, k) => a + I.eff[k], 0) : 0, paid = I ? Object.values(I.paid || {}).reduce((a, b) => a + b, 0) : 0, st = S.stad && S.stad[t];
      return { t, lv, paid: r1(paid), seats: st ? st.add : 0, building: (I ? Object.keys(I.queue || {}).length : 0) + (st && st.proj ? 1 : 0), top: I ? Object.keys(I.eff).filter(k => I.eff[k] >= 3).map(k => P[k].n + ' ' + I.eff[k]) : [], cap: this.finReady() ? this.finCap(t) : 0, me: t === S.userTeam }; }).sort((a, b) => b.paid - a.paid || b.lv - a.lv);
  };
});
