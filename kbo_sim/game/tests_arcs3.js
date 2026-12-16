/* 이야기 확장(B): 팀 상황 판정, 상황별 가중치, 새 이야기 7종 — 선택 경로마다 끝까지 진행·본문에 빈 값 없음·사실(기록) 일치, 쿨다운 2시즌 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = (seed, team) => { const L = League.create(base, team || 'Lions', seed); L.faAdvance(75); L.closeFA(); return L; };
const bad = s => /undefined|NaN|\bnull\b|\[object/.test(String(s));
const KINDS = ['milestone', 'rookie', 'homecoming', 'd2', 'captain', 'franchise', 'mentor'];
// 1) 등록·상황 판정·가중치
{ const L = mk(3), S = L.S; S.phase = 'regular'; L.advance(40, false); for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.def);
  const sit = L._arcSit(), st = L.standings(), me = st.find(x => x.team === S.userTeam); ok(Array.isArray(sit), '상황 배열');
  if (sit.includes('title')) ok(me.rank <= 2 || ((st[0].w - st[0].l) - (me.w - me.l)) / 2 <= 3, '우승 경쟁 판정 = 순위 사실');
  const f = S.fin.teams[S.userTeam]; f.trust = 20; ok(L._arcSit().includes('crisis'), '신뢰 20 → 감독 위기'); ok(L._arcWeight('captain') > L._arcWeight('ace'), '위기에는 주장 이야기 가중 ↑');
  f.trust = 60; S.dec = S.dec || {}; const dir0 = S.dec.dir; S.dec.dir = 'build'; ok(L._arcSit().includes('rebuild') && L._arcWeight('prospect') > 1, '육성 방향 → 리빌딩 풀'); S.dec.dir = dir0;
  ok(L._arcCoolTerms().kind === 2 && L._arcCoolTerms().kinds >= 13, '쿨다운 2시즌·종류 ' + L._arcCoolTerms().kinds); }
// 2) 이야기별 강제 시작 → 선택 경로(0,1,2번째)마다 끝까지
const ctxOf = (L, k) => {
  const S = L.S, t = S.userTeam, my = L.players(t), act = my.filter(p => p.active && !L.isInj(p) && !p.foreign), opp = ['Bears', 'Twins', 'Wiz', 'Eagles'].find(x => x !== t);
  if (k === 'milestone') { const c = L.atCats()[0], p = act.find(x => x.type === c.k) || act[0], cc = c.c, v = L.careerTotal(p, cc); L.atChase = o => (o && o.mine) && [{ id: p.id, name: p.ko, team: t, c: cc, lab: c.lab || String(cc), v, goal: v + 1, left: 1, kind: 'ms' }] || []; return { pid: p.id, c: cc }; }
  if (k === 'rookie') { const p = act[0], q = L.players(opp)[0]; const o = L.awardRace.bind(L); L.awardRace = () => Object.assign(o(), { rookie: [{ x: { p }, v: 2.1 }, { x: { p: q }, v: 1.7 }] }); return { pid: p.id }; }
  if (k === 'homecoming') { let gd = -1; for (let d = S.day + 1; d < S.schedule.length && gd < 0; d++) { const g = S.schedule[d].find(g => g[0] === t || g[1] === t); if (g) return { pid: act[0].id, opp: g[0] === t ? g[1] : g[0], n: 4, gd: d }; } }
  if (k === 'd2') { const p = my.find(x => !x.active && !L.isInj(x) && !x.foreign) || act[1]; S.d2 = { y: S.year, stage: 'done', picks: [{ r: 2, t, id: p.id, from: opp }] }; return { pid: p.id, from: opp, r: 2 }; }
  if (k === 'captain') { S.captain = null; return L._arcDefCan('captain'); }
  if (k === 'franchise') return { pid: act.filter(p => p.age >= 28)[0].id };
  if (k === 'mentor') return { pid: act[2].id, coach: 'Cx', cname: '가상코치', n: 3 };
};
for (const k of KINDS) for (const pick of [0, 1, 2]) {
  const L = mk(10 + pick), S = L.S; S.phase = 'regular'; L.advance(50, false); for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.def);
  const ctx = ctxOf(L, k); ok(ctx && ctx.pid, k + ' 맥락'); const a = L.arcStart(k, true, ctx); ok(a && a.kind === k, k + ' 시작');
  let g = 0, seen = 0;
  while (a.status === 'active' && g++ < 120 && S.day < S.schedule.length - 1) {
    for (const e of L.eventsOpen()) { if (e.type === 'arc' && e.data.arc === a.id) { seen++; ok(!bad(e.text) && !bad(e.title) && e.choices.every(c => !bad(c.label) && !bad(c.hint)), `${k} 본문 빈 값: ${e.title} / ${e.text} / ${JSON.stringify(e.choices)}`); const c = e.choices[Math.min(pick, e.choices.length - 1)]; const r = L.resolveEvent(e.id, c.k); ok(r && r.ok !== false, k + ' 처리 ' + JSON.stringify(r)); } else L.resolveEvent(e.id, e.def || e.choices[0].k, true); }
    if (a.status !== 'active') break; L.advance(1, false);
  }
  ok(a.status === 'done', `${k}/${pick} 끝까지 진행 (${a.stage}, ${S.day})`); ok(seen >= 1, k + ' 결정 카드 1회 이상'); ok(!bad(a.end.text) && a.log.every(x => !bad(x.t)), k + ' 결말·기록 빈 값 없음 ' + a.end.text);
  if (k === 'captain' && a.mem.cap && a.end.tone !== 'mixed') ok(S.captain === a.mem.cap, '주장 임명 반영');
  if (k === 'homecoming' && a.mem.gd !== undefined && /승리|패배|무승부/.test(a.end.text)) { const t = S.userTeam, rs = S.results.filter(x => x.day >= a.mem.gd && ((x.home === t && x.away === a.mem.opp) || (x.away === t && x.home === a.mem.opp)))[0], my = rs.home === t ? rs.rh : rs.ra, op = rs.home === t ? rs.ra : rs.rh; ok(a.end.text.includes(`${my}:${op}`), '친정팀전 점수 = 실제 결과'); }
}
// 3) 실제 조건 판정(강제 없이): can()이 돌려주는 사람은 조건을 만족
{ const L = mk(5), S = L.S, t = S.userTeam; S.phase = 'regular'; L.advance(70, false); for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.def);
  const h = L._arcDefCan('homecoming'); if (h) { const p = S.players[h.pid], al = L._almaOf(p); ok(al.t === h.opp && al.t !== t && al.n >= 3 && h.gd > S.day && h.gd <= S.day + 4, '친정팀 판정 = 시즌별 소속 기록'); }
  const f = L._arcDefCan('franchise'); if (f) { const p = S.players[f.pid]; ok(p.contract.years <= 1 && L._cerTenure(p, t) >= 7, '프랜차이즈 판정 = 계약·재임 기록'); } ok(true, ''); }
// 4) 4시즌 측정: 같은 종류는 2시즌 안에 다시 시작하지 않는다
{ const L = mk(7), S = L.S; for (let y = 0; y < 3; y++) { let g = 0; while ((S.phase === 'regular' || S.phase === 'preseason') && g++ < 400) { L.advance(1, false); for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.rec || e.def, true); }
    const P = L.startPostseason(); g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
    L.startOffseason(); L.resignAll(); L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.finishFA(); if (y < 2) { L.startNewSeason(); L.faAdvance(75); L.closeFA(); } }
  const by = {}; for (const a of L.arcs().list) if (!['echo'].includes(a.kind)) (by[a.kind] = by[a.kind] || []).push(a.y);
  for (const k of Object.keys(by)) { const ys = by[k].sort(); for (let i = 1; i < ys.length; i++) ok(ys[i] - ys[i - 1] > 1, `${k} 재발 간격 ${ys}`); }
  for (const y of [S.year - 2, S.year - 1, S.year]) ok(L.arcs().list.some(a => a.y === y && a.kind !== 'echo'), y + ' 시즌 이야기 1개 이상');
  console.log('  시즌별 이야기', JSON.stringify(by)); }
console.log('arcs3 tests ok', n);
