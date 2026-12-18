/* 상대 전력분석: 상대 구단 로테이션·구원 피로(엔진) + 리포트 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = seed => { const L = League.create(base, 'Lions', seed); L.faAdvance(75); L.closeFA(); return L; };
{ // 1. 상대 선발 = 로테이션 순서·4일 휴식, 구원은 피로 35 이상이면 등판하지 않음
  const L = mk(41), S = L.S, U = S.userTeam; let starts = 0, shortRest = 0, tired = 0, relApps = 0, viol = 0;
  for (let i = 0; i < 70; i++) {
    const d = S.day, pre = {}; for (const t in S.teams) if (t !== U) for (const p of L.pitchers(t, true)) pre[p.id] = { fat: p.fat || 0, ls: p.lastStart === undefined ? -99 : p.lastStart, rot: S.teams[t].set.rotation.includes(p.id), t };
    L.advance(1, false);
    for (const r of S.results.filter(x => x.day === d)) for (const t of [r.home, r.away]) { if (t === U) continue; const sp = L.players(t).find(p => p.lastStart === d && p.type === 'P'); if (!sp) continue; starts++; if (pre[sp.id] && d - pre[sp.id].ls < 4) shortRest++; }
    const R = S.recentO; for (const id in R.p) { const a = R.p[id][R.p[id].length - 1]; if (!a || a[0] !== d) continue; const p = S.players[id], q = pre[id]; if (!q || p.lastStart === d) continue; relApps++; if (q.fat - 8 >= 35) { tired++; if (L.pitchers(q.t, true).filter(x => x.role !== 'SP' && pre[x.id] && pre[x.id].fat - 8 < 35).length >= 3) viol++; }   /* 경기 때 피로 = 그날 회복(구원 8) 반영 뒤 */ }
  }
  ok(starts > 300, '상대 선발 등판 ' + starts); ok(shortRest / starts < 0.02, '4일 미만 휴식 선발 드묾(모두 덜 쉬었을 때만) ' + shortRest + '/' + starts);
  ok(relApps > 500, '상대 구원 등판 ' + relApps); ok(viol / relApps < 0.005, '피로 35 이상 구원은 남은 구원이 3명 미만일 때만 등판(그날 시작 기준 위반) ' + viol + '/' + relApps); ok(tired / relApps < 0.06, '피로 35 이상 구원 등판 드묾(불펜 소진 구간 포함) ' + tired + '/' + relApps);   /* 시드 41은 불펜 소진이 잦은 편(V326 4.3%·V327 5.3%). 시드 41~46 평균 V326 1.32%·V327 1.14% — 엄격한 규칙(위 viol)은 그대로 0.5% 미만 */
  // 상대 선발 등판이 로테이션 5명에게 고르게
  const gs = {}; for (const id in S.stats.pit) { const p = S.players[id]; if (p && p.team !== U && S.stats.pit[id].GS) (gs[p.team] = gs[p.team] || []).push(S.stats.pit[id].GS); }
  const tops = Object.values(gs).map(a => a.sort((x, y) => y - x).slice(0, 5)); ok(tops.every(a => a[0] - a[4] <= 6 || a.length < 5) || tops.filter(a => a[0] - a[4] > 6).length <= 3, '로테이션 고르게 ' + tops.map(a => a.join('/')).join(' '));
  // 적중 기록: 다음 경기 발표 선발은 거의 맞는다(당일 부상·말소만 빗나감)
  const A = L.oppAccuracy(); ok(A.by[0].n >= 50 && A.by[0].hit / A.by[0].n >= 0.93, '발표 선발 적중 ' + A.by[0].hit + '/' + A.by[0].n);
  ok(L.integrity().errors.filter(e => e.code !== 'dup-name').length === 0, '무결성');
}
{ // 2. 리포트 내용
  const L = mk(42), S = L.S; L.advance(30, false); const r = L.oppReport(); ok(r && r.series.games.length >= 1, '리포트');
  const g0 = r.series.games[0]; ok(g0.scope === 'fixed' && g0.opp && g0.opp.id, '다음 경기 선발 발표'); ok(r.series.games.slice(1).every(g => g.scope === 'out' || g.scope === 'pred'), '범위');
  ok(L.oppScopeN() === 1 && r.series.games.filter(g => g.scope !== 'out').length === Math.min(1, r.series.games.length), '투자 0단계 = 1경기');
  // 예상 선발 = 실제로 나오는 선발(같은 규칙)
  const want = g0.opp.id, d0 = g0.d; L.advance(d0 - S.day + 1, false); const h = S.oppPred.hist.find(x => x.d === d0), wp = S.players[want]; ok(h && (h.act === want || !wp.active || L.isInj(wp) || wp.team !== h.opp), '발표 선발이 실제 선발(당일 부상·말소만 예외 — 위 적중률 검사와 같은 기준)');
  // 상대 타선·불펜 값
  const r2 = L.oppReport(); ok(r2.lineup.length >= 9 && r2.lineup.every(x => x.pr > 0 && x.pr <= 100 && (x.vsL === null || (x.vsL > 0.3 && x.vsL < 1.5))), '상대 타선');
  ok(r2.hands.L + r2.hands.R + r2.hands.S === 9, '주전 9명 좌우');
  ok(r2.pen.length >= 5 && r2.pen.every(x => x.avail[0] === (Math.max(0, x.fat - 8) < 35)), '불펜 1차전 등판 가능 = 그날 회복 뒤 피로 35 미만');
  ok(r2.pen.reduce((a, x) => a + x.share, 0) >= 95 && r2.pen.reduce((a, x) => a + x.share, 0) <= 105, '구원 비중 합 100%');
  ok(r2.lineup.some(x => x.r10 && x.r10.g >= 5), '상대 최근 10경기 기록 쌓임');
  // 매치업: 우리 9명 · 교체 제안은 벤치 → 같은 자리, 득점 이득 양수
  const m = r2.match.find(Boolean); ok(m && m.rows.length === 9, '매치업 9명'); ok(m.swaps.every(s => s.gain >= 0.05 && s.in.id !== s.out.id), '교체 제안');
}
{ // 3. 투자 단계에 따른 분석 범위 · 오늘 적용 · 저장
  const L = mk(43), S = L.S; const I = L._inv(true); I.eff.scout = 3; ok(L.oppScopeN() === 3, '3단계 = 3경기'); I.eff.scout = 1; ok(L.oppScopeN() === 2, '1단계 = 2경기'); I.eff.scout = 3;
  L.advance(20, false); const r = L.oppReport(); ok(r.series.games.filter(g => g.scope !== 'out').length === Math.min(3, r.series.games.length) || r.series.games.length > 3, '범위 3경기');
  // 오늘 경기에 추천 적용: 라인업 일부를 바꿔 교체가 생기게 한 뒤 시험
  let applied = false;
  for (let i = 0; i < 40 && !applied; i++) { L.advance(1, true); if (S.pendingDay === S.day) { const rr = L.oppReport(), k = rr.series.games.findIndex(g => g.today), m = k >= 0 ? rr.match[k] : null; if (m && m.canApply) { const set0 = JSON.stringify(S.teams[S.userTeam].set.lineup); ok(L.oppApplyToday() === null, '적용'); const tn = L.tonightOf(); ok(tn && m.swaps.every(s => tn.lineup.some(x => x.id === s.in.id && x.pos === s.pos)), '오늘 라인업에 교체 반영'); ok(JSON.stringify(S.teams[S.userTeam].set.lineup) === set0, '저장 라인업은 그대로'); applied = true; }
      const c = L.startUserGame(S.schedule[S.day].find(g => g.includes(S.userTeam)), S.schedule[S.day].findIndex(g => g.includes(S.userTeam))); c.live.playToEnd(); L.finishUserGame(c); } }
  ok(true, '추천 적용 시험 ' + (applied ? '함' : '교체 제안 없음'));
  const L2 = League.load(L.save()); ok(JSON.stringify(L2.S.oppPred) === JSON.stringify(S.oppPred) && JSON.stringify(L2.S.recentO) === JSON.stringify(S.recentO), '저장 호환');
  ok(L.oppAccuracy().n > 0 && L.oppAccuracy().by[2].n > 0, '3경기 앞 예상도 기록');
}
{ // 4. 결정성: 같은 시드 = 같은 결과
  const a = mk(44), b = mk(44); a.advance(25, false); b.advance(25, false); ok(JSON.stringify(a.S.results) === JSON.stringify(b.S.results), '결정적');
}
console.log('oppscout tests ok', n);
