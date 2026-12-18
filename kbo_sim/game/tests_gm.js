/* 단장 위임: 기본(위임 없음)은 결과 동일 · 전부 위임하면 외국인 3+아시아쿼터 1·로스터 한도/최소 인원·보고서 ·
 *  단장은 감독이 보는 정보(가상 외국인은 스카우트 추정 fEst)로 고른다 · 재계약 판단은 기준선 규칙과 일치 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const season = (L) => { const S = L.S; L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); } };
const offseason = (L) => { L.startOffseason(); L.finishContracts(); L.buildDraft(); if (L.S.off.draft && L.S.off.draft.pick < L.S.off.draft.order.length) L.draftAutoRest(); L.finishDraft(); L.openFAMarket(); L.closeFA(); L.startNewSeason(); };
const sig = L => Object.keys(L.S.teams).map(t => t + ':' + L.S.teams[t].ids.slice().sort().join(',')).join('|');
// 1) 위임하지 않으면 그대로(설정 객체를 만들어도 분야가 꺼져 있으면 동일)
{ const A = League.create(base, 'Wiz', 5), B = League.create(base, 'Wiz', 5); B.setGm('style', 'win');
  for (const L of [A, B]) { L.faAdvance(75); L.closeFA(); season(L); L.startOffseason(); L.resignAll(); L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.openFAMarket(); L.closeFA(); L.startNewSeason(); }
  ok(sig(A) === sig(B) && !B.gmReport(), '위임 없음: 로스터 결과 동일·보고서 없음'); }
// 2) 전부 위임
{ const L = League.create(base, 'Wiz', 6), S = L.S; for (const k of ['resign', 'foreign', 'fa', 'draft', 'roster', 'active']) L.setGm(k, true);
  L.faAdvance(75); L.closeFA(); season(L);
  L.startOffseason(); const rep = L.gmReport(), items = rep ? rep.items : [];
  ok(items.filter(x => x.area === 'resign' || x.area === 'foreign').length >= 1, '재계약·외국인 판단 기록 ' + items.length);
  ok(S.off.rep.expiring.filter(id => !S.players[id].foreign).every(id => items.some(x => x.area === 'resign' && x.text.startsWith(S.players[id].ko))), '재계약하지 않고 남은 국내 만료 선수는 모두 이유와 함께 기록');
  ok(S.draft && S.draft.done && S.draft.picks.filter(x => x.team === 'Wiz').length === 11, '시즌 중 드래프트 자동 지명 완료(단장 위임)'); L.finishContracts(); L.buildDraft(); ok(S.off.draft.joined && S.off.draft.pick >= S.off.draft.order.length, '오프시즌 신인 입단'); L.finishDraft();
  L.openFAMarket(); L.closeFA();
  const F = L.foreignOf('Wiz'); ok(F.filter(p => !p.aq).length === 3 && F.filter(p => p.aq).length === 1, `외국인 3 + 아시아쿼터 1 (${F.length})`);
  ok(S.teams.Wiz.ids.length <= 130 && L.players('Wiz').filter(p => p.type === 'B').length >= 24 && L.players('Wiz').filter(p => p.type === 'P').length >= 26, '로스터 한도·최소 인원');
  ok(L.gmReport().items.some(x => x.area === 'draft') && L.gmReport().items.some(x => x.area === 'foreign'), '보고서: 드래프트·외국인');
  L.startNewSeason(); ok(L.S.year === 2028, '다음 시즌 진행');
  { const top = L.players('Wiz').filter(p => !L.isInj(p)).sort((a, b) => L.ovr(b) - L.ovr(a)).slice(0, 20); ok(top.filter(p => p.active).length >= 18, `개막 1군 재편: 전력 상위 20명 중 1군 ${top.filter(p => p.active).length}명`); ok(L.gmReport(2028).items.some(x => x.area === 'active'), '보고서: 1군 재편'); } }
// 3) 감독이 보는 정보로 판단: 가상 외국인 후보의 추정치를 뒤집으면 단장은 추정치가 높은 쪽을 고른다(실제 능력 아님)
{ const L = League.create(base, 'Wiz', 7), S = L.S; L.setGm('foreign', true); L.faAdvance(75); L.closeFA();
  for (const p of L.foreignOf('Wiz').filter(x => !x.aq).slice(0, 1)) { S.teams.Wiz.ids = S.teams.Wiz.ids.filter(x => x !== p.id); p.team = 'FA'; S.fa.push(p.id); }
  S.faMkt = { day: 0, bids: {}, pend: {}, closed: false }; L.faRoom = () => 999;
  const cands = L.faList().filter(x => x.foreign && !x.aq && L.foreignOK('Wiz', x) && L.hiddenForeign(x)); ok(cands.length >= 2, '가상 외국인 후보 ' + cands.length);
  const worst = cands.slice().sort((a, b) => L.ovr(a) - L.ovr(b))[0], fe = L.fEst.bind(L); L.fEst = p => p === worst ? { exact: false, o: 99, sd: 3, n: 1, conf: '높음' } : Object.assign({}, fe(p), { o: 10 });
  L._gmForeignFill(); ok(worst.team === 'Wiz' || !!(L.fbMine && L.fbMine(worst.id)), `실제 능력이 가장 낮아도 추정치가 가장 높은 후보에게 영입·제시(${worst.ko} OVR ${L.ovr(worst)})`); }
// 4) V329 외국인 재계약 기준: 같은 등급(일반/아시아쿼터) 다른 구단 평균 − 2(균형) — 두 등급을 섞지 않는다
{ const L = League.create(base, 'Wiz', 9), S = L.S; L.setGm('foreign', true); L.setGm('style', 'bal'); L.faAdvance(75); L.closeFA(); const t = S.userTeam, mine = L.foreignOf(t); ok(mine.some(p => p.aq) && mine.some(p => !p.aq), '일반·AQ 보유');
  const avg = aq => { const a = []; for (const u of Object.keys(S.teams)) if (u !== t) for (const p of L.foreignOf(u)) if (!!p.aq === aq) a.push(L.ovr(p)); return a.reduce((x, y) => x + y, 0) / a.length; };
  const calls = []; L.resign = id => { calls.push(id); return null; }; S.off = { rep: { expiring: mine.map(p => p.id) } }; L._gmResign();
  for (const p of mine) { const need = avg(!!p.aq) - 2, cap = L.foreignCap(p, t), want = L.ovr(p) >= need && L.askSalary(p) <= cap + 1e-9 && p.age <= 35; ok(calls.includes(p.id) === want, `${p.aq ? 'AQ' : '일반'} ${p.ko} OVR ${L.ovr(p)} 기준 ${need.toFixed(1)} → ${want ? '재계약' : '교체'}`); }
  ok(avg(true) < avg(false) - 5, `AQ 평균 ${avg(true).toFixed(1)} < 일반 평균 ${avg(false).toFixed(1)}(섞으면 AQ 기준이 과도)`); S.off = null; }
// 5) V329 보수적 선택: 추정치가 같으면 오차가 작은 후보, 추정치 − 0.5 × 오차 순
{ const L = League.create(base, 'Wiz', 7), S = L.S; L.setGm('foreign', true); L.faAdvance(75); L.closeFA();
  for (const p of L.foreignOf('Wiz').filter(x => !x.aq).slice(0, 1)) { S.teams.Wiz.ids = S.teams.Wiz.ids.filter(x => x !== p.id); p.team = 'FA'; S.fa.push(p.id); }
  S.faMkt = { day: 0, bids: {}, pend: {}, closed: false }; L.faRoom = () => 999;
  const cands = L.faList().filter(x => x.foreign && !x.aq && L.foreignOK('Wiz', x) && L.hiddenForeign(x) && L.foreignSignable(x, 'Wiz')); ok(cands.length >= 2, '후보 2명 이상');
  const [a, b] = cands, fe = L.fEst.bind(L); L.fEst = p => p === a ? { exact: false, o: 80, sd: 6, n: 0 } : p === b ? { exact: false, o: 78, sd: 1, n: 5 } : Object.assign({}, fe(p), { o: 10, sd: 1 });
  L._gmForeignFill(); ok(b.team === 'Wiz' || !!(L.fbMine && L.fbMine(b.id)), '80±6(→77) 대신 78±1(→77.5) 선택'); ok(!(a.team === 'Wiz' || (L.fbMine && L.fbMine(a.id))), '오차 큰 후보 제외'); }
console.log('gm tests ok', n);
