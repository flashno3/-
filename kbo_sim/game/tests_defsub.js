/* 대타·대주자 이후 수비 위치 정리: 우리 팀 수비 반이닝이 시작될 때 낯선 위치(fitTag 'bad')에 선 대타·대주자는
 *  ① 라인업 안 맞바꾸기 ② 벤치의 맞는 선수로 수비 교체 ③ 둘 다 안 되면 그대로 두고 경고 1회. 감독이 수비 교체로 직접 넣은 배치·시작 라인업은 건드리지 않는다 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = League.create(base, 'Lions', 5); L.faAdvance(75); L.closeFA(); let r; for (let i = 0; i < 60; i++) { r = L.advance(1, true); if (r.status === 'userGame') break; }
const S = L.S, P = id => S.players[id];
const setup = () => { const ctx = L.startUserGame(r.game, r.idx), g = ctx.live, us = ctx.userSide; let k = 0; while (g.batSide !== us && !g.finished && k++ < 400) g.step(); return { ctx, g, us }; };
const posOf = (g, us, b) => { const f = g.assign[us].find(x => x[0] === b); return f ? f[1] : 'DH'; };
const toField = (g, us) => { let k = 0; while (g.fldSide !== us && !g.finished && k++ < 400) g.step(); if (!g.finished) g.step(); };   // 우리 수비 반이닝 첫 타석까지(pre 훅 실행)
// 1) 여러 수비 위치에 낯선 포수를 대타로 → 수비 이닝 시작 때 (a) 총 페널티(fitPenalty)가 줄어든 배치로 정리되거나 (b) 줄일 방법이 없으면 그대로 두고 경고 1회
{ let fixed = 0, warned = 0;
  for (const q of ['LF', '3B', 'CF', '1B', 'RF', '2B', 'SS']) { const { ctx, g, us } = setup(), E = ctx.E, slot = g.L[us].findIndex(b => posOf(g, us, b) === q); if (slot < 0) continue;
    const bench = L.hitters(S.userTeam, true).filter(p => E.batById[p.id] && !g.L[us].includes(E.batById[p.id])), c = bench.find(p => p.pos === 'C' && L.fitTag(p, q) === 'bad'); if (!c) continue;
    g.pinchHit(us, slot, E.batById[c.id]); const tot = () => g.L[us].reduce((a, b) => a + (posOf(g, us, b) === 'DH' ? 0 : L.fitPenalty(P(b.id), posOf(g, us, b))), 0), t0 = tot();
    toField(g, us); const t1 = tot(), auto = g.log.filter(e => e.auto && (e.k === 'DS' || e.k === 'SW')), dw = g.log.filter(e => e.k === 'DW');
    ok(new Set(g.assign[us].map(x => x[1])).size === 8 && g.assign[us].length === 8, `${q}: 수비 8자리 중복 없음`);
    if (auto.length) { fixed++; ok(t1 < t0, `${q}: 정리 뒤 페널티 감소 ${t0} → ${t1}`); }
    else { ok(t1 === t0 && dw.length === 1, `${q}: 줄일 방법 없음 → 그대로·경고 1회`); warned++; } }
  ok(fixed >= 1, `자동 정리 발생 ${fixed}(경고 ${warned})`); }
// 2) 감독이 수비 교체로 직접 넣은 낯선 배치는 그대로
{ const { ctx, g, us } = setup(), E = ctx.E, slot = g.L[us].findIndex(b => posOf(g, us, b) === 'SS');
  const bench = L.hitters(S.userTeam, true).filter(p => E.batById[p.id] && !g.L[us].includes(E.batById[p.id])), c = bench.find(p => L.fitTag(p, 'SS') === 'bad');
  g.swapField(us, slot, E.batById[c.id]); toField(g, us); ok(posOf(g, us, E.batById[c.id]) === 'SS' && !g.log.some(e => e.auto && (e.k === 'DS' || e.k === 'SW')), '직접 수비 교체한 배치는 유지'); }
// 3) 맞는 선수가 없으면 경고 1회 후 그대로 진행
{ const { ctx, g, us } = setup(), E = ctx.E, slot = g.L[us].findIndex(b => posOf(g, us, b) === 'C');
  const bench = L.hitters(S.userTeam, true).filter(p => E.batById[p.id] && !g.L[us].includes(E.batById[p.id])), x = bench.find(p => L.fitTag(p, 'C') === 'bad');
  for (const p of bench) if (p !== x && L.fitTag(p, 'C') !== 'bad') g.subs[us].push({ out: E.batById[p.id], in: null, slot: -1 });   // 벤치 포수는 이미 교체되어 나간 것으로
  const keepPos = { ...Object.fromEntries(g.L[us].map(b => [b.id, posOf(g, us, b)])) }; g.L[us].forEach(b => { if (b !== g.L[us][slot] && L.fitTag(P(b.id), 'C') !== 'bad') P(b.id).gs = { ...P(b.id).gs }; });
  g.pinchHit(us, slot, E.batById[x.id]); toField(g, us); const now = posOf(g, us, E.batById[x.id]);
  if (now === 'C') ok(g.log.filter(e => e.k === 'DW').length === 1, '맞는 선수 없음: 경고 1회'); else { const cc = P(g.L[us].find(b => posOf(g, us, b) === 'C').id); ok(L.fitTag(cc, 'C') !== 'bad' || (g.log.filter(e => e.k === 'DW').length === 1 && L.fitPenalty(cc, 'C') <= L.fitPenalty(P(x.id), 'C')), '라인업 안 맞바꾸기로 포수 해결(또는 페널티가 더 작은 선수로 바꾸고 경고 1회)'); } }
console.log('defsub tests ok', n);
