/* 중계 기록(play-by-play)
 *  ① livePreState: 엔진의 한 진행(step) 안에서 타석보다 먼저 일어난 일(도루·도루 실패·폭투·포일·보크·실책 진루)을
 *     진행 전 주자·아웃에 그대로 적용해 '그 타석 직전' 주자·아웃·득점을 구한다(engine.js advance 와 같은 규칙).
 *     중계 화면 연출이 진행 전 상태가 아니라 실제 타석 직전 상태에서 시작하게 하는 데 쓴다.
 *  ② pbpSave / pbpList / pbpGet: 직접 지휘한 경기의 중계 기록을 저장(최근 PBP_N경기)해 경기 후·일정 화면에서 다시 본다.
 *     줄 형식 [이닝 표시, 문구, 플래그(1 시스템·2 득점·4 해설·8 승부처)] — 화면에 보였던 문구 그대로(새로 만들지 않음). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto } = LG.OFFC;
  const PBP_N = 12, SHIFT = { WP: 1, PB: 1, BK: 1, EA: 1 };
  proto.PBP_N = PBP_N;
  proto.livePreState = function (bb0, o0, evs) {
    const bb = (bb0 || [null, null, null]).slice(0, 3); let o = o0 || 0, runs = 0, n = 0;
    for (const e of evs || []) {
      if (e.k === 'PA') break;
      if (e.k === 'SB' || e.k === 'CS') { const id = e.b && e.b.id, i = id === undefined ? -1 : bb.indexOf(id); if (i < 0) continue; bb[i] = null; n++; if (e.k === 'CS') o++; else if (i === 2) runs++; else bb[i + 1] = id; }
      else if (SHIFT[e.k]) { if (bb[2]) runs++; bb[2] = bb[1]; bb[1] = bb[0]; bb[0] = null; n++; }
    }
    return { bb, o, runs, n };
  };
  const FL = x => (x.sys ? 1 : 0) | (x.run ? 2 : 0) | (x.cm ? 4 : 0) | (x.hot ? 8 : 0);
  /* feed: 화면 기록(최신이 앞) → 시간 순으로 저장 */
  proto.pbpSave = function (m, feed) {
    const S = this.S, a = S.pbp || (S.pbp = []);
    const rec = { y: S.year, day: m.day, post: !!m.post, lbl: m.lbl || '', home: m.home, away: m.away, rh: m.rh, ra: m.ra, n: (feed || []).length, lines: (feed || []).slice().reverse().map(x => [x.w || '', String(x.t || ''), FL(x)]) };
    a.push(rec); while (a.length > PBP_N) a.shift();
    return rec;
  };
  proto.pbpList = function () { return (this.S.pbp || []).slice(); };
  /* 정규시즌 결과 행(day·home·away)으로 찾기 — 같은 해·같은 날·같은 두 팀 */
  proto.pbpFind = function (day, home, away, y) { const Y = y === undefined ? this.S.year : y; return (this.S.pbp || []).find(r => !r.post && r.y === Y && r.day === day && r.home === home && r.away === away) || null; };
  proto.pbpFlags = function (f) { return { sys: !!(f & 1), run: !!(f & 2), cm: !!(f & 4), hot: !!(f & 8) }; };
});
