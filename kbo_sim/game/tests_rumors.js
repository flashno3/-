/* 이적 소문: 출처 정합성(AI 후보 쌍·FA 실제 입찰), 결과 판정, 적중률 합계, 기분 효과, 트레이드 평가 +5%, AI 트레이드·순위 불변(기분 효과 제외), 결정성·저장 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const T = League.prototype.rumTerms.call({});
const mk = (seed, mode) => { const L = League.create(base, 'Lions', seed), S = L.S, log = [];
  if (mode === 'off') { L._rumDay = function () {}; L._rumFA = function () {}; }
  const o = L._rumAdd; L._rumAdd = function (x) { const p = this.S.players[x.pid], m0 = p && p.mood ? Object.assign({}, p.mood) : null;
    const src = x.kind === 'ai' && x.cred !== 'lo' ? this._aiTradePairs(x.a, p.team).map(q => q.pb.id) : null, bids = x.kind === 'fa' ? (this.S.faMkt.bids[x.pid] || []).map(b => b.team) : null;
    const r = o.call(this, x); if (r) log.push({ r, src, bids, contend: this.aiStyle(x.a), from: p.team, mood: p.mood ? Object.assign({}, p.mood) : null, day: this.S.day });
    if (r && r.mood && mode === 'nomood') { if (m0) p.mood = m0; else delete p.mood; } return r; };
  L.faAdvance(75); L.closeFA(); return { L, S, log }; };
const season = L => { L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); } };
const kinds = [];
for (const seed of [3, 9]) {
  const A = mk(seed, 'on'), { L, S, log } = A; let midSave = null; L.advance(60, false); midSave = L.save(); season(L);
  L.startOffseason(); L.resignAll(); L.finishContracts(); L.finishDraft && L.finishDraft(); L.openFAMarket(); for (let i = 0; i < 60; i++) L.faAdvance(1); L.finishFA && L.finishFA();
  const all = L.rumors(); ok(all.length >= 8, `${seed}: 소문 수 ${all.length}`); ok(all.every(r => r.res), '시즌·FA 마감 뒤 모두 판정');
  for (const x of log) { const r = x.r;
    if (r.kind === 'ai' && r.cred !== 'lo') { ok(x.src.includes(r.pid), `AI 소문 출처 = 실제 맞교환 후보 (${r.name})`); ok(x.contend === 'contend', '관심 구단은 우승 도전'); }
    if (r.kind === 'fa') { ok(x.bids.length && r.bid.every(t => x.bids.includes(t)) && r.bid.includes(r.a), `FA 소문 = 실제 입찰 구단 (${r.name})`); }
    if (r.kind === 'mine') { ok(x.from === 'Lions', '우리 선수'); if (r.mood) ok(x.mood && x.mood.v === T.mood && x.mood.until === x.day + T.moodDays, '기분 −1·7일'); }
    if (r.kind === 'ai' || r.kind === 'mine') ok(r.d >= T.d0 && r.d <= T.d1, '시즌 기간'); }
  for (const r of all) { if (r.res === 'hit') ok(r.kind === 'fa' ? r.bid.includes(r.to) : r.to === r.a, `성사 = 관심 구단 이적 (${r.name})`);
    if (r.res === 'other') ok(r.to && r.to !== r.from && (r.kind === 'fa' ? !r.bid.includes(r.to) : r.to !== r.a), '다른 구단행');
    if (r.res === 'miss') ok(r.to === r.from || (r.kind === 'fa' && r.to === 'FA') || r.to === null || !(r.to in S.teams), `무산 = 그대로 (${r.name} ${r.to})`); }
  const st = L.rumStats(); for (const c of ['hi', 'mid', 'lo']) ok(st[c].hit + st[c].other + st[c].miss === st[c].n && st[c].n === all.filter(r => r.cred === c).length, '적중률 합계');
  kinds.push(...all.map(r => r.kind + r.cred));
  ok(L.lgNewsList({ cat: '이적설' }).some(x => x.rum === all[0].id && x.pid === all[0].pid), '최근 소문의 이적설 기사(리그 뉴스는 최근 480건만 보관)');
  /* 결정성·저장 */
  const B = League.load(midSave); season(B); const C = League.load(midSave); season(C); ok(JSON.stringify(B.S.rum) === JSON.stringify(C.S.rum), '같은 상태 같은 소문');
  ok(JSON.stringify(League.load(L.save()).S.rum) === JSON.stringify(S.rum), '저장/불러오기');
  console.log(seed, '소문', all.length, JSON.stringify(st));
}
ok(['aihi', 'ailo', 'fahi', 'minemid'].every(k => kinds.includes(k)), '시드 합산: 주요 종류 발생 ' + [...new Set(kinds)].join(','));   /* AI 소문 '중간'(후보 쌍 2개 이상인 날 2~4순위)은 드물다 — 2026-12-18 측정: V325 시드 3 시즌 1건, V326 시드 3·9·5·7 모두 0건(소문 시점 후보 쌍 0개 39회·1개 2회). 'fa'는 'hi'만 생성. 경로는 아래 단위 검사로 확인 */
{ const L = League.create(base, 'Lions', 3), S = L.S; L.faAdvance(75); L.closeFA(); const got = []; const oa = L._rumAdd; L._rumAdd = function (x) { got.push(x); return oa.call(this, x); };
  const fake = Object.values(S.players).filter(p => p.team === 'Bears' && !p.foreign).slice(0, 4).map(pb => ({ pb })); L._aiTradePairs = () => fake; L.aiStyle = t => (t === 'Twins' ? 'contend' : t === 'Bears' ? 'rebuild' : 'balance');
  S.phase = 'regular'; for (let d = 8; d < 105 && !got.some(x => x.kind === 'ai' && x.cred === 'mid'); d++) { S.day = d; L._rumDay(); }
  ok(got.some(x => x.kind === 'ai' && x.cred === 'mid' && fake.slice(1).some(q => q.pb.id === x.pid)), `AI 소문 '중간' = 후보 쌍 2~4순위 선수(${got.length}건 중)`); }
/* 소문은 AI 트레이드·순위를 바꾸지 않는다(우리 선수 기분 효과만 빼면 소문이 없는 경우와 같다) */
{ const X = mk(5, 'off'), Y = mk(5, 'nomood'); X.L.advance(300, false); Y.L.advance(300, false);
  ok(Y.L.rumors().length > 0 && X.L.rumors().length === 0, '비교 조건');
  ok(JSON.stringify(X.S.aiTrades) === JSON.stringify(Y.S.aiTrades) && JSON.stringify(X.L.standings()) === JSON.stringify(Y.L.standings()), 'AI 트레이드·순위 불변'); }
/* 트레이드 평가 +5% */
{ const { L, S } = mk(4, 'on'); L.advance(30, false); const ai = 'Bears', p = L.players(ai).find(q => !q.foreign && L.marketValue(q) >= 1), v0 = L.tradeValue(p, ai);
  S.rum.list.unshift({ id: 999, y: S.year, d: S.day, kind: 'ai', cred: 'hi', a: 'Twins', pid: p.id, from: ai, res: null });
  ok(Math.abs(L.tradeValue(p, ai) - v0 * T.val) < 1e-9 && Math.abs(L.tradeValue(p, 'Twins') / L.tradeValue.call(Object.assign(Object.create(Object.getPrototypeOf(L)), L, { S: Object.assign({}, S, { rum: { list: [] } }) }), p, 'Twins') - T.val) < 1e-9, '진행 중 소문: 원소속·관심 구단 +5%');
  ok(Math.abs(L.tradeValue(p, 'Wiz') - L.tradeValue.call(Object.assign(Object.create(Object.getPrototypeOf(L)), L, { S: Object.assign({}, S, { rum: { list: [] } }) }), p, 'Wiz')) < 1e-9, '다른 구단은 그대로');
  S.rum.list[0].res = 'miss'; ok(Math.abs(L.tradeValue(p, ai) - v0) < 1e-9, '판정 뒤 원래대로'); }
console.log(`rumors tests ok (${n})`);
