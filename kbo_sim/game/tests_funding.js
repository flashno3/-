/* 자금 조달(로드맵 C): 장기 대출(한도·상환·약정 예산), 이사회 장기 투자 승인(해마다 몫·미집행 감점) */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const toOff = L => { L.advance(300, false); const P = L.startPostseason(); let k = 0; while (!P.done && k++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); } L.startOffseason(); };
const toNext = L => { L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.finishFA(); L.startNewSeason(); };
// 1) 대출: 개막 전 가능, 한도, 약정 예산·투자 예산 증가
{ const L = League.create(base, 'Eagles', 1), S = L.S, f = S.fin.teams.Eagles; ok(S.phase === 'preseason' && !L.loanCheck(), '개막 전 대출 가능'); const room = L.loanRoom(); ok(Math.abs(room - Math.round(f.lastRev * 0.1 * 10) / 10) < 0.11, '한도 = 작년 매출 10% ' + room);
  ok(/이하/.test(L.takeLoan(room + 5)), '한도 초과 거절'); const b0 = L.budgetPlan().env, ib0 = L.investBudget(); ok(L.takeLoan(20) === null, '대출 20억');
  ok(Math.abs(L.budgetPlan().env - b0 - 20) < 0.11 && Math.abs(L.investBudget() - ib0 - 20) < 0.11, '약정·투자 예산 +20'); ok(L.loanOut() === 20, '잔액 20');
  L.advance(5, false); ok(/오프시즌/.test(L.loanCheck()), '시즌 중 불가');
  toOff(L); const ev0 = f.evCost || 0; toNext(L); ok(Math.abs((f.evCost || 0) - ev0 - (4 + 20 * 0.045)) < 0.2 && Math.abs(L.loanOut() - 16) < 1e-6, '다음 개막 원리금 4+0.9 상환, 잔액 16 ' + L.loanOut());
  ok(Math.abs(L.investBudget() - ib0) < 10, '다음 해 투자 예산은 원래대로(대출 20억은 이어지지 않음) ' + ib0 + '→' + L.investBudget()); const L2 = League.fromJSON(JSON.parse(JSON.stringify(S))); ok(L2.loanOut() === 16, '저장 후 유지'); }
// 2) 잔액 상한 20%
{ const L = League.create(base, 'Eagles', 2), f = L.S.fin.teams.Eagles; f.loans = [{ y0: 2026, amt: f.lastRev * 0.15, left: f.lastRev * 0.15, yrs: 5, rate: 0.045 }]; ok(Math.abs(L.loanRoom() - f.lastRev * 0.05) < 0.1, '잔액 합계 20%까지 ' + L.loanRoom()); }
// 3) 장기 투자 승인: 승인 → 3시즌 해마다 몫, 미집행 감점 / 부결 → −1
{ const L = League.create(base, 'Eagles', 3), S = L.S, f = S.fin.teams.Eagles; L.ltOdds = () => ({ p: 0.99, why: [] }); const b0 = L.budgetPlan().env; const r = L.ltAsk(30); ok(r.ok && r.win && f.lt.per === 10, '승인 30억 → 해마다 10억');
  ok(Math.abs(L.budgetPlan().env - b0 - 10) < 0.11, '올해 약정 +10'); ok(/진행 중/.test(L.ltCheck()), '진행 중 재요청 불가');
  ok(L.investBuy('med') === null && L.investBuy('farm') === null, '의무·육성 착공(집행 12억)'); ok(L.ltUsed(S.year) >= 7, '집행 ' + L.ltUsed(S.year)); toOff(L); ok(!f.lt.miss.length, '70% 이상 집행 → 감점 없음 ' + JSON.stringify(f.lt.miss));
}
{ const L = League.create(base, 'Eagles', 4), S = L.S, f = S.fin.teams.Eagles; L.ltOdds = () => ({ p: 0.99, why: [] }); L.ltAsk(30); toOff(L); ok(f.lt.miss.includes(S.year), '미집행 → 감점 기록'); const ex0 = f.boardExtra || 0; toNext(L); ok(Math.abs((f.boardExtra || 0) - 10) < 0.11 && (f.fundInv[S.year] || 0) === 10, '2년차 몫 반영'); }
{ const L = League.create(base, 'Eagles', 5), f = L.S.fin.teams.Eagles; L.ltOdds = () => ({ p: 0, why: [] }); const t0 = f.trust; const r = L.ltAsk(30); ok(r.ok && !r.win && f.trust === t0 - 1 && !f.lt, '부결 → −1'); ok(/이미 요청/.test(L.ltCheck()), '같은 해 재요청 불가'); }
console.log('funding tests ok', n);
