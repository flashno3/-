/* 구단 SNS(sns.js): 우리 구단 소식만·내부 소식 제외·원문 사실 유지·중복 없음·반응 수 고정·결정성·경기 무영향 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = (look) => { const L = League.create(base, 'Lions', 6); L.setMgrBg('star'); L.faAdvance(75); L.closeFA(); for (let i = 0; i < 6; i++) { L.advance(5, false, false); if (look) L.snsFeed(); } return L; };
const A = mk(true), B = mk(false), S = A.S, ps = A.snsFeed(200);
ok(ps.length > 10, '게시물 생성 ' + ps.length); ok(new Set(ps.map(p => p.id)).size === ps.length, '중복 없음');
ok(JSON.stringify(S.results) === JSON.stringify(B.S.results) && JSON.stringify(S.stats) === JSON.stringify(B.S.stats), 'SNS 열람 여부와 무관하게 경기 결과 동일');
ok(JSON.stringify(ps) === JSON.stringify(B.snsFeed(200)), '같은 시드 = 같은 게시물·반응 수');
ok(ps.some(p => p.kind === 'hello'), '감독 취임 게시물');
ok(ps.every(p => !/스태프 회의|라인업 자동|자동 대체|분위기:|권고|위임/.test(p.text)), '내부 소식은 올리지 않음');
const games = ps.filter(p => ['win', 'loss', 'draw', 'walk'].includes(p.kind)); ok(games.length > 5, '경기 게시물');
const mine = S.results.filter(r => r.user); ok(games.length <= mine.length, '경기 게시물 ≤ 우리 경기 수');
for (const g of games.slice(0, 10)) { const m = g.text.match(/(\S+)전 (\d+):(\d+)/); ok(!!m, '스코어 형식');
  const src = S.news.find(x => x.text.includes(`${m[1]}전 ${m[2]}:${m[3]}`)); if (src) { const tail = src.text.split(' — ')[1]; if (tail) ok(g.text.includes(tail), '수훈 줄 그대로 ' + tail); ok((g.kind === 'loss') === / 패/.test(src.text), '승패 일치'); } }
ok(ps.every(p => p.likes >= 1 && p.cm >= 0 && p.fol > 0), '반응 수 범위');
// 반응 수는 게시 시점 고정: 팬층이 바뀌어도 기존 게시물 수치 그대로, 팔로워만 바뀜
const snap = JSON.stringify(A.snsFeed(200)), f0 = A.snsFollowers(); A.fanBase().c += 10; ok(A.snsFollowers() === f0 + 30000, '팔로워 = 팬층 계산'); ok(JSON.stringify(A.snsFeed(200)) === snap, '기존 게시물 수치 고정');
// 저장·불러오기 후 이어서 중복 없이
const L2 = League.load(A.save()); const n0 = L2.snsFeed(200).length; L2.snsSync(); ok(L2.snsFeed(200).length === n0, '재동기화해도 중복 없음'); L2.advance(3, false, false); ok(new Set(L2.snsFeed(200).map(p => p.id)).size === L2.snsFeed(200).length, '이어 진행 후에도 중복 없음');
// 파서: 다른 구단 소식·실제 FA 이적 소식은 올리지 않음
ok(A._snsFrom({ text: '구단 간 트레이드: 두산 김민석 ↔ 키움 최주환' }) === null && A._snsFrom({ text: 'FA 이적(실제 계약): 홍창기 LG→KIA' }) === null, '다른 구단 소식 제외');
ok(A._snsFrom({ text: 'KT전 10:9 승 — 이진용 1안타' }).kind === 'win' && A._snsFrom({ text: '[달빛 시리즈] KIA전 4:12 패 (3연패) — 전병우 2안타' }).kind === 'loss', '경기 줄 파싱');
console.log(`구단 SNS 테스트 통과 (${n}개 확인)`);
