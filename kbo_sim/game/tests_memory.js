/* 장기 기억(D): 새 이야기 후일담 6종·작별 인사·재회·은퇴 소감 — 기록에 있는 사실만, 한 번만 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = (seed, team) => { const L = League.create(base, team || 'Lions', seed); L.faAdvance(75); L.closeFA(); return L; };
const bad = s => /undefined|NaN|\bnull\b|\[object/.test(String(s));
// 1) 후일담: 키별 장면·선택 3갈래 이상 확인
const setups = {
  milestone: (L, p) => { const c = L.atCats().find(x => x.k === p.type).c, v = L.careerTotal(p, c); return { y: L.S.year - 1, goal: v + 3, lab: 'x', c, done: false }; },
  rookie: (L, p) => ({ y: L.S.year - 1, lead: true }), rookie2: (L, p) => ({ y: L.S.year - 1, lead: false }),
  d2: (L, p) => ({ y: L.S.year - 1, revive: true }), d2b: (L, p) => ({ y: L.S.year - 1, revive: false }),
  captain: (L, p) => { L.S.captain = p.id; return { y: L.S.year - 1, cap: p.id }; },
  franchise: (L, p) => ({ y: L.S.year - 1, heart: 70, promise: true }), franchise2: (L, p) => ({ y: L.S.year - 1, heart: 30, promise: false }),
  mentor: (L, p) => { const c = L.coachesOf(L.S.userTeam)[0]; return { y: L.S.year - 1, coach: c.id }; }
};
for (const nm of Object.keys(setups)) for (const pick of [0, 1]) {
  const L = mk(20 + pick), S = L.S; S.phase = 'regular'; S.day = 20; const key = { rookie2: 'rookie', d2b: 'd2', franchise2: 'franchise' }[nm] || nm;
  const p = L.players(S.userTeam).find(q => q.active && !q.foreign && !L.isInj(q)); for (const q of L.players(S.userTeam)) delete q.arcMem;
  p.arcMem = { [key]: setups[nm](L, p) }; const a = L.arcStart('echo', true); ok(a && a.mem.key === key && a.stage === 'echo2', nm + ' 후일담 시작 ' + (a && a.mem.key));
  L._arcDay(S.day); const e = L.eventsOpen().find(x => x.type === 'arc' && x.data.arc === a.id); ok(e && !bad(e.text) && e.choices.every(c => !bad(c.label) && !bad(c.hint)), nm + ' 장면 ' + (e && e.text));
  if (key === 'milestone') ok(e.text.includes(`현재 ${L.careerTotal(p, p.arcMem.milestone.c)}`) && e.text.includes('3 남음'), '대기록 후일담 = 실제 통산 값');
  const c = e.choices[Math.min(pick, e.choices.length - 1)], r = L.resolveEvent(e.id, c.k); ok(r.ok !== false && a.status === 'done' && !bad(a.end.text) && p.arcMem[key].echoed, nm + ' 결말 ' + a.end.text);
  ok(!L._arcDefs().echo.can(L) || L._arcDefs().echo.can(L).pid !== p.id || L._arcDefs().echo.can(L).key !== key, nm + ' 같은 후일담 반복 없음'); }
// 1-b) 이미 달성한 대기록·주장이 바뀐 경우는 후일담 생략
{ const L = mk(30), S = L.S; S.phase = 'regular'; const p = L.players(S.userTeam).find(q => q.active && !q.foreign); for (const q of L.players(S.userTeam)) delete q.arcMem;
  const c = L.atCats().find(x => x.k === p.type).c, v = L.careerTotal(p, c); p.arcMem = { milestone: { y: S.year - 1, goal: v, lab: 'x', c, done: false }, captain: { y: S.year - 1, cap: p.id } }; S.captain = null;
  const ctx = L._arcDefs().echo.can(L); ok(!ctx || ctx.pid !== p.id, '달성 완료·주장 교체는 생략'); ok(p.arcMem.milestone.echoed && p.arcMem.captain.echoed, '생략 표시'); }
// 2) 작별 인사: 떠난 선수만, 기억 문장 그대로, 한 번만
{ const L = mk(31), S = L.S, t = S.userTeam; const ps = L.players(t).filter(q => !q.foreign).slice(0, 3), [a, b, c] = ps;
  a.arcLoy = [{ k: 'ace', v: 3, t: '큰 부상 때 감독이 쉬게 해 준 기억', y: S.year }]; b.arcLoy = [{ k: 'ace', v: -5, t: '무리한 등판으로 다쳤던 기억', y: S.year }]; c.arcLoy = [{ k: 'x', v: 1, t: '남는 선수', y: S.year }];
  S.memSnap = { y: S.year, ids: ps.map(x => x.id) }; const opp = t === 'Bears' ? 'Twins' : 'Bears'; a.team = opp; b.team = opp;
  const out = L._memFarewell(); ok(out.length === 2 && out.includes(a.id) && out.includes(b.id), '떠난 2명만 ' + out);
  const txt = S.news.map(x => x.t || x.text || JSON.stringify(x)).join('\n'); ok(txt.includes('큰 부상 때 감독이 쉬게 해 준 기억… 잊지 않겠습니다') && txt.includes('무리한 등판으로 다쳤던 기억… 솔직히 서운했습니다'), '작별 문장 = 기억 기록');
  ok(L._memFarewell().length === 0, '한 번만'); ok(S.memLeft.length === 2 && S.memLeft.every(x => x.to === opp), '떠난 기록');
// 3) 재회: 다음 시즌 첫 맞대결 1회
  S.year++; let d = -1; for (let i = 0; i < S.schedule.length; i++) if (S.schedule[i].some(g => (g[0] === t && g[1] === opp) || (g[1] === t && g[0] === opp))) { d = i; break; }
  S.phase = 'regular'; const r1 = L._memReunion(d); ok(typeof r1 === 'string' && r1.includes('처음 우리를 만납니다') && r1.includes(S.year - 1 + '년 오프시즌'), '재회 소식 ' + r1);
  const left = S.memLeft.filter(x => x.met === S.year).length; ok(left === 2, '재회 기록(같은 날 함께)'); ok(L._memReunion(d) === null, '같은 시즌 두 번째 없음'); }
// 4) 은퇴 소감: 기억이 있으면 한 줄
{ const L = mk(32), S = L.S, p = L.players(S.userTeam).find(q => !q.foreign); p.arcMem = { vet: { y: S.year - 1, choice: 'announce' } }; p.arcLoy = [{ k: 'vet', v: 2, t: '마지막을 함께해 준 기억', y: S.year }];
  const e = L._evAdd({ type: 'retcer', title: 'r', data: { pid: p.id }, text: '은퇴식', choices: [{ k: 'simple', label: 's' }], def: 'simple' }); ok(e.text.includes('🎙 은퇴 소감') && e.text.includes(`「베테랑의 마지막 시즌」(${S.year - 1})`) && e.text.includes('마지막을 함께해 준 기억'), '은퇴 소감 ' + e.text);
  const q = L.players(S.userTeam).filter(x => !x.foreign)[1]; delete q.arcMem; delete q.arcLoy; S.evMem = {}; const e2 = L._evAdd({ type: 'retcer', title: 'r', data: { pid: q.id }, text: '은퇴식', choices: [{ k: 'simple', label: 's' }], def: 'simple' }); ok(!e2.text.includes('은퇴 소감'), '기억 없으면 붙이지 않음'); }
console.log('memory tests ok', n);
