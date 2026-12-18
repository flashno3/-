/* 승부처 수 싸움(duel.js): 표 균형, 무작위 선택의 기댓값 0, AI 읽기, 결정성, 엔진 적용·해제, 승리 확률(이번 이닝 점수 포함), 승부처 빈도 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const M = [[-2, 1, 1], [1, -2, 1], [1, 1, -2]]; const KP = require(__dirname + '/src/pitchseq.js');
for (let i = 0; i < 3; i++) { ok(M[i].reduce((a, x) => a + x, 0) === 0, '가로줄 합 0'); ok(M.reduce((a, r) => a + r[i], 0) === 0, '세로줄 합 0'); }
const L = League.create(base, 'Lions', 2027); const T = L.duelTerms();
ok(T.swing === 0.18 && T.maxPerGame === 8 && T.W === 1.5, '설정값');
ok(L.duelMod(null) === null && L.duelMod({ term: null }) === null, '끝나지 않은 수 싸움은 보정 없음');
ok(L.duelMod({ term: 'K' }).k > 1e6 && L.duelMod({ term: 'BB' }).bb > 1e6 && L.duelMod({ term: 'BB' }).k < 1e-6, '삼진·볼넷 확정 보정');
let r = L.advance(5, true); ok(r.status === 'userGame', '내 경기');
const ctx = L.startUserGame(r.game, r.idx), g = ctx.live;
/* 엔진: duelMod 는 한 타석에만 곱해지고 지워진다 */
{ for (const [term, want] of [['K', e => e === 'K'], ['BB', e => e === 'BB'], ['X', e => e !== 'K' && e !== 'BB']]) { const d = L.duelStart(g, 'pit', [], ctx.E); d.term = term; d.done = true; const n0 = g.log.length; g.duelMod = L.duelMod(d); g.step(); const pa = g.log.slice(n0).find(x => x.k === 'PA'); if (pa) ok(want(pa.e), '확정 결과가 엔진에 반영 ' + term + '→' + pa.e); ok(g.duelMod === null, '타석 뒤 해제'); } }
/* 카운트 모델: 시작 확률이 엔진의 삼진·볼넷 확률과 같고, 무작위로 고르면 같은 분포(모의 6,000번), 수 싸움 보정은 평균 0 */
{ const d0 = L.duelStart(g, 'pit', [], ctx.E); ok(Math.abs(d0.odds0.K - Math.min(0.5, d0.pr.K)) < 2e-3 && Math.abs(d0.odds0.BB - Math.min(0.3, d0.pr.BB)) < 2e-3, '시작 삼진·볼넷 확률 = 엔진 ' + d0.odds0.K.toFixed(3) + '/' + d0.pr.K.toFixed(3));
  let rs = 11; const T0 = { K: 0, BB: 0, X: 0 }, N = 6000; for (let i = 0; i < N; i++) { const d = L.duelStart(g, i % 2 ? 'bat' : 'pit', [], ctx.E); d.key = 50000 + i; let gd = 0; while (!d.done && gd++ < 40) { rs = rs * 16807 % 2147483647; L.duelRound(g, d, rs % 3); } T0[d.term]++; ok(d.b <= 4 && d.s <= 3, '카운트 범위'); }
  ok(Math.abs(T0.K / N - d0.odds0.K) < 0.02 && Math.abs(T0.BB / N - d0.odds0.BB) < 0.015, '무작위 선택 = 엔진 분포 K ' + (T0.K / N).toFixed(3) + ' BB ' + (T0.BB / N).toFixed(3)); }
/* 무작위 사용자의 기댓값 0: AI 확률이 무엇이든 세로줄 합이 0 */
let checked = 0, sweep = 0, spots = 0, minSw = 1;
while (!g.finished) {
  for (const role of ['pit', 'bat']) { const ai = role === 'pit' ? 'bat' : 'pit';
    for (const hist of [[], [0, 0, 0, 0], [2, 2, 1], [1]]) { const p = L.duelProbs(g, ai, hist); ok(Math.abs(p[0] + p[1] + p[2] - 1) < 1e-9, '확률 합 1'); ok(p.every(x => x >= T.pMin - 1e-9 && x <= T.pMax + 1e-9), '한 선택 15~60%');
      let ev = 0; for (let u = 0; u < 3; u++) for (let a = 0; a < 3; a++) ev += (1 / 3) * p[a] * (role === 'pit' ? M[u][a] : M[a][u]); ok(Math.abs(ev) < 1e-12, '무작위 선택 기댓값 0'); checked++; } }
  const s = L.duelSwing(g); ok(s.swing >= -0.04 && s.swing <= 1, '승부 크기(모의 2,000번 오차 허용)'); if (s.swing < minSw) minSw = s.swing; if (L.isDuelSpot(g, 0)) spots++;
  if (g.h.runs > 0 && !sweep) { const ls = L.liveScore(g); ok(L.wpHome(g) === L.wpHomeAt(g.inning, g.top, g.outs, g.bases, ls.home - ls.away, g.maxInn || 11), '승리 확률은 이번 이닝 점수 포함'); sweep++; }
  g.step();
}
ok(checked > 100, '여러 상황 확인'); console.log('최소 승부 크기', minSw);
/* AI 읽기: 빠른 공만 던지면 타자는 빠른 공을 노린다 / 같은 상황·같은 선택이면 같은 결과 */
r = L.advance(5, true); const c2 = L.startUserGame(r.game, r.idx), g2 = c2.live;
{ const p0 = L.duelProbs(g2, 'bat', []), p1 = L.duelProbs(g2, 'bat', [0, 0, 0, 0, 0]); ok(p1[0] > p0[0] && p1[0] === Math.max(...p1), '빠른 공만 던지면 빠른 공 노림이 늘어난다');
  const q1 = L.duelProbs(g2, 'pit', [2, 2, 2, 2]); ok(q1[2] === Math.min(...q1), '계속 기다리면 투수는 유인구를 줄인다'); }
{ const d1 = L.duelStart(g2, 'pit', [], c2.E), d2 = L.duelStart(g2, 'pit', [], c2.E); let k = 0; while (!d1.done && k < 40) { L.duelRound(g2, d1, k % 3); L.duelRound(g2, d2, k % 3); k++; } ok(JSON.stringify(d1.log) === JSON.stringify(d2.log) && d1.edge === d2.edge, '결정적'); ok(d1.done && ['K', 'BB', 'X'].includes(d1.term) && L.duelRound(g2, d1, 0) === null, '삼진·볼넷·인플레이로 끝'); ok(d1.log.length <= T.cap, '공 수 상한');
  const sq = L.duelSeq(d1, d1.term === 'K' ? 'K' : d1.term === 'BB' ? 'BB' : 'OUT'); ok(KP.check(d1.term === 'K' ? 'K' : d1.term === 'BB' ? 'BB' : 'OUT', sq), '투구 기록이 결과와 맞음 ' + JSON.stringify(sq.map(x => x.res))); }
/* 9회말 동점 만루: 단타면 끝내기 */
{ const h = L.wpHomeAt(9, false, 1, [true, true, true], 0, 11); ok(h > 0.5 && h < 1, '9회말 동점 만루 홈 우세'); }
/* 승부처 빈도: 경기당 평균 3~7번 */
let tot = spots, games = 1; L.finishUserGame(ctx);
{ let gg = c2.live; while (!gg.finished) { if (L.isDuelSpot(gg, 0)) tot++; gg.step(); } L.finishUserGame(c2); games++;
  for (let k = 0; k < 6; k++) { const rr = L.advance(5, true); if (rr.status !== 'userGame') break; const cc = L.startUserGame(rr.game, rr.idx); gg = cc.live; while (!gg.finished) { if (L.isDuelSpot(gg, 0)) tot++; gg.step(); } L.finishUserGame(cc); games++; } }
const avg = tot / games; console.log('승부처 경기당', avg.toFixed(2), '(', games, '경기)'); ok(avg >= 2 && avg <= 8, '승부처 빈도');
ok(!L.isDuelSpot(Object.assign(Object.create(Object.getPrototypeOf(g)), g), T.maxPerGame), '경기당 한도');
/* 엔진: 이닝 마지막 타석(3아웃)도 로그에 남고, 투수 상대 타자 수에 들어간다 */
{ const rr = L.advance(5, true); if (rr.status === 'userGame') { const cc = L.startUserGame(rr.game, rr.idx), gg = cc.live; let empty = 0; while (!gg.finished) { const l0 = gg.log.length; gg.step(); if (gg.log.length === l0) empty++; }
  const pas = gg.log.filter(e => e.k === 'PA'); ok(empty === 0, '빈 타석 진행 없음'); ok(pas.length === gg.stats.PA, '로그 타석 수 = 기록 타석 수 ' + pas.length + '/' + gg.stats.PA); ok(pas.filter(e => e.outs >= 3).length >= gg.inns.length * 2 - 2, '이닝 마지막 타석이 로그에 남음');
  const bfSum = Object.values(gg.bf).reduce((a, x) => a + x, 0); ok(bfSum === pas.length, '투수 상대 타자 수 합 = 타석 수 ' + bfSum); L.finishUserGame(cc); } }
/* 판단의 여파(3단계): 기록·컨디션·기자회견·팬 */
{ const L3 = League.create(base, 'Lions', 2027), A = L3.duelAfterTerms(); ok(A.mood === 0.10 && A.big === 0.15 && A.pcGap === 7 && A.fan === 0.3, '여파 설정값');
  let rr = L3.advance(5, true); ok(rr.status === 'userGame', '내 경기(여파)'); let cc = L3.startUserGame(rr.game, rr.idx); L3.playAuto(cc);
  const u = L3.S.userTeam, mine = L3.players(u).filter(p => !p.retired && L3.S.teams[u].ids.includes(p.id)), me = mine[0], me2 = mine[1], opp = L3.players(cc.live.home === u ? cc.live.away : cc.live.home)[0];
  me.mood = null; me2.mood = { v: -2, until: L3.S.day + 30 }; const f = L3.S.fin.teams[u]; f.fl = 50; const ev0 = L3.eventsOpen().filter(e => e.type === 'presscon').length, press0 = (L3.S.press || []).length;
  cc.duels = [{ lbl: '8회말', role: 'bat', U: 3, e: '2B', good: true, wp0: 0.40, wp1: 0.62, me: me.id, opp: opp.id }, { lbl: '6회초', role: 'pit', U: -3, e: 'K', good: true, wp0: 0.45, wp1: 0.50, me: me2.id, opp: opp.id }, { lbl: '7회초', role: 'pit', U: 0, e: '', good: null, wp0: 0.5, wp1: 0.5, me: me2.id, opp: opp.id }];
  const d0 = L3.S.day; L3.finishUserGame(cc); const D = L3.duelRec(), o = L3.duelLast;
  ok(D && D.n === 2 && D.w === 2, '타석이 끝난 승부만 기록 ' + (D && D.n)); ok(Math.abs(D.wpa - 0.27) < 1e-9, '승리 확률 합 = 변화의 합'); ok(D.byP[me.id].n === 1 && Math.abs(D.byP[me.id].wpa - 0.22) < 1e-9, '선수별 기록');
  ok(o.big.me === me.ko && Math.abs(o.big.dw - 0.22) < 1e-9, '결정적 승부 = 변화가 가장 큰 승부');
  ok(me.mood && me.mood.v === 1 && me.mood.until === L3.S.day + 5, '이긴 결정적 승부: 컨디션 +1(5일)'); ok(me2.mood.v === -2, '결정적 승부가 아니면 컨디션 그대로');
  ok(f.fl === 50.3, '팬 충성도 +0.3 ' + f.fl); ok((L3.S.press || []).length === press0 + 1, '팬 반응 기사 1건');
  ok(L3.eventsOpen().filter(e => e.type === 'presscon').length === ev0 + 1 && L3.eventsOpen().some(e => e.data && e.data.topic === 'duelW'), '승부처 기자회견');
  ok(D.games[0].d === d0 && D.games[0].n === 2, '경기 기록');
  /* 기자회견 답변: 이긴 승부는 공 돌리기(credit) 쪽이 기본 추천, 해결 경로는 기존 기자회견과 같다 */
  { const e = L3.eventsOpen().find(e => e.data && e.data.topic === 'duelW'); ok(e.rec === 'credit' && e.choices.map(c => c.k).join() === 'credit,push,fans,quiet', '선택지 키'); const msg = L3._pressConResolve(e, 'fans'); ok(/팬 충성도/.test(msg) && f.fl === 52.3, '답변 효과(팬 +2) ' + f.fl); e.status = 'done'; }
  /* 다음 경기: 진 결정적 승부 — 이미 걸린 컨디션은 덮지 않고, 기자회견은 7일 간격 */
  rr = L3.advance(5, true); if (rr.status === 'userGame') { cc = L3.startUserGame(rr.game, rr.idx); L3.playAuto(cc); const fl0 = f.fl, pc0 = L3.S.duelPc.last;
    cc.duels = [{ lbl: '9회초', role: 'pit', U: -6, e: 'HR', good: false, wp0: 0.7, wp1: 0.4, me: me.id, opp: opp.id }]; L3.finishUserGame(cc);
    ok(me.mood.v === 1, '걸린 컨디션은 덮지 않음'); ok(Math.round((fl0 - f.fl) * 10) === 3, '팬 충성도 −0.3'); ok(L3.S.duelPc.last === pc0 || L3.S.day - 1 - pc0 >= 7, '기자회견 간격 7일'); ok(L3.duelRec().n === 3 && L3.duelRec().w === 2, '누적');
    /* 결과와 승리 확률 방향이 다르면 여파 없음 */
    const r2 = L3.advance(5, true); if (r2.status === 'userGame') { const c3 = L3.startUserGame(r2.game, r2.idx); L3.playAuto(c3); me2.mood = null; const fl1 = f.fl;
      c3.duels = [{ lbl: '7회말', role: 'bat', U: 0, e: 'SF', good: true, wp0: 0.6, wp1: 0.4, me: me2.id, opp: opp.id }]; L3.finishUserGame(c3); ok(!me2.mood && f.fl === fl1, '방향이 엇갈리면 여파 없음'); } }
  /* 수 싸움 없는 경기는 기록·여파 없음 */
  { const n0 = L3.duelRec().n, r4 = L3.advance(5, true); if (r4.status === 'userGame') { const c4 = L3.startUserGame(r4.game, r4.idx); L3.playAuto(c4); L3.finishUserGame(c4); ok(L3.duelRec().n === n0 && L3.duelLast === null, '수 싸움 없으면 그대로'); } }
  /* 연감 요약 */
  { const e = L3._annalSeason(); ok(e && e.duel && e.duel.n === L3.duelRec().n, '연감에 승부처 요약'); }
}
/* 팬 충성도 지수가 100을 넘을 때(경기 행사·기자 기사로 최대 105) '+' 효과가 값을 깎지 않는다 */
{ const L4 = League.create(base, 'Lions', 2027), rr = L4.advance(5, true); if (rr.status === 'userGame') { const cc = L4.startUserGame(rr.game, rr.idx); L4.playAuto(cc); const u = L4.S.userTeam, f = L4.S.fin.teams[u], me = L4.players(u)[0]; me.mood = null; f.fl = 103;
  cc.duels = [{ lbl: '9회말', role: 'bat', U: 3, e: '1B', good: true, wp0: 0.5, wp1: 0.8, me: me.id, opp: me.id }]; L4.finishUserGame(cc); ok(f.fl === 103, '100 넘은 지수는 그대로 ' + f.fl); ok(L4.duelLast.msgs.some(m => /이미 상한/.test(m)), '실제 변화대로 안내');
  const e = L4.eventsOpen().find(e => e.data && e.data.topic === 'duelW'); if (e) { const m = L4._pressConResolve(e, 'fans'); ok(f.fl === 103 && /이미 상한/.test(m), '기자회견 팬 답변도 깎지 않음'); } } }
console.log('duel tests ok', n);
