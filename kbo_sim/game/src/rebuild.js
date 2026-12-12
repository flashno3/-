/* 리빌딩 계약(장기 D): 성적 부진 → 신뢰도 하락 → 예산 감소의 악순환을 끊고 '재건'에 목표를 준다.
 *  오프시즌에 이사회와 2~3년 계약을 맺으면, 그 기간 시즌 종료 평가가 바뀐다.
 *   - 성적 평가 유예: 재정 정산의 하위권 순위 감점(−3/−6)을 −1로, 시즌 목표의 순위 평가는 0(off_finance.js·off_goals.js 연결점)
 *   - 육성 평가: 25세 이하 국내 선수 1군 출전 인원(100타석·150아웃)과 '젊은 주전'(25세 이하, 시즌 가치 1.5 이상) 인원
 *   - 조건: 시즌 종료 연봉 총액(상위 40명 기준과 같은 payroll)이 리그 평균 이하. 두 번 어기면 계약 파기
 *   - 팬: 계약 기간 관중 −2%(팬의 인내, ⚠ 가정)
 *   - 최종 평가(마지막 시즌 종료): 전력 순위(1군 상위 26명 WAR 합) 3계단 이상 상승 또는 젊은 주전 3명 이상이면 성공(신뢰도 +8, 다음 시즌 보강 예산 +10억), 아니면 실패(신뢰도 −8)
 *  이사회 동의 조건: 전력 순위 6위 이하이거나 신뢰도 50 이하(상위권 팀의 리빌딩은 받아들이지 않음). 계약이 끝난 뒤 3년 동안 다시 맺을 수 없다.
 *  기준값은 모두 ⚠ 게임 설정(tests_rebuild 와 시뮬레이션 분포로 확인). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, clamp, news, KO0 } = LG.OFFC;
  const K = { playT: 9, regT: 2, play: 2, reg: 2, payViol: -4, ok: 8, ng: -8, bonus: 10, att: 0.98, cool: 3, okRank: 3, okReg: 3 };   /* 2026-12-01 측정: 25세 이하 1군 출전 구단별 4~15명(중간 약 8), 젊은 주전 0~6명(중간 1) */
  proto.rbTerms = function () { return Object.assign({}, K); };
  proto.rebuild = function () { return this.S.rb || null; };
  proto.rebuildOn = function (y) { const r = this.S.rb, yy = y === undefined ? this.S.year : y; return !!(r && r.st === 'on' && yy >= r.from && yy <= r.to); };
  const youthPlay = (L, t) => { const S = L.S; return L.players(t).filter(p => !p.foreign && p.age <= 25 && (p.type === 'B' ? ((S.stats.bat[p.id] || {}).PA || 0) >= 100 : ((S.stats.pit[p.id] || {}).outs || 0) >= 150)); };
  const youthReg = (L, t, y) => L.players(t).filter(p => !p.foreign && p.age <= 25 && ((p.lwy || {})[y] || 0) >= 1.5);
  const lgPayAvg = L => { const ts = Object.keys(L.S.teams); return ts.reduce((a, t) => a + L.payroll(t), 0) / ts.length; };
  /* 제안 가능 여부(오프시즌, 계약 없음, 쿨다운) + 이사회 동의 여부 */
  proto.rbCheck = function () {
    const S = this.S, t = S.userTeam, f = S.fin && S.fin.teams[t], r = S.rb;
    if (S.phase !== 'offseason') return { can: false, why: '리빌딩 계약은 오프시즌에만 맺을 수 있습니다.' };
    if (r && r.st === 'on') return { can: false, why: `이미 리빌딩 계약 중입니다(${r.from}~${r.to}).` };
    if (r && r.endY && S.year < r.endY + K.cool) return { can: false, why: `지난 리빌딩 계약이 끝난 뒤 ${K.cool}년이 지나야 다시 맺을 수 있습니다(${r.endY + K.cool}년 오프시즌부터).` };
    const rk = this._decTeamRank ? this._decTeamRank() : 10, tr = f ? f.trust : 50, agree = rk >= 6 || tr <= 50;
    return { can: true, agree, rank: rk, trust: tr, why: agree ? `이사회 동의 가능(전력 ${rk}위 · 신뢰도 ${Math.round(tr)})` : `전력이 리그 ${rk}위라 이사회가 리빌딩에 동의하지 않습니다(전력 6위 이하 또는 신뢰도 50 이하일 때 가능).` };
  };
  proto.signRebuild = function (years) {
    const S = this.S, c = this.rbCheck(); if (!c.can) return c.why; if (!c.agree) return c.why; if (years !== 2 && years !== 3) return '기간은 2년 또는 3년입니다.';
    const from = S.year + 1;
    S.rb = { st: 'on', from, to: from + years - 1, y: years, signedY: S.year, start: { rank: c.rank, trust: c.trust }, viol: 0, log: [], endY: null };
    news(this, `리빌딩 계약: 이사회와 ${from}~${from + years - 1}시즌 ${years}년 재건 계약 — 순위 평가 유예, 육성·연봉 조건으로 평가받습니다.`);
    if (this.lgNews) this.lgNews('감독', `${KO0[S.userTeam] || S.userTeam}, ${years}년 리빌딩 선언`, `${KO0[S.userTeam] || S.userTeam}가 이사회와 ${from}~${from + years - 1}시즌 재건 계약을 맺었습니다. 당장의 순위보다 젊은 선수 육성에 무게를 둡니다.`, { teams: [S.userTeam], imp: 2 });
    return null;
  };
  proto.endRebuild = function () {   // 감독이 중도 종료: 신뢰도 −3
    const S = this.S, r = S.rb, f = S.fin.teams[S.userTeam]; if (!r || r.st !== 'on') return '진행 중인 리빌딩 계약이 없습니다.';
    r.st = 'quit'; r.endY = S.year; f.trust = clamp(Math.round((f.trust - 3) * 10) / 10, 0, 100); r.log.push({ y: S.year, t: '감독이 계약을 중도 종료했습니다(신뢰도 −3)' }); news(this, '리빌딩 계약을 중도 종료했습니다(이사회 신뢰도 −3).'); return null;
  };
  proto._rbNote = function (k, d) { const r = this.S.rb; if (r) (r.soft = r.soft || {})[this.S.year] = d; };
  /* 시즌 종료 평가(off_goals._seasonReport 안): 결과 행을 res 에 더하고 신뢰도 변화량을 돌려준다 */
  proto._rbEval = function (res) {
    const S = this.S, r = S.rb, t = S.userTeam, y = S.year; if (!this.rebuildOn(y)) return 0; let d = 0;
    const np = youthPlay(this, t).length, nr = youthReg(this, t, y).length, pay = this.payroll(t), avg = lgPayAvg(this);
    const dp = np >= K.playT ? K.play : 0, dg = nr >= K.regT ? K.reg : 0, okPay = pay <= avg, dv = okPay ? 0 : K.payViol;
    res.push({ k: 'rb_play', label: `리빌딩: 25세 이하 ${K.playT}명 이상 1군 출전`, got: `${np}명`, ok: np >= K.playT, d: dp });
    res.push({ k: 'rb_reg', label: `리빌딩: 젊은 주전(25세 이하·시즌 가치 1.5+) ${K.regT}명 이상`, got: `${nr}명`, ok: nr >= K.regT, d: dg });
    res.push({ k: 'rb_pay', label: `리빌딩: 연봉 총액 리그 평균 이하`, got: `${pay.toFixed(1)}억 / 평균 ${avg.toFixed(1)}억`, ok: okPay, d: dv });
    d += dp + dg + dv; if (!okPay) r.viol++;
    r.log.push({ y, t: `${y - r.from + 1}년차 평가: 젊은 선수 출전 ${np}명 · 젊은 주전 ${nr}명 · 연봉 ${okPay ? '조건 충족' : '조건 위반'}${r.soft && r.soft[y] ? ` · 순위 감점 ${r.soft[y]} → −1 완화` : ''}` });
    if (r.viol >= 2) { r.st = 'broken'; r.endY = y; d += -5; res.push({ k: 'rb_end', label: '리빌딩 계약 파기(연봉 조건 2회 위반)', got: '파기', ok: false, d: -5 }); r.log.push({ y, t: '연봉 조건을 두 번 어겨 계약이 파기됐습니다(신뢰도 −5)' }); news(this, '리빌딩 계약 파기: 연봉 조건 2회 위반'); return d; }
    if (y === r.to) {   // 최종 평가
      const rk = this._decTeamRank ? this._decTeamRank() : r.start.rank, up = r.start.rank - rk, ok = up >= K.okRank || nr >= K.okReg, f = S.fin.teams[t];
      r.st = ok ? 'done' : 'failed'; r.endY = y; r.final = { rank0: r.start.rank, rank1: rk, reg: nr, ok };
      const dd = ok ? K.ok : K.ng; d += dd; if (ok) f.boardExtra = Math.round(((f.boardExtra || 0) + K.bonus) * 10) / 10;
      res.push({ k: 'rb_final', label: `리빌딩 최종 평가: 전력 ${K.okRank}계단 상승 또는 젊은 주전 ${K.okReg}명`, got: `전력 ${r.start.rank}위 → ${rk}위 · 젊은 주전 ${nr}명`, ok, d: dd });
      const txt = ok ? `리빌딩 성공 — 전력 ${r.start.rank}위 → ${rk}위, 젊은 주전 ${nr}명. 이사회가 다음 시즌 보강 예산 ${K.bonus}억을 늘립니다.` : `리빌딩 실패 — 전력 ${r.start.rank}위 → ${rk}위, 젊은 주전 ${nr}명. 이사회의 실망이 큽니다.`;
      r.log.push({ y, t: txt }); news(this, txt); if (this.lgNews) this.lgNews('감독', `${KO0[t] || t} 리빌딩 ${ok ? '성공' : '실패'} 평가`, txt, { teams: [t], imp: 2 });
    }
    return d;
  };
  /* 계약 기간 개막: 팬의 인내(관중 −2%) */
  { const o = proto.newSeasonSetup; proto.newSeasonSetup = function () { const r = o.apply(this, arguments); try { if (this.rebuildOn()) { const f = this.S.fin && this.S.fin.teams[this.S.userTeam]; if (f) f.attMult = (f.attMult || 1) * K.att; } } catch (e) { /* 진행 우선 */ } return r; }; }
  /* 화면용 상태 */
  proto.rbStatus = function () {
    const S = this.S, r = S.rb, t = S.userTeam; if (!r) return null; const on = r.st === 'on';
    return Object.assign({}, r, { on, yearN: on ? Math.max(1, Math.min(r.y, S.year - r.from + 1)) : null, live: on && S.phase !== 'offseason' ? { play: youthPlay(this, t).length, pay: this.payroll(t), avg: lgPayAvg(this) } : null });
  };
});
