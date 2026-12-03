/* 승부처 수 싸움(duel.js): 표 균형, 무작위 선택의 기댓값 0, AI 읽기, 결정성, 엔진 적용·해제, 승리 확률(이번 이닝 점수 포함), 승부처 빈도 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const M = [[-2, 1, 1], [1, -2, 1], [1, 1, -2]];
for (let i = 0; i < 3; i++) { ok(M[i].reduce((a, x) => a + x, 0) === 0, '가로줄 합 0'); ok(M.reduce((a, r) => a + r[i], 0) === 0, '세로줄 합 0'); }
const L = League.create(base, 'Lions', 2027); const T = L.duelTerms();
ok(T.rounds === 3 && T.swing === 0.18 && T.maxPerGame === 8, '설정값');
ok(L.duelMod(0) === null, '우세도 0이면 보정 없음');
{ const a = L.duelMod(3), b = L.duelMod(-3); ok(Math.abs(a.k + b.k - 2) < 1e-12 && Math.abs(a.bb + b.bb - 2) < 1e-12 && Math.abs(a.hr + b.hr - 2) < 1e-12 && Math.abs(a.babip + b.babip - 2) < 1e-12, '보정은 우세도에 대해 직선(대칭)'); ok(Math.abs(L.duelMod(-6).k - 0.85) < 1e-12 && Math.abs(L.duelMod(-6).bb - 1.18) < 1e-12, '−6이면 삼진 ×0.85·볼넷 ×1.18'); }
let r = L.advance(5, true); ok(r.status === 'userGame', '내 경기');
const ctx = L.startUserGame(r.game, r.idx), g = ctx.live;
/* 엔진: duelMod 는 한 타석에만 곱해지고 지워진다 */
{ g._mods(); const before = g.h.mod ? Object.assign({}, g.h.mod) : {}; g.duelMod = L.duelMod(3); g._mods(); const m = g.h.mod; ok(Math.abs((m.k || 1) / (before.k || 1) - 1.075) < 1e-9, '삼진 보정 곱해짐'); ok(Math.abs((m.bb || 1) / (before.bb || 1) - 0.91) < 1e-9, '볼넷 보정 곱해짐'); g.step(); ok(g.duelMod === null, '타석 뒤 해제'); }
/* 무작위 사용자의 기댓값 0: AI 확률이 무엇이든 세로줄 합이 0 */
let checked = 0, sweep = 0, spots = 0, minSw = 1;
while (!g.finished) {
  for (const role of ['pit', 'bat']) { const ai = role === 'pit' ? 'bat' : 'pit';
    for (const hist of [[], [0, 0, 0, 0], [2, 2, 1], [1]]) { const p = L.duelProbs(g, ai, hist); ok(Math.abs(p[0] + p[1] + p[2] - 1) < 1e-9, '확률 합 1'); ok(p.every(x => x >= T.pMin - 1e-9 && x <= T.pMax + 1e-9), '한 선택 15~60%');
      let ev = 0; for (let u = 0; u < 3; u++) for (let a = 0; a < 3; a++) ev += (1 / 3) * p[a] * (role === 'pit' ? M[u][a] : M[a][u]); ok(Math.abs(ev) < 1e-12, '무작위 선택 기댓값 0'); checked++; } }
  const s = L.duelSwing(g); ok(s.swing >= -0.04 && s.swing <= 1, '승부 크기(모의 2,000번 오차 허용)'); if (s.swing < minSw) minSw = s.swing; if (L.isDuelSpot(g, 0)) spots++;
  if (g.h.runs > 0 && !sweep) { const ls = L.liveScore(g); ok(L.wpHome(g) === L.wpHomeAt(g.inning, g.top, g.outs, g.bases, ls.home - ls.away, g.maxInn || 11), '승리 확률은 이번 이닝 점수 포함'); sweep++; }
  g.step();
}
ok(checked > 100, '여러 상황 확인'); console.log('최소 승부 크기', minSw);
/* AI 읽기: 빠른 공만 던지면 타자는 빠른 공을 노린다 / 같은 상황·같은 선택이면 같은 결과 */
r = L.advance(5, true); const c2 = L.startUserGame(r.game, r.idx), g2 = c2.live;
{ const p0 = L.duelProbs(g2, 'bat', []), p1 = L.duelProbs(g2, 'bat', [0, 0, 0, 0, 0]); ok(p1[0] > p0[0] && p1[0] === Math.max(...p1), '빠른 공만 던지면 빠른 공 노림이 늘어난다');
  const q1 = L.duelProbs(g2, 'pit', [2, 2, 2, 2]); ok(q1[2] === Math.min(...q1), '계속 기다리면 투수는 유인구를 줄인다'); }
{ const d1 = L.duelStart(g2, 'pit', []), d2 = L.duelStart(g2, 'pit', []); for (const k of [0, 1, 2]) { L.duelRound(g2, d1, k); L.duelRound(g2, d2, k); } ok(JSON.stringify(d1.log) === JSON.stringify(d2.log) && d1.edge === d2.edge, '결정적'); ok(d1.done && L.duelRound(g2, d1, 0) === null, '3번 뒤 끝'); ok(d1.b <= 3 && d1.s <= 2, '카운트는 끝나지 않는 범위(볼 3·스트라이크 2 이하)'); ok([3, 0, -3, -6].includes(d1.edge), '우세도 값'); }
/* 9회말 동점 만루: 단타면 끝내기 */
{ const h = L.wpHomeAt(9, false, 1, [true, true, true], 0, 11); ok(h > 0.5 && h < 1, '9회말 동점 만루 홈 우세'); }
/* 승부처 빈도: 경기당 평균 3~7번 */
let tot = spots, games = 1; L.finishUserGame(ctx);
{ let gg = c2.live; while (!gg.finished) { if (L.isDuelSpot(gg, 0)) tot++; gg.step(); } L.finishUserGame(c2); games++;
  for (let k = 0; k < 6; k++) { const rr = L.advance(5, true); if (rr.status !== 'userGame') break; const cc = L.startUserGame(rr.game, rr.idx); gg = cc.live; while (!gg.finished) { if (L.isDuelSpot(gg, 0)) tot++; gg.step(); } L.finishUserGame(cc); games++; } }
const avg = tot / games; console.log('승부처 경기당', avg.toFixed(2), '(', games, '경기)'); ok(avg >= 2 && avg <= 8, '승부처 빈도');
ok(!L.isDuelSpot(Object.assign(Object.create(Object.getPrototypeOf(g)), g), T.maxPerGame), '경기당 한도');
/* 엔진: 이닝 마지막 타석(3아웃)도 로그에 남고, 투수 상대 타자 수에 들어간다 */
{ const rr = L.advance(5, true); if (rr.status === 'userGame') { const cc = L.startUserGame(rr.game, rr.idx), gg = cc.live; let empty = 0; while (!gg.finished) { const l0 = gg.log.length; gg.step(); if (gg.log.length === l0) empty++; }
  const pas = gg.log.filter(e => e.k === 'PA'); ok(empty === 0, '빈 타석 진행 없음'); ok(pas.length === gg.stats.PA, '로그 타석 수 = 기록 타석 수 ' + pas.length + '/' + gg.stats.PA); ok(pas.filter(e => e.outs >= 3).length >= gg.inns.length * 2 - 2, '이닝 마지막 타석이 로그에 남음');
  const bfSum = Object.values(gg.bf).reduce((a, x) => a + x, 0); ok(bfSum === pas.length, '투수 상대 타자 수 합 = 타석 수 ' + bfSum); L.finishUserGame(cc); } }
console.log('duel tests ok', n);
