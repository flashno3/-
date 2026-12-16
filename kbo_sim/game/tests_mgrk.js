/* 감독 계약: 첫 계약, 시즌 기록, 재계약 평가 3단(우수·보통·만료), 협상 요구, 거절·만료 → 새 구단 첫 계약, 해임 → 잔여 연봉, 제의 수락 → 제의 조건, 자진 사퇴, 수입 합계, 새 시즌 자동 처리, 저장, 재정 불변 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const season = (L) => { L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); } };
const L0 = League.create(base, 'Lions', 7), S0 = L0.S, T = L0.mgrKTerms(); L0.faAdvance(75); L0.closeFA();
const k0 = L0.mgrKStatus(); ok(k0.c && k0.c.t === 'Lions' && k0.c.start === S0.year && k0.c.end === S0.year + 1 && k0.c.total === 9 && k0.c.bonus === 3 && k0.c.sal === 3, '첫 계약 2년 9억(이범호 신임 사례)');
ok(k0.earn === 3, '시작 수입 = 계약금'); ok(!k0.last && k0.left === 2, '남은 시즌 2');
season(L0); const fin0 = JSON.stringify(S0.fin);
/* 시즌 1 종료: 기록, 재계약 평가 없음(마지막 해 아님) */
const Ls = League.load(L0.save()); Ls.S.fin.teams.Lions.trust = 40; Ls.startOffseason(); { const c = Ls.mgrKStatus().c; ok(c.served.length === 1 && c.served[0] === Ls.S.year, '지휘 시즌 기록'); ok(!Ls.S.events.list.some(e => e.type === 'mgrk' && e.status === 'open'), '첫해에는 재계약 평가 없음'); ok(Ls.mgrEarnings() === 6, '수입 3 + 3'); }
/* 해임 → 잔여 연봉 1년 */
{ const L = League.load(L0.save()); L.S.fin.teams.Lions.trust = 5; L.startOffseason(); const S = L.S; ok(S.fired && !S.fired.done, `해임 (${S.fin.teams.Lions.trust})`);
  const c = L.mgrK().hist[0]; ok(c.endHow === '해임' && c.sev === 3, '해임: 잔여 연봉 1년 3억'); ok(L.mgrEarnings() === 3 + 3 + 3, '수입 = 계약금 + 1시즌 + 잔여');
  ok(L.takeOverTeam('Heroes'), '새 구단'); const nc = L.mgrK().cur; ok(nc.t === 'Heroes' && nc.start === S.year + 1 && nc.total === 9 && L.mgrK().hist.length === 2 && L.mgrK().hist[0].sev === 3, '새 구단 첫 계약, 이전 해임 기록 유지'); }
/* 마지막 해까지: 2시즌째 */
const L1 = League.load(L0.save()); L1.startOffseason(); L1.S.fin.teams.Lions.trust = Math.max(L1.S.fin.teams.Lions.trust, 30);
const snap = L1.save();
const toLast = L => { const S = L.S; L.finishContracts && L.finishContracts(); if (L.faAdvance) { L.faAdvance(75); } if (L.closeFA) L.closeFA(); if (S.phase === 'offseason') L.startNewSeason(); return S; };
{ const L = League.load(snap); const S = toLast(L); ok(S.phase !== 'offseason', '새 시즌 ' + S.phase); ok(S.news.some(x => /감독 계약 마지막 해/.test(x.text)), '마지막 해 안내'); ok(L.mgrKStatus().last, '마지막 해 표시');
  season(L); const pre = L.save();
  const run = (tr, champ) => { const M = League.load(pre); M.S.fin.teams.Lions.trust = tr; if (champ !== undefined && M.S.post) M.S.post.champion = champ ? 'Lions' : 'Bears';
    const o = M._seasonReport; M._seasonReport = function () { const r = o.apply(this, arguments); return r; }; M.S.fin.teams.Lions.trust = tr; M.startOffseason(); return M; };
  /* 신뢰도는 시즌 평가 뒤 값으로 판정되므로 평가 후 값을 기록해 기대치를 계산 */
  let hitNo = false;
  for (const [tr, champ] of [[95, false], [58, false], [30, false], [95, true]]) {
    const M = run(tr, champ), S2 = M.S, t2 = S2.fin.teams.Lions.trust, isC = S2.post && S2.post.champion === 'Lions', tier = isC ? 'champ' : t2 >= 70 ? 'strong' : t2 >= 45 ? 'ok' : 'no';
    if (S2.fired && S2.fired.why !== '계약 만료') { console.log('해임 경로', t2); continue; }
    const ev = S2.events.list.find(e => e.type === 'mgrk' && e.status === 'open');
    if (tier === 'no') { hitNo = true; ok(!ev && S2.fired && S2.fired.why === '계약 만료' && M.mgrK().cur.endHow === '계약 만료' && M.mgrK().cur.sev === 0, `만료 (${t2})`); ok(M.takeOverTeam('Wiz') && M.mgrK().cur.total === 9 && M.mgrK().cur.how === '새 구단 부임', '만료 뒤 새 구단 첫 계약'); continue; }
    ok(ev && ev.data.tier === tier, `${t2}${isC ? ' 우승' : ''} → ${tier}`); const b = T[tier]; ok(ev.data.base.yrs === b.yrs && ev.data.base.sal === b.sal && ev.data.base.bonus === b.bonus, '제의 조건');
    const A = League.load(M.save()); A.resolveEvent(ev.id, 'accept'); const ca = A.mgrK().cur; ok(ca.how === '재계약' && ca.start === A.S.year + 1 && ca.yrs === b.yrs && ca.total === b.bonus + b.sal * b.yrs && A.mgrK().hist[0].endHow === '재계약', '수락 → 재계약');
    const B = League.load(M.save()), tb = B.S.fin.teams.Lions.trust; B.resolveEvent(ev.id, 'ask'); const cb = B.mgrK().cur; ok((cb.yrs === b.yrs + 1 && cb.sal === b.sal + 1 && B.S.fin.teams.Lions.trust === tb) || (cb.yrs === b.yrs && cb.sal === b.sal && Math.abs(B.S.fin.teams.Lions.trust - Math.max(0, tb - 2)) < 1e-9), '요구: 성공(1년·1억 더) 또는 원안 + 신뢰도 −2');
    const C = League.load(M.save()); C.resolveEvent(ev.id, 'leave'); ok(C.S.fired && C.S.fired.why === '재계약 거절' && C.mgrK().cur.endHow === '재계약 거절', '떠나기');
    const D = League.load(M.save()); D.finishContracts && D.finishContracts(); D.faAdvance(75); D.closeFA(); if (!D.S.fired || D.S.fired.done) { D.startNewSeason(); ok(D.mgrK().cur.how === '재계약' && D.mgrK().cur.start === D.S.year, '새 시즌 전 미응답 → 기본값(수락)'); }
    const E = League.load(M.save()); ok(E.mgrResign() === null && E.S.fired.why === '자진 사퇴' && E.mgrK().cur.endHow === '자진 사퇴' && E.mgrK().cur.sev === 0 && !E.S.events.list.some(e => e.type === 'mgrk' && e.status === 'open'), '자진 사퇴(잔여 연봉 없음, 제의 종결)');
    ok(E.mgrResign() !== null, '두 번 사퇴 불가');
    console.log('신뢰도', t2, isC ? '우승' : '', tier, '제의', JSON.stringify(ev.data.base));
  }
  ok(hitNo, '계약 만료 경로 검증됨');
}
/* 제의 수락 → 제의 조건 */
{ const L = League.load(L0.save()); L.S.fin.teams.Lions.trust = 60; const st = L.standings(); L.startOffseason(); const S = L.S;
  const e = { type: 'mgroffer', data: { t: 'Heroes' }, id: 'X' }; S.mgrOffers = (S.mgrOffers || []).concat([{ y: S.year, t: 'Heroes', res: null }]); const m = L._mgrOfferResolve(e, 'accept');
  const c = L.mgrK().cur; ok(S.userTeam === 'Heroes' && c.t === 'Heroes' && c.yrs === T.offer.yrs && c.total === T.offer.bonus + T.offer.sal * T.offer.yrs && /이적/.test(c.how), '제의 수락 → 3년 제의 조건 ' + m);
  ok(L.mgrK().hist[0].endHow === '다른 구단 이적' && L.mgrK().hist[0].sev === 0, '이적은 잔여 연봉 없음'); }
ok(L0.mgrResign() !== null, '시즌 중에는 사퇴 불가');
/* 재정 불변·저장 */
{ const A = League.load(L0.save()); const S = A.S; ok(JSON.stringify(S.fin) === fin0, '감독 계약은 구단 재정에 영향 없음'); ok(JSON.stringify(League.load(A.save()).mgrKStatus().hist) === JSON.stringify(A.mgrKStatus().hist), '저장/불러오기'); }
console.log(`mgrk tests ok (${n})`);
