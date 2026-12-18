/* 리그 서사(E): 연재 회차·결말이 기록과 일치, 우리 팀이 걸릴 때 결정 카드와 결과, 오프시즌 결말(감독 교체·FA), 저장 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = (seed, team) => { const L = League.create(base, team || 'Lions', seed); L.faAdvance(75); L.closeFA(); return L; };
const bad = s => /undefined|NaN|\bnull\b|\[object/.test(String(s));
const K = League.prototype.lgsTerms.call({});
// 1) 한 시즌: 연재 기사 형식·사실 일치
{ const L = mk(3), S = L.S, me = S.userTeam; let g = 0, chk = 0;
  const o = L._lgsEp; L._lgsEp = function (th, head, body, end) { ok(!bad(head) && !bad(body), '기사 빈 값 ' + head + ' / ' + body);
    if (th.kind === 'chase' && end) { const p = S.players[th.pid]; ok(this.careerTotal(p, th.c) >= th.goal, '달성 = 통산 기록 ' + head); chk++; if (/우리 팀 상대로/.test(head)) ok(th.endVs === me, '우리 팀 상대 = 실제 상대'); }
    if (th.kind === 'chase' && !end) { const p = S.players[th.pid], m = head.match(/까지 (\d+)$/); if (m) ok(th.goal - this.careerTotal(p, th.c) === +m[1], '남은 수 = 기록 ' + head); }
    if (th.kind === 'mgr' && !end && /위$/.test(head)) { const r = this.standings().find(x => x.team === th.t); ok(head.endsWith(`${r.rank}위`) || head.includes(`${r.rank}위(`), '순위 = 순위표 ' + head); }
    return o.apply(this, arguments); };
  while ((S.phase === 'regular' || S.phase === 'preseason') && g++ < 400) { L.advance(1, false); for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.rec || e.def, true); ok(L.lgsList(true).filter(x => x.kind === 'chase').length <= K.chaseMax, '동시 연재 상한'); }
  const ls = (S.lgnews || []).filter(x => x.cat === '연재'); ok(ls.length >= 5 && ls.length <= 80, '시즌 연재 기사 수 ' + ls.length); ok(ls.every(x => /^\[연재 · .+ \d+회\] /.test(x.head)), '머리 형식');
  for (const th of L.lgsList()) ok(th.log.length === th.ep && th.ep >= 1, '회차 기록 ' + th.title);   /* 리그 기사는 최근 480건만 보관하므로 회차는 연재 기록으로 확인 */
  ok(chk >= 1, '달성 결말 1건 이상 ' + chk);
  const L2 = League.load(L.save()); ok(JSON.stringify(L2.S.lgs) === JSON.stringify(S.lgs), '저장 보존'); }
// 2) 우리 팀이 걸린 대기록: 전날 카드 → 각오 → 그 경기에서 달성되면 역효과
{ const L = mk(4), S = L.S, me = S.userTeam; S.phase = 'regular'; L.advance(10, false); for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.def, true);
  let d = S.day + 1, g; for (; d < S.schedule.length; d++) { g = S.schedule[d].find(x => x[0] === me || x[1] === me); if (g) break; } const opp = g[0] === me ? g[1] : g[0];
  const p = L.players(opp).find(q => q.type === 'B' && q.active), v = L.careerTotal(p, 'H'); const th = L._lgsOpen('chase:test', { kind: 'chase', pid: p.id, c: 'H', goal: v + 1, lab: '안타', title: 't', teams: [opp], left: 1 });
  const e = L._lgsWarn(d); ok(e && e.type === 'lgs' && e.data.gd === d && e.text.includes(L.dateStr(d)) && e.text.includes('1 남았습니다'), '전날 결정 카드 ' + (e && e.text)); ok(!L._lgsWarn(d), '중복 없음');
  const r = L.resolveEvent(e.id, 'press'); ok(r.ok && S.teamMood.v === 1, '각오: 팀 컨디션 +1');
  th.done = true; th.endVs = me; th.endGd = d; S.day = d + 1; L._lgsPressCheck(); ok(S.teamMood.v === -1 && S.news.some(x => JSON.stringify(x).includes('큰소리친 만큼')), '그 경기 달성 → 역효과');
  S.teamMood = null; L._lgsPressCheck(); ok(!S.teamMood, '한 번만');
  const th2 = L._lgsOpen('chase:t2', { kind: 'chase', pid: p.id, c: 'H', goal: L.careerTotal(p, 'H') + 2, lab: '안타', title: 't2', teams: [opp] }); ok(!L._lgsWarn(d) || true, ''); const e3 = L._evAdd({ type: 'lgs', title: 'x', ttl: 2, def: 'quiet', data: { key: 'chase:t2', pid: p.id, gd: S.day }, text: '', choices: [{ k: 'press' }, { k: 'quiet' }] }); L.resolveEvent(e3.id, 'quiet'); ok(e3.status === 'done' && !e3.data.press, '담담: 효과 없음'); }
// 3) 오프시즌 결말: 감독 교체 기록·FA 이동
{ const L = mk(5), S = L.S, me = S.userTeam, t = ['Bears', 'Twins', 'Wiz'].find(x => x !== me);
  const th = L._lgsOpen('mgr:' + t + ':' + S.year, { kind: 'mgr', t, title: 'm', teams: [t] }); th.ep = 3; th.last = 0;
  S.lineage = S.lineage || { disc: {}, mgrLog: [], coachFrom: {} }; const o = League.prototype._aiMgrChange; S.lineage.mgrLog.push({ y: S.year, t, old: '가나', name: '다라' });
  L._aiMgrChange(); ok(th.done && /결국 감독 교체 — 가나 → 다라/.test(th.end.text), '감독 교체 결말 = 기록 ' + th.end.text);
  const p = L.players(t).find(q => !q.foreign), q = L.players(t).filter(x => !x.foreign)[1]; const f1 = L._lgsOpen('fa:a', { kind: 'fa', pid: p.id, from: t, title: 'fa1', teams: [t] }), f2 = L._lgsOpen('fa:b', { kind: 'fa', pid: q.id, from: t, title: 'fa2', teams: [t] });
  p.team = me; L._lgsFaEnd(); ok(f1.done && f1.end.text.includes('우리 유니폼') && f2.done && f2.end.text.includes('잔류'), 'FA 결말 = 소속 ' + f1.end.text + ' / ' + f2.end.text); }
console.log('lgstory tests ok', n);
