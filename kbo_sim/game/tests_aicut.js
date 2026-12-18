/* AI 구단 연말 방출(보류선수 명단 제외): 실제 KBO는 매년 국내 소속 선수 약 44명을 보류 명단에서 제외(kbo_reserve_excluded_2027.csv).
 *  이전에는 AI 구단이 FA 자격 없는 국내 선수를 능력과 관계없이 항상 재계약해 저능력 선수가 35세 은퇴 판정까지 남았다 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = League.create(base, 'Eagles', 3), S = L.S; L.faAdvance(75); L.closeFA();
const season = () => { L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); } };
season();
const user = S.userTeam, pre = {}; for (const id in S.players) { const p = S.players[id]; if (p.team in S.teams) pre[id] = { t: p.team, o: L.ovr(p), sh: L.playShare(p), el: !p.foreign && L.faEligible(p) }; }
L.startOffseason(); const off = S.off, cuts = (off.rep.cuts || []).map(id => S.players[id]);
ok(cuts.length >= 25 && cuts.length <= 70, '연말 방출 인원(실제 국내 44명 안팎) ' + cuts.length);
ok(cuts.every(p => pre[p.id] && pre[p.id].t !== user), '내 팀 선수는 방출하지 않음');
ok(cuts.every(p => !p.foreign && !pre[p.id].el && p.age >= 26 && pre[p.id].o < 48 && pre[p.id].sh < 0.7), '방출 대상: 국내·FA 미자격·26세+·OVR 48 미만·출전 적음');
ok(cuts.every(p => p.team === 'FA' && p.faInfo && p.faInfo.cut && S.fa.includes(p.id)), '방출 선수는 자유계약 시장으로');
ok(cuts.filter(p => p.age >= 30).length >= cuts.length * 0.4, '방출은 주로 30세 이상 ' + cuts.filter(p => p.age >= 30).length + '/' + cuts.length);
const byT = {}; for (const p of cuts) byT[p.faInfo.from] = (byT[p.faInfo.from] || 0) + 1; ok(Object.values(byT).every(v => v <= 8), '구단당 최대 8명 ' + JSON.stringify(byT));
ok(S.news.some(x => /보류선수 명단 제외\(방출\)/.test(x.text)), '방출 소식');
/* 다음 시즌까지 계약하지 못한 방출 선수는 은퇴 */
for (const id of off.rep.expiring.slice()) if (L.ovr(S.players[id]) >= 48) L.resign(id, 2);
L.finishContracts(); const d = L.buildDraft(); if (!d.done) L.draftAutoRest(); L.finishDraft(); L.finishFA(); L.startNewSeason();
const left = cuts.filter(p => p.team === 'FA'); season(); L.startOffseason();
ok(left.length > 0 && left.every(p => p.retired && p.team === 'RET' && !S.fa.includes(p.id)), `미계약 방출 선수 은퇴 ${left.filter(p => p.retired).length}/${left.length}`);
console.log('aicut tests ok', n, `(방출 ${cuts.length}명, 30세+ ${cuts.filter(p => p.age >= 30).length}, 구단별 ${JSON.stringify(byT)})`);
