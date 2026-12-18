/* 결정 흐름(decflow.js): 필수 결정 마감 멈춤(UI 진행에서만)·정책·스태프 위임·종류 위임 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = seed => { const L = League.create(base, 'Lions', seed); L.faAdvance(75); L.closeFA(); L.advance(3, false, false); return L; };
const fixExp = (L, e, ttl) => { e.exp = L.S.day + ttl; return e; };   /* _evAdd는 ttl 0을 10으로 보므로 직접 맞춘다 */
const conflict = (L, ttl) => { const ps = L.players(L.S.userTeam).filter(p => p.active); return fixExp(L, L._evAdd({ type: 'conflict', title: '테스트 갈등', ttl, data: { a: ps[0].id, b: ps[1].id }, text: 't', def: 'ignore', choices: [{ k: 'captain', label: '주장 중재' }, { k: 'talk', label: '면담' }, { k: 'ignore', label: '방치' }] }), ttl); };
const streak = (L, ttl) => fixExp(L, L._evAdd({ type: 'streak', title: '테스트 연승', ttl, data: { kind: 'win', n: 7 }, text: 't', def: 'none', rec: 'rest', choices: [{ k: 'bonus', label: '격려금' }, { k: 'rest', label: '휴식 배려' }, { k: 'none', label: '그대로' }] }), ttl);
// 1) 마감 전에는 막지 않고, 마감일(e.exp <= S.day)에 UI 진행이 멈춘다 — 그날은 진행되지 않는다
{ const L = mk(1), S = L.S; ok(S.phase === 'regular' || S.phase === 'preseason', '정규시즌 ' + S.phase); for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.def || e.choices[e.choices.length - 1].k, true);
  const e = conflict(L, 2), s = streak(L, 2), d0 = S.day; ok(L.decMust(e) && !L.decMust(s), '필수 판정'); ok(L.decDue().length === 0 && L.decLeft(e) === 2, '마감 전 막지 않음');
  L.decUI = true; const r = L.advance(10, false, false); L.decUI = false;
  ok(r.status === 'decide' && r.played === 2 && S.day === d0 + 2, `마감일에 멈춤 ${r.status} ${r.played} ${S.day - d0}`); ok(e.status === 'open' && L.decDue().length === 1 && L.decDue()[0].id === e.id, '필수 결정은 열린 채');
  ok(s.status === 'open', '필수 아닌 결정도 아직 자동 처리 전(같은 날 마감)');
  const r2 = (L.decUI = true, L.advance(1, false, false)); L.decUI = false; ok(r2.status === 'decide' && r2.played === 0 && S.day === d0 + 2, '처리 전에는 계속 멈춤');
  ok(L.resolveEvent(e.id, 'talk').ok, '직접 처리'); L.decUI = true; const r3 = L.advance(1, false, false); L.decUI = false; ok(r3.status !== 'decide' && r3.played === 1 && s.status !== 'open', '처리 뒤 진행 · 필수 아닌 결정은 기본 처리 ' + s.result);
  // UI 밖(자동 진행·테스트)은 예전 그대로: 마감이 지나면 기본 선택으로 처리
  const e2 = conflict(L, 1), d1 = S.day; const r4 = L.advance(3, false, false); ok(r4.played === 3 && S.day === d1 + 3 && e2.status !== 'open', 'UI 밖에서는 멈추지 않음(기본 처리)'); }
// 2) 정책: off = 멈추지 않음, all = 모든 결정, 잘못된 값 거부
{ const L = mk(2), S = L.S; for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.def || e.choices[e.choices.length - 1].k, true);
  ok(L.decPolicy() === 'must' && !L.setDecPolicy('x') && L.decPolicy() === 'must', '기본 정책·잘못된 값 거부');
  const s = streak(L, 0); ok(L.decDue().length === 0, 'must: 필수 아닌 결정은 막지 않음'); L.setDecPolicy('all'); ok(L.decDue().length === 1, 'all: 모든 결정');
  const e = conflict(L, 0); L.setDecPolicy('off'); ok(L.decDue().length === 0, 'off: 멈추지 않음'); L.setDecPolicy('must'); ok(L.decDue().length === 1 && L.decDue()[0].id === e.id, 'must: 필수만');
  const m = L._evAdd({ type: 'mission', title: '장기 계획', ttl: 9999, text: 't', def: 'none', choices: [{ k: 'none', label: '없음' }] }); ok(!L.decDue().some(x => x.id === m.id) && L.decLeft(m) !== null, '만료 긴 결정은 지금 막지 않음');
  m.exp = 1e9; ok(L.decLeft(m) === null && !L.decFinite(m), '만료 없는 결정'); }
// 3) 스태프 위임: 추천(없으면 기본)으로 처리 — 직접 같은 선택을 한 것과 같은 결과
{ const A = mk(3), B = mk(3); for (const L of [A, B]) for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.def || e.choices[e.choices.length - 1].k, true);
  const ea = streak(A, 5), eb = streak(B, 5); const ra = A.evDelegate(ea.id), rb = B.resolveEvent(eb.id, 'rest', true);
  ok(ra.ok !== false && ra.k === 'rest' && ea.deleg === 1 && ea.status !== 'open', '위임 = 추천 선택 ' + ra.k); ok(ra.msg === rb.msg && JSON.stringify(A.S.restUntil) === JSON.stringify(B.S.restUntil), '위임 결과 = 같은 선택의 직접 처리 결과');
  const c = conflict(A, 5); const rc = A.evDelegate(c.id); ok(rc.k === 'ignore' && c.status !== 'open', '추천 없으면 기본 선택');
  const m = A._evAdd({ type: 'mission', title: '장기 계획', ttl: 9999, text: 't', def: 'none', choices: [{ k: 'none', label: '없음' }] }); ok(A.evDelegate(m.id).ok === false && m.status === 'open', '감독 장기 계획은 위임 불가');
  ok(!A.evDelegType('mgrk', true) && !A.evDelegType('comp', true) && !(A.S.evDeleg || {}).mgrk, '거취·보상 선택 종류 위임 불가'); ok(A.evDelegate('E99999').ok === false, '없는 소식'); }
// 4) 종류 위임: 그날 생긴 같은 종류 결정은 바로 처리되고 진행은 그날 멈추지 않는다(소식 한 줄)
{ const L = mk(4), S = L.S; for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.def || e.choices[e.choices.length - 1].k, true); L.setStop && L.setStop('event', true);
  ok(L.evDelegType('streak', true) && L.decDelegTypes().includes('streak'), '종류 위임 등록');
  let made = null; const orig = L.playDay; L.playDay = function () { if (!made) made = streak(this, 5); return orig.apply(this, arguments); };
  const d0 = S.day, r = L.advance(3, false, true); ok(made && made.status !== 'open' && made.deleg === 1, '위임 종류 자동 처리 ' + (made && made.result));
  ok(r.status !== 'event' ? r.played === 3 && S.day === d0 + 3 : r.event && r.event.type !== 'streak', `위임된 소식에서는 멈추지 않음 ${r.status} ${r.played} ${r.event ? r.event.type : ''}`);   /* 다른 종류의 새 결정(예: 빈볼 시비)이 생기면 그날 멈출 수 있다 — 위임한 종류에서만 멈추지 않으면 된다 */ ok(S.news.some(x => /🤝 스태프 위임 — 테스트 연승: '휴식 배려'/.test(x.text)), '위임 소식 한 줄');
  made = null; L.evDelegType('streak', false); ok(!L.decDelegTypes().includes('streak'), '위임 해제'); const r2 = L.advance(3, false, true); ok(r2.status === 'event' && made && made.status === 'open', '해제 뒤에는 예전처럼 멈춤 ' + r2.status);
  // 위임 종류와 직접 결정이 같은 날 생기면 직접 결정 때문에 멈춘다
  L.resolveEvent(made.id, 'none', true); L.evDelegType('streak', true); let m2 = 0, cf = null; L.playDay = function () { if (!m2) { m2 = 1; streak(this, 5); cf = conflict(this, 5); } return orig.apply(this, arguments); };
  const r3 = L.advance(3, false, true); ok(r3.status === 'event' && r3.played === 1 && cf.status === 'open', '직접 결정이 섞이면 멈춤'); L.playDay = orig; }
// 5) 다음 중요 순간까지(advanceMoment)도 마감에서 멈춘다 · FA 보상(comp)은 별도 관문이라 제외
{ const L = mk(5), S = L.S; for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.def || e.choices[e.choices.length - 1].k, true);
  const e = conflict(L, 2), d0 = S.day; let r; L.decUI = true; for (let i = 0; i < 6; i++) { r = L.advanceMoment(false, false); if (r.status === 'decide' || e.status !== 'open') break; } L.decUI = false;   /* 다른 멈춤(새 소식·월 점검)이 먼저 올 수 있어 여러 번 */
  ok(r.status === 'decide' && r.reason === '결정 마감' && S.day === e.exp && e.status === 'open', `중요 순간 진행도 멈춤 ${r.status} ${S.day - d0}`);
  const c = fixExp(L, L._evAdd({ type: 'comp', title: '보상', ttl: 1, text: 't', def: 'cash', choices: [{ k: 'cash', label: '보상금' }] }), 0); ok(!L.decDue().some(x => x.id === c.id) && !L.decCanDeleg(c), 'comp 제외'); }
// 6) 오프시즌·포스트시즌에는 막지 않음
{ const L = mk(6); conflict(L, 0); const ph = L.S.phase; L.S.phase = 'post'; ok(L.decDue().length === 0, '포스트시즌 제외'); L.S.phase = ph; ok(L.decDue().length >= 1, '복구'); }
// 7) 코치진 건의는 세부 종류별 위임 · 시즌 방향 선언은 필수·위임 불가
{ const L = mk(7), S = L.S; for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.def || e.choices[e.choices.length - 1].k, true);
  const pid = L.players(S.userTeam).find(p => p.active && p.type === 'B').id, dec = (kind, rec) => L._evAdd({ type: 'dec', title: 't-' + kind, ttl: 5, def: 'b', rec, data: { kind, rec, pid }, text: 't', choices: [{ k: 'a', label: 'A' }, { k: 'b', label: 'B' }] });
  const d = dec('dir', 'a'); ok(L.decKey(d) === 'dec:dir' && L.decMust(d) && !L.decCanDeleg(d) && L.evDelegate(d.id).ok === false && d.status === 'open', '시즌 방향: 필수·위임 불가');
  ok(!L.evDelegType('dec', true) && !L.evDelegType('dec:dir', true), "'dec' 통째·시즌 방향 종류 위임 불가"); ok(L.evDelegType('dec:rest', true), '휴식 건의 종류 위임');
  let a = null, b = null; const orig = L.playDay; L.playDay = function () { if (!a) { a = dec('rest', 'a'); b = dec('youth', 'a'); } return orig.apply(this, arguments); };
  L.advance(1, false, false); L.playDay = orig; ok(a.status !== 'open' && a.deleg === 1 && b.status === 'open', '같은 dec라도 위임한 세부 종류만 처리'); try { L.resolveEvent(d.id, 'a', true); L.resolveEvent(b.id, 'b', true); } catch (x) { /* 가짜 데이터 정리 */ } }
// 선택지 영향 범위: 설명 문구에 적힌 효과만 분류, 변화 없음, 연결 선수 수, 팬 충성도 ≠ 선수 충성도, 기간
{ const L = mk(9), ps = L.players(L.S.userTeam), sc = (e, c) => L.choiceScope(e, c).map(x => x.lab).join(',');
  const e = { type: 'conflict', data: { a: ps[0].id, b: ps[1].id } };
  ok(sc(e, { label: '면담', hint: '충성도 +1 · 컨디션 +1(10일)' }) === '선수 2명,경기력,충성도·불만,10일', '연결 선수 2명 ' + sc(e, { label: '면담', hint: '충성도 +1 · 컨디션 +1(10일)' }));
  ok(sc(e, { label: '그대로', hint: '변화 없음' }) === '변화 없음', '변화 없음'); ok(sc({ type: 'presscon', data: {} }, { label: '사과', hint: '팬 충성도 지수 +2' }) === '팬', '팬 충성도는 팬');
  ok(sc({ type: 'gday', data: {} }, { label: '초청(0.3억)', hint: '7일간 관중 +8%' }) === '재정,팬,7일', '재정·팬·기간'); ok(sc({ type: 'x', data: {} }, { label: '평소대로', hint: '' }) === '', '설명 없으면 표시 없음');
  ok(sc({ type: 'arc', data: {} }, { label: '편들기', hint: '신뢰 −8·갈등 +10' }) === '', '선수 신뢰는 이사회가 아님'); ok(sc({ type: 'camp', data: {} }, { label: '강도 높임 (훈련 +2일)', hint: '타자·투수 훈련 누적 각 +2일' }) === '훈련·성장', '+N일은 기간 아님'); ok(sc({ type: 'feud', data: {} }, { label: '항의', hint: '팀 컨디션 +1(5일)' }).startsWith('팀 전체'), '팀 전체'); }
console.log(`decflow tests ok (${n} checks)`);
