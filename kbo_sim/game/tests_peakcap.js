/* 시작 정점 상한(전성기 분포) + 리그 능력 폭 유지 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = League.create(base, 'Lions', 7), S = L.S;
/* 1) 정점 상한: 정점 ≥ 현재 OVR, 상한 적용 인원 > 0, 나이별 상위 20명 정점 평균 ≤ 전성기 상위 20명 OVR 평균 + 여유(현재 OVR 바닥) */
ok(S.pkCap > 50, '정점 상한 적용 ' + S.pkCap);
const D = Object.values(S.players).filter(p => (p.team in S.teams || p.team === 'MIL') && !p.foreign);
for (const p of D) if (p.peak !== undefined) ok(p.peak >= L.ovr(p) - 1e-9 && p.peak >= 25 && p.peak <= 85, p.ko + ' 정점 범위');
const top = (a, k) => { a = a.slice().sort((x, y) => y - x).slice(0, k); return a.reduce((s, x) => s + x, 0) / a.length; };
for (const t of ['B', 'P']) {
  const pool = D.filter(p => p.type === t && p.age >= 26 && p.age <= 30).map(p => L.ovr(p)).sort((x, y) => y - x), pm = top(Array.from({ length: 10 }, (_, i) => pool[5 * i]), 10);   /* 상한 = 합친 순위 5i번째 */
  for (let a = 19; a <= 23; a++) { const C = D.filter(p => p.type === t && p.age === a && !p.draft); if (C.length < 10) continue;   /* 2027 신인(지명 슬롯 분포)은 대상 아님 */ const v = top(C.map(p => p.peak !== undefined ? Math.max(p.peak, 0) : L.ovr(p)), 10), fl = top(C.map(p => L.ovr(p)), 10); ok(v <= Math.max(pm, fl) + 3, `${t} ${a}세 상위10 정점 ${v.toFixed(1)} ≤ 전성기 ${pm.toFixed(1)}`); }
}
/* 스카우트 평가·잠재 등급도 함께 내려감 */
for (const p of D) if (p.peak !== undefined && p.scout) ok(Math.abs(p.pot - Math.min(1.4, Math.max(0, (p.peak - L.ovr(p)) / 30))) < 1e-6 || p.draft, p.ko + ' pot 일치');
/* 2) 기준 폭 저장(시작 FA 마감) */
L.faAdvance(75); L.closeFA(); ok(S.calib.baseSd && S.calib.baseSd.B > 5 && S.calib.baseSd.P > 3, '기준 폭 ' + JSON.stringify(S.calib.baseSd));
const sd0 = L.talentSpread(); ok(Math.abs(sd0.B - S.calib.baseSd.B) < 1e-9, '시작 폭 = 기준');
/* 3) 폭 유지: 타자 능력을 평균 쪽으로 압축 → normalizeTalent 가 폭을 되돌리고 평균(수준)은 기준 유지 */
const snap = JSON.stringify(Object.values(S.players).map(p => p.p));
const R = L._starterRuns(), f = (p, x) => L._runsBS(p, x);
for (const id in S.players) { const p = S.players[id]; if (p.type !== 'B' || p.retired) continue; const r0 = f(p, 0), d = (f(p, 0.2) - r0) / 0.2; if (d > 1e-6) p.p = L._shifted(p, -0.15 * (r0 - R.B.m) / d); }
L.invalidate(); const c1 = L.talentSpread(); ok(c1.B < sd0.B * 0.93, '압축 확인 ' + c1.B.toFixed(2));
const adj = L.normalizeTalent(); const c2 = L.talentSpread(), lv = L.talentLevel();
ok(adj.spread && adj.spread.B > 1.05 && adj.spread.B <= 1.12 + 1e-9, '확장 배율 ' + JSON.stringify(adj.spread));
ok(Math.abs(c2.B - sd0.B) < Math.abs(c1.B - sd0.B) * 0.5, `폭 회복 ${c1.B.toFixed(2)} → ${c2.B.toFixed(2)} (기준 ${sd0.B.toFixed(2)})`);
ok(Math.abs(lv.B - S.calib.base.B) < 0.3 && Math.abs(lv.P - S.calib.base.P) < 0.3, '수준 유지 ' + (lv.B - S.calib.base.B).toFixed(3));
/* 4) 반대 방향: 폭이 넓어지면 줄임(1/1.12 하한) */
for (const id in S.players) { const p = S.players[id]; if (p.type !== 'P' || p.retired) continue; const g = (q, x) => L._runsPS(q, x), r0 = g(p, 0), d = (g(p, 0.2) - r0) / 0.2; if (d > 1e-6) p.p = L._shifted(p, 0.3 * (r0 - L._starterRuns().P.m) / d); }
L.invalidate(); const w1 = L.talentSpread(); const a2 = L.normalizeTalent(), w2 = L.talentSpread();
ok(a2.spread.P < 0.995 && a2.spread.P >= 1 / 1.12 - 1e-9, '축소 배율 ' + a2.spread.P); ok(w2.P < w1.P, `폭 축소 ${w1.P.toFixed(2)} → ${w2.P.toFixed(2)}`);
/* 5) 예전 저장 파일(기준 폭 없음): 첫 호출에 지금 폭을 기준으로 저장, 조정 없음 */
delete S.calib.baseSd; const before = JSON.stringify(Object.values(S.players).map(p => p.p)); const a3 = L._normalizeSpread();
ok(a3 === null && S.calib.baseSd && JSON.stringify(Object.values(S.players).map(p => p.p)) === before, '기준 폭 없는 저장 → 기준만 저장');
/* 6) 저장·불러오기 */
const L2 = League.load(L.save ? L.save() : JSON.stringify(L.S)); ok(L2.S.calib.baseSd && L2.S.calib.baseSd.B === S.calib.baseSd.B, '저장 후 기준 폭 유지');
console.log('peakcap tests ok', n);
