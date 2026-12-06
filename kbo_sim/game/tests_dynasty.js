/* 연속 우승(N연패)·왕조 서사: 1층 데이터의 KBO 최다 4연패(해태·삼성), 게임 우승으로 이어지는 연패 문구·뉴스·업적 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = League.create(base, 'Lions', 3), S = L.S;
const R0 = L.streakRecord(2027); ok(R0.n === 4 && R0.holders.length === 2 && R0.holders.some(h => h.name === '해태' && h.from === 1986) && R0.holders.some(h => h.name === '삼성' && h.from === 2011), '데이터 기준 KBO 최다 4연패(해태·삼성) ' + JSON.stringify(R0));
ok(L.titleStreak('Lions', 2026) === 1 && L.titleStreak('Lions', 2014) === 4, '삼성 2011~2014 4연패');
// 2027~2034 삼성 8연패(게임 기록) — 2026 실제 우승과 이어져 9연패
S.history = S.history || []; for (let y = 2027; y <= 2034; y++) S.history.push({ year: y, champion: 'Lions', runnerUp: 'Tigers', userTeam: 'Lions', userRank: 1, userRec: { w: 90, l: 50, d: 4 } });
ok(L.titleStreak('Lions', 2034) === 9, '2026 실제 + 게임 8회 = 9연패');
ok(/^2연패/.test(L.streakText('Lions', 2027, 2)), '2연패 문구');
ok(/KBO 최다 4연패.*1걸음/.test(L.streakText('Lions', 2028, 3)), '3연패: 최다까지 1걸음 ' + L.streakText('Lions', 2028, 3));
ok(/최다 연속 우승 타이/.test(L.streakText('Lions', 2029, 4)) && /해태 1986~1989/.test(L.streakText('Lions', 2029, 4)), '4연패 타이 ' + L.streakText('Lions', 2029, 4));
ok(/처음 가는 길.*신기록/.test(L.streakText('Lions', 2030, 5)), '5연패 신기록 ' + L.streakText('Lions', 2030, 5));
ok(/스스로 다시 쓰는/.test(L.streakText('Lions', 2034, 9)), '9연패');
S.phase = 'offseason'; S.year = 2034; const nar = L.clubNarrative('Lions').join(' '); ok(/9년 연속 우승/.test(nar) && /10연패에 도전/.test(nar), '구단 이야기에 연패 ' + nar.slice(0, 160));
ok(/KBO 최다 연속 우승\(9연패\) 보유 구단/.test(nar), '최다 기록 보유 구단');
ok(/9연패 중.*10연패.*KBO 최다 기록 경신/.test(L.clubGoalNote('Lions')), '시즌 목표 문구 ' + L.clubGoalNote('Lions'));
const T = L.clubNarrative('Tigers').join(' '); ok(/구단 역사의 왕조: 1986~1989년 4연패/.test(T), '해태 왕조 언급 ' + T.slice(0, 200));
ok(L._annalVerdict({ ps: '한국시리즈 우승', team: 'Lions', y: 2035, pre: 1, rank: 1 }, { ps: '한국시리즈 우승' }).startsWith('10연패'), '연감 한 줄 10연패');
// 업적: 감독 경력 우승이 이어지면 2연패·왕조·전설의 왕조
L.mgrCareer = () => ({ seasons: [2027, 2028, 2029, 2030, 2031].map(y => ({ y, t: 'Lions', rank: 1, champ: true })), w: 450, n: 5 }); S.achv = []; L._achvEval(); const got = S.achv.map(a => a.id);
ok(got.includes('rep2') && got.includes('rep3') && got.includes('recStreak'), '업적 ' + got.join(','));
console.log('dynasty tests ok', n);
