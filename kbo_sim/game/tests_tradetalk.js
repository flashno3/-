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
// 7) 신인 지명권: 다음 드래프트만·소유·쪽당 2장·지명권끼리 불가·협상 합의 필수 → 드래프트 순서에 반영
{ const L = mk('Eagles', 3), S = L.S, ai = 'Heroes', D = L.pickYear(); ok(D === S.year + 1, '시즌 전: 이번 시즌 뒤 드래프트(' + D + ')');
  const mine = L.picksOf('Eagles'); ok(mine.length === 11 && mine.every(x => x.owner === 'Eagles' && x.orig === 'Eagles') && mine.map(x => x.rd).join() === '1,2,3,4,5,6,7,8,9,10,11', '내 지명권 11장');
  { const { st, st1 } = L._draftBase(); ok(mine[0].slot === st1.indexOf('Eagles') && mine[1].slot === 10 + st.indexOf('Eagles'), '예상 순번 = 순위 역순'); }
  { const mv = S.prospects.ids.map(id => S.players[id]).filter(p => p.team === 'DRAFT').map(p => L.marketValue(p)).sort((a, b) => b - a); ok(Math.abs(mine[0].raw - Math.round(mv[mine[0].slot] * 0.75 * 10) / 10) < 1e-9, '추정 가치 = 후보 풀 시장 가치 × 0.75'); }
  const their = L.picksOf(ai), want = dom(L, ai)[5].id, myP = dom(L, 'Eagles');
  ok(/지명권끼리/.test(L._ttEval(ai, [mine[0].tok], [their[0].tok], 0, null).why), '지명권끼리 불가');
  ok(/2장/.test(L._ttEval(ai, [mine[0].tok, mine[1].tok, mine[2].tok], [want], 0, null).why), '쪽당 2장');
  ok(/아닙니다/.test(L._ttEval(ai, [their[0].tok], [want], 0, null).why) && /아닙니다/.test(L._ttEval(ai, [`pk:${D + 1}:Eagles:1`], [want], 0, null).why) && /아닙니다/.test(L._ttEval(ai, [`pk:${D}:Eagles:12`], [want], 0, null).why), '소유·연도·라운드 검사');
  ok(/협상/.test(L.evaluateTrade(ai, [mine[0].tok], [want]).why) && !L.executeTrade(ai, [mine[0].tok], [want]).ok, '합의 없이는 실행 불가');
  ok(L._ttEval(ai, [mine[0].tok], [want], 0, null).vGive !== undefined, '선수 대 지명권(한쪽 선수 없음) 허용');
  /* 합의 → 실행: 선수는 그대로 이동, 지명권 소유 이동, 뉴스 */
  L.ttStart(ai); const c = L.ttAction('counter', { give: [mine[0].tok], get: [want], cash: 0 }); ok(c.counter && c.counter.give.includes(mine[0].tok), '지명권 포함 역제안');
  ok(L.ttAcceptCounter().agreed, '합의'); const d = L.ttDeal(), gP = d.give.filter(x => !L.isPickTok(x)), n0 = S.teams.Eagles.ids.length, a0 = S.teams[ai].ids.length;
  const ex = L.executeTrade(ai, d.give, d.get); ok(ex.ok && S.players[want].team === 'Eagles' && gP.every(id => S.players[id].team === ai), '실행');
  ok(S.teams.Eagles.ids.length === n0 + 1 - gP.length && S.teams[ai].ids.length === a0 - 1 + gP.length, '인원 정합(지명권은 인원 아님)');
  ok(L.pickOwner(D, 'Eagles', 1) === ai && L.picksOf('Eagles').length === 10 && L.picksOf(ai).length === 12, '지명권 소유 이동');
  ok(S.news.some(x => /지명권 이동: .*1라운드 지명권 → 키움/.test(x.text)) && S.news.some(x => /^트레이드: .*1라운드 지명권/.test(x.text)), '뉴스');
  ok(!L.pickValid(mine[0].tok, 'Eagles') && L.pickValid(mine[0].tok, ai), '넘긴 지명권은 더 못 씀');
  /* 시즌 → 오프시즌: 드래프트 순서 반영 */
  L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const cc = L.startUserPostGame(); cc.live.playToEnd(); L.finishUserPostGame(cc); } else L.simPostGame(); }
  L.startOffseason(); L.resignAll(); ok(L.pickYear() === D && S.off.year === D, '오프시즌 드래프트 전: 같은 드래프트');
  L.finishContracts(); const dr = L.buildDraft(), { st1 } = L._draftBase(), k = st1.indexOf('Eagles');
  ok(dr.order[k] === ai && dr.from[k] === 'Eagles' && dr.order.filter(t => t === ai).length === 12 && dr.order.filter(t => t === 'Eagles').length === 10 && dr.order.length === 110, '드래프트 순서: 양도한 1라운드는 키움이 지명');
  ok(!S.picks || !S.picks[D], '쓴 해 지명권 기록 정리'); ok(L.pickYear() === null && /진행 중/.test(L._ttEval(ai, [dom(L, 'Eagles')[3].id], [dom(L, ai)[3].id], 0, null).why || '') === false, '드래프트 중 지명권 연도 없음');
  ok(/진행 중/.test(L._pkRules(ai, [`pk:${D}:Eagles:2`], [dom(L, ai)[3].id])), '드래프트 중 지명권 거래 차단');
  L.draftAutoRest(); const x = dr.picks[k]; ok(x.team === ai && x.via === 'Eagles' && S.players[x.id].team === ai, '양도 지명권으로 키움이 지명(via 기록)');
  ok(L.pickYear() === D + 1 && L.picksOf('Eagles').length === 11, '드래프트 뒤: 다음 해 지명권 11장'); }
console.log('tradetalk tests ok', n);
