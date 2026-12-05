/* 가상 선수 정체성: 실제 선수에게는 지명 기록·별명이 붙지 않음 · 지명 기록 = 드래프트 결과 · 라이벌 대칭 · 별명·세대 평가 규칙 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = League.create(base, 'Eagles', 5), S = L.S; L.faAdvance(75); L.closeFA();
ok(Object.values(S.players).filter(p => p.kid || p.draft).every(p => !L.isVirtual(p)), '실제 선수·실제 2027 지명자는 가상 아님');
L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
L.startOffseason(); L.finishContracts(); L.buildDraft(); L.draftAutoRest(); const picks = S.off.draft.picks.slice(); L.finishDraft();
// 1) 지명 기록 = 드래프트 결과
for (const x of picks) { const p = S.players[x.id]; if (!p || !L.isVirtual(p)) continue; ok(p.dr && p.dr.pick === x.pick && p.dr.t === x.team && p.dr.rd === Math.ceil(x.pick / 10) && p.dr.y === S.year, `${p.ko} 지명 기록 ${JSON.stringify(p.dr)} = ${x.pick}순위 ${x.team}`); }
const C = L.classes()[S.year]; ok(C && C.ids.length === picks.filter(x => L.isVirtual(S.players[x.id])).length, '세대 명단 = 가상 지명자 ' + (C && C.ids.length));
ok((S.lgnews || []).some(x => x.cat === '드래프트' && /전체 1순위/.test(x.head)), '전체 1순위 소식');
const rv = Object.values(S.players).filter(p => p.rv); ok(rv.every(p => S.players[p.rv] && S.players[p.rv].rv === p.id && S.players[p.rv].dr.sch !== p.dr.sch && p.dr.rd === 1), '라이벌: 대칭·다른 학교·1라운드 ' + rv.length);
ok(Object.values(S.players).filter(p => p.kid || p.draft).every(p => !p.dr && !p.nick && !p.rv), '실제 선수에게 지명 기록·별명·라이벌 없음');
// 2) 별명 규칙(시즌 가치를 직접 넣어 판정)
L.finishFA(); L.startNewSeason(); const y = S.year, vs = C.ids.map(id => S.players[id]).filter(Boolean);
const a = vs.find(p => p.dr.rd >= 5), b = vs.find(p => p.dr.pick <= 3);
for (const p of vs) p.lwy = {}; a.lwy[y] = 3.4; b.lwy[y] = 2.6; S.phase = 'regular'; const out = L._idSeason();
ok(b.nick === '괴물 신인', '1년차 2.4 이상 → 괴물 신인 ' + b.nick); ok(a.nick === `${a.dr.rd}라운드 신화` || a.nick === '괴물 신인', '하위 라운드 3.0 이상 → 신화/괴물 신인 ' + a.nick);
ok(out.filter(x => x.k === 'nick').length >= 2, '별명 소식');
// 3) 세대 평가: 다른 세대 2개 이상, 최고 + 중간값 1.25배 → 황금 세대
const Cs = L.classes(); for (const [yy, w] of [[y - 5, 2], [y - 4, 3], [y - 3, 9]]) Cs[yy] = { y: yy, ids: [], w: { 1: w, 2: w, 3: w }, reg: {}, tag: null, tags: [] };
for (const yy of [y - 5, y - 4]) Cs[yy].w = { 1: Cs[yy].w[1], 2: Cs[yy].w[2], 3: Cs[yy].w[3], 4: 1, 5: 1 };
const o2 = L._idSeason(); ok(Cs[y - 3].tag === '황금 세대', '황금 세대 판정 ' + Cs[y - 3].tag + ' ' + JSON.stringify(o2.filter(x => x.k === 'class').map(x => x.txt)));
// 4) 화면용
const id = L.identityOf(b); ok(id && id.dr.pick === b.dr.pick && id.nick === b.nick && id.cls && id.cls.n === vs.length, '선수 정체성 정보'); ok(L.identityOf(Object.values(S.players).find(p => p.kid)) === null, '실제 선수는 정체성 정보 없음');
ok(L.classList().length >= 4, '세대 목록 ' + L.classList().length);
console.log('identity tests ok', n);
