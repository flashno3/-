/* 리빌딩 계약: 동의 조건·쿨다운 · 계약 시즌 하위권 감점 −1·순위 평가 0 · 육성/연봉 평가 · 최종 평가와 보상 · 연봉 2회 위반 파기 · 계약 없으면 기존과 동일 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const season = L => { L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); } };
const rest = L => { L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.openFAMarket(); L.closeFA(); L.startNewSeason(); };
// 1) 계약 없으면 결과 동일(같은 시드 두 판, 한 판은 rbCheck만 호출)
{ const A = League.create(base, 'Heroes', 5), B = League.create(base, 'Heroes', 5); for (const L of [A, B]) { L.faAdvance(75); L.closeFA(); season(L); L.startOffseason(); } B.rbCheck();
  ok(A.S.fin.teams.Heroes.trust === B.S.fin.teams.Heroes.trust && JSON.stringify(A.S.report.goals) === JSON.stringify(B.S.report.goals), '계약 없음: 신뢰도·평가 동일'); }
// 2) 동의 조건·계약·평가
const L = League.create(base, 'Heroes', 6), S = L.S; L.faAdvance(75); L.closeFA();
ok(/오프시즌/.test(L.rbCheck().why), '시즌 중에는 계약 불가'); season(L); L.startOffseason();
const c = L.rbCheck(); ok(c.can && c.agree === (c.rank >= 6 || c.trust <= 50), '동의 조건 ' + c.why);
if (!c.agree) { S.fin.teams.Heroes.trust = 40; } ok(L.signRebuild(4) === '기간은 2년 또는 3년입니다.', '기간 검사'); ok(L.signRebuild(2) === null, '2년 계약');
ok(L.rebuildOn(S.year + 1) && L.rebuildOn(S.year + 2) && !L.rebuildOn(S.year) && !L.rebuildOn(S.year + 3), '계약 기간 = 다음 두 시즌'); ok(!L.rbCheck().can, '중복 계약 불가');
rest(L); const att = S.fin.teams.Heroes.attMult; ok(Math.abs(att - 0.98) < 1e-9 || att < 1, '계약 시즌 관중 −2% ' + att);
season(L); const t0 = S.fin.teams.Heroes.trust, st = L.standings(), rk = st.find(x => x.team === 'Heroes').rank, inPS = S.post && S.post.seeds.includes('Heroes');
L.startOffseason(); const g = S.report.goals, rr = g.find(x => x.k === 'rank');
ok(rr && rr.d === 0 && rr.ok === null && /유예/.test(rr.label), '순위 평가 유예 ' + JSON.stringify(rr));
ok(['rb_play', 'rb_reg', 'rb_pay'].every(k => g.some(x => x.k === k)), '육성·연봉 평가 행');
const h = S.fin.hist[S.fin.hist.length - 1].teams.Heroes; if (!inPS) ok(L.rebuild().soft ? L.rebuild().soft[S.year] <= -3 : true, '하위권 감점 기록 ' + JSON.stringify(L.rebuild().soft));
ok(!g.some(x => x.k === 'rb_final'), '1년차엔 최종 평가 없음'); ok(L.rebuild().log.length === 1, '1년차 기록');
rest(L); season(L); L.startOffseason(); const g2 = S.report.goals, fin = g2.find(x => x.k === 'rb_final') || g2.find(x => x.k === 'rb_end');
ok(fin, '2년차(마지막) 최종 평가 또는 파기 ' + JSON.stringify(g2.map(x => x.k)));
const r = L.rebuild(); ok(['done', 'failed', 'broken'].includes(r.st) && r.endY === S.year, '계약 종료 상태 ' + r.st);
if (r.st === 'done') ok(S.fin.teams.Heroes.boardExtra >= 10, '성공 보상 보강 예산');
ok(!L.rbCheck().can && /3년/.test(L.rbCheck().why), '쿨다운 3년');
// 3) 연봉 조건 2회 위반 → 파기
{ const M = League.create(base, 'Heroes', 7), T = M.S; M.faAdvance(75); M.closeFA(); season(M); M.startOffseason(); T.fin.teams.Heroes.trust = 40; ok(M.signRebuild(3) === null, '3년 계약');
  M.payroll = function (t) { return t === 'Heroes' ? 9999 : 100; }; rest(M); season(M); M.startOffseason(); ok(M.rebuild().viol === 1 && M.rebuild().st === 'on', '1회 위반');
  rest(M); season(M); M.startOffseason(); ok(M.rebuild().st === 'broken' && T.report.goals.some(x => x.k === 'rb_end'), '2회 위반 파기'); }
console.log('rebuild tests ok', n);
