/* 구단 전력 변화 분해: node game/tools/team_flow.js <내 팀> <비교 AI 팀> <시즌 수> <시드> [gm]
 *  시즌 사이(개막 → 다음 개막) 1군 상위 26명 평균 OVR 변화를 ① 남은 선수 성장·노화 ② 떠난 선수 ③ 새로 온 선수(경로별)로 나눈다 */
const fs = require('fs'); const { League } = require(__dirname + '/../src/league.js'); require(__dirname + '/../src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/../src/gamedata.json'));
const [T, C, N0, SD, MODE] = process.argv.slice(2), N = +N0 || 5; const L = League.create(base, T, +SD || 5), S = L.S;
if (MODE === 'gm') { for (const k of ['resign', 'foreign', 'fa', 'draft', 'roster', 'active']) L.setGm(k, true); }
L.faAdvance(75); L.closeFA();
const snap = t => Object.fromEntries(L.players(t).map(p => [p.id, { o: L.ovr(p), how: p.myFrom ? p.myFrom.how : null, age: p.age, foreign: !!p.foreign, rookie: p.rookie }]));
const top = (t, set) => { const a = Object.values(set).map(x => x.o).sort((x, y) => y - x).slice(0, 26); return a.reduce((x, y) => x + y, 0) / a.length; };
for (let y = 0; y < N; y++) {
  const s0 = { [T]: snap(T), [C]: snap(C) };
  L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
  L.startOffseason(); L.finishContracts(); L.buildDraft(); if (S.off.draft.pick < S.off.draft.order.length) L.draftAutoRest(); L.finishDraft(); L.openFAMarket(); L.closeFA(); L.startNewSeason();
  for (const t of [T, C]) {
    const a = s0[t], b = snap(t), stay = Object.keys(b).filter(id => a[id]), gone = Object.keys(a).filter(id => !b[id]), come = Object.keys(b).filter(id => !a[id]);
    const top26 = (ids, src) => ids.map(id => src[id].o).sort((x, y) => y - x);
    const aTop = top26(Object.keys(a), a).slice(0, 26), bTop = top26(Object.keys(b), b).slice(0, 26), cut0 = aTop[25], cut1 = bTop[25];
    const growth = stay.reduce((s, id) => s + (b[id].o - a[id].o), 0) / Math.max(1, stay.length);
    const goneTop = gone.filter(id => a[id].o >= cut0), comeTop = come.filter(id => b[id].o >= cut1);
    const kind = id => { const p = S.players[id]; return p.foreign ? (p.aq ? 'AQ' : '외국인') : p.rookie && p.rookie >= S.year - 1 ? '신인' : '국내 영입'; };
    console.log(`${S.year - 1}→${S.year} ${t === T ? '[내 팀]' : '[AI]'} ${t} 상위26 ${top(t, a).toFixed(1)}→${top(t, b).toFixed(1)} · 남은 선수 평균 성장 ${growth >= 0 ? '+' : ''}${growth.toFixed(2)} · 떠난 주전급 ${goneTop.length}명(${goneTop.map(id => S.players[id] ? S.players[id].ko + a[id].o : '은퇴' + a[id].o).join(',')}) · 온 주전급 ${comeTop.length}명(${comeTop.map(id => S.players[id].ko + b[id].o + '/' + kind(id)).join(',')}) · 인원 ${Object.keys(a).length}→${Object.keys(b).length}`);
  }
}
