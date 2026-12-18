/* 장기 흐름 진단: node game/tools/long_diag.js <팀> <정책 passive|managed> <시즌 수> <시드>
 *  passive = 감독이 아무것도 안 함(자동), gm·gmwin = 단장 위임 전부(균형·윈나우), managed = 최소 운영(만료 선수 OVR 48+ 재계약, FA 상위 3명 상한 안에서 영입 — tests_longrun 과 같은 정책)
 *  매 시즌: 구단별 1군 상위 26명 평균 OVR·순위·우승, 내 구단 지표, 실제 KBO 선수 비중 → JSON 한 줄 */
const fs = require('fs'); const { League } = require(__dirname + '/../src/league.js'); require(__dirname + '/../src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/../src/gamedata.json'));
const [T, POL, N0, SD] = process.argv.slice(2), N = +N0 || 10; const L = League.create(base, T, +SD || 5), S = L.S;
const real = new Set(Object.values(S.players).filter(p => p.kid).map(p => p.id)), rows = [];
const top26 = t => { const a = L.players(t).filter(p => p.active).map(p => L.ovr(p)).sort((x, y) => y - x).slice(0, 26); return a.reduce((x, y) => x + y, 0) / Math.max(1, a.length); };
if (POL === 'gm' || POL === 'gmwin' || POL === 'gmrb') { for (const k of ['resign', 'foreign', 'fa', 'draft', 'roster', 'active']) L.setGm(k, true); L.setGm('style', POL === 'gmwin' ? 'win' : POL === 'gmrb' ? 'rebuild' : 'bal'); }   // gmrb = 단장 위임(리빌딩 성향) + 리빌딩 계약(가능할 때마다 3년)   // 단장 위임 전부(균형/윈나우)
L.faAdvance(75); L.closeFA();
for (let y = 0; y < N; y++) {
  const pre = Object.fromEntries(Object.keys(S.teams).map(t => [t, +top26(t).toFixed(2)]));
  L.advance(300, false); const st = L.standings();
  const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
  const act = Object.values(S.players).filter(p => p.team in S.teams && p.active);
  rows.push({ y: S.year, rank: Object.fromEntries(st.map(x => [x.team, x.rank])), w: Object.fromEntries(st.map(x => [x.team, x.w])), ovr: pre, champ: P.champion, realShare: +(act.filter(p => real.has(p.id)).length / act.length).toFixed(3), trust: S.fin.teams[T].trust, pay: +L.payroll(T).toFixed(1), lgOvr: +(Object.values(pre).reduce((a, b) => a + b, 0) / 10).toFixed(2) });
  L.startOffseason(); const o = S.off;
  if (POL === 'gmrb' && L.rbCheck) { const c = L.rbCheck(); if (c.can && c.agree) L.signRebuild(3); }
  { const h = S.fin.hist[S.fin.hist.length - 1], R = rows[rows.length - 1]; if (h && h.teams[T]) { R.op = h.teams[T].op; R.dTrust = h.teams[T].dTrust; R.lgPay = +(Object.values(h.teams).reduce((a, x) => a + x.pay, 0) / 10).toFixed(1); R.myPay = h.teams[T].pay; } }   /* 정산: 영업이익·신뢰도 변화·리그 평균 연봉 */
  if (POL === 'managed') { for (const id of o.rep.expiring.slice()) if (L.ovr(S.players[id]) >= 48) L.resign(id, 2); }
  L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft();
  if (POL === 'managed') { for (const p of L.faList().sort((a, b) => L.war(b) - L.war(a)).slice(0, 3)) if (L.cbtPay(T) + L.askSalary(p) <= L.cbtCap()) L.signFA(p.id, 2); }
  if (POL === 'gm' || POL === 'gmwin' || POL === 'gmrb') { L.openFAMarket(); L.faAdvance(75); L.closeFA(); } else L.finishFA();   /* 위임은 실제 게임처럼 시장을 열고 닫아야 단장이 움직인다 */
  L.startNewSeason();
}
console.log(JSON.stringify({ T, POL, SD: +SD || 5, rows }));
