/* 시즌 중 신인 드래프트: 실제 KBO처럼 9월 둘째 주 수요일 무렵(정규시즌 막바지), 지명 순서는 전년도 정규시즌 성적 역순, 지명 선수는 오프시즌에 입단 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const REAL2026 = ['Wiz', 'Lions', 'Tigers', 'Twins', 'Bears', 'Landers', 'Giants', 'Dinos', 'Eagles', 'Heroes'];
const post = L => { const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); } };
const toNext = L => { L.startOffseason(); L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.openFAMarket(); if (L.closeFA) L.closeFA(); L.startNewSeason(); };
{ const L = League.create(base, 'Lions', 6), S = L.S; L.faAdvance(75); L.closeFA(); L.draftUI = true; const Y = S.year;
  const di = L.draftDayIdx(), dt = L.dateOf(di); ok(dt.getUTCDay() === 3 && dt.getUTCMonth() === 8 && dt.getUTCDate() >= 8 && dt.getUTCDate() <= 14, '드래프트 날 = 9월 8~14일 수요일 ' + L.dateStr(di)); ok(di > 100 && di < S.schedule.length, '정규시즌 막바지');
  ok(L.pickYear() === Y + 1, '시즌 중 드래프트 전 지명권 = 올해 드래프트'); ok(L._draftBase(Y + 1).fixed && JSON.stringify(L._draftBase(Y + 1).st) === JSON.stringify(REAL2026.slice().reverse()), '첫 시즌 순서 = 실제 2026 정규시즌 역순(확정)');
  const r = L.advance(300, false); ok(r.status === 'draft' && S.day === di, '드래프트 날 경기 전에 멈춤'); const res0 = S.results.length;
  ok(L.advance(5, false).status === 'draft' && S.day === di && S.results.length === res0, '지명 전에는 경기 진행 안 함');
  const d = L.dr(); ok(d.live && d.y === Y && d.D === Y + 1 && d.order.length === 110, '드래프트 객체');
  ok(JSON.stringify(d.order.slice(0, 10)) === JSON.stringify(REAL2026.slice().reverse()) && JSON.stringify(d.order.slice(10, 20)) === JSON.stringify(REAL2026.slice().reverse()), '1·2라운드 순서 = 2026 정규시즌 역순');
  ok(L.pickYear() === null, '드래프트 중 지명권 거래 불가'); const roster0 = Object.fromEntries(Object.keys(S.teams).map(t => [t, S.teams[t].ids.slice()]));
  L.draftAutoRest(); ok(d.pick === 110 && d.picks.length === 110, '110명 지명');
  for (const x of d.picks) { const p = S.players[x.id]; ok(p.team === 'DRAFT' && p.signed && p.signed.t === x.team && !S.teams[x.team].ids.includes(x.id), '지명 선수는 입단 예정(명단 밖)'); }
  ok(Object.keys(S.teams).every(t => JSON.stringify(S.teams[t].ids) === JSON.stringify(roster0[t])), '시즌 중 보유 명단 불변');
  ok(L.finishSeasonDraft() && d.done && d.pool.length === 0 && L.pickYear() === Y + 2, '마감 → 다음 지명권 = 내년 드래프트'); ok(L.prospectList().length === 0 && L.prospectList2().length > 0, '올해 후보 종료 · 내년 후보 유지');
  ok(L.mockOf(S.players[d.picks[0].id]) === null, '지명된 선수는 언론 예상 없음');
  const r2 = L.advance(300, false); ok(r2.status === 'seasonEnd' && S.results.length > res0, '드래프트 뒤 시즌 계속');
  post(L); L.startOffseason(); ok(JSON.stringify(S.regStand[Y]) === JSON.stringify(L.standings().map(x => x.team)), '정규시즌 최종 순위 저장'); ok(L.pickYear() === Y + 2, '오프시즌 지명권 = 내년 드래프트');
  L.finishContracts(); const before = Object.fromEntries(Object.keys(S.teams).map(t => [t, S.teams[t].ids.length])); const dj = L.buildDraft();
  ok(dj === d && dj.joined && S.off.draft === d && !S.draft, '오프시즌 = 신인 입단'); for (const x of d.picks) { const p = S.players[x.id]; ok(p.team === x.team && S.teams[x.team].ids.includes(x.id) && !p.signed && p.contract && p.rookie === Y + 1, '입단 ' + p.ko); }
  ok(d.picks.filter(x => x.team === S.userTeam).length === S.teams[S.userTeam].ids.length - before[S.userTeam], '내 신인 수만큼 늘어남'); ok(L.draftOnClock() === null && L.pickYear() === Y + 2, '입단 뒤 상태');
  L.draftAutoRest(); L.finishDraft(); ok(L.integrity().errors.filter(e => e.code !== 'dup-name').length === 0, '무결성');
  // 다음 시즌: 순서 = 직전(게임) 정규시즌 성적 역순
  const st = S.regStand[Y].slice(); L.openFAMarket(); L.closeFA(); L.startNewSeason(); ok(S.year === Y + 1 && S.phase !== 'offseason', '새 시즌');
  const b = L._draftBase(Y + 2); ok(b.fixed && JSON.stringify(b.st) === JSON.stringify(st.slice().reverse()), '2년차 순서 = 게임 속 전년도 정규시즌 역순');
  S.cbt = S.cbt || { over: {}, under: {}, drop: {}, fees: {}, log: [] }; S.cbt.drop = { [b.st[0]]: true }; const b2 = L._draftBase(Y + 2); ok(b2.st1.indexOf(b.st[0]) === 9 && JSON.stringify(b2.st) === JSON.stringify(b.st), '경쟁균형세: 1라운드만 9단계 하락'); S.cbt.drop = {}; }
// 일괄 진행(draftUI 꺼짐)은 드래프트 날 자동 지명 — 화면에서 '나머지 자동 지명'한 것과 같은 결과
{ const mk = ui => { const L = League.create(base, 'Tigers', 9); L.faAdvance(75); L.closeFA(); L.draftUI = ui; let r = L.advance(300, false); if (r.status === 'draft') { L.draftAutoRest(); L.finishSeasonDraft(); r = L.advance(300, false); } return L; };
  const A = mk(false), B = mk(true); ok(JSON.stringify(A.S.draft.picks) === JSON.stringify(B.S.draft.picks), '자동 진행 = 화면 자동 지명'); ok(JSON.stringify(A.standings()) === JSON.stringify(B.standings()), '시즌 결과 동일'); ok(A.S.draft.done && A.S.news.some(x => /신인 드래프트 종료/.test(x.text)), '드래프트 소식'); }
console.log('draftseason tests ok', n);
