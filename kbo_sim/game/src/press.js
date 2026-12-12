/* 전담 기자와 미디어 관계(장기 L6). 기자·매체는 모두 가상 인물·가상 매체(화면에 (가상) 표시, 실존 기자·언론사 아님).
 *  - 기자 4명: 호의형·비판형·데이터형·특종형. 관계 −10~+10(시작 0).
 *  - 기자회견 답변(drama.js)마다 성향에 따라 관계가 오르내린다. 한 달(30일)에 한 번 한 기자에게 단독 인터뷰를 줄 수 있다(그 기자 +3, 나머지 −1).
 *  - 정규시즌 14일마다 한 기자가 칼럼을 쓴다. 논조 = 최근 14일 성적(승률−.500)×10 + 순위 보정 + 관계×0.3 + 성향(호의 +1, 비판 −1), 데이터형은 관계 대신 득실차 기대 승률과 실제의 차이를 본다.
 *    칼럼은 실제 기록(순위·최근 전적·팀 최고 활약 선수)만 쓴다.
 *  - 해가 바뀌면 관계는 0 쪽으로 30% 돌아간다.
 *  - 효과(⚠ 게임 설정, 작게): 시즌 결산 때 최근 칼럼 6편 평균 논조가 +0.5 이상이면 이사회 신뢰도 +1, −0.5 이하면 −1. 칼럼마다 팬 충성도 지수 ±0.3(논조 부호). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, clamp, KO0 } = LG.OFFC;
  const r1 = x => Math.round(x * 10) / 10;
  const iga = w => { const c = (w || '').charCodeAt((w || '').length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? w + '이' : w + '가'; };   /* 받침 있으면 이, 없으면 가 */
  const REP = [
    { k: 'warm', name: '한서윤', outlet: '그라운드 레터', type: '호의형', bias: 1, like: { credit: 2, shield: 2, fans: 1, push: -1, quiet: 0 } },
    { k: 'critic', name: '도재혁', outlet: '다이아몬드 크로니클', type: '비판형', bias: -1, like: { push: 2, fans: 0, credit: 0, shield: -1, quiet: -2 } },
    { k: 'data', name: '문지후', outlet: '세이버 노트', type: '데이터형', bias: 0, like: { quiet: 1, push: 0, credit: 0, shield: 0, fans: -1 } },
    { k: 'scoop', name: '배나래', outlet: '더그아웃 속보', type: '특종형', bias: 0, like: { quiet: -2, push: 1, credit: 1, shield: 1, fans: 1 } }];
  const K = { every: 14, grantEvery: 30, grantUp: 3, grantDn: -1, relK: 0.3, recent: 6, trustHi: 0.5, trustLo: -0.5, flK: 0.3, decay: 0.7 };
  proto.reporters = function () { const M = this._media(); return REP.map(r => ({ k: r.k, name: r.name + '(가상)', outlet: r.outlet + '(가상)', type: r.type, rel: M.rel[r.k] || 0, like: Object.assign({}, r.like) })); };
  proto._media = function () { const S = this.S; return S.media = S.media || { rel: {}, cols: [], next: 0, grantDay: -99, grantY: 0 }; };
  proto._relAdd = function (k, d) { const M = this._media(); M.rel[k] = clamp((M.rel[k] || 0) + d, -10, 10); };
  { const o = proto._pressConResolve; if (o) proto._pressConResolve = function (e, k) { const r = o.apply(this, arguments); try { const ch = []; for (const R of REP) { const d = R.like[k] || 0; if (d) { this._relAdd(R.k, d); ch.push(`${R.name} ${d > 0 ? '+' : ''}${d}`); } } return ch.length ? `${r} (기자 관계: ${ch.join(', ')})` : r; } catch (x) { return r; } }; }
  proto.grantCheck = function () { const S = this.S, M = this._media(); if (S.phase !== 'regular') return '단독 인터뷰는 정규시즌에만 줄 수 있습니다.'; if (M.grantY === S.year && S.day - M.grantDay < K.grantEvery) return `단독 인터뷰는 ${K.grantEvery}일에 한 번입니다(다음: ${M.grantDay + K.grantEvery}일차부터).`; return null; };
  proto.grantInterview = function (k) { const e = this.grantCheck(); if (e) return e; const R = REP.find(x => x.k === k); if (!R) return '없는 기자입니다.'; const S = this.S, M = this._media(); for (const x of REP) this._relAdd(x.k, x.k === k ? K.grantUp : K.grantDn); M.grantDay = S.day; M.grantY = S.year;
    S.press = S.press || []; S.press.unshift({ y: S.year, d: S.day, kind: 'col', head: `[단독] ${R.outlet}(가상) ${R.name} 기자, ${this.mgrName ? this.mgrName() : ''} 감독 단독 인터뷰`, fan: '' }); if (S.press.length > 40) S.press.length = 40; this.invalidate(); return null; };
  /* 칼럼: 최근 14일 실제 기록 */
  proto._colFacts = function () {
    const S = this.S, t = S.userTeam, st = this.standings(), me = st.find(x => x.team === t), g = (S.results || []).filter(x => (x.home === t || x.away === t) && x.day > S.day - K.every);
    let w = 0, l = 0; for (const x of g) { const h = x.home === t, a = h ? x.rh : x.ra, b = h ? x.ra : x.rh; if (a > b) w++; else if (b > a) l++; }
    const best = this.players(t).map(p => ({ p, v: this.war(p) })).sort((a, b) => b.v - a.v)[0], R = S.rec[t], rs = R[3], ra = R[4], py = rs + ra > 0 ? rs * rs / (rs * rs + ra * ra) : 0.5, wp = (R[0] + R[1]) ? R[0] / (R[0] + R[1]) : 0.5;
    return { rank: me ? me.rank : 5, w, l, best: best ? best.p.ko : '', py, wp };
  };
  proto._columnDay = function (d) {
    const S = this.S; if (S.phase !== 'regular' || S.mediaOff) return; const M = this._media(); if (M.y !== S.year) { M.y = S.year; M.next = S.day + K.every; for (const k of Object.keys(M.rel)) M.rel[k] = r1(M.rel[k] * K.decay); }   /* 해가 바뀌면 관계가 0 쪽으로 30% 돌아간다(최근 관계 중심) */ if (S.day < M.next) return; M.next = S.day + K.every;
    const i = (M.cols.filter(c => c.y === S.year).length + S.year) % REP.length, R = REP[i], F = this._colFacts(), rel = M.rel[R.k] || 0;
    const base = F.w + F.l ? (F.w / (F.w + F.l) - 0.5) * 10 : 0, rk = F.rank <= 3 ? 1 : F.rank >= 8 ? -1 : 0;
    const tone = r1(clamp(R.k === 'data' ? base * 0.6 + (F.wp - F.py) * -20 + rk : base + rk + rel * K.relK + R.bias, -5, 5));
    const team = KO0[S.userTeam] || S.userTeam, rec = `최근 ${K.every}일 ${F.w}승 ${F.l}패, ${F.rank}위`;
    let head;
    if (R.k === 'data') head = F.wp - F.py > 0.03 ? `${team}, 득실차보다 ${Math.round((F.wp - F.py) * 144)}승 더 거뒀다 — 운이 따른 성적인가(${rec})` : F.py - F.wp > 0.03 ? `${team}, 득실차로는 ${Math.round((F.py - F.wp) * 144)}승을 덜 챙겼다 — 반등 여지(${rec})` : `${team}, 성적과 득실차가 맞아떨어진다(${rec})`;
    else if (tone >= 2) head = R.k === 'warm' ? `${team}의 상승세, ${iga(F.best)} 이끈다(${rec})` : R.k === 'scoop' ? `[취재] 더그아웃 분위기 최고조, ${F.best} 중심으로 뭉친 ${team}(${rec})` : `${team}, 칭찬받을 만한 2주(${rec})`;
    else if (tone <= -2) head = R.k === 'critic' ? `${team}, 이대로 괜찮은가 — 운영에 물음표(${rec})` : R.k === 'scoop' ? `[취재] ${team} 내부에서 나오는 우려의 목소리(${rec})` : `${team}, 힘든 2주였지만 ${F.best ? iga(F.best).slice(0, -1) + (iga(F.best).endsWith('이') ? '은' : '는') : ''} 버텼다(${rec})`;
    else head = R.k === 'critic' ? `${team}, 아직 판단은 이르다(${rec})` : `${team}의 2주 — ${iga(F.best)} 눈에 띈다(${rec})`;
    const c = { y: S.year, d: S.day, k: R.k, tone, head }; M.cols.push(c); if (M.cols.length > 60) M.cols.shift();
    S.press = S.press || []; S.press.unshift({ y: S.year, d: S.day, kind: 'col', head: `[칼럼] ${R.outlet}(가상) ${R.name} — ${head}`, fan: tone >= 2 ? '팬 반응: 칼럼에 공감 댓글이 이어집니다.' : tone <= -2 ? '팬 반응: 칼럼을 두고 커뮤니티가 술렁입니다.' : '' }); if (S.press.length > 40) S.press.length = 40;
    const f = S.fin && S.fin.teams[S.userTeam]; if (f && Math.abs(tone) >= 2) f.fl = clamp(r1((f.fl === undefined ? 100 : f.fl) + Math.sign(tone) * K.flK), 0, 105);
  };
  { const o = proto._pressConDay; proto._pressConDay = function (d) { const r = o ? o.apply(this, arguments) : undefined; try { this._columnDay(d); } catch (e) { /* 진행 우선 */ } return r; }; }
  proto.mediaTone = function () { const M = this._media(), c = M.cols.slice(-K.recent); return c.length ? r1(c.reduce((a, x) => a + x.tone, 0) / c.length) : 0; };
  { const o = proto._finTrustRule; if (o) proto._finTrustRule = function (t, f) { let d = o.apply(this, arguments); try { if (t === this.S.userTeam && this.S.media && !this.S.mediaOff) { const m = this.mediaTone(); if (m >= K.trustHi) d += 1; else if (m <= K.trustLo) d -= 1; } } catch (e) { /* 진행 우선 */ } return d; }; }
  proto.mediaInfo = function () { const S = this.S, M = this._media(); return { reps: this.reporters(), tone: this.mediaTone(), cols: M.cols.slice(-8).reverse().map(c => Object.assign({ who: (REP.find(r => r.k === c.k) || {}).name + '(가상)' }, c)), grantErr: this.grantCheck(), terms: Object.assign({}, K) }; };
});
