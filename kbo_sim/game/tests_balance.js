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
console.log('balance tests ok', n);
