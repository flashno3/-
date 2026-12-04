/* 트레이드 협상 테이블: 상대 사정은 실제 게임 데이터, 규칙은 기존 그대로, 합의·현금 정합성 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = (team, seed) => { const L = League.create(base, team, seed); L.faAdvance(75); L.closeFA(); return L; };
const dom = (L, t) => L.players(t).filter(p => !p.foreign && !p.retired).sort((a, b) => L.marketValue(b) - L.marketValue(a));
// 1) 필요 포지션·핵심 선수 = 실제 전력
{ const L = mk('Eagles', 3), S = L.S;
  for (const t of Object.keys(S.teams)) { const d = L._ttDepth(t), nd = L.ttNeeds(t);
    for (const x of nd) { const v = Object.keys(S.teams).map(u => L._ttDepth(u)[x.k]).sort((a, b) => a - b); ok(x.mine === d[x.k] && x.med === v[Math.floor(v.length / 2)] && x.med - x.mine >= 2, `${t} 필요 ${x.k} 근거`); }
    if (d.C !== 20) { const best = Math.max(...L.players(t).filter(p => p.type === 'B' && p.pos === 'C').map(p => L.ovr(p))); ok(d.C === best, `${t} 포수 최고 종합`); }
    const core = L.ttCore(t), all = L.players(t).filter(p => !p.retired).map(p => L.ovr(p)).sort((a, b) => b - a); ok(core.length === 2 && L.ovr(S.players[core[1]]) >= all[2], `${t} 핵심 2명`); } }
// 2) 협상 없이 부르면 기존 평가 그대로(AI끼리·AI 제안 흐름 불변)
{ const L = mk('Eagles', 4), S = L.S, ai = 'Giants', g = [dom(L, 'Eagles')[10].id], t = [dom(L, ai)[12].id];
  const e0 = L.evaluateTrade(ai, g, t); L.ttStart(ai); const e1 = L.evaluateTrade(ai, g, t); ok(JSON.stringify(e0) === JSON.stringify(e1), '협상 중이어도 합의 전에는 기존 평가'); L.ttLeave(); ok(!S.tt, '협상 마치기'); }
// 3) 필요 포지션 선수는 더 높게, 리빌딩은 젊은 선수 선호
{ const L = mk('Eagles', 5), S = L.S;
  for (const ai of Object.keys(S.teams).filter(x => x !== 'Eagles')) { const nd = L.ttNeeds(ai); if (!nd.length) continue; const fitP = dom(L, 'Eagles').find(p => nd.some(x => x.k === (p.type === 'B' ? p.pos : p.role === 'SP' ? 'SP' : 'RP')) && L.tradeValue(p, ai) > 1);
    if (!fitP) continue; const m = L._ttMult(fitP, ai, nd); ok(m.m >= 1.15 * (L.ttStyle(ai) === 'rebuild' && fitP.age >= 31 ? 0.8 : L.ttStyle(ai) === 'contend' && fitP.age <= 23 && L.ovr(fitP) < 55 ? 0.92 : 1) - 1e-9 && m.why.includes('필요 포지션'), `${ai} 필요 포지션 가산 ${fitP.ko}`); break; }
  S.aiStyle = S.aiStyle || {}; S.aiStyle.Giants = { k: 'rebuild' }; const y = dom(L, 'Eagles').find(p => p.age <= 25), o = dom(L, 'Eagles').find(p => p.age >= 31);
  ok(L._ttMult(y, 'Giants', []).m === 1.15 && L._ttMult(o, 'Giants', []).m === 0.8, '리빌딩: 25세 이하 +15%·31세 이상 −20%'); }
// 4) 헐값 제안 → 인내심 소진 → 결렬·잠금, 같은 제안 반복 불가
{ const L = mk('Eagles', 6), S = L.S, ai = 'Lions', low = dom(L, 'Eagles').slice(-1)[0], star = S.players[L.ttCore(ai).find(id => !S.players[id].foreign) || L.ttCore(ai)[0]];
  L.ttStart(ai); const others = dom(L, 'Eagles').slice(-6); let r = null, k = 0;
  r = L.ttPropose([low.id], [dom(L, ai)[3].id], 0); ok(r.cat === 'insult' && S.tt.pat === 70, '헐값 제안 인내심 −30'); ok(L.ttPropose([low.id], [dom(L, ai)[3].id], 0).ok === false && S.tt.round === 1, '같은 제안 반복 불가');
  while (S.tt.state === 'open' && k < 6) { L.ttPropose([others[k].id], [dom(L, ai)[3].id], 0); k++; }
  ok(S.tt.state === 'broke' && S.ttLock[ai] > L._negClock(), '결렬·잠금'); ok(/최근 결렬/.test(L.ttBlock(ai)), '잠금 안내'); }
// 5) 역제안 → 수락 → 실행: 현금 정산 정확, 규칙 위반은 협상으로도 불가
{ const L = mk('Eagles', 7), S = L.S, ai = 'Giants'; L.ttStart(ai); L.ttAction('needs'); ok(S.tt.needsShown && S.tt.log.some(x => x.who === 'gm' && (/리그 중간/.test(x.text) || /급한 자리는 없/.test(x.text))), '필요 포지션 대답');
  const want = dom(L, ai)[6].id, c = L.ttAction('counter', { give: [], get: [want], cash: 0 }); ok(c.ok && c.counter, '역제안');
  const cc = c.counter, e = L._ttEval(ai, cc.give, cc.get, cc.cash, S.tt); ok(e.ok, '역제안은 수락 가능한 조건');
  const a = L.ttAcceptCounter(); ok(a.agreed && L.ttDeal(), '역제안 수락 → 합의'); const d = L.ttDeal();
  /* 합의를 현금 포함으로 바꿔 정산 검사 */
  d.cash = Math.min(2, L.ttCashMax()); const fu = S.fin.teams.Eagles, fa = S.fin.teams[ai], u0 = fu.evCost || 0, a0 = fa.evRev || 0;
  const ex = L.executeTrade(ai, d.give, d.get); ok(ex.ok && S.players[want].team === 'Eagles' && d.give.every(id => S.players[id].team === ai), '트레이드 실행');
  ok(Math.abs((fu.evCost || 0) - u0 - d.cash) < 1e-9 && Math.abs((fa.evRev || 0) - a0 - d.cash) < 1e-9, '현금 정산: 우리 비용 = 상대 수입 = ' + d.cash);
  ok(!S.tt && S.ttHist[ai] === 1, '협상 종료·거래 이력'); const L2 = L; L2.ttStart(ai); ok(L2.S.tt.mood === 54, '거래 이력 호감도 +4');
  const fo = L.players(ai).find(p => p.foreign), r2 = L.ttPropose([dom(L, 'Eagles')[0].id], [fo.id], 0); if (r2.msg) ok(/외국인|인원|상한/.test(r2.msg) || r2.ok === false, '규칙 위반 안내');
  ok(L.ttPropose([dom(L, 'Eagles')[1].id], [dom(L, ai)[9].id], 99).ok === false, '현금 한도 초과 거부'); }
// 6) 날짜가 바뀌면 합의 무효
{ const L = mk('Eagles', 8), S = L.S, ai = 'Bears'; L.ttStart(ai); const want = dom(L, ai)[8].id; const c = L.ttAction('counter', { give: [], get: [want], cash: 0 }); if (c.counter) { L.ttAcceptCounter(); ok(L.ttDeal(), '합의');
    let k = 0; while (S.phase !== 'regular' && k++ < 5) L.advance(1, false); L.advance(1, false); ok(!L.ttDeal(), '날짜 바뀌면 합의 무효'); const ev = L.evaluateTrade(ai, c.counter.give, c.counter.get); ok(ev.vGive !== undefined || ev.why, '무효 뒤에는 기존 평가'); } }
console.log('tradetalk tests ok', n);
