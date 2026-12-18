/* 실전 감각(sharp.js): 부상 공백 감각 저하(모든 구단 같은 규칙)·1군 경기일 차감·캠프 청백전·연습경기(기록 무영향)·새 시즌 초기화 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = seed => { const L = League.create(base, 'Lions', seed); L.faAdvance(75); L.closeFA(); L.advance(2, false, false); return L; };
const season = L => { L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); } };
const toFA = L => { const S = L.S; const off = L.startOffseason(); for (const id of off.rep.expiring.slice()) { const p = S.players[id]; if (!p.foreign && L.ovr(p) >= 48) L.resign(id); } L.finishContracts(); L.buildDraft(); if (L.draftAutoRest) L.draftAutoRest(); L.finishDraft(); L.openFAMarket(); };
const injure = (L, p, days) => { const retN = L.todayN() + days; p.inj = { dx: '테스트 부상', since: 't', ret: new Date(retN * 864e5).toISOString().slice(0, 10), retN, basis: 't', apply: true, generated: true }; };
// 1) 크기 규칙: 15일 미만은 없음, 결장일에 비례하고 상한 0.07, 40일 이상은 8경기일
{ const L = mk(1); ok(L.shpRustFor(14) === null, '14일 공백은 감각 저하 없음'); const a = L.shpRustFor(15), b = L.shpRustFor(30), c = L.shpRustFor(90);
  ok(Math.abs(a.v0 + 0.04) < 1e-9 && a.n0 === 5, '15일 = −0.04 · 5경기일 ' + JSON.stringify(a)); ok(b.v0 < a.v0 && b.v0 >= -0.07, '30일이 더 큼'); ok(Math.abs(c.v0 + 0.07) < 1e-9 && c.n0 === 8, '상한 −0.07 · 8경기일'); }
// 2) 엔진 입력: 내 팀·AI 구단 모두 같은 크기로 반영(_shifted와 같은 계산), 감각 보정이 없으면 예전 그대로
{ const L = mk(2), S = L.S, ai = L.players('Bears').find(p => p.active && p.type === 'B' && !(p.unrest && p.unrest.stage === 'slack')), me = L.players(S.userTeam).find(p => p.active && p.type === 'P');
  const q0 = JSON.stringify(L._modRates(ai)); ok(q0 === JSON.stringify(ai.p), 'AI 구단: 보정 없으면 원래 능력치');
  ai.shp = { v0: -0.05, n0: 5, n: 5, why: 't' }; ok(JSON.stringify(L._modRates(ai)) === JSON.stringify(L._shifted(ai, -0.05)), 'AI 구단: 감각 보정 = _shifted');
  ai.shp.n = 2; ok(Math.abs(L.shpOf(ai) + 0.02) < 1e-12, '남은 경기일만큼 선형 감소'); const base0 = L._modRates(me); me.shp = { v0: 0.03, n0: 5, n: 5, why: 't' }; const q1 = L._modRates(me);
  ok(q1.k > base0.k && q1.bb < base0.bb, '내 팀 투수: 감각 좋음 → 삼진↑ 볼넷↓'); delete me.shp; ok(JSON.stringify(L._modRates(me)) === JSON.stringify(base0), '보정 제거 → 원래대로'); }
// 3) 부상 공백 → 복귀일에 감각 저하(AI·내 팀 같은 규칙) → 1군 경기일마다 줄어 사라짐 / 짧은 공백·대표팀 차출은 없음
{ const L = mk(3), S = L.S, ai = L.players('Twins').filter(p => p.type === 'B' && p.active && !L.isInj(p))[0], short = L.players('Twins').filter(p => p.type === 'B' && p.active && !L.isInj(p))[1];
  const nat = L.players('Wiz').filter(p => p.type === 'P' && !L.isInj(p))[0]; injure(L, ai, 20); injure(L, short, 8); injure(L, nat, 25); nat.inj.natl = true;
  let back = null; for (let i = 0; i < 40 && !back; i++) { L.advance(1, false, false); if (!L.isInj(ai) && ai.shp) back = S.day; }
  ok(back && ai.shp && ai.shp.v0 < 0 && ai.shp.n === ai.shp.n0 && /공백/.test(ai.shp.why), '복귀일에 감각 저하 ' + JSON.stringify(ai.shp)); ok(!ai.outD, '결장일 집계 정리');
  ok(!short.shp, '15일 미만 공백은 없음'); for (let i = 0; i < 30 && L.isInj(nat); i++) L.advance(1, false, false); L.advance(1, false, false); ok(!nat.shp, '대표팀 차출은 공백으로 치지 않음');
  if (!ai.active) { ai.active = true; L.invalidate(); } const n0 = ai.shp ? ai.shp.n : 0; let days = 0; while (ai.shp && days < 40) { const had = (S.schedule[S.day] || []).some(g => g[0] === 'Twins' || g[1] === 'Twins'); const nb = ai.shp.n; L.advance(1, false, false); days++; if (ai.shp && ai.active) ok(ai.shp.n === nb - (had ? 1 : 0), '팀 경기일에만 1 감소'); if (!ai.active) { ai.active = true; L.invalidate(); } }
  ok(!ai.shp && days >= n0, `경기일이 지나면 사라짐(${days}일)`); }
// 4) 시즌 흐름: 캠프 청백전(44일차)·연습경기 2회(52·58일차) — 시즌 기록·순위 무영향, 같은 시드 = 같은 결과, 새 시즌에 반영
const camp = (seed, pick) => { const L = League.create(base, 'Lions', seed); L.faAdvance(75); L.closeFA(); season(L); toFA(L); const S = L.S;
  for (const p of Object.values(S.players)) { p.shp = { v0: -0.05, n0: 5, n: 3, why: '지난 시즌' }; p.outD = 3; break; }
  const before = JSON.stringify([S.results.length, S.stats, S.standings || null]); L.faAdvance(60); const after = JSON.stringify([S.results.length, S.stats, S.standings || null]);
  const ev = L.eventsOpen().find(e => e.type === 'camp' && e.data.kind === 'scrim'); const g = L.campGames(); return { L, S, ev, g, same: before === after, pick }; };
{ const A = camp(11), B = camp(11);
  ok(A.ev && A.ev.def === 'skip' && A.ev.exp > 1e8 && A.ev.choices.length === 3 && A.ev.choices.every(c => c.label && typeof c.hint === 'string'), '청백전 결정: 기본 고르게·만료 없음');
  ok(A.g && A.g.games.length === 2 && A.g.games.every(x => [52, 58].includes(x.day) && x.rs >= 0 && x.ra >= 0 && x.opp !== A.S.userTeam), '연습경기 2회 ' + JSON.stringify(A.g && A.g.games));
  ok(JSON.stringify(A.g.games) === JSON.stringify(B.g.games), '같은 시드 = 같은 연습경기'); ok(A.same, '연습경기는 시즌 기록·순위에 들어가지 않음');
  const mv = A.g.games.map(x => x.mvpB).concat(A.g.games.map(x => x.mvpP)).filter(Boolean); ok(mv.length >= 2 && mv.every(id => A.g.p[id] && A.g.p[id].v > 0), '수훈 선수 개막 감각 좋음 예약');
  const L = A.L, S = A.S, t = S.userTeam, set = S.teams[t].set, st = new Set(set.lineup.map(x => x.id).concat(set.rotation)); ok(L.resolveEvent(A.ev.id, 'star').ok, '주전 위주 선택');
  const act = L.players(t).filter(p => p.active), bench = act.filter(p => !st.has(p.id) && !mv.includes(p.id));
  ok([...st].every(id => !S.players[id] || !S.players[id].active || (A.g.p[id] && A.g.p[id].v > 0)), '주전 감각 좋음 예약'); ok(bench.length > 0 && bench.every(p => A.g.p[p.id] && A.g.p[p.id].v < 0), '나머지 1군 감각 저하 예약');
  L.faAdvance(75); L.closeFA(); const keep = Object.keys(A.g.p); L.startNewSeason();
  ok(Object.values(S.players).every(p => !p.outD) && Object.values(S.players).filter(p => p.shp).every(p => p.team === t && A.g.p[p.id]), '새 시즌: 지난 감각·결장일 초기화, 캠프 예약만 반영');
  const live = keep.map(id => S.players[id]).filter(p => p && p.team === t); ok(live.length > 0 && live.every(p => p.shp && Math.abs(p.shp.v0 - A.g.p[p.id].v) < 1e-9 && p.shp.n === A.g.p[p.id].n), '캠프 결과 개막 반영');
  ok(S.campShp === null, '반영 후 정리'); const mood = L.players(t).find(p => p.shp && p.active); if (mood) ok(L.shpTag(mood) && L.shpTag(mood).txt, '표시 태그');
  // 기본(고르게): 청백전은 아무것도 바꾸지 않는다 — 연습경기 수훈 선수만
  const B2 = B.L; B2.faAdvance(75); B2.closeFA(); B2.startNewSeason(); const ids = Object.values(B2.S.players).filter(p => p.shp).map(p => p.id); ok(ids.every(id => mv.includes(id)) && ids.length <= mv.length, '고르게(기본) = 수훈 선수만 ' + ids.length); }
console.log(`실전 감각 테스트 통과 (${n}개 확인)`);
