/* 포지션 변경 훈련 + 과거 수비 경험 데이터 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
/* 1) 데이터: 과거 수비 경험(2020~2025) — 주 포지션 외 위치만 올라가고 15 이상이면 수비 기록이 있다 */
const csv = fs.readFileSync(__dirname + '/data/kbo_defense_2020_2026.csv', 'utf8').split('\n').filter(l => /^20\d\d,/.test(l)).map(l => l.split(','));
const kj = base.players.find(p => p.ko === '김지찬'); ok(kj && kj.pos === 'CF' && kj.gs['2B'] >= 15 && kj.gs.SS >= 15, '김지찬 2루·유격 경험 반영');
const MAP = { 포수: 'C', '1루수': '1B', '2루수': '2B', '3루수': '3B', 유격수: 'SS', 좌익수: 'LF', 중견수: 'CF', 우익수: 'RF' };
for (const p of base.players.filter(p => p.type === 'B' && p.kid && !p.posSrc && p.src !== 'F')) {
  for (const q in p.gs) if (p.gs[q] >= 15) ok(p.fr[q] || q === p.pos, `${p.ko} ${q} 수비 기록`);
  const g26 = {}; for (const r of csv) if (r[2] === String(p.kid) && r[0] === '2026' && MAP[r[4]]) g26[MAP[r[4]]] = +r[6];
  for (const q in p.gs) if (q !== p.pos) ok(p.gs[q] >= (g26[q] || 0), `${p.ko} ${q} 2026 선발 이상`);
}
/* 2) 훈련 */
const L = League.create(base, 'Lions', 7), S = L.S; L.faAdvance(75); L.closeFA();
const me = L.players('Lions').filter(p => p.type === 'B'), lim = L.posTrainLimit(); ok(lim >= 2 && lim <= 4, '동시 인원 2~4');
const a = me.find(p => p.pos === 'SS'), c = me.find(p => p.pos === 'C'), opp = L.players('Twins').find(p => p.type === 'B');
ok(L.posTrainStart(a.id, 'C'), '포수 전환 거부'); ok(L.posTrainStart(a.id, 'SS'), '주 포지션 거부'); ok(L.posTrainStart(opp.id, '1B'), '타 구단 거부');
ok(L.posTrainStart(L.players('Lions').find(p => p.type === 'P').id, '1B'), '투수 거부');
const t3 = a.gs['3B'] || 0; ok(L.fitLevel(a, '3B') === (t3 >= 15 ? 1 : 0), '시작 숙련');
ok(L.posTrainStart(a.id, '3B') === null && L.posTrainStart(c.id, '1B') === null, '시작');
const extra = me.filter(p => p !== a && p !== c && p.pos !== 'DH').slice(0, 5); let started = 2; for (const p of extra) { const e = L.posTrainStart(p.id, p.pos === '1B' ? 'LF' : '1B'); if (!e) started++; else ok(/인원/.test(e) && started === lim, '한도 초과 거부'); }
ok(L.posTrainList().length === lim, '한도까지만');
const r1 = L.posTrainRate(a, '3B'); ok(r1.v > 0 && r1.v < 0.5, '하루 경험 범위');
ok(L.posTrainRate(a, '1B').v > L.posTrainRate(L.players('Lions').find(p => p.pos === '1B'), 'SS').v, '쉬운 위치가 빠름');
/* 오프시즌 중에는 쌓이지 않음 */
const px0 = (a.px && a.px['3B']) || 0; const ph = S.phase; S.phase = 'offseason'; L._posTrainDay(); S.phase = ph; ok(((a.px && a.px['3B']) || 0) === px0, '오프시즌 미적립');
L.advance(120, false);
ok(a.px['3B'] > 0 && a.px['3B'] <= 25, '경험 적립·상한'); ok(L.posExp(a, '3B') === (a.gs['3B'] || 0) + a.px['3B'], 'posExp = gs + px');
ok(L.fitLevel(a, '3B') === (L.posExp(a, '3B') >= 15 ? 1 : 0), 'fitLevel 이 훈련 경험 반영');
if (L.fitLevel(a, '3B') >= 1) ok(a.fr['3B'], '소화 가능 → 수비 기록 생성');
ok(L.fitPenalty(a, '3B') <= 3, '페널티 감소');
const eng = L._engData(false).shared.fielding.players[a.id]; ok(eng && eng['3B'], '엔진 수비 데이터에 반영');
/* 상한 도달 → 자동 종료 */
a.px['3B'] = 24.99; L._posTrainDay(); ok(!L.posTrainOf(a.id) || a.px['3B'] < 25, '상한 도달 시 종료'); ok(a.px['3B'] <= 25, '상한 25');
ok(/익힐 수 있는/.test(L.posTrainStart(a.id, '3B') || ''), '상한 뒤 재시작 거부');
/* 부상 중 정지 */
const b = L.posTrainList()[0] && S.players[L.posTrainList()[0].id]; if (b) { const to = L.posTrainOf(b.id).to, v0 = b.px[to] || 0; b.inj = { days: 30, until: S.day + 30, what: '테스트' }; const was = L.isInj(b); L._posTrainDay(); if (was) ok((b.px[to] || 0) === v0, '부상 중 미적립'); delete b.inj; }
/* 주 포지션 전환 조건 */
ok(L.posMainChange(a.id, '3B'), '실전 부족 → 전환 거부'); a.gs['3B'] = 30; a.px['3B'] = 20; ok(L.posTrainState(a, '3B').canMain, '조건 충족');
const oldPos = a.pos; ok(L.posMainChange(a.id, '3B') === null && a.pos === '3B' && L.fitLevel(a, oldPos) >= 1 && a.posHist.length === 1, '전환·예전 위치 유지');
/* 캠프: 훈련 중인 선수에게 30일치 */
{ const q = me.find(p => p !== a && !L.posTrainOf(p.id) && p.pos !== 'DH' && p.pos !== '1B' && !L.isInj(p) && L.fitLevel(p, '1B') === 0); if (q) { while (L.posTrainList().length >= L.posTrainLimit()) L.posTrainStop(L.posTrainList()[0].id); ok(L.posTrainStart(q.id, '1B') === null, '캠프 대상 시작'); const v0 = (q.px && q.px['1B']) || 0, rt = L.posTrainRate(q, '1B').v; L._posCamp(); ok(Math.abs(q.px['1B'] - Math.min(25, v0 + rt * 30)) < 2e-3, '캠프 30일치'); } }
/* AI 구단 선수는 훈련 경험이 없다 */
ok(L.players('Twins').every(p => !p.px), 'AI 훈련 없음');
/* 결정적 */
const L2 = League.create(base, 'Lions', 7); L2.faAdvance(75); L2.closeFA(); const a2 = L2.S.players[a.id]; L2.posTrainStart(a2.id, '3B'); L2.advance(60, false);
const L3 = League.create(base, 'Lions', 7); L3.faAdvance(75); L3.closeFA(); const a3 = L3.S.players[a.id]; L3.posTrainStart(a3.id, '3B'); L3.advance(60, false);
ok(a2.px['3B'] === a3.px['3B'], '결정적');
/* 저장 호환: px·posTrain 없는 상태 */
const L4 = League.create(base, 'Lions', 7); delete L4.S.posTrain; ok(L4.posTrainList().length === 0 && L4.multiPosList().length > 0, '구 저장 호환');
console.log('postrain tests ok', n);
