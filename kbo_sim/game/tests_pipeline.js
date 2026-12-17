/* 육성 파이프라인(depth.js pipeline): 대상·중복·연도 범위·정렬·정답(진짜 정점) 비누설 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
for (const seed of [1, 4]) {
  const L = League.create(base, seed === 1 ? 'Lions' : 'Bears', seed); L.faAdvance(75); L.closeFA(); L.advance(5, false, false); const S = L.S, t = S.userTeam, P = L.pipeline();
  const all = Object.values(P.slots).flatMap(x => x.list), ids = all.map(e => e.id);
  ok(Object.keys(P.slots).length === 10, '10개 자리'); ok(new Set(ids).size === ids.length && ids.length === P.n, `중복 없이 모두 한 번(${ids.length}/${P.n})`);
  const want = L.players(t).concat(Object.values(S.players).filter(p => p.team === 'MIL' && p.milTeam === t)).filter(p => p.age <= 24 && !p.foreign).length; ok(P.n === want, '대상 = 24세 이하 국내 선수(군 복무 포함)');
  ok(all.every(e => { const p = S.players[e.id]; return p && (p.team === t || (p.team === 'MIL' && p.milTeam === t)) && p.age <= 24 && !p.foreign; }), '대상 조건');
  ok(all.every(e => e.Y === null || (e.Y >= P.Y0 && e.Y <= P.Y0 + 3)), '1군 예상 연도는 0~3년 뒤 또는 미정');
  ok(all.every(e => (S.players[e.id].type === 'P') === ['SP', 'RP'].includes(Object.keys(P.slots).find(k => P.slots[k].list.includes(e)))), '투수는 선발진·불펜, 타자는 수비 자리');
  for (const k in P.slots) { const l = P.slots[k].list; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i]; ok(!(a.Y === null && b.Y !== null) && !(a.Y !== null && b.Y !== null && a.Y > b.Y), '정렬: 이른 연도 먼저 ' + k); } }
  const plan = L.depthPlan(); for (const e of all.filter(e => e.Y === P.Y0 && e.r)) { const d = plan.years[0].d; const inn = d.SP.list.concat(d.RP.list).some(x => x.p.id === e.id) || Object.keys(d).some(s => d[s] && d[s].st && d[s].st.p && d[s].st.p.id === e.id) || Object.keys(d).some(s => d[s] && d[s].bk && d[s].bk.some(x => x.p.id === e.id)); ok(inn, '올해 표시 = 올해 뎁스 안 ' + e.ko); }
  // 정답 비누설: 진짜 정점(p.peak) 값을 바꿔도 결과가 같다(성장 중 여부만 본다)
  const snap = JSON.stringify(all.map(e => [e.id, e.Y, e.c, e.o3])); for (const id of ids) { const p = S.players[id]; if (p.peak !== undefined) p.peak = p.peak + 15; } L.invalidate(); L._dplan = null;
  const P2 = L.pipeline(), snap2 = JSON.stringify(Object.values(P2.slots).flatMap(x => x.list).map(e => [e.id, e.Y, e.c, e.o3])); ok(snap === snap2, '진짜 정점은 결과에 영향 없음');
}
console.log(`파이프라인 테스트 통과 (${n}개 확인)`);
