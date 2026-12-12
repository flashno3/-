/* 감독 연대기(장기 L5): 시즌마다 내 구단 한 장짜리 연감을 쌓고, 여러 시즌을 타임라인으로 묶어 '왕조·강호·암흑기' 구간을 표시한다.
 *  모든 내용은 게임 안에서 실제로 일어난 기록(순위·포스트시즌·시상·1면·업적·재정·팬층·이적)에서만 만든다. 한 줄 평은 그 사실로 고르는 문장 틀.
 *  시즌 전 기대 = 개막 때 전력 순위(1군 상위 26명 지난 시즌 WAR 합 — aiworld.js 와 같은 기준).
 *  구간 판정(⚠ 게임 설정): 5시즌 안 우승 2회 이상(그 사이 가을야구 연속) = 왕조 · 가을야구 3시즌 연속 = 강호 시대 · 8위 이하 3시즌 연속 = 암흑기. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, KO0, news } = LG.OFFC;
  const r1 = x => Math.round(x * 10) / 10;
  proto.annals = function () { return this.S.annals || []; };
  proto._annalPower = function () {
    const S = this.S, str = t => this.players(t).map(p => this.war(p)).sort((a, b) => b - a).slice(0, 26).reduce((a, x) => a + x, 0);
    const rk = Object.keys(S.teams).map(t => ({ t, v: str(t) })).sort((a, b) => b.v - a.v); const i = rk.findIndex(x => x.t === S.userTeam); return i >= 0 ? i + 1 : null;
  };
  const psLabel = (S, t) => { const P = S.post; if (!P) return null; if (P.champion === t) return '한국시리즈 우승'; if (P.runnerUp === t) return '한국시리즈 준우승'; if (P.seeds && P.seeds.includes(t)) return '가을야구'; return null; };
  proto._annalVerdict = function (e, prev) {
    const d = e.pre ? e.pre - e.rank : 0, mvp = e.mvp ? `${e.mvp.name}(WAR ${e.mvp.war})` : null;
    let s;
    if (e.ps === '한국시리즈 우승') s = d >= 3 ? `전력 ${e.pre}위 예상을 뒤집고 정상에 오른 기적의 시즌` : this.titleStreak && this.titleStreak(e.team, e.y, true) >= 2 ? `${this.streakText(e.team, e.y, this.titleStreak(e.team, e.y, true))}` : prev && prev.ps === '한국시리즈 우승' ? '2년 연속 정상 — 왕좌를 지켜낸 시즌' : '마침내 정상 — 우승으로 끝난 시즌';
    else if (e.ps === '한국시리즈 준우승') s = '마지막 한 걸음이 모자랐던 준우승';
    else if (e.ps) s = d >= 3 ? `예상(${e.pre}위)을 뒤엎은 돌풍의 가을야구` : prev && !prev.ps ? '다시 가을로 돌아온 시즌' : '가을야구 진출, 숙제를 남긴 시즌';
    else if (e.rank >= 8) s = d <= -3 ? `전력 ${e.pre}위 기대에 크게 못 미친 시즌` : prev && prev.rank >= 8 ? '긴 겨울이 이어진 시즌' : '바닥을 확인한 시즌';
    else s = d <= -3 ? `기대(${e.pre}위)보다 아쉬웠던 시즌` : d >= 3 ? `예상보다 선전했지만 가을 문턱에서 멈춘 시즌` : '가을 문턱에서 멈춘 시즌';
    return mvp ? `${s}. 중심에는 ${mvp}.` : `${s}.`;
  };
  /* 오프시즌 시작(결산·시상 뒤): 그해 연감 */
  proto._annalSeason = function () {
    const S = this.S, t = S.userTeam, st = this.standings(), me = st.find(x => x.team === t); if (!me) return null;
    const best = this.players(t).filter(p => !p.retired).map(p => ({ p, w: this.war(p) })).sort((a, b) => b.w - a.w)[0];
    const aw = ((S.awardsHist || []).find(h => h.year === S.year) || { awards: [] }).awards.filter(a => a.team === t).map(a => `${a.label} ${a.name}`);
    const front = (S.front || []).filter(f => f.y === S.year).map(f => f.head).filter(Boolean).slice(0, 4);
    const fh = S.fin && S.fin.hist ? S.fin.hist[S.fin.hist.length - 1] : null, fr = fh && fh.year === S.year ? fh.teams[t] : null;
    const fb = S.fans && S.fans[t] ? S.fans[t].hist.slice(-2) : [];
    const pre = (S.annalPre && S.annalPre.y === S.year && S.annalPre.team === t) ? S.annalPre.rank : null;
    const e = { y: S.year, team: t, rank: me.rank, w: me.w, l: me.l, d: me.d, pre, ps: psLabel(S, t), mvp: best && best.w > 0 ? { name: best.p.ko, war: r1(best.w) } : null, aw, front, ach: [],
      trust: fr ? fr.trust : null, dTrust: fr ? fr.dTrust : null, op: fr ? fr.op : null, fan: fb.length ? fb[fb.length - 1].size : null, dFan: fb.length === 2 ? r1(fb[1].size - fb[0].size) : fb.length === 1 ? r1(fb[0].size - 100) : null, win: null };
    const A = S.annals = S.annals || [], prev = A.filter(x => x.team === t).slice(-1)[0]; e.verdict = this._annalVerdict(e, prev);
    const i = A.findIndex(x => x.y === e.y); if (i >= 0) A[i] = e; else A.push(e); if (A.length > 40) A.shift();
    S.annalSnap = { y: S.year, team: t, ids: S.teams[t].ids.slice() }; return e;
  };
  /* 개막: 지난 겨울 이적(들어온·나간 선수)과 올해 시즌 전 기대 */
  proto._annalWinter = function () {
    const S = this.S, t = S.userTeam, sn = S.annalSnap, A = S.annals || [];
    if (sn && sn.team === t) { const e = A.find(x => x.y === sn.y && x.team === t); if (e) { const now = new Set(S.teams[t].ids), was = new Set(sn.ids);
      const ins = [...now].filter(id => !was.has(id)).map(id => S.players[id]).filter(Boolean).sort((a, b) => this.ovr(b) - this.ovr(a)).slice(0, 6).map(p => ({ name: p.ko, how: p.myFrom && p.myFrom.y >= sn.y ? p.myFrom.how : '' }));
      const outs = [...was].filter(id => !now.has(id)).map(id => S.players[id]).filter(Boolean).sort((a, b) => this.ovr(b) - this.ovr(a)).slice(0, 6).map(p => ({ name: p.ko, how: p.retired ? '은퇴' : p.foreign && !S.teams[p.team] ? '재계약 안 함' : p.abroad ? '해외 진출' : p.team === 'MIL' ? '입대' : S.teams[p.team] ? `${KO0[p.team] || p.team} 이적` : '방출' }));
      e.win = { ins, outs }; e.ach = (S.achv || []).filter(a => a.y === S.year).map(a => a.label || a.id); } }   /* 커리어 업적은 개막 때 평가되므로(career.js) 지난 시즌 연감에 붙인다 */
    S.annalSnap = null; S.annalPre = { y: S.year, team: t, rank: this._annalPower() };
  };
  { const o = proto.startOffseason; proto.startOffseason = function () { const r = o.apply(this, arguments); try { this._annalSeason(); } catch (e) { /* 진행 우선 */ } return r; }; }
  { const o = proto.newSeasonSetup; proto.newSeasonSetup = function () { const r = o.apply(this, arguments); try { this._annalWinter(); } catch (e) { /* 진행 우선 */ } return r; }; }
  { const o = LG.OFFC.League.create; LG.OFFC.League.create = function () { const L = o.apply(this, arguments); try { if (L.finReady && L.S.phase !== 'offseason') L.S.annalPre = { y: L.S.year, team: L.S.userTeam, rank: L._annalPower() }; } catch (e) { /* 진행 우선 */ } return L; }; }
  /* 타임라인 구간: 같은 구단 연속 시즌에서 왕조·강호 시대·암흑기 */
  proto.annalEras = function () {
    const A = this.annals(), out = []; let i = 0;
    while (i < A.length) { let j = i; while (j + 1 < A.length && A[j + 1].team === A[i].team && A[j + 1].y === A[j].y + 1) j++; const seg = A.slice(i, j + 1), team = A[i].team;
      const mark = new Array(seg.length).fill(null);
      for (let a = 0; a < seg.length; a++) for (let b = a + 2; b < Math.min(seg.length, a + 5); b++) { const w = seg.slice(a, b + 1); if (w.every(x => x.ps) && w.filter(x => x.ps === '한국시리즈 우승').length >= 2) for (let k = a; k <= b; k++) mark[k] = 'dyn'; }
      const run = (ok, tag) => { let s = -1; for (let k = 0; k <= seg.length; k++) { const good = k < seg.length && ok(seg[k]) && !mark[k]; if (good && s < 0) s = k; if (!good && s >= 0) { if (k - s >= 3) for (let q = s; q < k; q++) mark[q] = tag; s = -1; } } };
      run(x => !!x.ps, 'top'); run(x => x.rank >= 8, 'dark');
      let k = 0; while (k < seg.length) { if (!mark[k]) { k++; continue; } let m = k; while (m + 1 < seg.length && mark[m + 1] === mark[k]) m++; const nm = { dyn: '왕조', top: '강호 시대', dark: '암흑기' }[mark[k]];
        out.push({ team, kind: mark[k], from: seg[k].y, to: seg[m].y, label: `${KO0[team] || team} ${nm}(${seg[k].y}${seg[m].y > seg[k].y ? '~' + seg[m].y : ''})`, titles: seg.slice(k, m + 1).filter(x => x.ps === '한국시리즈 우승').length }); k = m + 1; }
      i = j + 1; }
    return out;
  };
  proto.annalSummary = function () { const A = this.annals(); return { seasons: A.length, titles: A.filter(x => x.ps === '한국시리즈 우승').length, ps: A.filter(x => x.ps).length, w: A.reduce((a, x) => a + x.w, 0), l: A.reduce((a, x) => a + x.l, 0), teams: [...new Set(A.map(x => x.team))], eras: this.annalEras() }; };
});
