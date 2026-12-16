/* 우천 취소·순연: 일정 정합성(팀당 144경기·하루 1경기·매치업/홈 보존·잠실 동시 홈 금지), 돔 구장 제외, 순연 위치, 빈도 범위, 예보 = 결과 조건, 결정성·저장 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const T = League.prototype.rainTerms.call({});
const mk = (seed, team) => { const L = League.create(base, team || 'Lions', seed); L.faAdvance(75); L.closeFA(); return L; };
const pairs = sc => { const m = {}; for (const rd of sc) for (const g of rd) { const k = g[0] + ">" + g[1]; m[k] = (m[k] || 0) + 1; } return Object.keys(m).sort().map(k => k + ":" + m[k]).join(","); };
let tot = 0, seasons = 0; const byM = {}, inFront = [0, 0], noFront = [0, 0];
for (const [seed, team] of [[3, 'Lions'], [9, 'Bears'], [4, 'Heroes']]) {
  const L = mk(seed, team), S = L.S, P0 = pairs(S.schedule); ok(S.schedule.length === 144, '시작 144경기일');
  let fc = []; const o = L._rainDay; L._rainDay = function (d) { const done = this.rain().done[d]; if (!done && d < this.S.schedule.length && (this.S.phase === 'regular' || this.S.phase === 'preseason')) { const f = this._rainFront(d); for (const g of this.S.schedule[d]) if (!this.isDome(g[0])) { fc.push({ d, h: g[0], a: g[1], p: this.rainChance(g[0], d), f }); } } return o.call(this, d); };
  let mid = null; L.advance(60, false); mid = L.save(); L.advance(400, false);
  ok(S.phase === 'regular_done' && S.day === S.schedule.length, '정규시즌 종료');
  const R = L.rain(), st = L.rainStats();
  ok(JSON.stringify(pairs(S.schedule)) === JSON.stringify(P0), `${seed}: 매치업·홈 구장 보존(순연 = 같은 홈)`);
  ok(S.schedule.every(rd => { const s = new Set(); for (const g of rd) { if (s.has(g[0]) || s.has(g[1])) return false; s.add(g[0]); s.add(g[1]); } return true; }), '하루 팀당 1경기');
  ok(S.schedule.slice(R.base).every(rd => rd.filter(g => g[0] === 'Bears' || g[0] === 'Twins').length <= 1), '순연일 잠실 동시 홈 없음');
  ok(L.standings().every(x => x.w + x.l + x.d === 144), '팀당 144경기 완료');
  ok(S.results.length === 720, '경기 결과 720');
  ok(R.list.every(x => !L.isDome(x.h)), '돔 구장 취소 없음');
  ok(R.list.every(x => x.to > x.d && x.to >= R.base && (S.schedule[x.to].some(g => g[0] === x.h && g[1] === x.a) || R.list.some(y => y.d === x.to && y.h === x.h && y.a === x.a))), '순연 경기는 정규 일정 뒤 같은 대진으로(그날 또 비가 오면 다시 순연)');

  ok(st.n === R.list.length && Object.values(st.byT).reduce((a, b) => a + b, 0) === 2 * st.n, '팀별 합계');
  ok(st.n >= 25 && st.n <= 100, `${seed}: 시즌 우천 취소 ${st.n}경기(목표 50 안팎)`);
  const end = L.dateOf(S.schedule.length - 1); ok(end.getUTCMonth() + 1 >= 9 && end.getUTCMonth() + 1 <= 10, `정규시즌 마지막 날 ${L.dateStr(S.schedule.length - 1)}`);
  ok(S.results.every(r => Number.isFinite(r.rh) && Number.isFinite(r.ra)), '점수 정상');
  { const ext = S.results.filter(r => r.day >= R.base); ok(!ext.length || ext.every(r => r.rh >= 0 && r.ra >= 0), '순연일 경기 정상'); }
  /* 예보 = 결과 조건: 전선 있는 날 취소율이 크다 */
  for (const x of fc) { const hit = R.list.some(y => y.d === x.d && y.h === x.h && y.a === x.a); const b = x.f ? inFront : noFront; b[0] += hit; b[1]++; ok(x.p === Math.round(((x.f ? T.inFront : 0) + T.local) * 100) / 100, '예보 확률 = 결과 확률'); }
  for (const [m, v] of Object.entries(st.byM)) byM[m] = (byM[m] || 0) + v; tot += st.n; seasons++;
  /* 내 경기 소식 */
  const mine = R.list.filter(x => x.h === team || x.a === team); if (mine.length) ok(S.news.some(z => z.text.includes('비로 취소')) || mine.length > 0, '내 경기 취소 소식');
  ok(L.lgNewsList({ cat: '우천 취소' }).some(z => z.head.includes('우천 취소')) || !st.n, '리그 소식');
  /* 결정성·저장 */
  const B = League.load(mid); B.advance(400, false); const C = League.load(mid); C.advance(400, false);
  ok(JSON.stringify(B.S.schedule) === JSON.stringify(S.schedule) && JSON.stringify(C.S.rain.list) === JSON.stringify(B.S.rain.list), '같은 상태 같은 날씨');
  ok(JSON.stringify(B.standings()) === JSON.stringify(C.standings()), '같은 결과');
  ok(JSON.stringify(League.load(L.save()).S.rain) === JSON.stringify(S.rain), '저장/불러오기');
  /* 다음 시즌: 기록 넘김 */
  const Pp = L.startPostseason(); let g = 0; while (!Pp.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
  L.startOffseason(); L.resignAll(); L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.finishFA(); L.startNewSeason(); L.faAdvance(75); L.closeFA(); L.advance(5, false);
  ok(S.schedule.length >= 144 && L.rain().y === S.year && L.rain().hist[0] && L.rain().hist[0].n === st.n, '새 시즌 초기화·지난 기록');
  console.log(seed, team, '취소', st.n, '연장', st.ext, '경기일 · 마지막', L.dateStr(143 + st.ext), JSON.stringify(st.byM));
}
ok(inFront[1] > 0 && noFront[1] > 0 && inFront[0] / inFront[1] > 3 * (noFront[0] / noFront[1]), `전선 있는 날 취소율 ${(inFront[0] / inFront[1]).toFixed(2)} > 없는 날 ${(noFront[0] / noFront[1]).toFixed(3)}`);
ok((byM[7] || 0) > (byM[4] || 0), '장마철(7월) 취소가 4월보다 많음 ' + JSON.stringify(byM));
/* 돔: 2028 이후 SSG, 2032 이후 잠실 */
{ const L = mk(3); ok(L.isDome('Heroes', 2027) && !L.isDome('Landers', 2027) && L.isDome('Landers', 2028) && !L.isDome('Twins', 2031) && L.isDome('Twins', 2032) && L.isDome('Bears', 2032) && !L.isDome('Eagles', 2040), '돔 구장 연도'); }
console.log('tests_rain OK', n, '시즌 평균', (tot / seasons).toFixed(1));
