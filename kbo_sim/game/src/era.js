/* 리그 시대 변화(장기 C): '매 시즌이 같은 고리의 반복'을 깨는 장치.
 *  ① 리그 연대기: 시즌마다 우승·준우승·경기당 득점/홈런·홈런왕·MVP·규정 변화를 남기고, 5시즌마다 시대 이름을 붙인다(게임 안 기록만 사용).
 *  ② 가상 규정 변화: 2029년 오프시즌부터 4~6년마다 규정위원회(가상)가 다음 시즌 규정 변화를 발표한다.
 *     실제로 있었던 변화 '유형'을 참고한 가상 시나리오다 — 공인구 반발계수 조정(KBO 2019년 반발계수 하향 같은 유형), ABS 스트라이크존 조정(KBO 2024년 ABS 도입 이후의 존 논의 같은 유형),
 *     마운드 높이 조정(MLB 1969년 마운드 하향 같은 유형). 2027년 이후 실제 KBO 규정 변화를 뜻하지 않는다(화면에 '가상' 표시, 설정에서 끌 수 있음).
 *     효과는 경기 엔진에 넘기는 리그 기준값만 바꿔(odds 배율) 실제 경기 결과의 홈런·삼진·볼넷 빈도를 조정한다 — 선수 능력치(OVR·WAR 평가)는 그대로.
 *     누적 배율은 0.85~1.15 안, ±8%를 넘으면 되돌리는 쪽 변화가 더 자주 나온다. 효과 크기는 ⚠ 게임 설정. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, clamp, news, KO0 } = LG.OFFC;
  const RULES = [
    { k: 'ball_up', title: '공인구 반발계수 상향', fx: { hr: 1.08 }, why: '타격전을 원하는 흥행 요구', ref: '공인구 반발계수 조정 유형(KBO 2019년 반발계수 하향의 반대 방향)' },
    { k: 'ball_down', title: '공인구 반발계수 하향', fx: { hr: 0.92 }, why: '홈런 과잉 지적', ref: '공인구 반발계수 조정 유형(KBO 2019년 반발계수 하향과 같은 방향)' },
    { k: 'zone_tight', title: 'ABS 스트라이크존 축소', fx: { k: 0.96, bb: 1.05 }, why: '투고타저 완화', ref: 'ABS 존 조정 유형(KBO 2024년 ABS 도입 이후 존 논의)' },
    { k: 'zone_wide', title: 'ABS 스트라이크존 확대', fx: { k: 1.04, bb: 0.95 }, why: '경기 시간 단축', ref: 'ABS 존 조정 유형(KBO 2024년 ABS 도입 이후 존 논의)' },
    { k: 'mound_down', title: '마운드 높이 하향', fx: { k: 0.97, hr: 1.03 }, why: '타자 친화 환경 조성', ref: '마운드 높이 조정 유형(MLB 1969년 마운드 하향)' },
    { k: 'mound_up', title: '마운드 높이 상향', fx: { k: 1.03, hr: 0.97 }, why: '투수 보호·투수전 회복', ref: '마운드 높이 조정 유형(MLB 1969년 마운드 하향의 반대 방향)' }];
  const FIRST = 2029, CAP = [0.85, 1.15], STATS = ['hr', 'k', 'bb'];
  proto.era = function () { const S = this.S; return S.era = S.era || { on: true, rules: [], fx: { hr: 1, k: 1, bb: 1 }, next: FIRST }; };
  proto.setEraOn = function (v) { this.era().on = !!v; this.invalidate(); };
  proto.eraFx = function () { const E = this.era(); return E.on ? E.fx : { hr: 1, k: 1, bb: 1 }; };
  /* 엔진에 넘기는 리그 기준값: odds(리그') = odds(리그) / 배율 → 결합 확률이 대략 배율만큼 */
  const scaleL = (l, f) => { if (!l || f === 1) return l; const o = l / (1 - l) / f; return o / (1 + o); };
  { const o = proto._engData; proto._engData = function (farm) {
    const d = o.apply(this, arguments); try { const fx = this.eraFx(); if (fx.hr !== 1 || fx.k !== 1 || fx.bb !== 1) { const m = d.modes.g, lb = Object.assign({}, m.league_bat); for (const s of STATS) lb[s] = scaleL(lb[s], fx[s]); m.league_bat = lb; } } catch (e) { /* 진행 우선 */ }
    return d; }; }
  /* 규정 변화 발표(오프시즌 시작): 다음 시즌부터 적용 */
  proto._eraAnnounce = function () {
    const S = this.S, E = this.era(); if (!E.on || S.year < E.next) return null; const r = rngFor(S.seed, S.year, 9100);
    const w = RULES.map(R => { let s = 1; for (const k in R.fx) { const after = E.fx[k] * R.fx[k], dev0 = Math.abs(E.fx[k] - 1), dev1 = Math.abs(after - 1); if (after < CAP[0] || after > CAP[1]) return 0; if (dev0 > 0.08) s *= dev1 < dev0 ? 3 : 0.3; } if (E.rules.length && E.rules[E.rules.length - 1].k === R.k) s *= 0.2; return s; });
    const tot = w.reduce((a, b) => a + b, 0); if (!tot) { E.next = S.year + 4; return null; } let x = r.random() * tot, pick = RULES[0]; for (let i = 0; i < RULES.length; i++) { if ((x -= w[i]) < 0) { pick = RULES[i]; break; } }
    const y = S.year + 1; for (const k in pick.fx) E.fx[k] = Math.round(clamp(E.fx[k] * pick.fx[k], CAP[0], CAP[1]) * 10000) / 10000;
    E.rules.push({ y, k: pick.k, title: pick.title, fx: Object.assign({}, pick.fx), why: pick.why, ref: pick.ref }); E.next = S.year + 4 + Math.floor(r.random() * 3);
    const eff = Object.entries(pick.fx).map(([k, v]) => `${{ hr: '홈런', k: '삼진', bb: '볼넷' }[k]} ${v > 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`).join(' · ');
    const txt = `[가상 규정] ${y}시즌부터 ${pick.title} — ${pick.why}. 예상 효과: ${eff}`;
    news(this, txt); if (this.lgNews) this.lgNews('규정', `${y}시즌 규정 변화(가상): ${pick.title}`, `KBO 규정위원회(게임 속 가상)가 ${y}시즌부터 ${pick.title}을(를) 결정했습니다. 배경: ${pick.why}. 예상 효과: ${eff}. 참고한 실제 변화 유형: ${pick.ref}.`, { teams: [], imp: 3 });
    this.invalidate(); return E.rules[E.rules.length - 1];
  };
  /* 연대기 한 줄(시즌 종료) + 5시즌 시대 이름 */
  proto._chronSeason = function () {
    const S = this.S, st = this.standings(), g = st.reduce((a, x) => a + x.w + x.l + x.d, 0) / 2, rs = st.reduce((a, x) => a + x.rs, 0);
    let hr = 0; for (const id in S.stats.bat) hr += S.stats.bat[id].HR || 0;
    const aw = ((S.awardsHist || []).find(h => h.year === S.year) || { awards: [] }).awards, A = l => { const x = aw.find(a => a.label === l); return x ? { name: x.name || x.ko || '', team: x.team || '', txt: x.txt || '' } : null; };
    const recs = (S.lgnews || []).filter(x => x.y === S.year && x.cat === '기록' && /신기록|타이/.test(x.head)).map(x => x.head).slice(0, 3);
    const row = { y: S.year, champ: S.post ? S.post.champion : null, runner: S.post ? S.post.runnerUp || null : null, first: st[0] ? st[0].team : null, rg: g ? Math.round(rs / g / 2 * 100) / 100 : 0, hrg: g ? Math.round(hr / g / 2 * 100) / 100 : 0, hrKing: A('홈런왕'), mvp: A('MVP'), rule: (this.era().rules.find(r => r.y === S.year) || null), recs };
    const C = S.chron = S.chron || []; const i = C.findIndex(x => x.y === S.year); if (i >= 0) C[i] = row; else C.push(row);
    if ((S.year - 2026) % 5 === 0 && C.length >= 5) this._eraName(C.slice(-5));
    return row;
  };
  proto._eraName = function (rows) {
    const S = this.S, from = rows[0].y, to = rows[rows.length - 1].y, base = (S.chron || [])[0], ch = rows.map(x => x.champ).filter(Boolean), cnt = {}; for (const c of ch) cnt[c] = (cnt[c] || 0) + 1;
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0], parts = [], why = [];
    if (top && top[1] >= 3) { parts.push(`${KO0[top[0]] || top[0]} 왕조`); why.push(`${KO0[top[0]] || top[0]} 우승 ${top[1]}회`); }
    else if (new Set(ch).size >= 5) { parts.push('춘추전국'); why.push('5시즌 우승 구단 5곳'); }
    const rg = rows.reduce((a, x) => a + x.rg, 0) / rows.length, d = base && base.rg ? rg / base.rg - 1 : 0;
    if (d >= 0.07) { parts.push('타고투저'); why.push(`경기당 득점 ${rg.toFixed(2)}(${base.y} 대비 +${Math.round(d * 100)}%)`); } else if (d <= -0.07) { parts.push('투고타저'); why.push(`경기당 득점 ${rg.toFixed(2)}(${base.y} 대비 ${Math.round(d * 100)}%)`); }
    const name = parts.length ? parts.join(' · ') + ' 시대' : '균형의 시대'; if (!parts.length) why.push(`우승 구단 ${new Set(ch).size}곳 · 경기당 득점 ${rg.toFixed(2)}`);
    const E = S.eras = S.eras || []; if (!E.some(x => x.from === from)) { E.push({ from, to, name, why: why.join(' · ') }); if (this.lgNews) this.lgNews('규정', `${from}~${to}: '${name}'`, `지난 5시즌을 돌아보면 ${why.join(', ')}. 리그 연대기에 '${name}'로 남습니다.`, { teams: top && top[1] >= 3 ? [top[0]] : [], imp: 3 }); }
  };
  { const o = proto.startOffseason; proto.startOffseason = function () { const r = o.apply(this, arguments); try { this._chronSeason(); this._eraAnnounce(); } catch (e) { /* 진행 우선 */ } return r; }; }
  proto.eraRuleList = function () { return RULES.map(r => Object.assign({}, r)); };
});
