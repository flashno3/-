/* KBO 2차 드래프트: 대상·자동 제외, 보호 35명, 보호 밖 선수만 지명, 한 구단 최대 4명 유출, 4·5라운드는 하위 3개 구단만, 양도금 정산, 희망 목록 지명, 의무 등록 일수, 결정성·저장, 짝수 해 미실시 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const season = (team, seed) => { const L = League.create(base, team, seed), S = L.S; L.faAdvance(75); L.closeFA(); L.advance(300, false);
  const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
  L.startOffseason(); return L; };
const K0 = { first: 2025, prot: 35, rounds: 3, extraTeams: 3, extra: 2, maxLoss: 4 };
ok([2025, 2027, 2029].every(y => League.prototype.d2Year.call({ S: {} }, y)) && ![2026, 2028, 2024].some(y => League.prototype.d2Year.call({ S: {} }, y)), '격년(홀수 해)만 실시');
const runs = [];
for (const [team, seed, wishN] of [['Lions', 5, 3], ['Heroes', 9, 0]]) {
  const L = season(team, seed), S = L.S, U = S.userTeam, K = L.d2Terms();
  ok(S.d2 && S.d2.y === S.year && S.d2.stage === 'prep', `${team}: 오프시즌 시작에 준비 단계`); ok(S.news.some(x => /2차 드래프트 준비/.test(x.text)), '준비 소식');
  for (const k in K0) ok(K[k] === K0[k], `규정 값 ${k}`);
  /* 자동 제외 */
  for (const t of Object.keys(S.teams)) for (const p of L.players(t)) { const why = L.d2Excl(p), e = L.d2Entry(p);
    if (p.foreign) ok(why === '외국인', '외국인 제외');
    else if (p.faInfo && p.faInfo.y === S.year) ok(why === '당해 FA', '당해 FA 제외');
    else if (e !== null && S.year - e + 1 <= 3) ok(/^입단 [123]년차$/.test(why), '1~3년차 제외');
    if (/^[567]\d{4}$/.test(String(p.kid || ''))) ok(e === { 5: 2020, 6: 2010, 7: 2000 }[String(p.kid)[0]] + +String(p.kid)[1], 'KBO ID 입단 연도'); }
  /* 보호: 내 구단은 직접 지정, 35명 초과 불가 */
  const el = L.d2Eligible(U); ok(el.every(p => !L.d2Excl(p) && p.team === U), '대상 = 제외 사유 없음');
  const prot0 = L.d2Protected(U); ok(prot0.length === Math.min(35, el.length) && new Set(prot0).size === prot0.length, '자동 보호 35명');
  if (el.length > 35) { ok(L.d2ToggleProt(el.find(p => !prot0.includes(p.id)).id) !== null, '35명 꽉 차면 추가 거부');
    const drop = prot0[0]; ok(L.d2ToggleProt(drop) === null && S.d2.prot.length === 34 && !S.d2.prot.includes(drop), '빼기 → 34명 지정');
    const add = el.find(p => !prot0.includes(p.id)).id; ok(L.d2ToggleProt(add) === null && L.d2Protected(U).includes(add) && !L.d2Protected(U).includes(drop) && L.d2Protected(U).length === 35, '다른 선수 넣기');
    S.d2.prot = S.d2.prot.slice(0, 20); ok(JSON.stringify(L.d2Protected(U)) === JSON.stringify(S.d2.prot), '직접 지정하면 지정한 선수만 보호'); }
  S.d2.prot = null;
  /* 희망 목록 */
  const others = Object.keys(S.teams).filter(t => t !== U).flatMap(t => L.d2Pool(t)).sort((a, b) => L.d2Value(b) - L.d2Value(a));
  for (let i = 0; i < 6; i++) L.d2ToggleWish(others[i].id); ok(S.d2.wish.length === 5, '희망 5명까지'); S.d2.wish = others.slice(0, wishN).map(p => p.id);
  const before = {}; for (const t of Object.keys(S.teams)) before[t] = { pool: new Set(L.d2Pool(t).map(p => p.id)), prot: new Set(L.d2Protected(t)), dead: (S.fin.teams[t].dead || []).length, ev: S.fin.teams[t].evRev || 0 };
  const ord = L.d2Order(), st = L.standings(), low = st.slice().sort((a, b) => b.rank - a.rank).slice(0, 3).map(x => x.team);
  const snap = L.save();
  const o2 = L._d2Run; L._d2Run = function () { for (const t of Object.keys(S.teams)) { before[t].dead = (S.fin.teams[t].dead || []).length; before[t].ev = S.fin.teams[t].evRev || 0; } return o2.apply(this, arguments); };   /* 계약 마무리의 다른 정산(FA 보상 등)과 분리 */
  L.finishContracts(); delete L._d2Run; const D = S.d2, pk = D.picks.filter(x => !x.pass);
  ok(D.stage === 'done' && D.picks.length === ord.reduce((a, R) => a + R.teams.length, 0), '모든 차례 기록(지명 또는 포기)');
  ok(pk.every(x => before[x.from].pool.has(x.id) && !before[x.from].prot.has(x.id)), '보호 밖 선수만 지명');
  ok(pk.every(x => x.t !== x.from), '자기 구단 지명 없음'); ok(new Set(pk.map(x => x.id)).size === pk.length, '중복 지명 없음');
  const lost = {}; for (const x of pk) lost[x.from] = (lost[x.from] || 0) + 1; ok(Object.values(lost).every(v => v <= 4), '한 구단 최대 4명 유출');
  ok(pk.filter(x => x.r > 3).every(x => low.includes(x.t)), '4·5라운드는 하위 3개 구단만'); ok(ord.slice(0, 3).every(R => R.teams.length === 10) && ord.slice(3).every(R => R.teams.length === 3), '라운드 참가 구단 수');
  ok(ord[0].teams[0] === st.find(x => x.rank === 10).team, '꼴찌부터 지명');
  for (const x of pk) { const p = S.players[x.id]; ok(p.team === x.t && S.teams[x.t].ids.includes(p.id) && !S.teams[x.from].ids.includes(p.id), '소속 이동'); ok(x.fee === [4, 3, 2, 1, 1][x.r - 1], '양도금 라운드별');
    ok(p.d2 && p.d2.need === [50, 30, 0, 0, 0][x.r - 1] && p.d2.seasons[0] === S.year + 1 && p.d2.seasons[1] === S.year + 2, '의무 등록 조건'); }
  for (const t of Object.keys(S.teams)) { const pay = pk.filter(x => x.t === t).reduce((a, x) => a + x.fee, 0), get = pk.filter(x => x.from === t).reduce((a, x) => a + x.fee, 0), f = S.fin.teams[t];
    ok(Math.abs((f.dead || []).slice(before[t].dead).filter(e => /2차 드래프트 양도금/.test(e.who)).reduce((a, e) => a + e.amt, 0) - pay) < 1e-9, `${t} 양도금 지출 ${pay}`);
    ok(Math.abs((f.evRev || 0) - before[t].ev - get) < 1e-6, `${t} 양도금 수입 ${get}`); }
  const mine = pk.filter(x => x.t === U); const wl = others.slice(0, wishN).map(p => p.id);
  ok(mine.every(x => wl.includes(x.id)), '내 지명은 희망 목록에서만'); if (!wishN) ok(mine.length === 0 && D.picks.filter(x => x.t === U).every(x => x.pass), '희망 없으면 모두 포기');
  else ok(mine.length >= 1, '희망 목록 지명');
  ok(S.news.some(x => /KBO 2차 드래프트: 총 \d+명 지명/.test(x.text)), '결과 소식');
  ok(L.d2Duty().length === mine.filter(x => x.r <= 2).length, '의무 현황 = 1·2라운드 영입');
  /* 결정성 */
  const L2 = League.load(snap); L2.finishContracts(); ok(JSON.stringify(L2.S.d2.picks) === JSON.stringify(D.picks), '같은 상태 같은 결과');
  const L3 = League.load(L.save()); ok(JSON.stringify(L3.S.d2) === JSON.stringify(S.d2) && L3.d2Duty().length === L.d2Duty().length, '저장/불러오기');
  L.finishContracts(); ok(S.d2.picks.length === D.picks.length, '두 번 실시 안 됨');
  runs.push(pk.length); console.log(team, seed, '지명', pk.length, JSON.stringify(lost), '내 지명', mine.map(x => x.name + ' ' + x.r + 'R').join(', '));
}
ok(runs.every(v => v >= 8 && v <= 30), '총 지명 수 범위(실제 2025년 17명)');
/* 의무 등록 일수: 1군 등록 중인 달력 일수 */
{ const L = League.create(base, 'Twins', 4), S = L.S; L.faAdvance(75); L.closeFA(); const p = L.players('Twins').find(q => q.active && !q.foreign);
  p.d2 = { y: S.year - 1, r: 1, from: 'Bears', to: 'Twins', need: 50, seasons: [S.year, S.year + 1], days: {}, inj: {} }; let exp = 0;
  for (let i = 0; i < 70 && S.phase !== 'regular_done'; i++) { const d = S.day, len = S.schedule.length; if ((S.phase === 'regular' || S.phase === 'preseason') && d < len && p.active)
      exp += d + 1 < len ? Math.max(1, Math.round((L.dateOf(d + 1) - L.dateOf(d)) / 864e5)) : 1; L.advance(1, false); }
  ok(p.d2.days[S.year] === exp && exp > 0, `등록 일수 ${p.d2.days[S.year]} = ${exp}`);
  const du = L.d2Duty().find(x => x.p === p); ok(du && du.done === (exp >= 50) && du.need === 50, '의무 상태 ' + (du && du.st));
  const q = L.players('Twins').find(x => x !== p && !x.foreign); q.d2 = { y: S.year - 1, r: 2, from: 'Bears', to: 'Twins', need: 30, seasons: [S.year, S.year + 1], days: {}, inj: { [S.year]: 30 } };
  ok(L.d2Duty().find(x => x.p === q).done, '부상·재활 30일 이상 예외'); }
console.log(`d2 tests ok (${n})`);
