/* KBO 감독 모드: 투구 단위 진행 — 엔진이 정한 타석 결과(e)와 반드시 맞는 투구 순서를 만든다(표시 전용).
 * 엔진은 타석 결과만 계산하므로 볼카운트·구종·코스는 ⚠ 연출이다. 단, 결과와 모순되지 않게 만든다:
 *  - 삼진: 마지막 공 직전 2스트라이크(볼 0~3), 마지막 공은 헛스윙 또는 루킹 스트라이크
 *  - 볼넷: 마지막 공 직전 3볼(스트라이크 0~2), 마지막 공은 볼
 *  - 고의4구: KBO는 2018년부터 투구 없이 1루로 보내는 자동 고의4구 → 투구 0개
 *  - 몸에 맞는 공·인플레이(안타·아웃·실책·번트): 마지막 공 직전 볼 0~3·스트라이크 0~2
 *  - 마지막 공 전에는 4볼·3스트라이크가 되지 않으며, 2스트라이크 뒤 파울은 카운트를 바꾸지 않는다.
 * 카운트 분포·구종 비율은 ⚠ 일반적인 경향을 근사한 값이다. 투수 기록(투구 수)으로 저장하지 않는다. */
(function (root, factory) {
  const m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.KBOPitch = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function rnd(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const pickW = (R, w) => { let x = R() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return i; } return w.length - 1; };
  const INPLAY = { '1B': 'hit', '2B': 'hit', '3B': 'hit', HR: 'hr', OUT: 'weak', ROE: 'weak' };
  const CALL = { ball: '볼', look: '스트라이크', whiff: '헛스윙', foul: '파울', hit: '안타', hr: '홈런', weak: '타격', hbp: '몸에 맞는 공', bunt: '번트' };
  /* e: 엔진 타석 결과. 반환 [{ n, b, s(던지기 전 카운트), kind(0 빠른 공·1 변화구·2 유인구), res, call, last }] */
  function seq(e, seed) {
    if (e === 'IBB') return [];
    const R = rnd(seed), bunt = /번트/.test(e);
    let B, S;
    if (e === 'K') { B = pickW(R, [24, 32, 27, 17]); S = 2; }
    else if (e === 'BB') { B = 3; S = pickW(R, [30, 37, 33]); }
    else if (e === 'HBP') { B = pickW(R, [40, 30, 20, 10]); S = pickW(R, [40, 35, 25]); }
    else if (bunt) { B = pickW(R, [55, 30, 12, 3]); S = pickW(R, [60, 30, 10]); }
    else { B = pickW(R, [28, 30, 25, 17]); S = pickW(R, [24, 34, 42]); }
    const bag = []; for (let i = 0; i < B; i++) bag.push('ball'); for (let i = 0; i < S; i++) bag.push('strike');
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    const out = []; let b = 0, s = 0;
    const push = (res, kind, last) => { out.push({ n: out.length + 1, b, s, kind, res, call: CALL[res], last: !!last }); };
    for (const x of bag) {
      if (x === 'ball') { push('ball', R() < 0.4 ? 2 : R() < 0.5 ? 0 : 1); b++; }
      else { const r = R(), res = r < 0.45 ? 'look' : r < 0.7 ? 'whiff' : 'foul'; push(res, R() < 0.55 ? 0 : 1); s++; }
      if (s === 2) { let k = 0; while (k < 5 && R() < 0.4) { push('foul', R() < 0.5 ? 0 : 1); k++; } }
    }
    if (s === 2 && !out.some(p => p.s === 2)) { let k = 0; while (k < 5 && R() < 0.4) { push('foul', R() < 0.5 ? 0 : 1); k++; } }
    const lastRes = e === 'K' ? (R() < 0.72 ? 'whiff' : 'look') : e === 'BB' ? 'ball' : e === 'HBP' ? 'hbp' : bunt ? 'bunt' : (INPLAY[e] || 'weak');
    push(lastRes, lastRes === 'ball' ? (R() < 0.5 ? 2 : 0) : lastRes === 'whiff' ? (R() < 0.5 ? 2 : 1) : R() < 0.55 ? 0 : 1, true);
    return out;
  }
  /* 검증: 순서가 결과와 맞는지(테스트용) */
  function check(e, ps) {
    if (e === 'IBB') return ps.length === 0;
    let b = 0, s = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i], last = i === ps.length - 1; if (p.b !== b || p.s !== s || !!p.last !== last) return false;
      if (!last) { if (p.res === 'ball') b++; else if (p.res === 'foul') { if (s < 2) s++; } else if (p.res === 'look' || p.res === 'whiff') s++; else return false; if (b > 3 || s > 2) return false; }
      else { if (e === 'K' && !(s === 2 && (p.res === 'look' || p.res === 'whiff'))) return false; if (e === 'BB' && !(b === 3 && p.res === 'ball')) return false; if (e !== 'K' && e !== 'BB' && (p.res === 'look' || p.res === 'whiff' || p.res === 'ball' || p.res === 'foul')) return false; }
    }
    return true;
  }
  /* 투구 뒤 카운트 */
  function after(p) { if (p.last) return { b: p.b, s: p.s }; return p.res === 'ball' ? { b: p.b + 1, s: p.s } : p.res === 'foul' ? { b: p.b, s: Math.min(2, p.s + 1) } : { b: p.b, s: p.s + 1 }; }
  return { seq, check, after, CALL };
});
