/* AI 구단 시설 투자·구장 증설(로드맵 E) */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const toOff = L => { L.advance(300, false); const P = L.startPostseason(); let k = 0; while (!P.done && k++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); } L.startOffseason(); };
const toNext = L => { L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.finishFA(); L.startNewSeason(); };
const L = League.create(base, 'Eagles', 11), S = L.S, AI = Object.keys(S.teams).filter(t => t !== 'Eagles');
toOff(L); const y = S.year + 1, log = S.aiInvLog[S.aiInvLog.length - 1]; ok(log && log.y === y, '오프시즌 AI 투자 기록');
const inv = AI.filter(t => S.aiInv[t] && Object.keys(S.aiInv[t].queue).length); ok(inv.length >= 3, 'AI 구단 여럿이 착공 ' + inv.length);
for (const t of AI) { const I = S.aiInv[t]; if (!I) continue; const h = S.fin.hist[S.fin.hist.length - 1].teams[t]; if (h.bud && h.bud.over > 0) ok(!Object.keys(I.queue).length || (S.stad[t] && S.stad[t].proj), t + ' 약정 초과 구단은 시설 착공 없음');
  const B = Math.round(0.8 * L.finAllowed(t) * (L.autonomyMult ? L.autonomyMult(t) : 1) * 10) / 10; ok((I.spent[y] || 0) <= B + 0.11, t + ' 첫 해 집행 ≤ 예산 ' + I.spent[y] + '/' + B);
  ok(!I.queue.train, t + ' AI는 훈련 시설 안 고름'); if (I.queue.event) ok(S.stadRef[t] && S.stadRef[t].event === '예', t + ' 대관은 권리 있는 구단만'); }
ok(S.news.some(x => /리그 시설 투자/.test(x.text || x.t || x)), '리그 뉴스 한 줄');
toNext(L); let built = 0; for (const t of AI) { const I = S.aiInv[t]; if (I) built += Object.keys(I.eff).length; } ok(built >= 1, '개막 시 완공(분할 1년 공사) ' + built);
// 효과가 AI 구단에 적용
{ const t = AI[0], I = L._invT(t, true); I.eff.med = 3; const p = Object.values(S.players).find(q => q.team === t); ok(L._invMedDays(p, 100, false) === Math.round(100 * L.invEffT('dur', t)) && L.invEffT('dur', t) < 1, 'AI 의무 센터 복귀 단축');
  delete I.eff.scout; const q0 = L.aiScoutQ(t); I.eff.scout = 2; ok(Math.abs(L.aiScoutQ(t) - Math.min(0.5, q0 + 0.08)) < 1e-6, 'AI 스카우팅 +0.04/단계');
  delete I.eff.md; const r0 = L.finPreview(t).rev; I.eff.md = 2; ok(L.finPreview(t).rev > r0, 'AI MD 수입 반영');
  ok(L.facilityRanking().length === 10 && L.facilityRanking().some(r => r.me), '리그 시설 순위 10구단'); }
// 끄면 기존 동작
{ const L0 = League.create(base, 'Eagles', 11); L0.setAiInv(false); toOff(L0); ok(!L0.S.aiInv || !Object.keys(L0.S.aiInv).length, '끄면 AI 투자 없음'); ok(!L0.S.news.some(x => /리그 시설 투자/.test(x.text || x.t || x)), '끄면 뉴스 없음'); }
// 저장 왕복·구단 이동 시 저장소 교환
{ const L2 = League.fromJSON(JSON.parse(JSON.stringify(S))); ok(JSON.stringify(L2.S.aiInv) === JSON.stringify(S.aiInv), '저장 후 AI 시설 유지');
  const t = AI[1], A0 = JSON.stringify(L2.S.aiInv[t] && L2.S.aiInv[t].eff || {}), my = JSON.stringify((L2.S.invest || { eff: {} }).eff); L2.S.userTeam = t; L2._investReset();
  ok(JSON.stringify((L2.S.invest || { eff: {} }).eff) === A0 && !L2.S.aiInv[t], '새 구단 시설을 넘겨받음'); ok(!L2.S.aiInv.Eagles || JSON.stringify(L2.S.aiInv.Eagles.eff) === my, '떠난 구단 시설은 AI 저장소로'); }
console.log('aiinvest tests ok', n);
