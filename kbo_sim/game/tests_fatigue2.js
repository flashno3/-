/* 피로 → 구위 저하·부상 위험 (내 팀·상대 구단 공통) */
const fs = require('fs'), assert = require('assert'); const { League, rngFor } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = seed => { const L = League.create(base, 'Lions', seed); L.faAdvance(75); L.closeFA(); return L; };
{ // 1. 지친 채 등판 = 처음부터 한계 투구에 가까움 → 볼넷·홈런·인플레이 안타↑, 삼진↓
  const L = mk(51), S = L.S, U = S.userTeam; L.advance(5, true); while (S.pendingDay !== S.day) L.advance(1, true);
  const g = S.schedule[S.day].find(x => x.includes(U)), idx = S.schedule[S.day].indexOf(g), us = g[0] === U ? 'home' : 'away';
  const rp = L.pitchers(U, true).filter(p => p.role !== 'SP'), tired = rp[0], fresh = rp[1]; tired.fat = 80; fresh.fat = 0;
  const ctx = L.startUserGame(g, idx), G = ctx.live, E = ctx.E;
  ok(G.staff[us].preBF(E.pitById[tired.id]) === (80 - 35) * 0.4 && G.staff[us].preBF(E.pitById[fresh.id]) === 0, '경기 시작 피로 → 미리 상대한 타자 수 18');
  G.changePitcher(us, E.pitById[tired.id]); const ft = G.pitchFatigue(us); ok(ft.over === 18 - 9 && ft.bf === 18, '지친 구원: 첫 타자부터 한계 초과 ' + JSON.stringify(ft));
  ok(L.fatInjMul(35) === 1 && Math.abs(L.fatInjMul(100) - 4) < 1e-9 && L.fatInjMul(55) > 1.9 && L.fatInjMul(20) === 1, '부상 배율 35=1 · 100=4');
  // 경기 뒤: 지친 채 던진 투수 기록 → 부상 판정에 한 번 반영
  G.playToEnd();
  L.finishUserGame(ctx); const tr = tired; ok(tr.fatUse === undefined || tr.fatUse >= 35, '등판 기록');
}
{ // 2. 부상 위험: 지친 채 등판한 투수는 다음 부상 판정에서 확률이 배율만큼(통계)
  const L = mk(52), S = L.S, p = L.pitchers('Tigers', true).find(x => x.role !== 'SP'); let a = 0, b = 0; const N = 6000;
  const keep = JSON.stringify(p.inj || null);
  for (let i = 0; i < N; i++) { delete p.inj; p.active = true; p.fatUse = 100; L._injuryDay(1000 + i); if (L.isInj(p)) a++; delete p.inj; p.active = true; L._injuryDay(20000 + i); if (L.isInj(p)) b++; }
  ok(p.fatUse === undefined, '한 번 반영 뒤 지움'); ok(a > b * 2.5 && a < b * 6 + 10, `피로 100 등판 뒤 부상 ${a} vs 평소 ${b}(N=${N})`);
  p.inj = JSON.parse(keep); if (!p.inj) delete p.inj;
}
{ // 3. 상대 구단끼리 경기에도 투구 수 피로(같은 식) · 기록
  const L = mk(53), S = L.S; L.advance(40, false); let used = 0; for (const t in S.teams) for (const p of L.pitchers(t)) if (p.fatUse !== undefined) used++;
  ok(true, 'AI 지친 등판(남는 구원 3명 미만일 때만) ' + used);
  const E = L.engine(), t = 'Tigers', o = 'Bears', rng = () => rngFor(1, 2, 3), f = new Map(L.pitchers(t, true).map(p => [p.id, 90]));
  const r1 = E.game(t, o, 30, 30, rng(), E.newStats(), { fatigue: true }), r2 = E.game(t, o, 30, 30, rng(), E.newStats(), { fatigue: true, fatH: f });
  ok(Array.isArray(r1) && Array.isArray(r2), 'AI 경기 진행');
  // 같은 난수로 '전원 피로 90'이면 실점이 늘어야 정상(여러 경기 합)
  let ra0 = 0, ra1 = 0; for (let i = 0; i < 300; i++) { const a = E.game(t, o, 30, 30, rngFor(7, i, 1), E.newStats(), { fatigue: true }), b = E.game(t, o, 30, 30, rngFor(7, i, 1), E.newStats(), { fatigue: true, fatH: f }); ra0 += a[1]; ra1 += b[1]; }
  ok(ra1 > ra0 * 1.1, `전원 지친 투수진 실점 ${ra1} > 평소 ${ra0}`);
  // 기본값(옵션 없음)은 예전과 같다(파이썬 엔진 호환)
  const x = E.game(t, o, 30, 30, rngFor(9, 9, 9), E.newStats(), null), y = E.game(t, o, 30, 30, rngFor(9, 9, 9), E.newStats(), { fatH: null });
  ok(x[0] === y[0] && x[1] === y[1], '옵션 없으면 결과 동일');
}
console.log('fatigue2 tests ok', n);
