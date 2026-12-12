/* 경기의 판돈(P1): 이 경기가 왜 중요한지 실제 경기 기록만으로 계산한다.
 *  순위 싸움 맞대결(5위 선·선두) · 승차 · 매직/트래직넘버(이기면/지면 몇으로) · 시즌 상대 전적(우세·열세 확정) · 연승·연패 · 통산 기록 임박
 *  - stakes(t, opp): 경기 전 카드·브리핑용 목록 [{ k, imp, txt }] (imp 3 = 순위가 걸린 경기, 2 = 이야깃거리, 1 = 참고, 0 = 기본 정보)
 *  - _stakeAfter(o, st): 경기 뒤 기사용 — 맞대결 결과로 달라진 승차·확정된 상대 전적·끊긴 연승/연패 문장과 제목 꼬리표
 *  매직넘버는 off_advance.js magicNumber(언론식 근사, ⚠ 승률 동률·무승부로 1경기 안팎 다를 수 있음)를 그대로 쓴다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, KO0 } = LG.OFFC;
  const jo = (n, a, b) => { const c = String(n).charCodeAt(String(n).length - 1); return n + ((c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28) ? a : b); };
  const REC_NEAR = { H: 3, HR: 1, RBI: 3, SB: 1, W: 1, SV: 1, HLD: 1, SO: 8 };   // 한두 경기 안에 닿을 만한 남은 수(통산 이정표 '임박' 기준, 게임 설정)
  const gbOf = (a, b) => ((a.w - b.w) - (a.l - b.l)) / 2;   // a 기준 승차(+면 a가 앞섬)
  const f1 = x => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, '');
  /* 올 시즌 두 팀 맞대결 수(일정 기준)와 지금까지 전적 */
  proto.seriesOf = function (a, b) {
    const S = this.S, h = S.h2h && S.h2h[a] && S.h2h[a][b]; if (!h) return null;
    let tot = 0; for (const rd of S.schedule || []) for (const g of rd) if ((g[0] === a && g[1] === b) || (g[0] === b && g[1] === a)) tot++;
    return { w: h[0], l: h[1], d: h[2] || 0, tot };
  };
  /* 연승·연패: 정규시즌 결과에서 마지막 경기부터 같은 결과가 몇 번 이어졌는지(무승부에서 끊김). skip = 맨 끝에서 건너뛸 경기 수 */
  proto.teamStreak = function (t, skip) {
    const g = (this.S.results || []).filter(x => x.home === t || x.away === t); let n = 0, k = null;
    for (let i = g.length - 1 - (skip || 0); i >= 0; i--) { const x = g[i], a = x.home === t ? x.rh : x.ra, b = x.home === t ? x.ra : x.rh, r = a === b ? 'D' : a > b ? 'W' : 'L'; if (r === 'D') break; if (k === null) k = r; if (r !== k) break; n++; }
    return { k, n };
  };
  proto.stakes = function (t, opp) {
    const S = this.S, out = []; if (S.phase !== 'regular' && S.phase !== 'preseason') return out;
    const st = this.standings(), A = st.find(x => x.team === t), B = st.find(x => x.team === opp); if (!A || !B) return out;
    const len = (S.schedule && S.schedule.length) || 144, rem = len - (A.w + A.l + A.d), gb = gbOf(A, B), played = A.w + A.l + A.d > 0;
    if (played) out.push({ k: 'rank', imp: 0, txt: `${KO0[t]} ${A.rank}위 · ${KO0[opp]} ${B.rank}위 — ${gb === 0 ? '승차 없음' : `${f1(Math.abs(gb))}경기 ${gb > 0 ? '앞섬' : '뒤짐'}`}` });
    const race = this.raceGame ? this.raceGame(t, opp) : null;
    if (race) out.push({ k: 'race', imp: 3, txt: `5위 싸움 맞대결 — ${f1(race.gb)}경기 차, 이기면 ${gb + 1 === 0 ? '승차 없음' : `${f1(Math.abs(gb + 1))}경기 ${gb + 1 > 0 ? '앞섬' : '뒤짐'}`}` });
    else if (played && A.rank <= 2 && B.rank <= 2 && Math.abs(gb) <= 2.5 && rem <= 45) out.push({ k: 'top', imp: 3, txt: `선두 다툼 맞대결 — ${f1(Math.abs(gb))}경기 차` });
    const mg = this.magicNumber ? this.magicNumber(t) : null;
    for (const m of mg || []) {
      if (m.k === 'tragic') out.push({ k: 'magic', imp: 3, txt: `${m.t} ${m.n} — 지면 ${Math.max(0, m.n - (m.vs === opp ? 2 : 1))}${m.vs === opp ? `(${KO0[opp]}이(가) 기준 팀)` : ''} (⚠ 언론식 근사)` });
      else out.push({ k: 'magic', imp: m.k === 'post' ? 3 : 2, txt: `${m.t} ${m.n} — 이기면 ${Math.max(0, m.n - (m.vs === opp ? 2 : 1))}${m.vs === opp ? `(${KO0[opp]}이(가) 기준 팀)` : ''} (⚠ 언론식 근사)` });
    }
    const se = this.seriesOf(t, opp);
    if (se && se.tot) {
      const half = se.tot / 2;
      if (se.w > half) out.push({ k: 'series', imp: 1, txt: `상대 전적 ${se.w}승 ${se.l}패${se.d ? ' ' + se.d + '무' : ''} — 시즌 우세 확정` });
      else if (se.l > half) out.push({ k: 'series', imp: 1, txt: `상대 전적 ${se.w}승 ${se.l}패${se.d ? ' ' + se.d + '무' : ''} — 시즌 열세 확정` });
      else if (se.w + 1 > half && se.w + se.l + se.d < se.tot) out.push({ k: 'series', imp: 2, txt: `이기면 ${KO0[opp]} 상대 시즌 우세 확정(${se.w}승 ${se.l}패)` });
      else if (se.l + 1 > half && se.w + se.l + se.d < se.tot) out.push({ k: 'series', imp: 2, txt: `지면 ${KO0[opp]} 상대 시즌 열세 확정(${se.w}승 ${se.l}패)` });
      else if (se.w + se.l >= 4 && Math.abs(se.w - se.l) >= 3) out.push({ k: 'series', imp: 1, txt: `상대 전적 ${se.w}승 ${se.l}패 — ${se.w > se.l ? '강한 상대 전적' : '약한 상대 전적'}` });
    }
    const sk = this.teamStreak(t);
    if (sk.n >= 3) out.push({ k: 'streak', imp: sk.n >= 5 ? 2 : 1, txt: sk.k === 'W' ? `${sk.n}연승 중 — ${sk.n + 1}연승 도전` : `${sk.n}연패 중 — 연패 탈출이 급하다` });
    const osk = this.teamStreak(opp);
    if (osk.n >= 5) out.push({ k: 'ostreak', imp: 1, txt: `${KO0[opp]} ${osk.n}${osk.k === 'W' ? '연승 중' : '연패 중'}` });
    if (this.atChase) {
      const ok = p => p && p.active && !(this.isInj && this.isInj(p));
      for (const c of this.atChase().filter(x => x.kind === 'ms' && (x.team === t || x.team === opp) && x.left > 0 && x.left <= (REC_NEAR[x.c] || 0) && ok(S.players[x.id])).slice(0, 3))
        out.push({ k: 'record', imp: 2, pid: c.id, txt: `기록 임박: ${c.team === t ? '' : KO0[c.team] + ' '}${c.name} 통산 ${c.goal.toLocaleString()}${c.lab}까지 ${c.left}` });
    }
    return out.sort((a, b) => b.imp - a.imp);
  };
  /* 경기 뒤: 승차 변화·상대 전적 확정·연승/연패 끝(이 경기 결과가 이미 반영된 순위·결과 기준). 정규시즌만 */
  proto._stakeAfter = function (o, st) {
    const S = this.S; if (S.phase !== 'regular' || !st || st.tie) return null;
    const w = st.win, l = st.lose, W = KO0[w], Lo = KO0[l], tb = this.standings(), A = tb.find(x => x.team === w), B = tb.find(x => x.team === l); if (!A || !B) return null;
    const out = [], after = gbOf(A, B), before = after - 1;
    const race = this.raceGame ? this.raceGame(w, l) : null, top = A.rank <= 2 && B.rank <= 2 && Math.abs(after) <= 3 && ((S.schedule || []).length - (A.w + A.l + A.d)) <= 45;
    let tag = null;
    if (race || top) {
      tag = race ? '5위 싸움' : '선두 다툼';
      const what = race ? '5위 싸움 맞대결' : '선두 다툼 맞대결';
      out.push(before < 0 ? (after > 0 ? `${what}에서 이긴 ${jo(W, '은', '는')} ${jo(Lo, '을', '를')} 끌어내리고 ${f1(after)}경기 앞섰다.` : after === 0 ? `${what}에서 이긴 ${jo(W, '은', '는')} ${jo(Lo, "과", "와")}의 승차를 없앴다.` : `${what}에서 이긴 ${jo(W, '은', '는')} ${jo(Lo, "과", "와")}의 격차를 ${f1(-after)}경기로 좁혔다.`)
        : `${what}에서 이긴 ${jo(W, '은', '는')} ${jo(Lo, "과", "와")}의 격차를 ${f1(after)}경기로 벌렸다.`);
    }
    else if (A.w + A.l + A.d >= 30 && Math.abs(A.rank - B.rank) === 1 && Math.abs(before) <= 1.5) {   // 순위가 맞붙은 두 팀(시즌 30경기 이후)
      const hi = Math.min(A.rank, B.rank);
      out.push(before < 0 && after >= 0 ? `${hi}·${hi + 1}위 맞대결에서 이긴 ${jo(W, '은', '는')} ${jo(Lo, "과", "와")}의 승차를 ${after === 0 ? '없앴다' : `뒤집어 ${f1(after)}경기 앞섰다`}.` : before >= 0 ? `${hi}·${hi + 1}위 맞대결에서 이긴 ${jo(W, '은', '는')} ${jo(Lo, "과", "와")}의 격차를 ${f1(after)}경기로 벌렸다.` : `${hi}·${hi + 1}위 맞대결에서 이긴 ${jo(W, '은', '는')} ${jo(Lo, "과", "와")}의 격차를 ${f1(-after)}경기로 좁혔다.`);
    }
    const se = this.seriesOf(w, l);
    if (se && se.tot && !(se.w > se.tot / 2 && se.w - 1 <= se.tot / 2) && se.w + se.l >= 3) out.push(se.w === se.l ? `올 시즌 두 팀의 상대 전적은 ${se.w}승 ${se.l}패${se.d ? ' ' + se.d + '무' : ''}로 팽팽하다.` : se.w > se.l ? `올 시즌 상대 전적은 ${jo(W, '이', '가')} ${se.w}승 ${se.l}패${se.d ? ' ' + se.d + '무' : ''}로 앞선다.` : `올 시즌 상대 전적은 여전히 ${jo(Lo, '이', '가')} ${se.l}승 ${se.w}패${se.d ? ' ' + se.d + '무' : ''}로 앞선다.`);
    if (se && se.tot && se.w > se.tot / 2 && se.w - 1 <= se.tot / 2) out.push(`이 승리로 ${jo(W, '은', '는')} 올 시즌 ${Lo}전 우세를 확정했다(${se.w}승 ${se.l}패${se.d ? ' ' + se.d + '무' : ''}).`);
    const ws = this.teamStreak(w, 1), ls = this.teamStreak(l, 1);
    if (ws.k === 'L' && ws.n >= 4) out.push(`${jo(W, '은', '는')} 이 승리로 ${ws.n}연패에서 벗어났다.`);
    if (ls.k === 'W' && ls.n >= 5) out.push(`${Lo}의 ${ls.n}연승 행진은 여기서 멈췄다.`);
    return out.length ? { tag, lines: out } : null;
  };
});
