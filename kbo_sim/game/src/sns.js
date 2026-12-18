/* KBO 감독 모드: 구단 공식 SNS(가상) — Stove Office 비교 차용 7
 *  - 게시물은 이미 기록된 '우리 구단' 소식(S.news)에서만 만든다: 경기 결과(스코어·수훈 줄 그대로), 기록 달성, FA 영입·재계약·트레이드, 부상·부상 복귀, 감독 취임.
 *    스태프 회의·결정·자동 보정·분위기 같은 내부 소식은 올리지 않는다. 문구는 원문 사실만 옮기고 새 사실을 만들지 않는다.
 *  - 팔로워(가상) = 1000 × (골수 팬 × 3 + 일반 팬 × 1.2 + 신규 팬 × 0.6) — 팬층(fans.js)에서 계산. 실제 구단 계정 수치가 아니다.
 *  - 좋아요·댓글 수(가상) = 팔로워 × 종류별 반응률 × (0.75~1.25, 게시물 문구로 고정한 난수). 게시 시점에 계산해 저장하므로 나중에 바뀌지 않는다.
 *  - 표시 전용: 경기·재정·팬층 규칙에는 영향을 주지 않는다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto } = LG.OFFC;
  const MAX = 200, RATE = { win: 0.02, walk: 0.035, loss: 0.006, draw: 0.008, record: 0.03, sign: 0.035, trade: 0.03, inj: 0.01, back: 0.015, hello: 0.04 };
  const hh = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const GAME = /^(?:\[[^\]]+\] )?(\S+)전 (\d+):(\d+) (승|패|무)(?: \(([^)]*)\))?(?: — (.*))?$/;
  /* 소식 한 줄 → 게시물(없으면 null). 원문 사실만 사용 */
  proto._snsFrom = function (x) {
    const t = x.text || '', S = this.S; let m;
    if ((m = t.match(GAME))) {
      const [, opp, a, b, r, streak, line] = m, walk = /끝내기/.test(t), kind = r === '승' ? (walk ? 'walk' : 'win') : r === '패' ? 'loss' : 'draw';
      const head = r === '승' ? `${walk ? '끝내기 ' : ''}승리! ${opp}전 ${a}:${b}` : r === '패' ? `${opp}전 ${a}:${b} 패배` : `${opp}전 ${a}:${b} 무승부`;
      const tail = r === '승' ? (streak && /연승/.test(streak) ? ` (${streak})` : '') : r === '패' ? '. 다음 경기에서 다시 힘내겠습니다.' : '';
      return { kind, text: `${head}${tail}${line ? `\n${line}` : ''}`, tag: r === '승' ? '#승리' : '#경기결과' };
    }
    if ((m = t.match(/^(?:대)?기록: (.+)$/))) return { kind: 'record', text: `🏅 ${m[1]}`, tag: '#기록' };
    if (/^FA .+영입/.test(t)) return { kind: 'sign', text: `🖊 공식 발표 — ${t}`, tag: '#웰컴' };
    if (/^\S+ 재계약 \(|^\S+ 비FA 다년계약 \(/.test(t)) return { kind: 'sign', text: `🖊 ${t}`, tag: '#재계약' };
    if (/^트레이드/.test(t)) return { kind: 'trade', text: `🔁 공식 발표 — ${t}`, tag: '#트레이드' };
    if ((m = t.match(/^부상: (\S+) — ([^,(]+)/))) return { kind: 'inj', text: `${m[1]} 선수가 ${m[2].trim()} 진단을 받았습니다. 빠른 회복을 응원해 주세요.`, tag: '#쾌유기원' };
    if ((m = t.match(/^부상 복귀: (\S+)/))) return { kind: 'back', text: `${m[1]} 선수가 부상에서 회복해 2군에서 컨디션을 끌어올리고 있습니다.`, tag: '#돌아온' };
    if ((m = t.match(/^감독 배경: (\S+(?: \S+)*?) —/))) return { kind: 'hello', text: `${this.mgrName ? this.mgrName() : ''} 감독이 ${S.year} 시즌 지휘봉을 잡습니다. (${m[1]})`, tag: '#신임감독' };
    return null;
  };
  proto.snsFollowers = function () { const F = this.fanBase ? this.fanBase(this.S.userTeam) : null; if (!F) return 0; return Math.round(1000 * (F.c * 3 + F.g * 1.2 + F.n * 0.6)); };
  proto.snsState = function () { const S = this.S; S.sns = S.sns || { posts: [], last: null }; return S.sns; };
  /* 새 소식을 게시물로 옮긴다(가장 최근에 처리한 소식 뒤의 것만, 오래된 것부터) */
  proto.snsSync = function () {
    const S = this.S, st = this.snsState(), key = x => `${x.year}|${x.day}|${x.text}`, fresh = [];
    let found = !st.last; for (const x of (S.news || [])) { if (st.last && key(x) === st.last) { found = true; break; } fresh.push(x); }
    if (!fresh.length) return 0; st.last = key(fresh[0]); let n = 0; const fol = this.snsFollowers();
    /* 표시해 둔 마지막 소식이 뉴스 목록에서 바뀌거나 빠지면(같은 날 소식 갱신·목록 정리) 처음부터 다시 훑게 된다 → 이미 올린 게시물(같은 id)은 늘 건너뛰고, 표시를 못 찾았을 때만 마지막 게시 날짜 이전 소식도 건너뛴다(예전에는 전부 중복 게시) */
    const have = new Set(st.posts.map(q => q.id)), lastYD = !found && st.posts.length ? st.posts[0].y * 1000 + (st.posts[0].d || 0) : -1;
    for (const x of fresh.reverse()) {
      if (x.year * 1000 + (x.day || 0) < lastYD) continue; const p = this._snsFrom(x); if (!p) continue; const h = hh(key(x)); if (have.has(h.toString(36))) continue; have.add(h.toString(36)); const likes = Math.max(1, Math.round(fol * RATE[p.kind] * (0.75 + 0.5 * ((h % 1000) / 999))));
      st.posts.unshift({ id: h.toString(36), y: x.year, d: x.day, kind: p.kind, text: p.text, tag: p.tag, likes, cm: Math.max(0, Math.round(likes * (0.03 + 0.03 * ((h >>> 10) % 100) / 99))), fol }); n++;
    }
    if (st.posts.length > MAX) st.posts.length = MAX; return n;
  };
  proto.snsFeed = function (n) { this.snsSync(); return this.snsState().posts.slice(0, n || 30); };
  const oPD = proto.playDay;
  proto.playDay = function () { const r = oPD.apply(this, arguments); try { this.snsSync(); } catch (e) { /* SNS 실패는 진행에 영향 없음 */ } return r; };
  for (const k of ['faAdvance', 'startNewSeason', 'startOffseason']) { const o = proto[k]; if (o) proto[k] = function () { const r = o.apply(this, arguments); try { this.snsSync(); } catch (e) { /* SNS 실패는 진행에 영향 없음 */ } return r; }; }   /* 소식 보관 한도(120개)를 넘기기 전에 옮긴다 */
  proto.snsTerms = function () { return { rate: Object.assign({}, RATE), max: MAX }; };
});
