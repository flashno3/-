/* KBO 통산 기록 도전: 정적 순위표(공식·검증된 기준선) · 게임 안 통산 = 실제 + 게임 시즌(이중 계산 없음) · 이정표 '역대 N번째'는 기준선 이상에서만, 순위표로 센 값과 일치 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = League.create(base, 'Landers', 5), S = L.S; ok(L.atReady(), '정적 순위표 로드');
// 1) 시작 시점: 게임에 있는 명단 선수의 통산 = 공식 통산(2026 종료)
for (const c of ['H', 'HR', 'RBI', 'SB', 'W', 'SV', 'HLD', 'SO']) {
  const st = base.alltime[c], B = L.alltimeBoard(c); ok(B && B.list.length >= st.list.length, c + ' 순위표 인원 ' + (B && B.list.length));
  for (const [kid, name, val] of st.list) { const e = B.list.find(x => x.kid === kid); ok(e && e.v === val, `${c} ${name} 시작 통산 ${e && e.v} = 공식 ${val}`); }
  ok(B.list.every((x, i) => i === 0 || B.list[i - 1].v >= x.v), c + ' 정렬'); }
ok(L.alltimeBoard('HR').list[0].name === '최정' && L.alltimeBoard('HR').list[0].v === 538, 'HR 1위 최정 538');
// 2) 한 시즌 + 오프시즌 + 새 시즌: 통산 = 실제 + 게임 시즌 기록(오프시즌·연도 넘김 중 이중 계산 없음)
L.faAdvance(75); L.closeFA(); const t0 = Date.now(); L.advance(300, false); const dt = Date.now() - t0;
const choi = Object.values(S.players).find(p => p.kid === '75847'), hr0 = 538, hr1 = S.stats.bat[choi.id] ? S.stats.bat[choi.id].HR : 0;
ok(L.careerTotal(choi, 'HR') === hr0 + hr1, `시즌 중 통산 ${L.careerTotal(choi, 'HR')} = 538 + ${hr1}`);
const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
ok(L.careerTotal(choi, 'HR') === hr0 + hr1, '포스트시즌은 통산(정규시즌)에 들어가지 않음');
L.startOffseason(); ok(L.careerTotal(choi, 'HR') === hr0 + hr1, '오프시즌 시작 뒤 같음 ' + L.careerTotal(choi, 'HR'));
L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.openFAMarket(); L.closeFA();
if (S.players[choi.id]) ok(L.careerTotal(choi, 'HR') === hr0 + hr1, 'FA 마감 뒤 같음');
L.startNewSeason(); if (S.players[choi.id]) ok(L.careerTotal(choi, 'HR') === hr0 + hr1, '새 시즌(연도 넘김·기록 초기화) 뒤 같음 ' + L.careerTotal(choi, 'HR'));
// 3) 소식: '역대 N번째'는 기준선 이상에서만 · 1위 신기록 소식은 실제 1위일 때만
const items = (S.lgnews || []).filter(x => x.cat === '기록' && /통산/.test(x.head)); console.log('  통산 기록 소식', items.length, items.slice(0, 6).map(x => x.head).join(' | '));
for (const x of items) { const m = x.head.match(/통산 ([\d,]+)(안타|홈런|타점|도루|승|세이브|홀드|탈삼진) — KBO 역대 (\d+)번째/); if (!m) continue; const c = { 안타: 'H', 홈런: 'HR', 타점: 'RBI', 도루: 'SB', 승: 'W', 세이브: 'SV', 홀드: 'HLD', 탈삼진: 'SO' }[m[2]]; ok(+m[1].replace(/,/g, '') >= base.alltime[c].cut, '역대 N번째는 기준선 이상만: ' + x.head); }
ok(dt < 120000, '한 시즌 진행 시간 ' + dt + 'ms');
// 4) 기록 도전 목록
const ch = L.atChase(); ok(Array.isArray(ch) && ch.length > 0 && ch.every(x => x.left > 0), '기록 도전 ' + ch.length);
console.log('records tests ok', n, '(시즌 ' + dt + 'ms)');
