/* 경쟁작 차용 1·2·6: 주전 휴식 정책 · 자동 배치 고정(핀) · 트레이드 제안 멈춤 · 골든글러브 공식 자격 · 8/15 달력 표시 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js'); require(__dirname + '/src/calendar.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = (team, seed) => { const L = League.create(base, team, seed); L.faAdvance(75); L.closeFA(); return L; };
const sig = L => JSON.stringify([L.S.results.map(r => [r.rh, r.ra]), Object.values(L.S.players).filter(p => p.inj && p.inj.generated).map(p => p.id).sort()]);

/* 1) 기본(주전 우선)은 이전과 같다: 휴식 없음, restCs 만 쌓임 */
{ const L = mk('Twins', 5); ok(L.policy().rest === 'star', '기본 정책 = 주전 우선'); L.advance(20, false);
  ok(!L.S.news.some(x => /휴식 정책/.test(x.text)), '주전 우선: 자동 휴식 없음');
  const st = L.restStatus(); ok(st.length === 9 && st.every(x => x.lim === 0), '주전 우선: 한도 0');
  ok(Object.values(L.S.restCs.n).some(v => v >= 10), '연속 선발 수 집계'); }

/* 2) 휴식 우선: 한도를 넘긴 선수는 쉬고, 저장 라인업은 그대로, 연속 수가 한도를 넘지 않는다 */
for (const [team, seed] of [['Twins', 5], ['Giants', 9]]) {
  const L = mk(team, seed), S = L.S; ok(L.setPolicy('rest', 'rest'), '정책 설정'); ok(!L.setPolicy('rest', 'xx'), '잘못된 값 거부');
  const saved = JSON.stringify(S.teams[S.userTeam].set.lineup.map(x => x.id)); let rested = 0;
  for (let i = 0; i < 40 && S.day < S.schedule.length; i++) {
    const before = S.news.length; L.advance(1, false); rested += S.news.filter(x => /^휴식 정책/.test(x.text)).length > 0 ? 0 : 0;
    for (const x of L.restStatus()) ok(x.cs <= x.lim || x.lim === 0, `연속 선발 ${x.cs} ≤ 한도 ${x.lim}`);
  }
  rested = S.news.filter(x => /^휴식 정책/.test(x.text)).length;
  ok(rested >= 3, `휴식 우선: 40일 동안 휴식 ${rested}회`);
  const now = JSON.stringify(S.teams[S.userTeam].set.lineup.map(x => x.id));
  ok(now === saved || S.news.some(x => /라인업 자동 보정|전체를 자동 편성/.test(x.text)), '휴식은 저장 라인업을 바꾸지 않는다(부상 보정 제외)');
  const L2 = League.load(L.save ? L.save() : JSON.stringify(S)); ok(L2.policy().rest === 'rest', '저장/불러오기 유지');
}

/* 3) 같은 시드에서 정책만 다르면 결과가 달라질 수 있지만, 주전 우선 두 번은 완전히 같다(결정성) */
{ const a = mk('Bears', 3), b = mk('Bears', 3); a.advance(15, false); b.advance(15, false); ok(sig(a) === sig(b), '주전 우선 결정성'); }

/* 4) 핀: 고정한 타자는 자동 설정 뒤 반드시 라인업에 있다 */
for (const [team, seed] of [['Eagles', 4], ['Lions', 8]]) {
  const L = mk(team, seed), S = L.S, t = S.userTeam, set = S.teams[t].set, inL = new Set(set.lineup.map(x => x.id));
  const bench = L.hitters(t, true).filter(p => !inL.has(p.id) && !L.isInj(p)).sort((a, b) => L.ovr(a) - L.ovr(b)).slice(0, 2);
  ok(bench.length === 2, '벤치 후보'); for (const p of bench) ok(L.togglePin(p.id), '핀 추가');
  L.autoSettings(t, 'lineup'); const ids = set.lineup.map(x => x.id);
  ok(bench.every(p => ids.includes(p.id)), '핀 선수는 라인업 포함'); ok(new Set(ids).size === 9 && set.lineup.length === 9, '9명·중복 없음');
  ok(new Set(set.lineup.map(x => x.pos)).size === 9, '수비 위치 9개 모두 다름');
  ok(L.togglePin(bench[0].id) && L.pins().length === 1, '핀 해제');
  const pit = L.pitchers(t)[0]; ok(!L.togglePin(pit.id), '투수는 핀 불가');
  const all = L.hitters(t, true).filter(p => !L.isInj(p)); for (const p of all) if (L.pins().length < 9 && !L.pins().includes(p.id)) L.togglePin(p.id);
  ok(L.pins().length === 9 && !L.togglePin(all.find(p => !L.pins().includes(p.id)) ? all.find(p => !L.pins().includes(p.id)).id : 'x'), '핀은 9명까지');
  L.autoSettings(t, 'lineup'); ok(L.pins().every(id => set.lineup.some(x => x.id === id)), '핀 9명 = 라인업 9명');
}

/* 5) 트레이드 제안 멈춤: '새 소식'을 꺼도 트레이드 제안에서 멈춘다 */
{ let hit = 0;
  for (const [team, seed] of [['Giants', 9], ['Twins', 8], ['Bears', 8], ['Lions', 9], ['Tigers', 9], ['Wiz', 8]]) { if (hit) break;   /* 트레이드 제안은 드물다(하루 1.5%·다른 이벤트 우선) — 제안이 생기는 시드가 나올 때까지(데이터가 바뀌면 시드별 결과도 바뀐다) */
    const L = mk(team, seed); L.setStop('event', false); ['injury', 'deadline', 'odds', 'goal'].forEach(k => L.setStop(k, false)); ok(L.stopOpts().trade === true, '트레이드 멈춤 기본 켬');
    for (let k = 0; k < 6 && L.S.day < 100; k++) { const r = L.advanceMoment(false, false); if (r.status === 'moment') { ok(/트레이드 제안/.test(r.reason), '멈춘 이유 = 트레이드 제안: ' + r.reason); const e = L.eventsOpen().find(x => x.type === 'trade'); ok(e && +e.id.slice(1) > 0, '열린 트레이드 제안 존재'); hit++; break; } if (r.status !== 'moment') break; }
  }
  ok(hit >= 1, `트레이드 제안 멈춤 발생 ${hit}회`);
  const L = mk('Wiz', 1); ok(!L.setStop('nope', true) && L.setStop('trade', false) && L.stopOpts().trade === false, 'setStop 검증'); }

/* 6) 골든글러브 공식 자격: 투수는 규정이닝 또는 10승·30세이브·30홀드(환산) 또는 타이틀 1위 */
for (const [team, seed] of [['Bears', 7], ['Heroes', 12]]) {
  const L = mk(team, seed), S = L.S; while (S.phase === 'regular' || S.phase === 'preseason') L.advance(20, false);
  const R = L.awardRace(), g144 = R.games / 144, tIds = new Set(R.titles.map(x => x[1][0] && x[1][0].p.id).filter(Boolean));
  const gp = R.gg.find(g => g.lab === '투수'); ok(gp.list.length > 0, '투수 후보 있음');
  for (const x of gp.list) ok(x.outs >= R.qOuts - 3 || (R.decOk && (x.W >= 10 * g144 || x.SV >= 30 * g144 || x.HLD >= 30 * g144)) || tIds.has(x.p.id), `투수 후보 자격: ${x.p.ko}`);
  const rel = R.pit.filter(x => R.decOk && x.outs < R.qOuts && (x.SV >= 30 || x.HLD >= 30)); for (const x of rel) ok(gp.list.some(y => y.p.id === x.p.id) || R.gg.some(g => g.list.slice(0, g.n).some(y => y.p.id === x.p.id)), `30세이브/홀드 구원투수 후보 포함: ${x.p.ko}`);
  for (const g of R.gg.filter(g => g.lab !== '투수')) for (const x of g.list) ok(x.PA >= R.qPA * (x.p.pos === 'DH' ? 2 / 3 : 0.7) - 1 || tIds.has(x.p.id) || g.lab === '지명타자', `야수 후보 자격: ${g.lab} ${x.p.ko}`);
}

/* 7) 달력: 8/15 외국인 포스트시즌 등록 마감 표시 = 8월 15일 이전 마지막 경기일 */
{ const L = mk('Dinos', 2), m = L.seasonMarks().marks.find(x => x.k === 'f15'); ok(m, '8/15 표시 존재'); const d = L.dateOf(m.d), a15 = Date.UTC(L.S.year, 7, 15);
  ok(d.getTime() <= a15 && L.dateOf(m.d + 1).getTime() > a15, '8/15 이전 마지막 경기일'); const cm = L.calMonth(d.getUTCFullYear(), d.getUTCMonth() + 1); ok(cm.cells.some(c => c.marks.some(x => x.k === 'f15')), '월간 달력 칸에 표시'); }
console.log('restpol tests ok', n);
