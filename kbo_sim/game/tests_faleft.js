/* FA 시장 마감 뒤 미계약 선수: 사라지지 않고 '미계약 FA'로 남는다(시즌 중 계약 가능) · 마감 소식 기사 ·
 *  은퇴는 시즌 종료 때 은퇴 판정으로만 · 한 시즌을 넘긴 미계약 FA는 전년도 FA 등급(보상) 해제(⚠ 가정) */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = League.create(base, 'Eagles', 3), S = L.S; L.faAdvance(75);
const before = L.faList().map(p => p.id), real = before.filter(id => !S.players[id].virtual && !S.players[id].pool27);
L.closeFA();
ok(before.every(id => S.players[id] && ['FA'].concat(Object.keys(S.teams)).includes(S.players[id].team)), '마감 때 은퇴·삭제(RET)된 선수 없음 — FA로 남거나 계약');
const left = real.filter(id => S.players[id].team === 'FA'); ok(left.length >= 10, '미계약 실제 선수 ' + left.length);
ok(L.faList().length === S.fa.length && S.fa.every(id => S.players[id].team === 'FA'), 'FA 목록 정합');
ok(L.lgNewsList({ cat: 'FA' }).some(x => /FA 시장 마감 — 미계약 \d+명/.test(x.head)), '마감 소식 기사');
// 시즌 중 계약: 예산 안의 미계약 선수 1명과 계약 가능
{ const cheap = left.map(id => S.players[id]).filter(p => !p.foreign).sort((a, b) => L.askSalary(a) - L.askSalary(b))[0], e = L.signFA(cheap.id);
  ok(!e && cheap.team === S.userTeam, `시즌 중 미계약 FA 계약: ${cheap.ko} ${e || ''}`); }
// 한 시즌 뒤: 미계약 FA의 전년도 등급 해제, 은퇴는 시즌 종료 판정으로만(마감 때 아님)
const graded = left.filter(id => S.players[id].team === 'FA' && S.players[id].faInfo && S.players[id].faInfo.grade);
L.advance(400, false); L.startOffseason();   /* 시즌 끝까지(우천 순연으로 경기일이 144보다 길 수 있다) */
ok(graded.every(id => !S.players[id] || S.players[id].team !== 'FA' || !S.players[id].faInfo.grade), '한 시즌 넘긴 미계약 FA: 전년도 등급 해제');
ok(graded.filter(id => S.players[id] && S.players[id].team === 'FA').every(id => S.players[id].faInfo.staleGrade), '해제한 등급은 staleGrade로 기록');
console.log('faleft tests ok', n, '(미계약', left.length, '· 등급 보유', graded.length + ')');
