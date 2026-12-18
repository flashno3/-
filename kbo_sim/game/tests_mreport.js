/* 월간 감독 평가서: 월별 합계 = 시즌 성적, 신뢰도 증감 내역 합 = 실제 변화, 시즌 결산 목표 평가와 예상치 일치, 경기 결과 무영향, 결정성, 저장/불러오기 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const BAD = /undefined|NaN|\[object/;
const run = (team, seed, opt) => { const L = League.create(base, team, seed), S = L.S; L.faAdvance(75); L.closeFA(); if (opt && opt.noop) L._mrepDay = () => {};
  if (opt && opt.poke) { L.advance(40, false); const f = S.fin.teams[team]; f.trust = Math.round((f.trust + 3) * 10) / 10; }
  L.advance(300, false); return L; };
for (const [team, seed] of [['Lions', 3], ['Hanwha', 7]].map(x => [x[0] === 'Hanwha' ? 'Eagles' : x[0], x[1]])) {
  const L = run(team, seed, { poke: true }), S = L.S, R = L.monthReports().slice().reverse(), st = L.standings().find(x => x.team === team);
  ok(R.length >= 5 && R.length <= 7, `${team}: 평가서 ${R.length}장`); ok(R[0].lab.startsWith('3·4월') || R[0].lab === '4월', '첫 장은 3·4월');
  const sum = R.reduce((a, r) => [a[0] + r.w, a[1] + r.l, a[2] + r.dr], [0, 0, 0]); ok(sum[0] === st.w && sum[1] === st.l && sum[2] === st.d, `${team}: 월별 합 ${sum} = 시즌 ${st.w}-${st.l}-${st.d}`);
  ok(R.every((r, i) => !i || r.d0 === R[i - 1].d1 + 1), '달 경계: 빈틈·겹침 없음'); ok(R[R.length - 1].d1 === S.schedule.length - 1, '마지막 장 = 정규시즌 마지막 날');
  ok(R.every(r => r.rank >= 1 && r.rank <= 10 && !BAD.test(JSON.stringify(r))), '값 정상');
  const f = S.fin.teams[team];
  ok(R.every(r => Math.abs(r.board.items.reduce((a, x) => a + x.d, 0) - (r.board.d || 0)) < 0.051), '신뢰도 내역 합 = 그달 실제 변화');
  ok(R.every((r, i) => !i || Math.abs(r.board.trust - R[i - 1].board.trust - r.board.d) < 0.051), '신뢰도 연속성(전달 말 → 이달 말)');
  ok(Math.abs(R[R.length - 1].board.trust - f.trust) < 0.051, '마지막 장 신뢰도 = 현재');
  ok(R.some(r => r.board.items.some(x => /그 밖의/.test(x.t) && Math.abs(x.d - 3) < 0.051)), '결정 소식 밖의 변화(+3)는 그 밖의 운영 결정으로');
  { const last = R[R.length - 1]; L._newsNorm(); const nn = S.news.find(x => x.mrep === last.y + '-' + last.m); ok(nn && !nn.op, '최근 평가서 수신함 소식(운영 기록 아님)'); ok(S.news.filter(x => x.mrep).every(x => L.monthReport(x.mrep)), '수신함 소식 → 평가서 연결'); }
  ok(R.every(r => r.watch.every(w => w.txt && !BAD.test(w.txt))), '주의점 문구');
  /* 시즌 결산 목표 평가와 마지막 장 예상치 비교 */
  const last = R[R.length - 1].board.proj; const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
  ok(L.monthReports().length === R.length, '포스트시즌에는 새 평가서 없음'); L.startOffseason(); const G = S.report && S.report.goals;
  if (G && last) { const gr = G.find(x => x.k === 'rank'), gy = G.find(x => x.k === 'youth'); ok(gr.d === last.dr, `순위 평가 예상 ${last.dr} = 결산 ${gr.d}`); ok(gy.d === last.dy, `육성 평가 예상 ${last.dy} = 결산 ${gy.d}`); }
  const L2 = League.load(L.save()); ok(JSON.stringify(L2.monthReports()) === JSON.stringify(L.monthReports()), '저장/불러오기 유지');
  console.log(team, R.map(r => `${r.lab} ${r.w}-${r.l} 신뢰 ${r.board.trust}(${r.board.d}) 분위기 ${r.room.v}`).join(' / '));
}
{ const A = run('Lions', 3), B = run('Lions', 3), C = run('Lions', 3, { noop: true });
  ok(JSON.stringify(A.monthReports()) === JSON.stringify(B.monthReports()), '결정성(같은 시드 같은 평가서)');
  ok(C.monthReports().length === 0 && JSON.stringify(A.S.results) === JSON.stringify(C.S.results) && JSON.stringify(A.standings()) === JSON.stringify(C.standings()), '평가서는 경기 결과에 영향 없음'); }
console.log('mreport tests ok', n);
