(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'), require('../../web/src/engine.js'));
  else factory(root.KBOLeague, root.KBOEngine);
})(typeof self !== 'undefined' ? self : this, function (LG, Engine) {
  'use strict';
  /* [오프시즌 분할] 시즌 목표·평가·해임 압박 — 원본 offseason.js 순서 그대로. 공용 심볼은 off_common.js(LG.OFFC). */
  const { proto, TEAMS, rngFor, clamp, news, KO0 } = LG.OFFC;
  /* ---------------- 시즌 목표 · 평가 · 해임 압박 ----------------
     시즌 시작 시 이사회가 목표를 제시한다: ① 순위(선수단 보수 순위를 기대 순위로 환산) ② 재정(손익이 허용 적자 이내) ③ 육성(25세 이하 3명이 1군에서 100타석·50이닝 이상).
     시즌 종료 시 달성 여부가 이사회 신뢰도를 바꾸고, 신뢰도가 12 이하로 떨어지면 해임 → 다른 구단을 맡는다. */
  const RANK_GOAL = [3, 3, 3, 5, 5, 5, 7, 7, 8, 8];   // 보수 순위 1~10 → 목표 순위(이내)
  proto._payRank = function (t) { const pays = TEAMS.map(x => [x, this.finPay(x)]).sort((a, b) => b[1] - a[1]); return pays.findIndex(x => x[0] === t) + 1; };
  proto._setGoals = function () {
    const S = this.S, t = S.userTeam; if (!this.finReady()) return; const pr = this._payRank(t), f = S.fin.teams[t];
    S.goals = { year: S.year, team: t, payRank: pr, rank: RANK_GOAL[pr - 1], profit: -Math.round(this.finAllowed(t) * 10) / 10, youth: 3 };
  };
  proto.goalStatus = function () {
    const S = this.S, g = S.goals; if (!g || g.team !== S.userTeam) return null; const t = S.userTeam, st = this.standings(), me = st.find(x => x.team === t), played = me.w + me.l + me.d;
    const v = this.finPreview(t), y = this.players(t).filter(p => !p.foreign && p.age <= 25).filter(p => { if (p.type === 'B') return (((S.stats.bat[p.id] || {}).PA) || 0) >= 100; return (((S.stats.pit[p.id] || {}).outs) || 0) >= 150; }).length;
    return { g, rank: { cur: me.rank, goal: g.rank, ok: played ? me.rank <= g.rank : null }, profit: { cur: Math.round(v.op * 10) / 10, goal: g.profit, ok: v.op >= g.profit }, youth: { cur: y, goal: g.youth, ok: y >= g.youth }, played };
  };
  /* 가을야구(5위 이내)·1위 확률: 남은 경기를 현재 성적·득실 마진(피타고리안)으로 몬테카를로 */
  proto.playoffOdds = function (n) {
    const S = this.S, st = this.standings(), N = n || 400, r = rngFor(S.seed, S.year, S.day, 9700), len = S.schedule ? S.schedule.length || 144 : 144;
    const rem = Object.fromEntries(st.map(x => [x.team, Math.max(0, len - (x.w + x.l + x.d))]));
    const pw = Object.fromEntries(st.map(x => { const g = x.w + x.l + x.d, rs = x.rs + 80, ra = x.ra + 80, pyth = Math.pow(rs, 1.83) / (Math.pow(rs, 1.83) + Math.pow(ra, 1.83)), wp = g ? (x.w + 0.5 * x.d) / g : 0.5; return [x.team, clamp(0.5 + (pyth - 0.5) * 0.6 + (wp - 0.5) * 0.25 * Math.min(1, g / 60), 0.32, 0.68)]; }));
    const out = {}; for (const x of st) out[x.team] = { top5: 0, top1: 0, exp: 0 };
    for (let k = 0; k < N; k++) {
      const w = st.map(x => { let wins = x.w + 0.5 * x.d; const p = pw[x.team]; for (let i = 0; i < rem[x.team]; i++) if (r.random() < p) wins++; return { t: x.team, wins: wins + r.random() * 0.01 }; }).sort((a, b) => b.wins - a.wins);
      w.forEach((x, i) => { if (i < 5) out[x.t].top5++; if (i === 0) out[x.t].top1++; out[x.t].exp += x.wins; });
    }
    for (const t in out) { out[t].top5 = Math.round(out[t].top5 / N * 100); out[t].top1 = Math.round(out[t].top1 / N * 100); out[t].exp = Math.round(out[t].exp / N * 10) / 10; }
    return out;
  };
  /* 신인왕 자격(KBO: 입단 5년 이내, 이전 누적 투수 30이닝·타자 60타석 이하): 시작 시점 입단 2023년 이후 + 기록 한도 이내, 신규 드래프트 선수. 첫 풀 시즌 후 기록 초과 시 자격 상실 */
  proto._markRookies = function () { for (const p of Object.values(this.S.players)) { const d = p.dh; if (p.foreign || p.team === 'MIL') continue; if (d && d.y >= 2023 && (d.pa || 0) <= 60 && (d.ip || 0) <= 30) p.rk = true; } };
  /* 수상 계산(48단계): 시즌 중 수상 레이스와 시즌 뒤 시상이 이 함수 하나를 쓴다 → 레이스 1위 = 지금 시즌이 끝나면 받는 선수.
   *  규정(타석 3.1×경기, 이닝 0.9×경기)은 우리 구단 경기 수 기준. 골든글러브는 규정의 70%, 신인왕은 60타석·15이닝 이상 */
  proto.awardRace = function () {
    const S = this.S, me = this.standings().find(x => x.team === S.userTeam), games = me.w + me.l + me.d;
    const bat = Object.entries(S.stats.bat).map(([id, c]) => { const p = S.players[id]; if (!p || !c.PA) return null; const ab = c.PA - c.BB - c.HBP - c.SF, h = c['1B'] + c['2B'] + c['3B'] + c.HR, tb = c['1B'] + 2 * c['2B'] + 3 * c['3B'] + 4 * c.HR, obp = (h + c.BB + c.HBP) / Math.max(1, c.PA), slg = ab ? tb / ab : 0; return { p, c, PA: c.PA, avg: ab ? h / ab : 0, H: h, HR: c.HR, RBI: c.RBI, SB: c.SB || 0, ops: obp + slg, val: 0 }; }).filter(Boolean);
    const pit = Object.entries(S.stats.pit).map(([id, c]) => { const p = S.players[id]; if (!p || c.outs < 3) return null; const ra9 = c.R * 27 / c.outs; return { p, c, outs: c.outs, ra9, K: c.K, W: c.W || 0, SV: c.SV || 0, HLD: c.HLD || 0, val: 0 }; }).filter(Boolean), decOk = this.decComplete ? this.decComplete() : false;   // 승·세이브·홀드 타이틀은 개막부터 집계한 시즌만
    /* 시즌 가치 = 리그 평균 대비 득점 기여(48단계 재보정). 타자 0.271×(OPS−리그 OPS)×타석: 0.271 은 시뮬 80개 팀-시즌의 팀 OPS→타석당 득점 회귀 기울기(r 0.92).
     *  투수 (리그 RA9−RA9)×이닝/9. 이전 공식(타자 ÷9·기준 .72, 투수 ×1.1·기준 4.8)은 투수 MVP 36시즌 36회 → 재보정 후 14회(39%), 실제 KBO 2010~2025 16회 중 7회(44%).
     *  ⚠ 수비·포지션 가치는 넣지 않음(실제 MVP·골든글러브는 기자 투표) */
    let pa = 0, ow = 0, rr = 0, oo = 0; for (const x of bat) { pa += x.PA; ow += x.ops * x.PA; } for (const x of pit) { rr += x.c.R; oo += x.outs; }
    const lgOPS = pa ? ow / pa : 0.72, lgRA9 = oo ? rr * 27 / oo : 4.8; for (const x of bat) x.val = 0.271 * (x.ops - lgOPS) * x.PA; for (const x of pit) x.val = (lgRA9 - x.ra9) * x.outs / 27;
    const qB = bat.filter(x => x.PA >= 3.1 * games), qP = pit.filter(x => x.outs >= games * 3 * 0.9), by = (arr, f) => arr.slice().sort((a, b) => f(b) - f(a));
    const mvp = bat.map(x => ({ x, v: x.val })).concat(pit.map(x => ({ x, v: x.val }))).sort((a, b) => b.v - a.v);
    const titles = [['타율왕', by(qB, x => x.avg)], ['홈런왕', by(bat, x => x.HR)], ['타점왕', by(bat, x => x.RBI)], ['도루왕', by(bat, x => x.SB)], ['최저 RA9', by(qP, x => -x.ra9)], ['탈삼진왕', by(pit, x => x.K)]].concat(decOk ? [['다승왕', by(pit, x => x.W)], ['세이브왕', by(pit, x => x.SV)], ['홀드왕', by(pit, x => x.HLD)]] : []);
    /* 골든글러브 후보 자격(KBO 공식, https://koreabaseball.com/Player/Awards/GoldenGlove.aspx): 투수 = 규정이닝 또는 10승·30세이브·30홀드 이상(시즌 중에는 144경기 기준 비율로 환산),
     *  정규시즌 개인 타이틀 1위는 기준과 무관하게 후보. 야수 720수비이닝·지명타자 297타석(규정타석 2/3)은 포지션별 수비이닝을 집계하지 않아 주 포지션 + 타석으로 근사(⚠: 야수 규정의 70%, 지명타자 2/3) */
    const g144 = games / 144, tIds = new Set(titles.map(x => x[1][0] && x[1][0].p.id).filter(Boolean)), qPA = 3.1 * games;
    const gg = [], used = new Set(), okB = bat.filter(x => x.PA >= qPA * (x.p.pos === 'DH' ? 2 / 3 : 0.7) || (games > 0 && tIds.has(x.p.id))), okP = pit.filter(x => x.outs >= games * 3 * 0.9 || (decOk && games > 0 && (x.W >= 10 * g144 || x.SV >= 30 * g144 || x.HLD >= 30 * g144)) || (games > 0 && tIds.has(x.p.id))), pk = (arr, pred) => arr.filter(x => pred(x.p) && !used.has(x.p.id)).sort((a, b) => b.val - a.val);
    const put = (lab, list, cnt) => { for (const x of list.slice(0, cnt)) used.add(x.p.id); gg.push({ lab, list, n: cnt }); };
    put('투수', pk(okP, p => true), 1);
    for (const [lab, pr, cnt] of [['포수', p => p.pos === 'C', 1], ['1루수', p => p.pos === '1B', 1], ['2루수', p => p.pos === '2B', 1], ['3루수', p => p.pos === '3B', 1], ['유격수', p => p.pos === 'SS', 1], ['외야수', p => ['LF', 'CF', 'RF'].includes(p.pos), 3]]) put(lab, pk(okB, pr), cnt);
    { const dh = pk(okB, p => p.pos === 'DH'); put('지명타자', dh.length ? dh : pk(okB, p => true), 1); }
    const rk = x => { const p = x.p; return p.rkx !== false && (p.rk === true || (p.rookie !== undefined && p.rookie >= S.year - 1)) && !p.foreign; };
    const rookie = bat.filter(rk).filter(x => x.PA >= 60).map(x => ({ x, v: x.val })).concat(pit.filter(rk).filter(x => x.outs >= 45).map(x => ({ x, v: x.val }))).sort((a, b) => b.v - a.v);
    return { decOk, games, lgOPS, lgRA9, qPA: Math.ceil(3.1 * games), qOuts: Math.ceil(games * 3 * 0.9), bat, pit, mvp, titles, gg, rookie };
  };
  proto._seasonReport = function () {   // startOffseason 직후: 시상·팀 하이라이트·목표 평가·해임 판정
    const S = this.S, t = S.userTeam, st = this.standings(), me = st.find(x => x.team === t), aw = [], R = this.awardRace(), { bat, pit } = R;
    const nm = x => ({ id: x.p.id, name: x.p.ko, team: x.p.team }), sumB = x => `타율 ${x.avg.toFixed(3).slice(1)} ${x.HR}홈런 ${x.RBI}타점`, sumP = x => `RA9 ${x.ra9.toFixed(2)} ${Math.floor(x.outs / 3)}이닝 ${x.K}K`;
    const TX = { '타율왕': x => `타율 ${x.avg.toFixed(3).slice(1)}`, '홈런왕': x => `${x.HR}홈런`, '타점왕': x => `${x.RBI}타점`, '도루왕': x => `${x.SB}도루`, '최저 RA9': x => `RA9 ${x.ra9.toFixed(2)}`, '탈삼진왕': x => `${x.K}탈삼진`, '다승왕': x => `${x.W}승`, '세이브왕': x => `${x.SV}세이브`, '홀드왕': x => `${x.HLD}홀드` };
    const mv = R.mvp[0];
    if (mv) aw.push(Object.assign(nm(mv.x), { label: 'MVP', txt: mv.x.ops !== undefined ? `OPS ${mv.x.ops.toFixed(3)} ${mv.x.HR}홈런 ${mv.x.RBI}타점` : `RA9 ${mv.x.ra9.toFixed(2)} ${Math.floor(mv.x.outs / 3)}이닝 ${mv.x.K}K` }));
    for (const [label, list] of R.titles) if (list[0]) aw.push(Object.assign(nm(list[0]), { label, txt: TX[label](list[0]) }));
    const mine = bat.filter(x => x.p.team === t).map(x => ({ id: x.p.id, name: x.p.ko, v: x.val, txt: `타율 ${x.avg.toFixed(3).slice(1)} ${x.HR}홈런 ${x.RBI}타점` })).concat(pit.filter(x => x.p.team === t).map(x => ({ id: x.p.id, name: x.p.ko, v: x.val, txt: `RA9 ${x.ra9.toFixed(2)} ${Math.floor(x.outs / 3)}이닝 ${x.K}K` }))).sort((a, b) => b.v - a.v).slice(0, 3);
    // 골든글러브(포지션별 1명, 외야 3명)·신인왕: awardRace 의 각 목록 1위
    { const gg = [];
      for (const g of R.gg) for (const x of g.list.slice(0, g.n)) gg.push(Object.assign(nm(x), { label: '골든글러브 ' + g.lab, txt: g.lab === '투수' ? sumP(x) : g.lab === '지명타자' ? sumB(x) : `${sumB(x)} OPS ${x.ops.toFixed(3)}` }));
      const rkc = R.rookie[0];
      if (rkc) aw.push(Object.assign(nm(rkc.x), { label: '신인왕', txt: rkc.x.ops !== undefined ? `타율 ${rkc.x.avg.toFixed(3).slice(1)} ${rkc.x.HR}홈런 ${rkc.x.RBI}타점 OPS ${rkc.x.ops.toFixed(3)}` : `RA9 ${rkc.x.ra9.toFixed(2)} ${Math.floor(rkc.x.outs / 3)}이닝 ${rkc.x.K}K` }));
      for (const x of bat) if (x.p.rk && x.PA > 60) x.p.rkx = false; for (const x of pit) if (x.p.rk && x.outs > 90) x.p.rkx = false;   // 기록 한도를 넘으면 신인 자격 상실
      aw.push(...gg); }
    // 목표 평가 → 신뢰도 반영
    const gs = this.goalStatus(), f = S.fin.teams[t], res = []; let d = 0;
    if (gs) {
      const r = gs.rank; const rd = r.goal - r.cur; let dr = rd >= 2 ? 5 : rd >= 0 ? 3 : rd <= -3 ? -3 : 0; const rbOn = this.rebuildOn && this.rebuildOn(); if (rbOn) dr = 0; res.push({ k: 'rank', label: rbOn ? `순위 평가 유예(리빌딩 계약)` : `순위 목표 ${r.goal}위 이내`, got: `${r.cur}위`, ok: rbOn ? null : rd >= 0, d: dr }); d += dr;
      const pr = this._lastOp !== undefined ? this._lastOp : gs.profit.cur, be = this._finEv && this._finEv[t]; if (be) res.push({ k: 'profit', label: '약정 예산 안에서 운영(재정 평가는 시즌 정산에 반영)', got: be.over > 0 ? `${be.over.toFixed(1)}억 초과` : `여유 ${(-be.over).toFixed(1)}억`, ok: be.over <= 0, d: 0 }); else { const okp = pr >= gs.profit.goal; res.push({ k: 'profit', label: `손익 ${gs.profit.goal.toFixed(1)}억 이상`, got: `${pr >= 0 ? '+' : ''}${pr.toFixed(1)}억`, ok: okp, d: 0 }); }
      const dy = gs.youth.ok ? 2 : 0; res.push({ k: 'youth', label: `25세 이하 ${gs.youth.goal}명 이상 출전(100타석·50이닝)`, got: `${gs.youth.cur}명`, ok: gs.youth.ok, d: dy }); d += dy;
      if (this._rbEval) d += this._rbEval(res);   // 리빌딩 계약: 육성 평가·연봉 조건·최종 평가(rebuild.js)
      f.trust = clamp(Math.round((f.trust + d) * 10) / 10, 0, 100);
    }
    (S.awardsHist = S.awardsHist || []).push({ year: S.year, awards: aw }); for (const m of mine.slice(0, 3)) if (S.players[m.id]) this._bondShift(S.players[m.id], 1, '시즌 활약');
    if (this._awardCeremony) this._awardCeremony(aw);   // 내 구단 수상자가 있으면 시상식 이벤트
    if (this._seasonMoments) this._seasonMoments(aw);   // 우승 1면·시즌 카드(moments.js)
    S.report = { year: S.year, rank: me.rank, w: me.w, l: me.l, d: me.d, champion: S.post ? S.post.champion : null, awards: aw, mine, goals: res, goalTrust: d, trust: f.trust };
    if (res.length) news(this, `시즌 목표 평가: ${res.map(x => `${x.label}${x.ok === null || x.ok === undefined ? '' : x.ok ? ' 달성' : ' 미달'}`).join(' · ')} → 이사회 신뢰도 ${d >= 0 ? '+' : ''}${d} (현재 ${f.trust})`);
    if (f.trust <= 12) { S.fired = { year: S.year, trust: f.trust, done: false }; news(this, `이사회가 감독 해임을 결정했습니다 (신뢰도 ${f.trust}).`); }
    else if (this._mgrOffers) this._mgrOffers();   // 다른 구단의 감독 제의(drama.js)
  };
  proto.takeOverTeam = function (t) {   // 해임 후 다른 구단 지휘: 라인업·로테이션 자동 편성, 신뢰도 55로 시작
    const S = this.S; if (!(t in S.teams) || t === S.userTeam) return false; const old = S.userTeam;
    S.userTeam = t; if (this._investReset) this._investReset(); this.autoSettings(t); this.repairSettings(t); const f = S.fin.teams[t]; f.trust = 55;
    S.protect = undefined; S.policy = { pitch: 'normal', run: 'normal' }; S.teamMood = null; if (S.events) for (const e of S.events.list) if (e.status === 'open') { e.status = 'done'; e.result = '감독 교체로 종결'; }
    for (const id in S.players) if (S.players[id].mood) delete S.players[id].mood;
    if (S.fired) S.fired.done = true; this._setGoals(); this.invalidate(); news(this, `${KO0[old]} 감독 해임 → ${KO0[t]} 감독 취임`); return true;
  };
  /* AI 트레이드 제안: 내 선수 1명을 원하는 구단이 동등 가치의 선수 1명을 제시(트레이드 평가 규칙을 통과하는 안만) */
  proto._tradeOffer = function (r) {
    const S = this.S, me = S.userTeam, cands = this.players(me).filter(p => !p.foreign && p.rookie !== S.year && this.marketValue(p) >= 1.5 && !this.isInj(p)).sort((a, b) => this.marketValue(b) - this.marketValue(a)).slice(3, 18); if (!cands.length) return null;
    const mine = cands[Math.floor(r.random() * cands.length)], ai = TEAMS.filter(t => t !== me).sort(() => r.random() - 0.5);
    for (const t of ai) {
      const vGive = this.tradeValue(mine, t), opts = this.players(t).filter(p => !p.foreign && p.type === mine.type && p.rookie !== S.year && this.tradeValue(p, t) * 1.12 + 0.1 <= vGive).sort((a, b) => this.ovr(b) - this.ovr(a));
      for (const y of opts.slice(0, 4)) { if (this.ovr(y) < this.ovr(mine) - 8) continue; const ev = this.evaluateTrade(t, [mine.id], [y.id]); if (ev.ok) return { t, mine, y }; }
    }
    return null;
  };
});
