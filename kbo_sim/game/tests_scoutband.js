// 스카우트 추정 범위(밴드): 미관찰은 수치 없음, 관찰할수록 범위가 좁아짐, 범위가 실제 값을 약 3번 중 2번 담음(보정 확인), 추정은 진짜 값을 바꾸지 않음
const fs = require('fs'), assert = require('assert');
const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const agg = {}; const add = (k, v) => (agg[k] = agg[k] || []).push(v); const avg = k => (agg[k] || []).reduce((a, b) => a + b, 0) / Math.max(1, (agg[k] || []).length);
for (const seed of [5, 7, 9]) {
  const L = League.create(base, 'Lions', seed), S = L.S; S.fin.teams.Lions.lastRev += 60; L.faAdvance(75); L.closeFA();
  const ps0 = L.prospectList();
  for (const p of ps0.slice(0, 20)) { const e = L.scoutEst(p), it = L.scoutItems(p); ok(e.n === 0 && e.seen === false, '시작: 미관찰'); ok(it[0].text === '미관찰' && it[1].text === '미관찰', '미관찰 후보의 항목은 수치 없이 미관찰'); ok(L.userScore(p) === L.scoutScore(p), '미관찰 순위는 공개 평가(언론과 같은 정보)'); }
  for (const c of S.scoutMkt.slice(0, 3)) ok(L.scoutHire(c.id) === null, '스카우트 고용');
  L.scoutAutoWatch(24, 1);
  const truth = {}; for (const p of ps0) truth[p.id] = [p.peak, L.ovr(p)];
  const sdHist = {};
  for (let d = 0; d < 120; d++) { L.advance(1, false); if (d % 7 === 6) for (const p of L.prospectList()) { const e = L.scoutEst(p); (sdHist[p.id] = sdHist[p.id] || []).push([e.n, e.oSd, e.ceilSd]); } }
  for (const p of L.prospectList()) {
    const e = L.scoutEst(p); if (truth[p.id] && p.grEv !== S.year) ok(p.peak === truth[p.id][0], '추정은 숨은 정점을 바꾸지 않음');
    ok(e.seen === (e.n > 0), 'seen = 관찰 1회 이상');
    if (e.seen) { ok(e.oLo <= e.o + 0.5 && e.o - 0.5 <= e.oHi && e.cLo <= e.ceil + 0.5 && e.ceil - 0.5 <= e.cHi, '범위가 추정치를 감쌈'); ok(e.oSd < 8 && e.ceilSd < 16, '관찰하면 범위가 처음보다 좁음'); }
    const h = sdHist[p.id] || []; for (let i = 1; i < h.length; i++) if (h[i][0] > h[i - 1][0]) ok(h[i][1] <= h[i - 1][1] + 1e-9 && h[i][2] <= h[i - 1][2] + 1e-9, '관찰이 늘면 범위는 좁아지기만 함');
    const nb = e.n === 0 ? 0 : e.n <= 2 ? 1 : e.n <= 5 ? 3 : 6;
    add('o' + nb, Math.abs(L.ovr(p) - e.o) <= e.oSd ? 1 : 0); add('c' + nb, Math.abs(p.peak - e.ceil) <= e.ceilSd ? 1 : 0); add('os' + nb, e.oSd); add('cs' + nb, e.ceilSd);
  }
}
const seenO = [...(agg.o3 || []), ...(agg.o6 || [])], seenC = [...(agg.c3 || []), ...(agg.c6 || [])], fr = a => a.reduce((x, y) => x + y, 0) / a.length;
ok(seenO.length >= 40, `관찰 3회 이상 후보 표본 ${seenO.length}`);
ok(fr(seenO) >= 0.55 && fr(seenO) <= 0.85, `현재 능력 범위 적중률 ${fr(seenO).toFixed(2)} (목표 약 0.68)`);
ok(fr(seenC) >= 0.55 && fr(seenC) <= 0.85, `성장 상한 범위 적중률 ${fr(seenC).toFixed(2)} (목표 약 0.68)`);
if (agg.os6 && agg.os3) ok(avg('os6') < avg('os3'), '관찰 6회 이상 범위 < 3~5회 범위');
console.log(`(현재 능력 적중 ${fr(seenO).toFixed(2)} · 상한 적중 ${fr(seenC).toFixed(2)} · 범위 ±${avg('os3').toFixed(1)}/±${avg('os6').toFixed(1)} · 상한 ±${avg('cs3').toFixed(1)}/±${avg('cs6').toFixed(1)})`);
console.log('scoutband tests ok', n);
