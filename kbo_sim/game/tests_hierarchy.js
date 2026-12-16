/* 선수단 위계·감독 지지도: 4단 인원, 지지도 = 기존 값 식, 라커룸 분위기 항목, 리더 방출 효과·기간, 그 외 선수 방출은 효과 없음, 결정성·저장 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = (t, s) => { const L = League.create(base, t, s); L.faAdvance(75); L.closeFA(); L.advance(40, false); return L; };
for (const [team, seed] of [['Lions', 3], ['Twins', 5], ['Heroes', 2]]) {
  const L = mk(team, seed), S = L.S, h = L.hierarchy(), T = L.hierTerms();
  const cnt = k => h.rows.filter(r => r.tier === k).length; ok(cnt('lead') === 3 && cnt('high') === 5 && cnt('mid') === 8 && cnt('other') === h.rows.length - 16, `${team}: 4단 인원`);
  ok(h.rows.length === L.players(team).length, '선수단 전원'); ok(h.rows.every((r, i) => !i || h.rows[i - 1].inf.v >= r.inf.v), '영향력 순서');
  ok(h.rows.every(r => r.inf.items.reduce((a, x) => a + x[1], 0) === r.inf.v), '영향력 = 내역 합');
  ok(h.rows.every(r => r.sup.v === Math.max(0, Math.min(100, Math.round(50 + r.sup.items.reduce((a, x) => a + x[1], 0))))), '지지도 = 50 + 내역 합');
  ok(h.rows.every(r => r.sup.v >= 0 && r.sup.v <= 100) && h.lead >= 0 && h.all >= 0, '범위');
  ok(JSON.stringify(L.hierarchy().rows.map(r => [r.p.id, r.tier])) === JSON.stringify(h.rows.map(r => [r.p.id, r.tier])), '같은 상태 같은 위계');
  /* 리더 지지도 → 라커룸 분위기 */
  const leads = h.rows.filter(r => r.tier === 'lead').map(r => r.p); for (const p of leads) p.loyAdj = -10; L._chem = null; L._chemH = null; L.invalidate && L.invalidate();
  const h2 = L.hierarchy(), c2 = L.chemistry(), it = c2.items.find(x => /^팀 리더 지지도/.test(x[0]));
  ok(h2.lead <= 31, `리더 대우 나쁨 → 리더 지지도 ${h2.lead}`); ok(it && Math.abs(it[1] - Math.max(-T.chemMax, (h2.lead - 50) / T.chemDiv)) < 0.051, `분위기 항목 ${it && it[1]}`);
  for (const p of leads) p.loyAdj = 0; L._chem = null; L._chemH = null;
  /* 방출: 그 외 선수는 효과 없음, 팀 리더는 −4·21일 */
  const other = L.hierarchy().rows.filter(r => r.tier === 'other').map(r => r.p).sort((a, b) => L.ovr(a) - L.ovr(b))[0]; const n0 = (S.hierExit || []).length;
  const ro = L.releasePlayer(other.id); ok(ro.ok !== false && (S.hierExit || []).length === n0, '그 외 선수 방출: 리더 이탈 없음');
  const ld = L.hierarchy().rows.find(r => r.tier === 'lead').p, rl = L.releasePlayer(ld.id);
  if (rl.ok === false) { console.log('방출 불가', rl.msg); continue; }
  L._chem = null; L._chemH = null; const ex = L.chemistry().items.find(x => /^팀 리더 이탈/.test(x[0])); ok(ex && ex[1] === T.exitLead, '팀 리더 방출 → 분위기 ' + (ex && ex[1]));
  ok(S.news.some(x => x.text.includes(`팀 리더 ${ld.ko}의 방출`)), '소식');
  const L2 = League.load(L.save()); ok(JSON.stringify(L2.hierarchy().rows.map(r => [r.p.id, r.tier, r.sup.v])) === JSON.stringify(L.hierarchy().rows.map(r => [r.p.id, r.tier, r.sup.v])), '저장/불러오기');
  L.advance(22, false); L._chem = null; L._chemH = null; ok(!L.chemistry().items.some(x => /^팀 리더 이탈/.test(x[0])), '21일 뒤 효과 끝');
  console.log(team, '리더', h.rows.filter(r => r.tier === 'lead').map(r => r.p.ko).join('·'), '지지도', h.lead, h.all);
}
/* 분위기 분포가 크게 바뀌지 않았는지(가을까지 진행, 매일 기록) */
{ const L = League.create(base, 'Bears', 4); L.faAdvance(75); L.closeFA(); const v = [], dl = []; for (let i = 0; i < 140; i++) { L.advance(1, false); const c = L.chemistry(); v.push(c.v); const x = c.items.find(y => /^팀 리더 지지도/.test(y[0])); dl.push(x ? x[1] : 0); }
  v.sort((a, b) => a - b); const p5 = v[Math.floor(v.length * 0.05)], p95 = v[Math.floor(v.length * 0.95)]; console.log('분위기 p5', p5, 'p50', v[70], 'p95', p95, '리더 항목 범위', Math.min(...dl), Math.max(...dl));
  ok(p5 >= 25 && p95 <= 75, '분위기 분포 범위'); ok(Math.max(...dl.map(Math.abs)) <= 6, '리더 항목 ±6'); }
console.log('hierarchy tests ok', n);
