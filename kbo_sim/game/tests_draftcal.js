/* 신인 재능 보정(2026-12-15): 가상 드래프트 후보의 정점 분포·공개 평가 표시·해마다 정점 흔들림이 리그 OVR 척도와 맞는지
 *  보정 전: 한 해 후보 132명 중 정점 68+ 약 3.5명·57+ 약 17명, 'A(슈퍼스타급)' 표시 14~20명(그중 실제 68+ 1~3명) → 12시즌 시뮬레이션에서 리그 국내 57+가 계속 증가
 *  보정 후 12시즌(시드 3·5): 리그 국내 57+ 20~31명·68+ 0~4명(시작 25명·3명) */
const fs = require('fs'), assert = require('assert'); const LGm = require(__dirname + '/src/league.js'), { League } = LGm; require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const O = League.prototype, C = global.KBOLeague ? global.KBOLeague.OFFC : null;
let P68 = 0, P57 = 0, A = 0, AB = 0, N = 0, cls = 0, A68 = 0;
for (const seed of [3, 5, 7, 9, 11, 13]) {
  const L = League.create(base, 'Eagles', seed), S = L.S, pr = L.ensureProspects(), ps = pr.ids.map(id => S.players[id]); cls++; N += ps.length;
  P68 += ps.filter(p => p.peak >= 68).length; P57 += ps.filter(p => p.peak >= 57).length;
  for (const p of ps) { const lt = L.potLetter(p); if (lt === 'A') { A++; if (p.peak >= 68) A68++; } if (lt === 'A' || lt === 'B') AB++;
    ok(p.scout.cr !== undefined && p.scout.csd > 0 && p.scout.csd < 16, '공개 평가 = 사후 추정(원래 평가·불확실성 보관)');
    const e = L.scoutEst(p); ok(e.conf === '낮음' && !e.seen, '관찰 전 확신도는 낮음'); }
  if (seed === 3) {   /* 사후 추정은 단조: 원래 평가가 높을수록 공개 평가도 높다 · 극단값은 평균 쪽으로 당겨진다 */
    const a = L._ceilPost(40, 0, null, 10).m, b = L._ceilPost(60, 0, null, 10).m, c = L._ceilPost(80, 0, null, 10).m;
    ok(a < b && b < c && c < 80 && b < 60, `사후 평균 단조·축소 ${a.toFixed(1)} ${b.toFixed(1)} ${c.toFixed(1)}`);
    /* 2027 실제 지명(슬롯 분포)도 같은 척도 보정: 1라운드가 하위 라운드보다 정점이 높다 */
    const dr = Object.values(S.players).filter(p => p.rookie === 2027 && p.peak !== undefined && p.draft);
    const r1 = dr.filter(p => p.draft.round === 1), r5 = dr.filter(p => p.draft.round >= 5), avg = a => a.reduce((x, p) => x + p.peak, 0) / a.length;
    ok(dr.length >= 100 && avg(r1) > avg(r5) + 3, `실제 지명 1R ${avg(r1).toFixed(1)} > 5R+ ${avg(r5).toFixed(1)}`);
    ok(dr.filter(p => p.peak >= 57).length <= 8, '2027 실제 지명 정점 57+ ' + dr.filter(p => p.peak >= 57).length);
    /* 해마다 정점 흔들림: 작은 변동은 평균회귀 — 9년 뒤 정점 변화의 표준편차가 순수 누적(약 5.4+도약)보다 작다 */
    const { rngFor } = LGm; const r = rngFor(77, 1, 1), sample = ps.slice(0, 120); const d = [];
    for (const p0 of sample) { const p = JSON.parse(JSON.stringify(p0)); p.team = 'DRAFT'; p.age = 18; const pk0 = p.peak; S.players[p.id] = p; for (let y = 0; y < 9; y++) L.progress(p, r, 1); d.push(p.peak - pk0); S.players[p0.id] = p0; }
    const m = d.reduce((a, b) => a + b, 0) / d.length, sd = Math.sqrt(d.reduce((a, b) => a + (b - m) * (b - m), 0) / d.length);
    ok(sd < 4.6 && Math.abs(m) < 1.5, `9년 정점 변화 평균 ${m.toFixed(2)} · 표준편차 ${sd.toFixed(2)}`);
  }
}
const r = x => (x / cls).toFixed(1);
ok(P68 / cls <= 1.8, '한 해 후보 정점 68+ ' + r(P68)); ok(P57 / cls >= 2 && P57 / cls <= 7.5, '한 해 후보 정점 57+ ' + r(P57));
ok(A / cls <= 2, "한 해 'A(슈퍼스타급)' 표시 " + r(A)); ok(AB / cls <= 9, '한 해 A·B 표시 ' + r(AB));
console.log(`draftcal tests ok ${n} (후보 ${r(N)}명/년 · 정점 68+ ${r(P68)} · 57+ ${r(P57)} · 표시 A ${r(A)}(실제 68+ ${r(A68)}) · A·B ${r(AB)})`);
