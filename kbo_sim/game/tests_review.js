/* 경기 리뷰 기사(리그 뉴스 '경기'): 기록과 모순 없는 기사 —
 *  우리 팀 경기는 빠짐없이 기사 · 스코어 줄 = 실제 결과 · 승리 투수는 이긴 팀 · 수훈 선수 기록 줄 = 박스(엔진 경기별 기록) ·
 *  홈런 없는 선수에게 홈런 문구·코멘트 없음 · 끝내기 주인공 이름은 경기 기록으로 확인될 때만 · 코멘트·팬 반응은 '(가상)' 표시용 데이터 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = League.create(base, 'Eagles', 6), S = L.S; L.faAdvance(75); L.closeFA();
// 리뷰 함수에 들어가는 경기 데이터를 가로채 기사와 대조
const seen = []; const orig = L._gameArticle.bind(L); L._gameArticle = o => { const a = orig(o); seen.push({ o, a, heroTeam: a.hero && S.players[a.hero] ? S.players[a.hero].team : null, wTeam: o.dec && o.dec.W && S.players[o.dec.W] ? S.players[o.dec.W].team : null }); return a; };   /* 소속은 기사 시점 기준(이후 트레이드 가능) */
L.advance(30, false);
const KO0 = { Eagles: '한화', Twins: 'LG', Landers: 'SSG', Bears: '두산', Heroes: '키움', Wiz: 'KT', Dinos: 'NC', Giants: '롯데', Lions: '삼성', Tigers: 'KIA' };
const mine = S.results.filter(r => r.home === 'Eagles' || r.away === 'Eagles'), news = L.lgNewsList({ cat: '경기' });
ok(mine.length >= 25 && mine.every(r => news.some(x => x.y === S.year && x.d === r.day && x.sc && x.sc[0] === r.away && x.sc[2] === r.home)), `우리 팀 경기 ${mine.length}개 모두 기사`);
ok(news.every(x => S.results.some(r => r.day === x.d && r.home === x.sc[2] && r.away === x.sc[0] && r.rh === x.sc[3] && r.ra === x.sc[1])), '스코어 줄 = 실제 결과');
ok(seen.length >= mine.length && seen.length <= 30 * 3 + 5, `기사 수: 우리 경기 + 하루 빅매치 최대 2 (${seen.length})`);
for (const { o, a, heroTeam, wTeam } of seen) {
  ok(!/undefined|NaN|null/.test(a.head + a.body), `오류 문자열 없음: ${a.head} ${a.body}`);
  if (o.rh === o.ra) continue; const win = o.rh > o.ra ? o.home : o.away, d = o.dec || {};
  if (d.W) ok(wTeam === win || !S.players[d.W], `승리 투수는 이긴 팀(기사 시점 소속 — 이후 트레이드 가능) ${a.head}`);
  if (a.hero) { const p = S.players[a.hero], b = o.box.bat[a.hero], h = (b['1B'] || 0) + (b['2B'] || 0) + (b['3B'] || 0) + (b.HR || 0), ab = (b.PA || 0) - (b.BB || 0) - (b.HBP || 0) - (b.SF || 0);
    ok(heroTeam === win, '수훈 선수는 이긴 팀(기사 시점 소속)'); ok(a.body.includes(`${ab}타수 ${h}안타`), `수훈 기록 줄 = 박스: ${a.body.slice(0, 120)}`);
    if (!b.HR) ok(!/홈런/.test(a.body.split(p.ko)[1] || '') || /\d+점 홈런/.test(a.body) === false, `홈런 없는 수훈 선수에게 홈런 문구 없음: ${a.body}`);
    const q = (a.quotes || []).find(x => x.who === p.ko); if (q && !b.HR) ok(!/넘어간|넘어갈|홈런/.test(q.text), `홈런 없는 선수 코멘트에 홈런 내용 없음: ${q.text}`); }
  if (a.st.walk && !o.walkBy) ok(!/^[^,]+, 끝내기로/.test(a.head) && !/의 끝내기로/.test(a.body), `끝내기 주인공 미확인 경기는 이름 없음: ${a.head}`);
  ok((a.quotes || []).every(q => q.who && q.text), '코멘트 형식');
}
ok(seen.some(x => x.a.st.kind !== 'normal'), '여러 기사 유형(역전·완봉·연장 등)');
// 저장·불러오기 뒤에도 기사(코멘트 포함) 유지
{ const L2 = League.load(L.save()); const a = L2.lgNewsList({ cat: '경기' })[0]; ok(a && a.q && a.sc, '저장 뒤 유지'); }
console.log('review tests ok', n, '(기사', seen.length + ')');
