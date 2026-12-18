/* 연간 운영 예산: 기본이면 결과 동일 · 오프시즌/개막 전만 변경 · 비용 계상(재정 연도별 차액) · 시설 시너지·자체 효과 · 다음 시즌 자동 계상 · 감축 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const near = (a, b) => Math.abs(a - b) < 1e-9;
// 1) 기본: 한 시즌 결과가 같다(운영 예산 객체를 만들어도 수준 0이면 동일)
{ const A = League.create(base, 'Eagles', 4), B = League.create(base, 'Eagles', 4); B._ops(true); for (const L of [A, B]) { L.faAdvance(75); L.closeFA(); L.advance(60, false); }
  ok(JSON.stringify(A.standings()) === JSON.stringify(B.standings()) && JSON.stringify(A.S.fin.teams.Eagles.evCost) === JSON.stringify(B.S.fin.teams.Eagles.evCost), '기본 수준: 순위·비용 동일'); }
// 2) 비용 계상
const L = League.create(base, 'Eagles', 5), S = L.S, f = S.fin.teams.Eagles, ev0 = f.evCost || 0, u = L.opsUnit('staff');
ok(Math.abs(u - Math.round(f.parts.staff * 0.025 * 10) / 10) < 1e-9, '단위 비용 = 직원급여 × 2.5% ' + u);
ok(L.setOps('staff', 3) === null && Math.abs((f.evCost || 0) - ev0 - u * 3) < 0.11, '3단계 계상 ' + (f.evCost - ev0));
ok(L.setOps('staff', 1) === null && Math.abs((f.evCost || 0) - ev0 - u) < 0.11, '1단계로 낮추면 차액만 ' + (f.evCost - ev0));
ok(L.setOps('mkt', -1) === null && L.opsCost() < u, '감축은 비용 절감');
// 3) 효과·시너지
L.setOps('mkt', 0); L.setOps('staff', 3); ok(near(L.investMult('med'), 0.88), '시설 없이 스태프 3: 부상 확률 ×0.88(체감) ' + L.investMult('med'));
{ const I = L._inv(true); I.eff.med = 3; const m = L.investMult('med'); ok(Math.abs(m - (1 - (1 - 0.883) * 1.38) * 0.88) < 1e-9, '의무 센터 3 + 스태프 3 시너지 ' + m); I.eff.med = 0; }
L.setOps('dev', 2); ok(near(L.investFarm(), 0.055), '육성 코치 2: 출전 보정 +0.055(체감)'); L.setOps('data', 3); ok(L.investSlots() === 2 && L.investObs() === 1, '분석팀 3: 스카우트 +2·관찰 +1');
// 4) 시즌 중 고정 → 다음 시즌 자동 계상
L.faAdvance(75); L.closeFA(); L.advance(2, false); ok(/시즌 중/.test(L.setOps('staff', 0) || ''), '시즌 중 변경 불가');
L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
L.startOffseason(); const c1 = L.opsCost(); L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.openFAMarket(); L.closeFA(); L.startNewSeason();
ok(S.ops.booked[S.year] !== undefined && Math.abs(S.ops.booked[S.year] - c1) < 0.11 && (f.evCost || 0) >= c1 - 0.11, '다음 시즌 자동 계상 ' + S.ops.booked[S.year]);
console.log('ops tests ok', n);
