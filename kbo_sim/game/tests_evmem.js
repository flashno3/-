/* 이야기 다양화(A): 선택 기억 줄·도입 변형(직전 반복 금지)·복귀 알림 정리·아크 쿨다운·기억 정리 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = (seed, team) => { const L = League.create(base, team || 'Lions', seed); L.faAdvance(75); L.closeFA(); return L; };
const T = League.prototype.storyTerms.call({});
// 1) 선택 기억: 같은 선수·같은 종류 → 지난 선택 라벨·회차가 본문에 붙는다(실제 기록만)
{ const L = mk(3), S = L.S, t = S.userTeam; S.phase = 'regular'; const p = L.players(t).find(q => q.active && q.type === 'B');
  const mkSlump = () => L._evAdd({ type: 'slump', title: 's', ttl: 6, data: { pid: p.id }, text: '본문', choices: [{ k: 'coach', label: '집중 지도' }, { k: 'farm', label: '2군 재조정' }, { k: 'wait', label: '기다린다' }], def: 'wait' });
  const e1 = mkSlump(); ok(!/📎/.test(e1.text), '첫 이벤트에는 기억 줄 없음'); ok(/본문$/.test(e1.text) && e1.text !== '본문', '도입 문장 추가: ' + e1.text);
  const r = L.resolveEvent(e1.id, 'wait'); ok(r && r.ok !== false, '처리');
  const m = L.evMem('slump', p.id); ok(m.length === 1 && m[0].k === 'wait' && m[0].label === '기다린다' && m[0].y === S.year && m[0].d === S.day, '기억 기록 ' + JSON.stringify(m));
  const e2 = mkSlump(); ok(e2.text.includes(`📎 지난번(${L.dateStr(S.day)}): '기다린다' · 올 시즌 2번째`), '기억 줄 ' + e2.text);
  L.resolveEvent(e2.id, 'coach'); const m2 = L.evMem('slump', p.id); ok(m2.length === 2 && m2[1].label === '집중 지도', '두 번째 기록');
  ok(L.evMemOf(p.id).length === 2 && L.evMemOf(p.id)[0].key === 'slump', '선수별 기억 목록');
  // 실패한 처리는 기록하지 않는다
  const e3 = L._evAdd({ type: 'grievance', title: 'g', data: { pid: 'P_NONE' }, text: 'x', choices: [{ k: 'ignore', label: '무시' }], def: 'ignore' }); const before = JSON.stringify(S.evMem); L.resolveEvent('E_NONE', 'ignore'); ok(JSON.stringify(S.evMem) === before, '없는 이벤트 처리는 기록 안 함');
  // 최근 K.keep건만
  for (let i = 0; i < T.keep + 3; i++) { const e = mkSlump(); L.resolveEvent(e.id, 'wait'); } ok(L.evMem('slump', p.id).length === T.keep, '최근 ' + T.keep + '건만 보관');
  // 상대 구단 기억(빈볼 시비)
  const opp = 'Bears' === t ? 'Twins' : 'Bears'; const f1 = L._feudHbpEvent(opp, 3); if (f1) { L.resolveEvent(f1.id, f1.def); ok(L.evMem('feud', 'T:' + opp).length === 1, '상대 구단 기억'); }
  // 저장·불러오기
  const L2 = League.load(L.save()); ok(JSON.stringify(L2.S.evMem) === JSON.stringify(S.evMem), '저장 보존'); }
// 2) 도입 변형: 직전 변형 반복 금지, 여러 변형 사용
{ const L = mk(4), S = L.S; let prev = null, seen = new Set(); for (let i = 0; i < 40; i++) { S.day = i; const s = L._evLead('slump', 0); ok(s !== prev, '직전 변형 반복 금지'); prev = s; seen.add(s); } ok(seen.size >= 3, '변형 다양 ' + seen.size);
  ok(T.lead.includes('dec:rest') && T.lead.includes('return') && T.lead.includes('feud'), '대상 종류'); }
// 3) 복귀 알림 정리: 추천 '2군 조절'은 카드 없이 소식, '직접' 모드나 콜업 추천은 카드
{ const L = mk(5), S = L.S, t = S.userTeam; S.phase = 'regular'; const act = L.players(t).filter(x => x.active && x.type === 'B'), weak = Math.min(...act.map(x => L.ovr(x)));
  const farm = L.players(t).filter(q => !q.active && q.type === 'B' && !L.isInj(q) && !q.foreign).sort((a, b) => L.ovr(a) - L.ovr(b)), lo = farm[0], hi = farm[farm.length - 1];
  ok(L.ovr(lo) < weak + 1, '약한 복귀 후보 존재');
  L._returnEvent(lo); ok(!L.eventsOpen().some(e => e.type === 'return' && e.data.pid === lo.id), '약하면 카드 없음'); ok(S.retQuiet.some(x => x.pid === lo.id) && !lo.active, '소식·2군 유지(기본 선택과 같은 결과)');
  ok(S.news.some(x => (x.t || x.text || JSON.stringify(x)).includes(lo.ko + ' 부상 복귀')), '소식 한 줄');
  if (L.ovr(hi) >= weak + 1) { L._returnEvent(hi); const e = L.eventsOpen().find(e => e.type === 'return' && e.data.pid === hi.id); ok(e && e.rec === 'callup', '콜업 추천은 카드'); }
  S.injAuto = 'off'; const lo2 = farm[1]; L._returnEvent(lo2); const e2 = L.eventsOpen().find(e => e.type === 'return' && e.data.pid === lo2.id); ok(e2 && e2.rec === 'stay', "'직접' 모드는 모두 카드"); }
// 4) 아크 쿨다운: 같은 종류는 COOL.kind 시즌 동안 다시 시작하지 않는다
{ const L = mk(6), S = L.S, C = L._arcCoolTerms(); ok(C.kind >= 1 && C.pid >= 1, '쿨다운 값');
  const A = L.arcs(); A.seen = A.seen || {}; A.seen.ace = S.year - 1; ok(!L._arcCanStart('ace'), '직전 시즌 아크 잠김'); A.seen.ace = S.year - 1 - C.kind; ok(L._arcCanStart('ace'), '쿨다운 뒤 허용'); delete A.seen.ace; ok(L._arcCanStart('ace'), '처음은 허용'); }
// 5) 쿨다운 중인 종류는 시즌 내내 시작되지 않는다(반응형·무작위 모두) + 오래된 기억 정리
{ const L = mk(7), S = L.S; S.phase = 'regular'; const A = L.arcs(), C = L._arcCoolTerms(), kinds = ['ace', 'battery', 'prospect', 'vet', 'contract', 'foreign']; A.seen = A.seen || {}; for (const k of kinds) A.seen[k] = S.year - 1;
  const n0 = A.list.length; for (let d = 0; d < 130; d++) { S.day = d; L._arcDay(d); for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.def, true); }
  const st = A.list.slice(0, A.list.length - n0).filter(a => kinds.includes(a.kind)); ok(st.length === 0, '쿨다운 종류 시작 안 함 ' + st.map(a => a.kind));
  S.evMem = { slump: { P1: [{ y: S.year - 9, d: 1, k: 'wait', label: '기다린다' }], P2: [{ y: S.year, d: 3, k: 'coach', label: '집중 지도' }] }, feud: { 'T:Bears': [{ y: S.year - 8, d: 1, k: 'calm', label: 'x' }] } };
  L._evMemPrune(); ok(!S.evMem.slump.P1 && S.evMem.slump.P2 && !S.evMem.feud, '오래된 기억 정리 ' + JSON.stringify(S.evMem)); }
// 6) (C) 확률 범위: 실제 값은 항상 범위 안, 수정치(±%)는 그대로, 정확 모드, 결정성
{ const L = mk(8), S = L.S; S.phase = 'regular'; const w = L.oddsWidth(); ok(w >= 10 && w <= 25, '범위 폭 ' + w);
  for (let v = 0; v <= 100; v++) for (const salt of [1, 77, 501]) { const [lo, hi] = L.oddsRange(v, salt); ok(lo <= v && v <= hi && lo >= 0 && hi <= 100 && hi - lo <= w + 5, `범위 ${v} → ${lo}~${hi}`); }
  ok(L.oddsRange(0, 3)[1] === 0 && L.oddsRange(100, 3)[0] === 100, '0%·100%는 그대로');
  const t = L._oddsText('성공 62% · 부상 위험 −20% · 관중 −1.5% · 60%: 둘 다 +1', 9); ok(/성공 \d+~\d+%/.test(t) && t.includes('부상 위험 −20%') && t.includes('관중 −1.5%') && /\d+~\d+%: 둘 다/.test(t), '범위 변환 ' + t);
  ok(L._oddsText('성공 62%', 9) === L._oddsText('성공 62%', 9), '결정적');
  S.coach && L.coachesOf && 0;
  const p = L.players(S.userTeam).find(q => !q.active && !q.foreign); const e = L._evAdd({ type: 'grievance', title: 'g', data: { pid: p.id }, text: 'x', choices: [{ k: 'talk', label: '면담', hint: '성공 62% — 성공 시 충성도 +1' }, { k: 'ignore', label: '무시', hint: '충성도 −6' }], def: 'ignore' });
  ok(/성공 \d+~\d+%/.test(e.choices[0].hint) && e.choices[1].hint === '충성도 −6', '카드 힌트 범위 ' + e.choices[0].hint);
  const m = e.choices[0].hint.match(/(\d+)~(\d+)%/); ok(+m[1] <= 62 && 62 <= +m[2], '실제 62%가 범위 안');
  S.oddsExact = true; const e2 = L._evAdd({ type: 'grievance', title: 'g', data: { pid: p.id }, text: 'x', choices: [{ k: 'talk', label: '면담', hint: '성공 62%' }], def: 'talk' }); ok(e2.choices[0].hint === '성공 62%', '정확 모드'); S.oddsExact = false;
  for (const x of L.eventsOpen()) L.resolveEvent(x.id, x.def, true); }
// 7) (C) 같은 선수에게 같은 외면 선택 반복 → 두 번째부터 충성도 −1·반응 줄
{ const L = mk(9), S = L.S; S.phase = 'regular'; const p = L.players(S.userTeam).find(q => !q.active && !q.foreign); const mkG = () => L._evAdd({ type: 'grievance', title: 'g', data: { pid: p.id }, text: 'x', choices: [{ k: 'talk', label: '면담' }, { k: 'ignore', label: '무시한다' }], def: 'ignore' });
  const a0 = p.loyAdj || 0; const e1 = mkG(); L.resolveEvent(e1.id, 'ignore'); const a1 = p.loyAdj || 0; ok(a1 === Math.max(-15, a0 - 6), '첫 번째는 원래 효과만 ' + a0 + '→' + a1); ok(!/같은 대응이 반복/.test(e1.result), '첫 번째 반응 줄 없음');
  const e2 = mkG(); const r = L.resolveEvent(e2.id, 'ignore'); const a2 = p.loyAdj || 0; ok(a2 === Math.max(-15, a1 - 7), '두 번째는 −6 −1 ' + a1 + '→' + a2); ok(/같은 대응이 반복/.test(e2.result) && /같은 대응이 반복/.test(r.msg) && S.evRepeat.some(x => x.pid === p.id), '반응 줄·기록');
  const q = L.players(S.userTeam).filter(x => !x.active && !x.foreign)[1]; const e3 = L._evAdd({ type: 'grievance', title: 'g', data: { pid: q.id }, text: 'x', choices: [{ k: 'talk', label: '면담' }, { k: 'ignore', label: '무시한다' }], def: 'ignore' }); L.resolveEvent(e3.id, 'ignore'); ok(!/같은 대응이 반복/.test(e3.result), '다른 선수는 별개'); }
console.log('evmem tests ok', n);
