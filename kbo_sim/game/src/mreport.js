/* KBO 감독 모드: 월간 감독 평가서(FM 월간 보고서 · 이사회/팬 신뢰 분리 차용)
 *  - 정규시즌 중 달이 바뀌면(3월 개막 경기는 4월, 10월 잔여 경기는 9월 평가서에 포함)(그 달 마지막 경기까지 끝난 뒤, 다음 경기일 시작 전) 지난달 평가서를 한 장 만든다. 마지막 달은 정규시즌 마지막 경기 직후(늦어도 포스트시즌 시작 때) 닫는다.
 *  - 새 점수를 만들지 않는다. 이미 있는 값만 묶는다:
 *    · 이사회: 이사회 신뢰도(S.fin.teams[t].trust) — 이번 달 변화는 결정 소식 처리(resolveEvent) 앞뒤 차이로 정확히 나누고, 나머지는 '그 밖의 운영 결정'으로 남긴다(합계 = 실제 변화).
 *      '지금 순위로 끝나면' 시즌 목표 평가 예상치(off_goals.js 시즌 결산과 같은 식: 순위 +5/+3/0/−3, 유망주 +2. 리빌딩 계약 평가는 빠짐).
 *    · 팬: 경기당 홈 관중(finAtt, 같은 관중 모델)의 달 초·말 비교 + 팬 목소리(fanVoice). 팬층 크기는 시즌 결산 때만 바뀐다.
 *    · 라커룸: 라커룸 분위기(chemistry, 0~100)와 그 구성 요소.
 *  - 다음 달 주의점: 다음 달에 있는 시즌 일정 표시(트레이드 마감 등), 불만 선수, 지켜야 할 약속, 순위 목표와의 차이.
 *  - 저장: S.mrep = { cur: 진행 중인 달 기준값, list: 평가서(최근 14장) }. 표시 전용 — 경기·재정·난수 흐름에 영향 없음. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, news, KO0 } = LG.OFFC;
  const MAX = 14, r1 = x => Math.round(x * 10) / 10;
  const MR = S => (S.mrep = S.mrep || { cur: null, list: [] });
  const trustOf = L => { const f = L.S.fin && L.S.fin.teams[L.S.userTeam]; return f && f.trust !== undefined ? f.trust : null; };
  proto._mrepMonth = function (d) { const m = this.dateOf(d).getUTCMonth() + 1; return m <= 3 ? 4 : m >= 10 ? 9 : m; };   /* 개막 3월은 4월과, 10월 잔여 경기는 9월과 묶는다(며칠짜리 평가서를 피하는 게임 설정) */
  const realM = (L, d) => L.dateOf(d).getUTCMonth() + 1;
  proto._mrepOpen = function (d) {
    const S = this.S, t = S.userTeam; let att = null; try { att = this.finReady && this.finReady() ? Math.round(this.finAtt(t)) : null; } catch (e) { att = null; }
    MR(S).cur = { y: S.year, m: this._mrepMonth(d), d0: d, team: t, trust0: trustOf(this), chem0: this.chemistry ? this.chemistry().v : null, att0: att, tr: [] };
  };
  /* 다음 날 시작 전: 달이 바뀌었으면 지난달을 닫고 새 달을 연다 */
  proto._mrepDay = function () {
    const S = this.S; if ((S.phase !== 'regular' && S.phase !== 'preseason') || !S.schedule) return;   /* 개막일(preseason → playDay 안에서 regular)도 포함 */ const d = S.day; if (d >= S.schedule.length) return; const R = MR(S), c = R.cur;
    if (c && (c.y !== S.year || c.team !== S.userTeam)) { R.cur = null; }
    if (!R.cur) { this._mrepOpen(d); return; }
    if (this._mrepMonth(d) !== R.cur.m && d > R.cur.d0) { this._mrepClose(d); this._mrepOpen(d); }
  };
  proto._mrepProj = function () {
    const gs = this.goalStatus ? this.goalStatus() : null; if (!gs || !gs.played) return null;
    const rd = gs.rank.goal - gs.rank.cur, rb = !!(this.rebuildOn && this.rebuildOn()), dr = rb ? 0 : rd >= 2 ? 5 : rd >= 0 ? 3 : rd <= -3 ? -3 : 0, dy = gs.youth.ok ? 2 : 0;
    return { rank: gs.rank.cur, goal: gs.rank.goal, dr, youth: gs.youth.cur, yGoal: gs.youth.goal, dy, d: dr + dy, rb };
  };
  proto._mrepWatch = function (d1) {
    const S = this.S, t = S.userTeam, out = [], len = S.schedule.length; let d2 = len; for (let d = d1; d < len; d++) if (this._mrepMonth(d) !== this._mrepMonth(d1)) { d2 = d; break; }
    if (d1 < len && this.seasonMarks) for (const x of this.seasonMarks().marks) if (x.d >= d1 && x.d < d2) out.push({ k: 'mark', txt: `${this.dateStr(x.d)} ${x.t}` });
    const un = this.players(t).filter(p => p.unrest); if (un.length) out.push({ k: 'unrest', txt: `불만 선수 ${un.length}명(${un.slice(0, 2).map(p => p.ko).join('·')}${un.length > 2 ? ' 외' : ''}) — 면담이나 기용으로 풀지 않으면 라커룸이 가라앉습니다` });
    const pr = this.players(t).filter(p => p.promise && p.promise.y >= S.year - 1); if (pr.length) out.push({ k: 'promise', txt: `지켜야 할 약속 ${pr.length}건(${pr.slice(0, 2).map(p => p.ko).join('·')}${pr.length > 2 ? ' 외' : ''})` });
    const pj = this._mrepProj(); if (pj && pj.rank > pj.goal && !pj.rb) out.push({ k: 'goal', txt: `순위 목표 ${pj.goal}위까지 ${pj.rank - pj.goal}계단 — 이대로면 순위 평가 ${pj.dr >= 0 ? '+' : ''}${pj.dr}` });
    return out;
  };
  proto._mrepClose = function (dEnd) {
    const S = this.S, R = MR(S), c = R.cur; if (!c) return null; const t = c.team;
    const games = (S.results || []).filter(x => x.day >= c.d0 && x.day < dEnd && (x.home === t || x.away === t)), w = games.filter(x => (x.home === t ? x.rh > x.ra : x.ra > x.rh)).length, l = games.filter(x => (x.home === t ? x.rh < x.ra : x.ra < x.rh)).length;
    const me = this.standings().find(x => x.team === t) || {}, tr1 = trustOf(this), dT = c.trust0 !== null && tr1 !== null ? r1(tr1 - c.trust0) : null;
    const evs = c.tr.slice(), evSum = r1(evs.reduce((a, x) => a + x.d, 0)), rest = dT !== null ? r1(dT - evSum) : 0; if (Math.abs(rest) >= 0.05) evs.push({ t: '그 밖의 운영 결정(지원 요청·방출 위약 등)', d: rest });
    const ch = this.chemistry ? this.chemistry() : null; let att = null; try { att = this.finReady && this.finReady() ? Math.round(this.finAtt(t)) : null; } catch (e) { att = null; }
    const voice = this.fanVoice ? this.fanVoice(t).map(x => x.txt) : [], size = this.fanSize ? this.fanSize(t) : null;
    const m0 = realM(this, c.d0), m1 = realM(this, Math.max(c.d0, dEnd - 1)), lab = m0 !== m1 ? `${m0}·${m1}월` : `${m1}월`;
    const rep = { y: c.y, m: c.m, lab, team: t, d0: c.d0, d1: dEnd - 1, w, l, dr: games.length - w - l, rank: me.rank || null, W: me.w, Lo: me.l, D: me.d,
      board: { trust: tr1, d: dT, items: evs.sort((a, b) => Math.abs(b.d) - Math.abs(a.d)), proj: this._mrepProj() },
      fans: { att0: c.att0, att, size, voice: voice.slice(0, 3) },
      room: { v: ch ? ch.v : null, d: ch && c.chem0 !== null ? ch.v - c.chem0 : null, tag: ch ? ch.tag : null, items: ch ? ch.items.slice().sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4) : [] },
      watch: this._mrepWatch(dEnd) };
    const key = []; key.push({ ax: '성적', txt: `${lab} ${w}승 ${l}패${rep.dr ? ' ' + rep.dr + '무' : ''} — ${me.rank || '?'}위`, v: w - l });
    if (rep.board.items.length) { const x = rep.board.items[0]; key.push({ ax: '이사회', txt: `${x.t} (신뢰도 ${x.d >= 0 ? '+' : ''}${x.d})`, v: x.d }); }
    if (rep.room.items.length) { const x = rep.room.items[0]; key.push({ ax: '라커룸', txt: `${x[0]} (분위기 ${x[1] >= 0 ? '+' : ''}${x[1]})`, v: x[1] }); }
    rep.key = key; R.list.push(rep); if (R.list.length > MAX) R.list.splice(0, R.list.length - MAX); R.cur = null;
    news(this, `월간 평가서(${lab}): ${w}승 ${l}패 · 이사회 신뢰도 ${tr1 === null ? '—' : r1(tr1)}${dT !== null ? `(${dT >= 0 ? '+' : ''}${dT})` : ''} · 라커룸 ${rep.room.v === null ? '—' : rep.room.v}(${rep.room.tag || '—'})`);
    if (S.news && S.news[0]) S.news[0].mrep = c.y + '-' + c.m;
    return rep;
  };
  proto.monthReports = function () { const S = this.S; return (MR(S).list || []).slice().reverse(); };
  proto.monthReport = function (key) { return (MR(this.S).list || []).find(x => x.y + '-' + x.m === key) || null; };
  /* 결정 소식 처리 앞뒤 신뢰도 차이 = 그 결정의 몫 */
  { const o = proto.resolveEvent; proto.resolveEvent = function (id) { const S = this.S, t0 = trustOf(this), e = ((S.events || {}).list || []).find(x => x.id === id), r = o.apply(this, arguments);
    try { const t1 = trustOf(this), c = S.mrep && S.mrep.cur; if (c && t0 !== null && t1 !== null && Math.abs(t1 - t0) >= 0.05) c.tr.push({ t: e ? e.title : '결정', d: r1(t1 - t0) }); } catch (er) { /* 기록 실패는 진행에 영향 없음 */ } return r; }; }
  /* 정규시즌 마지막 경기가 끝나면 바로 마지막 달을 닫는다(내 경기 직접 지휘로 끝나는 경우 포함) */
  proto._mrepEnd = function () { const S = this.S; if (S.mrep && S.mrep.cur && S.mrep.cur.y === S.year && S.schedule && S.day >= S.schedule.length) this._mrepClose(S.schedule.length); };
  { const o = proto.playDay; proto.playDay = function () { try { this._mrepDay(); } catch (e) { /* 진행 우선 */ } const r = o.apply(this, arguments); try { this._mrepEnd(); } catch (e) { /* 진행 우선 */ } return r; }; }
  { const o = proto.finishUserGame; proto.finishUserGame = function () { const r = o.apply(this, arguments); try { this._mrepEnd(); } catch (e) { /* 진행 우선 */ } return r; }; }
  { const o = proto.startPostseason; proto.startPostseason = function () { try { const S = this.S; if (S.mrep && S.mrep.cur && S.mrep.cur.y === S.year && /^regular/.test(S.phase)) this._mrepClose(S.schedule.length); } catch (e) { /* 진행 우선 */ } return o.apply(this, arguments); }; }
});
