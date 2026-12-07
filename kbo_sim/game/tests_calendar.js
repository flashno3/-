/* 일정 달력(월간) — 모든 칸이 실제 일정·결과와 일치하는지 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = League.create(base, 'Lions', 31), S = L.S; L.faAdvance(75); L.closeFA(); L.draftUI = true; L.advance(60, false); const U = S.userTeam;
const rg = L.calRange(); ok(rg.length >= 6 && rg[0].m === 3 || rg[0].m === 4, '정규시즌 달 범위 ' + JSON.stringify(rg[0]));
let games = 0, seen = new Set();
for (const { y, m } of rg) { const M = L.calMonth(y, m); ok(M.lead === (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7 && M.cells.length === new Date(Date.UTC(y, m, 0)).getUTCDate(), '달 모양');
  for (const c of M.cells) { if (c.d === null) { ok(!!c.off && !c.game, '경기 없는 날 사유'); continue; } ok(!seen.has(c.d), '경기일 중복 없음'); seen.add(c.d);
    const dt = L.dateOf(c.d); ok(dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === c.dd, '날짜 일치');
    const g = S.schedule[c.d].find(x => x[0] === U || x[1] === U); ok(!!g === !!c.game, '내 경기 여부');
    if (g) { games++; ok(c.game.home === (g[0] === U) && c.game.opp === (g[0] === U ? g[1] : g[0]), '상대·홈'); const r = S.results.find(x => x.day === c.d && (x.home === U || x.away === U));
      ok(!!r === !!c.game.res && (!r || (c.game.res.my === (r.home === U ? r.rh : r.ra) && c.game.res.op === (r.home === U ? r.ra : r.rh))), '결과 일치'); ok(c.past === (c.d < S.day) && c.today === (c.d === S.day), '지난 날·오늘'); }
    if (c.dow === 1) ok(false, '월요일 경기 없음'); } }
ok(seen.size === S.schedule.length, '모든 경기일이 달력에 한 번씩 ' + seen.size); ok(games === S.schedule.filter(rd => rd.some(x => x[0] === U || x[1] === U)).length, '내 경기 수');
const asM = L.calMonth(L.dateOf(L.allStarBreakDay()).getUTCFullYear(), L.dateOf(L.allStarBreakDay()).getUTCMonth() + 1); ok(asM.cells.filter(c => c.off === '올스타 휴식기').length >= 4, '올스타 휴식기 표시');
for (const mk of L.seasonMarks().marks) { const dt = L.dateOf(mk.d), M = L.calMonth(dt.getUTCFullYear(), dt.getUTCMonth() + 1); ok(M.cells.find(c => c.d === mk.d).marks.some(x => x.k === mk.k), '리그 일정 칸 ' + mk.t); }
// 상세
const fut = S.day + 5, x = L.calDay(fut); ok(x.ahead === 5 && x.gamesBefore === Array.from({ length: 5 }, (_, i) => S.day + i).filter(d => S.schedule[d].some(g => g[0] === U || g[1] === U)).length, '남은 경기일·그 전 내 경기 수');
if (x.game) { const rs = S.results.filter(r => (r.home === U && r.away === x.game.opp) || (r.away === U && r.home === x.game.opp)); ok(x.h2h.w + x.h2h.l + x.h2h.t === rs.length, '상대 전적 합'); ok(x.series.k >= 1 && x.series.k <= x.series.n && x.series.n <= 4, '시리즈 위치'); ok(x.opp.rank === L.standings().find(s => s.team === x.game.opp).rank, '상대 순위'); }
ok(L.calDay(-1) === null && L.calDay(S.schedule.length) === null, '범위 밖');
const snap = JSON.stringify(S); L.calMonth(rg[2].y, rg[2].m); L.calDay(fut); ok(JSON.stringify(S) === snap, '조회는 상태를 바꾸지 않음');
// 이 날 경기 전까지 자동 진행 = advance(n) — 그날 경기는 치르지 않음
const d0 = S.day, tgt = d0 + 4, r = L.advance(tgt - d0, false, true); ok(r.status === 'event' ? S.day <= tgt : S.day === tgt, '목표일 앞에서 멈춤 ' + S.day + '/' + tgt); ok(!S.results.some(x => x.day >= S.day), '목표일 경기는 아직');
// FA 협상 기간(1월 1일~개막 전)에는 오늘이 경기일이 아니다 → '오늘' 칸 없음, 진행 버튼용 남은 일수 없음
{ const F = League.create(base, 'Lions', 32), FS = F.S; ok(FS.faMkt && !FS.faMkt.closed && !F.calLive(), 'FA 기간은 시즌 달력이 흐르지 않음'); const t = F.calToday(); ok(t.d === null && t.m === F.dateOf(0).getUTCMonth() + 1, '오늘 없음 · 개막 달 표시');
  for (const { y, m } of F.calRange()) ok(F.calMonth(y, m).cells.every(c => !c.today), 'FA 기간 오늘 칸 없음 ' + m); ok(F.calDay(0).ahead === null && F.calDay(0).gamesBefore === undefined, 'FA 기간 진행 정보 없음');
  F.faAdvance(75); F.closeFA(); ok(F.calLive() && F.calToday().d === FS.day && F.calMonth(F.calToday().y, F.calToday().m).cells.filter(c => c.today).length === 1, 'FA 마감 뒤 오늘 = 첫 경기일'); }
console.log('calendar tests ok', n);
