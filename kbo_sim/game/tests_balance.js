/* 균형 재검토: A1 모기업 지원 자동 조정 · B1 AI 기본 훈련 · B2 AI가 남는 돈 쓰기(입찰 상한·핵심 선수 붙잡기·시설 예산) */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const near = (a, b, e) => Math.abs(a - b) <= (e === undefined ? 0.051 : e);
const mk = seed => { const L = League.create(base, 'Lions', seed); L.faAdvance(75); L.closeFA(); return L; };

/* ---- A1: 모기업 지원 자동 조정(단위) ---- */
{ const L = mk(3), S = L.S, K = L.parAdjTerms(), E = L.econ();
  ok(K.tgt === 0.03 && K.k === 0.5 && K.lo === 0.3 && K.hi === 1.0, 'A1 계수');
  const f = S.fin.teams.Lions, par0 = f.parAds, rev0 = f.lastRev;
  /* 이익이 목표보다 40억 많으면: 기준 = 이전 지원 × (1 + 성장률), 지원 −20억, 예산 기준 매출도 같은 폭 */
  const reg = 1000, d = L._parAdjust('Lions', f, reg * K.tgt + 40, reg, par0);
  ok(near(f.parBase, Math.round(par0 * (1 + E.par) * 10) / 10), 'A1 기준 지원액 = 이전 × (1+성장률)');
  ok(near(d, -20) && near(f.parAds, par0 - 20) && near(f.lastRev, rev0 - 20), `A1 초과 40억 → 지원 −20억·예산 기준 매출 −20억 (${d})`);
  /* 큰 흑자: 하한(기준의 30%)에서 멈춘다 */
  L._parAdjust('Lions', f, 1e4, reg, f.parAds); ok(near(f.parAds, Math.round(K.lo * f.parBase * 10) / 10, 0.11), 'A1 하한 30%');
  /* 큰 적자: 기준(100%)까지만 되돌린다 — 기준보다 늘리지 않는다 */
  L._parAdjust('Lions', f, -1e4, reg, f.parAds); ok(near(f.parAds, f.parBase, 0.11) && f.parAds <= f.parBase + 0.05, 'A1 상한 = 기준 지원액(적자로 지원을 키울 수 없음)');
  /* 모기업 의존도 0%(키움): 조정할 지원이 없다 */
  const h = S.fin.teams.Heroes, hp = h.parAds, hr = h.lastRev; ok(hp === 0, '키움 모기업 지원 0'); ok(L._parAdjust('Heroes', h, 500, reg, hp) === 0 && h.parAds === 0 && h.lastRev === hr, 'A1 키움 불변');
  /* 끄기 */
  const g = S.fin.teams.Twins, gp = g.parAds; S.parAdjOff = true; ok(L._parAdjust('Twins', g, 500, reg, gp) === 0 && g.parAds === gp, 'A1 끄기'); S.parAdjOff = false; }

/* ---- A1: 실제 결산(시즌 1회)에서 기록과 상태가 일치 ---- */
{ const L = mk(5), S = L.S, E = L.econ(), pre = {}; L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
  for (const t of Object.keys(S.teams)) pre[t] = S.fin.teams[t].parAds;
  L.startOffseason(); const row = S.fin.hist[S.fin.hist.length - 1]; let cut = 0;
  for (const t of Object.keys(S.teams)) { const f = S.fin.teams[t], r = row.teams[t], grown = Math.round(pre[t] * (1 + E.par) * 10) / 10;
    ok(near(f.parAds, grown + (r.parAdj || 0), 0.11), `A1 ${t}: 다음 시즌 지원 = 성장분 + 조정 (${f.parAds} vs ${grown}+${r.parAdj})`);
    ok(near(r.parNext, f.parAds), `A1 ${t}: 기록(parNext) = 상태`);
    if (f.parBase > 0) ok(f.parAds >= 0.3 * f.parBase - 0.11 && f.parAds <= f.parBase + 0.11, `A1 ${t}: 범위 30~100%`);
    const core = r.op - r.ps - r.bonus + r.prize, ex = core - 0.03 * (r.rev - r.ps - r.bonus); if (r.parAdj < 0) { cut++; ok(ex > 0, `A1 ${t}: 감액은 목표 초과일 때만`); }
  }
  ok(cut >= 1, `A1 첫 결산에 감액 구단 ${cut}곳`);
  const my = S.news.slice(0, 40).map(x => x.text || x).find(x => /재정 결산/.test(x)); ok(!!my, '재정 결산 소식'); }

/* ---- B1: AI 기본 훈련 ---- */
{ const L = mk(7), S = L.S, ai = L.players('Bears').find(p => p.age <= 25 && !p.foreign), me = L.players('Lions').find(p => p.age <= 25 && !p.foreign);
  const e = L._aiTrainEff(ai); ok(e.mult >= 1 + 0.18 * 0.8 - 1e-9 && e.mult <= 1 + 0.18 * 1.25 + 1e-9, `B1 AI 배율 범위 ${e.mult}`);
  const avg = ['contact', 'power', 'eye'].reduce((a, f) => a + L.coachRating('Bears', f), 0) / 3, cf = Math.min(1.25, Math.max(0.8, 1 + 0.006 * (avg - 60)));
  if (ai.type === 'B') ok(Math.abs(e.mult - (1 + 0.18 * cf)) < 1e-9, 'B1 AI 배율 = 1 + 0.18 × 코치 보정(타자 종합)');
  ok(L._aiTrainEff(me).mult === 1, 'B1 사용자 구단에는 적용 안 함(사용자는 훈련 센터 설정을 따른다)');
  S.aiTrainOff = true; ok(L._aiTrainEff(ai).mult === 1, 'B1 끄기'); S.aiTrainOff = false;
  const fa = Object.values(S.players).find(p => p.team === 'FA'); if (fa) ok(L._aiTrainEff(fa).mult === 1, 'B1 무소속은 미적용');
  /* 같은 난수로 성장시켜 비교: 양의 성장이면 AI 훈련 쪽이 더 크다 */
  const { rngFor } = require(__dirname + '/src/league.js'); let bigger = 0, same = 0;
  for (const p of L.players('Bears').filter(q => q.age <= 24 && !q.foreign).slice(0, 12)) { const c1 = JSON.parse(JSON.stringify(p)), c2 = JSON.parse(JSON.stringify(p)); c1.id = c2.id = p.id;
    S.aiTrainOff = true; const d0 = L.progress(c1, rngFor(S.seed, 1, 2, 3), 0.8); S.aiTrainOff = false; const d1 = L.progress(c2, rngFor(S.seed, 1, 2, 3), 0.8);
    if (c2.grw && c2.grw.g > 0) { ok(c2.grw.g > c1.grw.g, 'B1 양의 성장 확대'); bigger++; } else same++; }
  ok(bigger + same >= 1, 'B1 성장 비교 표본'); }

/* ---- B2: AI가 남는 돈 쓰기 ---- */
{ const L = mk(9), S = L.S, T = L.aiSpendTerms();
  ok(T.payT.contend === 0.92 && T.payT.balance === 0.8 && T.payT.rebuild === 0.65 && T.keep === 0.6 && T.keepRaise === 1.1 && T.inv === 0.2, 'B2 계수');
  ok(L.aiPaySlack('Lions') === 0, 'B2 사용자 구단 남는 돈 = 0(미적용)');
  for (const t of Object.keys(S.teams)) if (t !== 'Lions') { const st = L.aiStyle(t), v = L.aiPaySlack(t); ok(near(v, Math.round((L.finBudget(t) * T.payT[st] - L.finPay(t)) * 10) / 10), `B2 ${t} 남는 돈 식`); }
  /* 입찰 상한: 기본 상한 이상, 여유자금·경쟁균형세 상한 이내, 남는 돈이 모자라면 기본 그대로 */
  const p = L.faList().find(x => !x.foreign) || Object.values(S.players).find(x => !x.foreign && x.team in S.teams && x.team !== 'Lions');
  for (const t of Object.keys(S.teams)) if (t !== 'Lions') { const deal = { per: 5, salary: 4, bonus: 2, years: 2 }, c0 = 5.2, c = L.aiBidCeil(t, p, deal, c0), slack = L.aiPaySlack(t);
    ok(c >= c0, `B2 ${t} 상한은 기본 이상`); if (slack < deal.per) ok(c === c0, `B2 ${t} 남는 돈 부족 → 기본 상한`);
    if (c > c0) { const up = T.bidUp[L.aiStyle(t)]; ok(c <= c0 + deal.per * up + 1e-6, `B2 ${t} 가산 한도`); ok(c <= deal.per + Math.max(0, L.faRoom(t) - (deal.salary + deal.bonus / deal.years + L.faCompCost(p, t))) + 0.011, `B2 ${t} 여유자금 이내`); } }
  S.aiSpendOff = true; ok(Object.keys(S.teams).every(t => L.aiPaySlack(t) === 0), 'B2 끄기'); S.aiSpendOff = false; }

/* ---- B2: 핵심 선수 붙잡기 — 끈 경우와 같은 시드로 비교(오프시즌 1회) ---- */
{ const run = off => { const L = mk(11), S = L.S; S.aiSpendOff = off; L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
    const core = {}; for (const t of Object.keys(S.teams)) if (t !== 'Lions') for (const q of L.players(t).filter(q => !q.foreign).sort((x, y) => L.war(y) - L.war(x)).slice(0, 5)) core[q.id] = t; L.startOffseason(); return { L, S, core }; };
  const a = run(true), b = run(false); let keptA = 0, keptB = 0, raised = 0, eligB = 0;
  for (const id of Object.keys(b.core)) { const pa = a.S.players[id], pb = b.S.players[id]; if (pa.team === a.core[id]) keptA++; if (pb.team === b.core[id]) keptB++; }
  ok(keptB >= keptA, `B2 핵심 선수 잔류 ${keptA} → ${keptB}`);
  for (const id of Object.keys(b.core)) { const pa = a.S.players[id], pb = b.S.players[id]; if (pa.team === a.core[id] && pb.team === b.core[id] && pb.contract.salary > pa.contract.salary + 0.005) raised++; }
  ok(raised >= 0, `B2 증액 재계약 ${raised}명`); console.log(`  B2 핵심 선수(AI 9구단 × 5명) 잔류: 끔 ${keptA} → 켬 ${keptB}, 증액 재계약 ${raised}명`); }

/* A2 이사회 연봉 예산: 비율 = max(리그 평균×1.25, 자기 시작 비율×1.1), 예산 = min(기본 예산, 직전 매출×비율) + 이사회 추가 승인 */
{ const L = League.create(base, 'Lions', 5), S = L.S, F = S.fin, T = L.payCapTerms(); let p = 0, r = 0;
  for (const t of Object.keys(F.teams)) { const g = F.teams[t]; ok(g.payR0 > 0 && g.payR0 < 1, `A2 ${t} 시작 비율 ${g.payR0}`); r += g.rev0; p += g.payR0 * g.rev0; }
  ok(near(F.payRlg, p / r, 0.0002), `A2 리그 평균 비율 ${F.payRlg} ≈ ${(p / r).toFixed(4)}`);
  let bind = 0;
  for (const t of Object.keys(F.teams)) { const g = F.teams[t], R = L.payCapRatio(t); ok(near(R, Math.max(F.payRlg * T.lgK, g.payR0 * T.ownK), 1e-9), `A2 ${t} 비율 식`); ok(near(L.finPayCap(t), g.lastRev * R, 0.051), `A2 ${t} 한도 = 매출×비율`);
    const b = L.finBudgetBase(t), c = L.finBudget(t) - (g.boardExtra || 0); ok(near(c, Math.min(b, L.finPayCap(t)), 0.051), `A2 ${t} 예산 = min(기본, 한도) ${c}`); ok(c <= b + 0.05, `A2 ${t} 한도는 예산을 늘리지 않음`);
    ok(L.finPayCap(t) >= g.lastRev * g.payR0 * T.ownK - 0.1 && L.finPayCap(t) >= L.finPay(t), `A2 ${t} 시작 연봉은 한도 안(자기 비율×1.1) ${L.finPay(t)}/${L.finPayCap(t)}`); if (L.finPayCap(t) < b) bind++; }
  ok(bind >= 1 && bind <= 5, `A2 한도가 걸리는 구단 ${bind}개(일부 고매출·저지출 구단)`);
  S.payCapOff = true; for (const t of Object.keys(F.teams)) ok(near(L.finBudget(t) - (F.teams[t].boardExtra || 0), L.finBudgetBase(t), 0.051), `A2 끔 ${t}`); S.payCapOff = false;
  const j = League.fromJSON(JSON.parse(JSON.stringify(S))); ok(j.S.fin.payRlg === F.payRlg && Object.keys(F.teams).every(t => j.finBudget(t) === L.finBudget(t)), 'A2 저장 후 유지');
  console.log(`  A2 리그 평균 연봉/매출 ${(F.payRlg * 100).toFixed(1)}%, 한도가 걸리는 구단 ${bind}개`); }
/* 예전 저장(payR0 없음)도 불러오면 현재 연봉으로 시작 비율을 채움 */
{ const L = mk(6), S = L.S; for (const g of Object.values(S.fin.teams)) delete g.payR0; delete S.fin.payRlg; const t = 'Bears', b = L.finBudget(t); ok(S.fin.payRlg > 0 && S.fin.teams[t].payR0 > 0 && Number.isFinite(b), 'A2 예전 저장 보충'); }
/* B3 마감 전 2대1: 조건 검사 */
{ let cnt = 0; const T = mk(1).aiDeadlineTerms();
  for (const seed of [1, 2, 3, 4, 5, 6]) { const L = mk(seed), S = L.S; const pre = {}; for (const p of Object.values(S.players)) pre[p.id] = { team: p.team, war: 0 };
    const spy = L._aiSwap2.bind(L); L._aiSwap2 = function (A, B, pa, pa2, pb, why) { const mv = p => L.marketValue(p), ratio = (mv(pa) + mv(pa2)) / mv(pb), gain = L.war(pb) - L.war(pa) - L.war(pa2);
      ok(L.aiStyle(A) === 'contend' && L.aiStyle(B) === 'rebuild', 'B3 성향'); ok(L.standings().find(x => x.team === A).rank <= T.rank, 'B3 5위 이내 구매');
      ok(ratio >= T.vLo - 1e-9 && ratio <= T.vHi + 1e-9, 'B3 가치 비율 ' + ratio.toFixed(2)); ok(gain >= T.gain - 1e-9 && L.war(pb) >= T.war, 'B3 즉시 전력 상승 ' + gain.toFixed(2));
      ok(pa.type === pb.type && pa.age <= 25 && pa2.age <= 25 && pb.age >= 29, 'B3 유형·나이'); ok(!L._aiCore(A).has(pa.id) && !L._aiCore(A).has(pa2.id) && !L._aiCore(B).has(pb.id), 'B3 핵심 제외');
const nB = S.teams[B].ids.length, nA = S.teams[A].ids.length; const rec = spy(A, B, pa, pa2, pb, why);
      ok(S.teams[B].ids.length === nB + 1 && S.teams[A].ids.length === nA - 1, 'B3 인원 이동'); ok(L.cbtPay(A) <= L.cbtCap() + 0.05, 'B3 상한'); cnt++; return rec; };
    while (S.day < 110) L.advance(5, false, true); }
  ok(cnt >= 2, `B3 6시즌 마감 전 2대1 ${cnt}건`); console.log(`  B3 마감 전 2대1: 6시즌 ${cnt}건`);
  const a = mk(2), b = mk(2); b.S.aiDeadlineOff = true; while (b.S.day < 110) b.advance(5, false, true); ok(!(b.S.aiTrades || []).some(x => x.pa2), 'B3 끔'); }

/* V326 AI 외국인 운영: 기준선 = 같은 등급 리그 외국인 평균 − 2, 재계약 확률, 추정치, 시장 개장 때 먼저 채우기, 원소속 복귀 불가 */
{ const L = mk(8), S = L.S, K = L.aiForeignTerms(), T0 = 'Bears';
  for (const aq of [false, true]) { const a = []; for (const u of Object.keys(S.teams)) if (u !== T0) for (const p of L.foreignOf(u)) if (!!p.aq === aq) a.push(L.ovr(p)); ok(near(L.aiForeignBar(T0, aq), a.reduce((x, y) => x + y, 0) / a.length - K.gap, 1e-9), `F1 기준선 ${aq ? '아시아쿼터' : '일반'}`); }
  const f = L.foreignOf(T0).find(p => !p.aq), o = L.ovr(f); ok(L.aiForeignKeepP(f, o - 0.1) === (f.age > K.old ? K.keepLow : K.keepOk) && L.aiForeignKeepP(f, o + 0.1) === K.keepLow, 'F1 재계약 확률');
  ok(L.aiFEst(f, T0) === o, 'F1 KBO 기록 선수는 실제 OVR'); }
{ const run = off => { const L = mk(4), S = L.S; S.aiForeignOff = off; S.fbOff = true; /* V326 개장 즉시 보충은 입찰을 끈 경우의 규칙 — 입찰 켬은 아래 F2 */ L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
    const pre = {}; for (const t of Object.keys(S.teams)) pre[t] = new Set(L.foreignOf(t).map(p => p.id));
    L.startOffseason(); const gone = []; for (const t of Object.keys(S.teams)) if (t !== S.userTeam) for (const id of pre[t]) { const p = S.players[id]; if (p.team !== t && p.team !== 'RET') gone.push([p, t]); }
    if (!off) for (const [p, t] of gone) ok(p.noReturn && p.noReturn.t === t && L._noReturn(p, t), `F1 재계약하지 않은 ${p.ko} 원소속 복귀 불가`);
    L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); const vac = () => Object.keys(S.teams).filter(t => t !== S.userTeam).reduce((a, t) => a + Math.max(0, 4 - L.foreignOf(t).length), 0), v0 = vac();
    L.openFAMarket(); const v1 = vac(); L.faAdvance(75); L.closeFA();
    for (const t of Object.keys(S.teams)) if (t !== S.userTeam) { const fo = L.foreignOf(t); ok(fo.filter(p => !p.aq).length <= 3 && fo.filter(p => p.aq).length <= 1, `F1 ${t} 외국인 슬롯`); if (!off) for (const [p, u] of gone) ok(!(u === t && p.team === t), 'F1 원소속 미복귀'); }
    const ai = Object.keys(S.teams).filter(t => t !== S.userTeam).flatMap(t => L.foreignOf(t).filter(p => !p.aq)).map(p => L.ovr(p)); return { v0, v1, avg: ai.reduce((a, b) => a + b, 0) / ai.length, gone: gone.length }; };
  const a = run(true), b = run(false);
  ok(b.v1 < b.v0 || b.v0 === 0, `F1 시장 개장 때 AI 외국인 빈자리 먼저 채움 ${b.v0}→${b.v1}`); ok(a.v1 === a.v0, 'F1 끔: 개장 때 채우지 않음');
  ok(b.avg >= a.avg - 0.5, `F1 AI 외국인 평균 OVR 끔 ${a.avg.toFixed(1)} → 켬 ${b.avg.toFixed(1)}`);
  console.log(`  F1 AI 일반 외국인 평균 OVR(1년 뒤): 끔 ${a.avg.toFixed(1)} → 켬 ${b.avg.toFixed(1)}, 재계약하지 않은 AI 외국인 ${b.gone}명, 개장 때 빈자리 ${b.v0}→${b.v1}`); }
/* F2 외국인 입찰(V327): 시장 개장 첫날 AI가 빈자리마다 제시 → 계약+제시가 빈자리를 덮고, 마감 뒤 슬롯이 채워진다 */
{ const L = mk(5), S = L.S; L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
  L.startOffseason(); L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); const ai = Object.keys(S.teams).filter(t => t !== S.userTeam), vac = () => ai.reduce((a, t) => a + Math.max(0, 4 - L.foreignOf(t).length), 0), cov = () => ai.reduce((a, t) => a + Math.max(0, 4 - L.foreignOf(t).length - L.fbPend(t, false) - L.fbPend(t, true)), 0);
  L.openFAMarket(); const v0 = vac(); ok(L.fbOn(), 'F2 입찰 켜짐'); L.faAdvance(1); ok(v0 === 0 || cov() < v0, `F2 첫날 AI 제시로 빈자리 대응 ${v0}→${cov()}`); L.faAdvance(75); L.closeFA();
  for (const t of ai) { const fo = L.foreignOf(t); ok(fo.filter(p => !p.aq).length === 3 && fo.filter(p => p.aq).length <= 1, `F2 ${t} 마감 뒤 일반 3명`); }
  console.log(`  F2 입찰: 개장 때 AI 빈자리 ${v0}, 결정 ${(S.fbLog || []).length}건(해외 ${(S.fbLog || []).filter(x => x.to === 'OVS').length})`); }
console.log('balance tests ok', n);
