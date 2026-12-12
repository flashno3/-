/* 선수 프로필(등번호·생년월일·체격) 채우기.
 *  - 실제 선수: KBO 공식 선수 조회 값만 쓴다(game/data/kbo_lookup_2027.csv → 데이터 d.kbo). 없는 값은 지어내지 않고 화면에 '미정'과 이유를 보여준다.
 *  - 가상 선수(게임이 만든 신인·외국인): 실제 KBO 선수의 같은 유형(투수/포수/내야/외야, 외국인 따로) 키·몸무게 분포에서 뽑고, 등번호는 구단에서 비어 있는 번호를 준다 — 화면에 '가상' 표시.
 *    난수는 선수 ID로 만든 별도 난수열(rngFor(seed, ID, 7301))이라 기존 경기·성장 난수에 영향이 없다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, clamp, gauss } = LG.OFFC;
  const idNum = id => parseInt(String(id).replace(/\D/g, ''), 10) || 0;
  /* KBO 공식 조회 값 적용(신인·외국인). 나이는 2027 − 출생연도(게임 전체 규칙과 같음) */
  proto._applyKbo = function (p, k) {
    if (!p || !k) return; if (k.no !== null && k.no !== undefined && k.no !== '') { p.no = String(k.no); p.noT = p.team; } if (k.birth) { p.birth = k.birth; const y = +k.birth.slice(0, 4); if (y > 1900) { p.age = 2027 - y + Math.max(0, this.S.year - 2027); delete p.ageEst; } }
    if (k.hand) { const m = String(k.hand).match(/^([좌우양])투([좌우양])타$/), H = { 좌: 'L', 우: 'R', 양: 'S' }; if (m) { p.throws = H[m[1]] === 'S' ? 'R' : H[m[1]]; p.bats = H[m[2]]; } }   /* 투타(KBO 상세) */
    if (k.ht) p.ht = k.ht; if (k.wt) p.wt = k.wt; if (k.kid && !p.kid) p.kidLook = k.kid; p.kboInfo = true;
  };
  /* 실제 선수 체격 분포(유형별 평균·표준편차) */
  const grp = p => p.type === 'P' ? 'P' : p.pos === 'C' ? 'C' : ['1B', '2B', '3B', 'SS'].includes(p.pos) ? 'IF' : 'OF';
  proto._bodyDist = function () {
    if (this._bd) return this._bd; const acc = {};
    for (const p of Object.values(this.S.players)) { if (!p.ht || !p.wt || p.virtBody) continue; const k = (p.foreign ? 'F' : 'D') + grp(p); (acc[k] = acc[k] || []).push([p.ht, p.wt]); }
    const st = a => { const n = a.length, mh = a.reduce((s, x) => s + x[0], 0) / n, mw = a.reduce((s, x) => s + x[1], 0) / n; const sh = Math.sqrt(a.reduce((s, x) => s + (x[0] - mh) ** 2, 0) / n), sw = Math.sqrt(a.reduce((s, x) => s + (x[1] - mw) ** 2, 0) / n); return { n, mh, mw, sh, sw }; };
    const out = {}; for (const k in acc) if (acc[k].length >= 8) out[k] = st(acc[k]); this._bd = out; return out;
  };
  const isVirtualPerson = p => !p.kid && !p.draft && !p.kboInfo && !p.f27real && (p.pro || p.virtual || (p.foreign && !p.kid));
  proto.isVirtualPerson = function (p) { return !!p && isVirtualPerson(p); };
  /* 가상 선수 체격(한 번만) */
  proto._virtBody = function (p) {
    if (!p || p.ht || !isVirtualPerson(p)) return; const D = this._bodyDist(), k = (p.foreign ? 'F' : 'D') + grp(p), d = D[k] || D['D' + grp(p)] || { mh: 183, mw: 88, sh: 5, sw: 8 };
    const r = rngFor(this.S.seed, idNum(p.id), 7301), z = gauss(r, 0, 1), zw = 0.6 * z + 0.8 * gauss(r, 0, 1);   // 키와 몸무게는 양(+)의 상관
    p.ht = Math.round(clamp(d.mh + z * d.sh, 168, 205)); p.wt = Math.round(clamp(d.mw + zw * d.sw, 62, 130)); p.virtBody = true;
  };
  /* 등번호 소유 구단 정리: 번호를 받은 구단(noT)과 지금 구단이 다르면 그 번호는 무효.
   *  게임 시작 시점(실제 상황)의 실제 선수 → 미정(새 번호 발표 전), 게임 안에서 일어난 이적(가정 영입·FA·트레이드) → 빈 번호를 '게임 배정' */
  proto._noFix = function (initial) {
    const S = this.S;
    for (const p of Object.values(S.players)) {
      if (!(p.team in S.teams) || p.no === undefined || p.no === null || p.no === '' || !p.noT || p.noT === p.team) continue;
      p.noPrev = p.no; p.no = null; if (!(initial && !p.assumed && !isVirtualPerson(p))) p.noGame = true;
    }
    for (const t of Object.keys(S.teams)) { const seen = {}; for (const p of this.players(t)) { if (p.no === undefined || p.no === null || p.no === '') continue; const k = String(p.no); if (seen[k]) { const q = (p.virtNo || p.noGame) ? p : seen[k]; q.noPrev = q.no; q.no = null; q.noGame = true; if (q === seen[k]) seen[k] = p; } else seen[k] = p; } }
    for (const p of Object.values(S.players)) if (p.noGame && (p.no === undefined || p.no === null)) this._virtNo(p, true);
  };
  /* 등번호: 가상 선수(또는 게임 안 이적 선수), 구단에서 비어 있는 번호(투수는 11~69, 야수는 1~69에서 먼저, 없으면 70~99, 그것도 다 차면 100~199) */
  proto._virtNo = function (p, game) {
    const S = this.S; if (!p || !(p.team in S.teams) || (p.no !== undefined && p.no !== null && p.no !== '') || !(isVirtualPerson(p) || game)) return;
    const used = new Set([...(this.retiredNos ? this.retiredNos(p.team) : [])].concat(this.players(p.team).map(q => q.no).filter(x => x !== undefined && x !== null && x !== '').map(String))), r = rngFor(S.seed, idNum(p.id), 7302);
    const pref = []; for (let n = p.type === 'P' ? 11 : 1; n <= 69; n++) pref.push(n); for (let i = pref.length - 1; i > 0; i--) { const j = Math.floor(r.random() * (i + 1)); [pref[i], pref[j]] = [pref[j], pref[i]]; }
    const all = pref.concat(Array.from({ length: 30 }, (_, i) => 70 + i), Array.from({ length: 100 }, (_, i) => 100 + i));   /* 1~99가 다 차면 세 자리(100~199, 실제 육성선수 번호 방식) */ const n = all.find(x => !used.has(String(x))); if (n !== undefined) { p.no = String(n); p.virtNo = true; p.noT = p.team; }
  };
  /* 신인(드래프트 지명) 중 KBO 공식 등번호가 없는 선수: 구단에서 비어 있는 번호를 무작위로 배정(⚠ 게임 배정 — 실제 번호 아님, 화면에 표시). 공식 번호가 있으면 그대로 */
  /* 국내 실제 선수 중 KBO 등록 자료에 번호가 없는 선수도 같은 방식(⚠ 게임 배정, noAuto 표시). 이적으로 새 번호 발표를 기다리는 선수·외국인은 '미정' 그대로 */
  proto._rookieNo = function (p) { if (!p || !(p.team in this.S.teams) || (p.no !== undefined && p.no !== null && p.no !== '')) return;
    if (p.draft) { p.noRookie = true; this._virtNo(p, true); return; }
    if (p.foreign || p.noPrev || p.resvMove || this.isVirtualPerson(p)) return; p.noAuto = true; this._virtNo(p, true); };
  proto._profileFill = function (initial) { this.S.profInit = true; this._noFix(initial); for (const p of Object.values(this.S.players)) { if (p.retired || p.team === 'RET') continue; this._virtBody(p); this._virtNo(p); this._rookieNo(p); } };
  /* 화면용: 비어 있는 값의 이유 */
  proto.profileNote = function (p) {
    if (!p) return null; const v = isVirtualPerson(p), noMiss = p.no === undefined || p.no === null || p.no === '', bodyMiss = !p.ht;
    const why = p.noPrev && !p.noGame ? `이적 — 새 구단 등번호 발표 전(이전 No.${p.noPrev})` : p.resvMove ? `보류 명단상 ${p.team} 이적 — 새 등번호 발표 전` : p.draft ? '2027 신인 — KBO 등록·구단 발표 전' : p.foreign ? '외국인 — KBO 등록 전' : p.team === 'MIL' ? '군 복무 중' : p.team === 'FA' ? 'FA(소속 없음)' : 'KBO 자료 없음';
    return { virtual: v, no: noMiss ? (v ? null : why) : null, body: bodyMiss ? (v ? null : why) : null };
  };
  /* 연결: 새 게임(시작 선수 전원) · 드래프트 지명 · FA 영입 · 개막 */
  { const ol = LG.OFFC.League.fromJSON; LG.OFFC.League.fromJSON = function () { const L = ol.apply(this, arguments); try { if (L.S && L.S.profInit) for (const p of Object.values(L.S.players)) if (!p.retired && p.team !== 'RET') L._rookieNo(p); } catch (e) { /* 진행 우선 */ } return L; }; }   /* 이전 저장(신인 번호 미정)도 불러올 때 배정 */
  { const oc = LG.OFFC.League.create; LG.OFFC.League.create = function () { const L = oc.apply(this, arguments); try { L._profileFill(true); } catch (e) { /* 진행 우선 */ } return L; }; }
  for (const name of ['_draftTake', '_doSign']) { const o = proto[name]; if (!o) continue; proto[name] = function (t, p) { const r = o.apply(this, arguments); try { const q = typeof p === 'string' ? this.S.players[p] : p; if (q && this.S.profInit) { this._virtBody(q); this._noFix(false); this._virtNo(q); this._rookieNo(q); } } catch (e) { /* 진행 우선 */ } return r; }; }
  for (const name of ['refreshTeam', 'repairSettings']) { const o = proto[name]; if (!o) continue; proto[name] = function () { const r = o.apply(this, arguments); try { if (this.S.profInit && !this._noFixing) { this._noFixing = true; this._noFix(false); this._noFixing = false; } } catch (e) { this._noFixing = false; } return r; }; }   /* 트레이드·영입 뒤 번호 정리 */
  { const o = proto.newSeasonSetup; proto.newSeasonSetup = function () { const r = o.apply(this, arguments); try { this._profileFill(!this.S.profInit); } catch (e) { /* 진행 우선 */ } return r; }; }
});
