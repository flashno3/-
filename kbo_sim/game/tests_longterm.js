/* 장기 몰입(L1~L6): 팬층·연대기·해외 진출·구단 색깔·지도자 계보·전담 기자 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const near = (a, b, e) => Math.abs(a - b) < (e || 1e-9);
const toOff = L => { L.advance(300, false); const P = L.startPostseason(); let k = 0; while (!P.done && k++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); } L.startOffseason(); };
const toNext = L => { L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.finishFA(); L.startNewSeason(); };
/* ---- L2 팬층(단위) ---- */
{ const L = League.create(base, 'Eagles', 21); ok(L.fanSize('Lions') === 100 && near(L.fanProt('Lions'), 1) && near(L.fanAmp('Lions'), 1) && near(L.fanMDMult('Lions'), 1), '시작 구성 중립(100, 효과 1)');
  const b = L.fanBase('Twins'), s0 = L.fanSize('Twins'); L._fanStep('Twins', { ps: true, ch: true, wp: 0.6, pm: 1, stars: 2, fr: 1, exits: [] }); ok(L.fanSize('Twins') > s0 && b.n > 15, '우승·가을야구 → 팬층 증가');
  const d = L.fanBase('Wiz'); d.dark = 4; L._fanStep('Wiz', { ps: false, ch: false, wp: 0.4, pm: 1.3, stars: 0, fr: 0, exits: ['가상'] }); ok(L.fanSize('Wiz') < 100 && d.why.some(x => /이탈/.test(x)), '암흑기·가격·스타 이탈 → 감소');
  d.c = 20; ok(L.fanProt('Wiz') > 1, '골수 팬 적으면 수요 감소폭 커짐'); d.c = 70; ok(L.fanProt('Wiz') < 1 && L.fanMDMult('Wiz') > 1, '골수 팬 많으면 보호·MD 증가'); }
/* ---- 1시즌 통합: 팬층(첫해 중립 → 수요 동일), 연대기, 칼럼, 색깔 ---- */
const A = League.create(base, 'Eagles', 22), B = League.create(base, 'Eagles', 22); B.S.fansOff = true;
for (const L of [A, B]) { L.advance(60, false); }
{ const r0 = Object.fromEntries(A.reporters().map(r => [r.k, r.rel])); ok(A.grantInterview('critic') === null, '단독 인터뷰'); const r1 = Object.fromEntries(A.reporters().map(r => [r.k, r.rel])); ok(r1.critic === Math.min(10, r0.critic + 3) && r1.warm === Math.max(-10, r0.warm - 1), '그 기자 +3, 나머지 −1 ' + JSON.stringify([r0, r1])); } ok(/30일/.test(A.grantInterview('warm')), '30일에 한 번'); B.grantInterview('critic');
toOff(A); toOff(B);
for (const t of Object.keys(A.S.teams)) ok(near(A.S.fin.teams[t].dem, B.S.fin.teams[t].dem, 1e-6) && A.S.fin.teams[t].att0 === B.S.fin.teams[t].att0, t + ' 첫해(중립 구성) 수요 = 팬층 끈 경우');
ok(A.fanBase('Eagles').hist.length === 1 && A.S.news.some(x => /팬층 결산/.test(x.text || x.t || x)), '팬층 결산 기록·뉴스');
ok(A.S.media.cols.length >= 8 && A.S.press.some(x => x.kind === 'col' && /\(가상\)/.test(x.head)), '14일마다 칼럼(가상 표시) ' + A.S.media.cols.length);
ok(A.S.media.cols.every(c => /\d+승 \d+패, \d+위/.test(c.head)), '칼럼은 실제 기록(최근 전적·순위)');
{ const e = A.annals()[0], st = A.standings().find(x => x.team === 'Eagles'); ok(A.annals().length === 1 && e.y === A.S.year && e.rank === st.rank && e.w === st.w && typeof e.verdict === 'string' && e.pre >= 1, '연감: 순위·전적·한 줄 평·시즌 전 전력');
  ok(e.aw.every(x => typeof x === 'string') && e.trust === A.S.fin.hist[A.S.fin.hist.length - 1].teams.Eagles.trust, '연감 시상·결산 신뢰도'); }
ok(A.S.color && Object.keys(A.S.color).length === 10, '구단 색깔 점수 10구단'); { const pts = Object.values(A.S.color).reduce((a, c) => a + Object.values(c.pts).reduce((x, y) => x + y, 0), 0); ok(near(pts, 15, 1e-6), '첫해 점수 합 = 5색 × (2+1) ' + pts); }
toNext(A); { const e = A.annals()[0]; ok(e.win && Array.isArray(e.win.ins) && Array.isArray(e.win.outs) && A.S.annalPre.y === A.S.year, '겨울 이적 기록·올해 시즌 전 전력'); }
{ const L2 = League.fromJSON(JSON.parse(JSON.stringify(A.S))); ok(L2.annals().length === 1 && L2.fanSize('Eagles') === A.fanSize('Eagles') && L2.mediaTone() === A.mediaTone(), '저장 왕복'); }
/* ---- 연대기 구간(합성) ---- */
{ const L = League.create(base, 'Eagles', 23), mk = (y, rank, ps) => ({ y, team: 'Eagles', rank, w: 70, l: 70, d: 4, ps, aw: [], front: [], ach: [], verdict: '' });
  L.S.annals = [mk(2027, 9, null), mk(2028, 9, null), mk(2029, 10, null), mk(2030, 3, '가을야구'), mk(2031, 1, '한국시리즈 우승'), mk(2032, 2, '가을야구'), mk(2033, 1, '한국시리즈 우승'), mk(2034, 6, null)];
  const E = L.annalEras(); ok(E.length === 2 && E[0].kind === 'dark' && E[0].from === 2027 && E[0].to === 2029, '암흑기 2027~2029 ' + JSON.stringify(E)); ok(E[1].kind === 'dyn' && E[1].from === 2030 && E[1].to === 2033 && E[1].titles === 2, '왕조 2030~2033');
  const v = L._annalVerdict(Object.assign(mk(2035, 2, '가을야구'), { pre: 8, mvp: { name: '가상', war: 5 } }), mk(2034, 6, null)); ok(/돌풍/.test(v) && /가상/.test(v), '한 줄 평: 예상 뒤집기'); }
/* ---- L1 해외 진출 ---- */
{ const L = League.create(base, 'Tigers', 24), S = L.S; ok(L.postingFee(28) === 5.525 && L.postingFee(113) === 18.825 && L.postingFee(4.5) === 0.9, '이적료 구간 = 김하성·이정후·고우석 실제 금액');
  ok(L.usdText(5.525) === '552.5만 달러' && L.feeKRW(10) === 140, '표기·환율');
  const p = Object.values(S.players).find(x => x.ko === '김도영'); ok(/7시즌/.test(L.postEligible(p)), '6시즌은 불가'); ok(/오프시즌/.test(L.requestPosting(p.id)), '시즌 중 불가');
  p.dh.y = 2021; S.phase = 'offseason'; ok(L.postEligible(p) === null && L.requestPosting(p.id) === null, '7시즌 + 구단 결정 → 공시'); const ev0 = S.fin.teams.Tigers.evRev || 0; L._abroadResolve();
  if (p.team === 'ABR') { ok(near((S.fin.teams.Tigers.evRev || 0) - ev0, L.feeKRW(L.postingFee(p.abroad.guar)), 0.11) && !S.teams.Tigers.ids.includes(p.id) && p.abroad.via === 'posting', '성사: 이적료 수입·로스터 제외');
    p.abroad.log = [{ y: 2028, res: '주전' }]; L._abroadReturn(p); const ev = L.eventsOpen().find(e => e.type === 'abroadret'); ok(ev && p.retHold === 'Tigers', '포스팅 선수 복귀 → 원소속(내 구단) 협상');
    ok(L.resolveEvent(ev.id, 'sign').ok && p.team === 'Tigers' && p.contract.years === 4 && S.teams.Tigers.ids.includes(p.id), '복귀 계약'); }
  else ok(p.noPostY === S.year + 1 && /불발/.test(L.postEligible(p)), '불발: 잔류·재포스팅 제한');
  const q = Object.values(S.players).find(x => x.team === 'Lions' && !x.foreign && L.ovr(x) >= 64) || Object.values(S.players).find(x => x.team === 'Lions' && !x.foreign); L.removeFromTeam('Lions', q.id); q.team = 'ABR'; q.abroad = { y0: 2028, from: 'Lions', via: 'fa', yrs: 2, guar: 5, fee: 0, log: [] }; L._abroadReturn(q); ok(q.team === 'FA' && S.fa.includes(q.id), '해외 FA 출신 → FA 시장');
  const r = Object.values(S.players).find(x => x.team === 'Wiz' && !x.foreign); L.removeFromTeam('Wiz', r.id); r.team = 'ABR'; r.abroad = { y0: 2028, from: 'Wiz', via: 'posting', yrs: 2, guar: 5, fee: 1, log: [] }; L._abroadReturn(r); ok(r.team === 'Wiz' && S.teams.Wiz.ids.includes(r.id), 'AI 구단 포스팅 선수 → 원소속 복귀');
  ok(L.playShare(Object.assign({}, r, { team: 'ABR' })) === 0.75, '해외 선수 출전 비중 0.75'); }
/* ---- L4 구단 색깔 ---- */
{ const L = League.create(base, 'Eagles', 25), S = L.S; L._colorMetrics = function () { const v = {}; for (const t of Object.keys(S.teams)) v[t] = { power: t === 'Eagles' ? 300 : 100, speed: 0, mound: 0, pen: 0, youth: 0 }; return v; };
  L._colorYear(); ok(!L.teamColor('Eagles').main, '1년(2점)으로는 색깔 아님'); L._colorYear(); L._colorYear(); ok(L.teamColor('Eagles').main && L.teamColor('Eagles').main.k === 'power', '3년 1위 → 거포 군단');
  const b = Object.values(S.players).find(p => p.type === 'B' && p.pos === '1B'), pt = Object.values(S.players).find(p => p.type === 'P' && p.role === 'SP');
  ok(L.colorFit(b, 'Eagles') && !L.colorFit(pt, 'Eagles'), '색깔에 맞는 FA 판정'); }
/* ---- L3 지도자 계보 ---- */
{ const L = League.create(base, 'Eagles', 26), S = L.S, C = S.coach; const vs = Object.values(S.players).filter(p => p.team === 'Eagles' && p.type === 'P' && !p.foreign).slice(0, 12);
  for (const p of vs) { p.pro = true; p.kid = false; p.draft = false; p.seasons = [2027, 2028, 2029, 2030, 2031, 2032].map(y => ({ y, t: 'Eagles', k: 'P' })); p.retired = true; }
  S.history = [2027, 2028, 2029, 2030].map(y => ({ year: y, userTeam: 'Eagles' })); const m0 = Object.keys(C.list).length; L._lineageYear(vs);
  const al = Object.values(C.list).filter(c => c.origin === 'alumni'); ok(al.length >= 2 && al.length <= 12 && Object.keys(C.list).length === m0 + al.length, '은퇴 가상 선수 일부 코치 전향 ' + al.length);
  ok(al.every(c => c.alma === 'Eagles' && c.role === '투수' && c.disc === L.mgrName() && C.market.includes(c.id)), '친정·보직·제자·시장');
  const real = Object.values(S.players).find(p => p.team === 'Lions' && !p.pro && !p.foreign); if (real) { real.seasons = [2027, 2028, 2029, 2030, 2031].map(y => ({ y, t: 'Lions' })); real.retired = true; const k0 = Object.keys(C.list).length; L._lineageYear([real]); ok(Object.keys(C.list).length === k0, '실존(비가상) 선수는 코치가 되지 않음'); }
  const c = al[0], f = c.spec[0]; const before = L.coachRating('Eagles', f); C.teams.Eagles.push(c.id); c.team = 'Eagles'; ok(L.coachRating('Eagles', f) >= before, '친정 코치 반영');
  S.fans = S.fans || {}; for (const t of Object.keys(S.teams)) if (t !== 'Eagles') { L.fanBase(t).dark = 3; }
  L._aiMgrChange(); const log = S.lineage.mgrLog; ok(log.length >= 1 && log.every(x => x.t !== 'Eagles'), 'AI 감독 교체(내 구단 제외) ' + log.length); ok(log.some(x => x.disc === L.mgrName()), '제자 감독 취임(사단)');
  L.refreshCoachMarket(); ok(Object.values(C.list).filter(x => x.mgrOf).length === log.filter(x => x.disc || x.alma).length, '감독이 된 지도자 출신은 시장 갱신 뒤에도 보존'); }
/* ---- L6 기자회견 관계 ---- */
{ const L = League.create(base, 'Eagles', 27), S = L.S; S.events = { seq: 0, list: [] }; L._evAdd({ type: 'presscon', ttl: 4, def: 'quiet', data: { topic: 'slump', who: '' }, title: 't', text: '', choices: [{ k: 'push' }, { k: 'quiet' }] });
  const e = L.eventsOpen()[0]; L.resolveEvent(e.id, 'push'); const R = Object.fromEntries(L.reporters().map(r => [r.k, r.rel])); ok(R.critic === 2 && R.warm === -1 && R.scoop === 1 && R.data === 0, '쓴소리: 비판형 +2 · 호의형 −1 · 특종형 +1 ' + JSON.stringify(R));
  S.media.cols = [1, 2, 3, 4, 5, 6].map(i => ({ y: 2027, d: i, k: 'warm', tone: 3 })); ok(L.mediaTone() === 3, '최근 6편 평균');
  const rule = tone => { const M = League.create(base, 'Eagles', 27); M._media(); if (tone === null) M.S.mediaOff = true; else M.S.media.cols = [1, 2, 3, 4, 5, 6].map(i => ({ tone })); const f = M.S.fin.teams.Eagles; return M._finTrustRule('Eagles', f, 0, M.finPreview('Eagles'), 0, 0); };
  const b0 = rule(null); ok(rule(3) === b0 + 1 && rule(-3) === b0 - 1 && rule(0) === b0, '논조 +0.5 이상 +1 · −0.5 이하 −1 · 그 사이 0'); }
console.log('longterm tests ok', n);
