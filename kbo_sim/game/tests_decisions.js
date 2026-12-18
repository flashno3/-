/* 투수 승·패·세이브·홀드(엔진 경기 끝 판정, 난수와 무관):
 *  팀별 승리 투수 합 = 팀 승수, 패전 투수 합 = 팀 패수(무승부는 없음) · 한 경기에 승·세이브·홀드가 한 투수에게 겹치지 않음 · 세이브는 이긴 팀 마지막 투수 ·
 *  직접 지휘(LiveGame) 경기도 같은 판정 · 개막부터 집계하지 않은 예전 저장 파일은 승패 열을 '-' 처리(decComplete false) */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const Engine = require(__dirname + '/../web/src/engine.js');
// 1) 자동 진행 60일: 팀 승패 = 투수 승패 합
{ const L = League.create(base, 'Eagles', 4), S = L.S; L.faAdvance(75); L.closeFA(); L.advance(60, false); L.mergeTracking();
  const T = {}; for (const t in S.teams) T[t] = { w: 0, l: 0, W: 0, L: 0, SV: 0 };
  for (const r of S.results) { if (r.rh === r.ra) continue; const w = r.rh > r.ra ? r.home : r.away, l = w === r.home ? r.away : r.home; T[w].w++; T[l].l++; }
  for (const id in S.stats.pit) { const x = S.stats.pit[id], p = S.players[id]; if (p && T[p.team]) { T[p.team].W += x.W || 0; T[p.team].L += x.L || 0; T[p.team].SV += x.SV || 0; } }
  for (const t in T) { ok(T[t].w === T[t].W && T[t].l === T[t].L, `${t}: 팀 ${T[t].w}승 ${T[t].l}패 = 투수 ${T[t].W}승 ${T[t].L}패`); ok(T[t].SV <= T[t].w, `${t}: 세이브 ≤ 승`); }
  const tot = Object.values(S.stats.pit).reduce((a, x) => a + (x.HLD || 0), 0); ok(tot > 0, '홀드 발생 ' + tot);
  ok(Object.values(S.stats.pit).every(x => (x.GS || 0) <= (x.G || 0)), '선발 등판 ≤ 등판');
  ok(L.decComplete() && L.awardRace().titles.some(t => t[0] === '다승왕'), '새 게임: 다승·세이브·홀드 타이틀 집계');
  const s = JSON.parse(L.save()); delete s.decYear; const L2 = League.load(JSON.stringify(s)); ok(!L2.decComplete() && !L2.awardRace().titles.some(t => t[0] === '다승왕'), '예전 저장 파일: 이번 시즌 승패 타이틀 없음(집계 불완전)'); }
// 2) 경기 단위: 같은 투수에게 승·세이브 동시 없음, 세이브는 이긴 팀 마지막 투수, 홀드는 승·패 투수 아님
{ const L = League.create(base, 'Lions', 9); L.faAdvance(75); L.closeFA(); let r, games = 0;
  for (let i = 0; i < 40 && games < 12; i++) { r = L.advance(1, true); if (r.status !== 'userGame') continue;
    const ctx = L.startUserGame(r.game, r.idx), g = ctx.live; L.playAuto(ctx); const d = g.dec; games++;
    ok(d && g.finished, '직접 지휘 경기 판정 결과'); const tie = g.score.home === g.score.away;
    if (tie) ok(!d.W && !d.L, '무승부: 승패 없음');
    else { ok(d.W && d.L && d.W !== d.L, '승·패 투수'); ok(!d.SV || d.SV !== d.W, '승·세이브 겹침 없음'); ok(d.HLD.every(id => id !== d.W && id !== d.L && id !== d.SV), '홀드는 승·패·세이브 투수가 아님');
      const win = g.score.home > g.score.away ? 'home' : 'away', ap = g.staff[win].dec.apps; ok(ap.some(a => a.id === d.W), '승리 투수는 이긴 팀'); if (d.SV) ok(ap[ap.length - 1].id === d.SV, '세이브는 이긴 팀 마지막 투수'); }
    L.finishUserGame(ctx); }
  ok(games >= 5, '직접 지휘 경기 ' + games); }
console.log('decisions tests ok', n);
