/* P0(조사 자동 처리·운영 기록 분리) · P1(경기의 판돈: 순위 싸움·승차·매직넘버·상대 전적·연승연패·기록 임박) */
const fs = require('fs'), assert = require('assert'); const { League, josaFix: J } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
// --- 조사
const cases = [['강민호은(는)', '강민호는'], ['이호성이(가)', '이호성이'], ['삼성(으)로', '삼성으로'], ['서울(으)로', '서울로'], ['<b>강민호</b>을(를)', '<b>강민호</b>를'], ['김지찬(25세)이(가)', '김지찬(25세)이'], ['KT와(과)', 'KT와'], ['NC과(와)', 'NC와'], ['SSG이(가)', 'SSG가'], ['LG(으)로', 'LG로'], ['2명이(가)', '2명이'], ['3명이(가)', '3명이'], ['10억을(를)', '10억을'], ['5회말(으)로', '5회말로'], ['디아즈와(과)', '디아즈와'], ['양창섭과(와)', '양창섭과'], ['조사 없음(괄호)', '조사 없음(괄호)']];
for (const [a, b] of cases) ok(J(a) === b, `조사 ${a} → ${J(a)} (기대 ${b})`);
// --- 시뮬레이션
const L = League.create(base, 'Lions', 7), S = L.S; L.faAdvance(75); L.closeFA();
const days = S.schedule.length; L.advance(days - 1, false);
const PH = /은\(는\)|이\(가\)|을\(를\)|과\(와\)|와\(과\)|\(으\)로/;
ok(S.news.every(x => x.j), '모든 소식이 정리됨(j)');
ok(!S.news.some(x => PH.test(x.text)), '소식에 조사 자리표시 없음: ' + (S.news.find(x => PH.test(x.text)) || {}).text);
const ops = L.newsOps(), story = L.newsStory();
ok(ops.length + story.length === S.news.length, '운영 기록 + 이야기 = 전체');
ok(ops.every(x => /^(자동 대체:|로테이션 자동 보정|라인업 자동 보정)|전력분석: 평소대로|지켜봅니다|평소대로|예정대로|그대로 둡니다|하지 않았습니다|교착|어느 쪽으로도 기울지/.test(x.text) || x.op === 1), '운영 기록 분류 근거');
ok(!story.some(x => /^(자동 대체:|로테이션 자동 보정|라인업 자동 보정)/.test(x.text)), '이야기 목록에 자동 보정 로그 없음');
// --- 상대 전적·일정
const T = Object.keys(S.teams), u = 'Lions';
for (const o of T) if (o !== u) { const se = L.seriesOf(u, o); ok(se.tot === 16, `${o} 맞대결 16경기(일정 기준) ${se.tot}`); const re = S.results.filter(r => (r.home === u && r.away === o) || (r.home === o && r.away === u)); const w = re.filter(r => (r.home === u ? r.rh > r.ra : r.ra > r.rh)).length, l = re.filter(r => (r.home === u ? r.rh < r.ra : r.ra < r.rh)).length; ok(se.w === w && se.l === l, `${o} 상대 전적 = 결과 집계 ${se.w}-${se.l} vs ${w}-${l}`); }
// --- 연승·연패: 결과에서 직접 계산한 값과 일치
for (const t of T) { const g = S.results.filter(x => x.home === t || x.away === t), r = x => { const a = x.home === t ? x.rh : x.ra, b = x.home === t ? x.ra : x.rh; return a === b ? 'D' : a > b ? 'W' : 'L'; }; let k = r(g[g.length - 1]), m = 0; if (k !== 'D') for (let i = g.length - 1; i >= 0 && r(g[i]) === k; i--) m++; const s = L.teamStreak(t); ok(k === 'D' ? s.n === 0 : (s.k === k && s.n === m), `${t} 연속 ${k}${m} vs ${s.k}${s.n}`); }
// --- 판돈 목록: 막판 경기 기준
const rd = S.schedule[S.day] || []; const g = rd.find(x => x[0] === u || x[1] === u);
if (g) {
  const opp = g[0] === u ? g[1] : g[0], sk = L.stakes(u, opp), st = L.standings(), A = st.find(x => x.team === u), B = st.find(x => x.team === opp);
  ok(sk.some(x => x.k === 'rank'), '기본 순위 줄');
  ok(sk.every((x, i) => i === 0 || sk[i - 1].imp >= x.imp), '중요도 순 정렬');
  const race = L.raceGame(u, opp); ok(!!race === sk.some(x => x.k === 'race'), '5위 싸움 표시 = raceGame');
  const mg = L.magicNumber(u) || []; ok(mg.length === sk.filter(x => x.k === 'magic').length, '매직넘버 줄 수 일치');
  for (const m of mg) ok(sk.some(x => x.k === 'magic' && x.txt.includes(`${m.t} ${m.n}`)), '매직넘버 값 그대로');
  for (const x of sk.filter(x => x.k === 'record')) ok(/까지 [1-8]$/.test(x.txt), '기록 임박 남은 수 ≤ 기준 ' + x.txt);
}
// --- 경기 뒤 기사: 꼬리표는 맞대결 승차 계산과 일치
const arts = (S.lgnews || []).filter(x => x.cat === '경기' && x.y === S.year);
const tagged = arts.filter(x => /^\[(5위 싸움|선두 다툼)\]/.test(x.head));
for (const a of tagged) ok(/맞대결에서 이긴 .+(앞섰다|없앴다|좁혔다|벌렸다)\./.test(a.body), '꼬리표 기사에 승차 문장 ' + a.body.slice(0, 120));
const anyStake = arts.filter(x => /맞대결에서 이긴|우세를 확정|연패에서 벗어났다|연승 행진은 여기서 멈췄다|상대 전적은/.test(x.body));
console.log(`기사 ${arts.length} · 판돈 문장 ${anyStake.length} (${(anyStake.length / Math.max(1, arts.length) * 100).toFixed(0)}%) · 꼬리표 ${tagged.length} · 소식 ${S.news.length} 중 운영 기록 ${ops.length}`);
// --- _stakeAfter 승차 산술: 이긴 팀 기준 이전 승차 = 이후 − 1
{ const r = S.results.filter(x => x.rh !== x.ra).slice(-1)[0], w = r.rh > r.ra ? r.home : r.away, l = w === r.home ? r.away : r.home, st = L.standings(), A = st.find(x => x.team === w), B = st.find(x => x.team === l); const after = ((A.w - B.w) - (A.l - B.l)) / 2; const res = L._stakeAfter(r, { win: w, lose: l }); if (res && res.tag) { const want = after - 1 < 0 ? (after > 0 ? '앞섰다' : after === 0 ? '없앴다' : '좁혔다') : '벌렸다'; ok(res.lines[0].includes(want), '승차 방향 ' + res.lines[0]); } n++; }
console.log('stakes tests ok', n);
