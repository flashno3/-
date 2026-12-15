/* 스카우팅 S1: 원석(늦게 피는 선수)·거품(완성형) — 진짜 정점 분포는 그대로, 겉보기만 다르다 · AI는 잘 못 보고 관찰하면 드러난다 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
{const _oc=League.create;League.create=function(){const L=_oc.apply(this,arguments);if(L.S.userTeam==='Lions'&&L.S.fin&&L.S.fin.teams)L.S.fin.teams.Lions.lastRev+=40;return L};}   /* 2026-12 원태인 4년 195억 재계약(연 45억 비용) 뒤 삼성 FA 여유자금이 음수 → 스카우트 고용 시험용 예산(이 테스트는 예산 규칙이 아니라 스카우팅을 본다) */
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
// 1) 진짜 정점·나머지 능력은 원석 장치가 없을 때와 같다(별도 난수열)
{ const A = League.create(base, 'Lions', 13), B = League.create(base, 'Lions', 13), y = A.S.year + 3;
  const ca = A._genClass(y).ids.slice(0, 120).map(i => A.S.players[i]);   // 공개 명단 120명(명단 밖 후보는 그 뒤에 덧붙는다 — tests_region)
  const { rngFor } = require(__dirname + '/src/league.js'); const r = rngFor(B.S.seed, y, 41), cb = [];
  for (let i = 0; i < 120; i++) cb.push(B.makeRookie(r, i % 2 === 0 ? 'B' : 'P'));
  ok(ca.every((p, i) => p.peak === cb[i].peak && p.ko === cb[i].ko && p.age === cb[i].age && p.type === cb[i].type), '진짜 정점·이름·나이 동일(재능 총량 불변)');
  ok(ca.every((p, i) => p.hid || (JSON.stringify(p.p) === JSON.stringify(cb[i].p) && p.scout.ceil === cb[i].scout.ceil)), '원석·거품이 아닌 후보는 능력·평가까지 동일');
  for (const p of ca.filter(p => p.hid)) {
    if (p.hid.k === 'gem') ok(p.peak >= 44 && p.peak - p.hid.ap >= 9 - 1e-6 && p.peak - p.hid.ap <= 18.1, '원석: 진짜 44+ · 겉보기 −9~18 ' + JSON.stringify(p.hid) + p.peak);
    else ok(p.peak >= 36 && p.peak <= 56 && p.hid.ap - p.peak >= 7 - 1e-6 && p.hid.ap - p.peak <= 15.1, '거품: 진짜 36~56 · 겉보기 +7~15');
    ok(A.ovr(p) <= p.peak + 0.5, '현재 능력 ≤ 진짜 정점');
  }
}
// 2) 비율·단서·AI 평가
let G = 0, Bu = 0, H = 0, HG = 0, cls = 0, out30 = 0, gemAiGap = 0;
for (const seed of [2, 4, 6, 8]) { const L = League.create(base, 'Lions', seed), S = L.S;
  for (const y of [S.year, S.year + 1]) { cls++; const ps = L._genClass(y + 5).ids.map(i => S.players[i]);
    const rk = new Map(ps.map(p => ({ p, s: L.aiScoutScore('Bears', p) })).sort((a, b) => b.s - a.s).map((x, i) => [x.p.id, i + 1]));
    for (const p of ps) { if (p.hid && p.hid.k === 'gem') { G++; if (rk.get(p.id) > 30) out30++; const q = L.aiScoutQ('Bears'); const want = 0.35 * (p.scout.o + q * 0.3 * (L.ovr(p) - p.scout.o)) + 0.65 * (p.scout.cr + q * 0.3 * (p.peak - p.scout.cr)); ok(Math.abs(L.aiScoutScore('Bears', p) - want) < 1e-9, 'AI는 원석을 30%만 꿰뚫는다'); }
      if (p.hid && p.hid.k === 'bust') Bu++; if (p.hint && p.hint !== 'done') { H++; if (p.hid && p.hid.k === 'gem') HG++; } }
  } }
ok(G / cls >= 3 && G / cls <= 9, '학년당 원석 3~9명 ' + G / cls); ok(Bu / cls >= 2 && Bu / cls <= 8, '학년당 거품 2~8명 ' + Bu / cls);
ok(out30 / G >= 0.4, 'AI 평가 30위 밖 원석이 40% 이상 ' + out30 + '/' + G);   /* 2026-12-15 등급 분포 보정 뒤 후보 전체 수준이 낮아져 원석이 상대적으로 덜 묻힌다(약 47%) */
const prec = HG / H; ok(prec >= 0.12 && prec <= 0.6, '단서는 힌트일 뿐(원석 비율 12~60%) ' + prec.toFixed(2));
// 3) 관찰하면 드러난다: 스카우트 3명 · 70일
{ let closer = 0, tot = 0, gap = 0; for (const seed of [5, 9, 21]) { const L = League.create(base, 'Lions', seed), S = L.S; L.faAdvance(75); L.closeFA(); for (let i = 0; i < 3; i++) L.scoutHire(S.scoutMkt[0].id);
    const gems = L.prospectList().filter(p => p.hid && p.hid.k === 'gem'); for (const p of gems) L.scoutWatch(p.id); L.advance(70, false);
    for (const p of gems) { const e = L.scoutEst(p); tot++; gap += e.ceil - p.scout.ceil; if (Math.abs(e.ceil - p.peak) < Math.abs(p.scout.ceil - p.peak)) closer++; } }
  ok(tot >= 6 && closer / tot >= 0.6, `관찰 뒤 추정이 기본 평가보다 진짜에 가까움 ${closer}/${tot}`); ok(gap / tot > 3, '원석 추정이 평균적으로 올라감 ' + (gap / tot).toFixed(1)); }
console.log('gems tests ok', n, `(학년당 원석 ${(G / cls).toFixed(1)} · 거품 ${(Bu / cls).toFixed(1)} · AI 30위 밖 원석 ${(out30 / G * 100).toFixed(0)}% · 단서 적중 ${(prec * 100).toFixed(0)}%)`);
