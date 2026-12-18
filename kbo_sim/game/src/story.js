/* KBO 감독 모드: 이야기 다양화·선택 기억(스토리 재검토 A)
 *  - 선택 기억: 선수(또는 상대 구단)에 걸린 이벤트를 처리하면 종류·선택·날짜를 남긴다(S.evMem, 종류·대상별 최근 6건, 5시즌 보관).
 *    같은 대상에게 같은 종류의 일이 다시 생기면 본문 끝에 '지난번 선택'과 '올 시즌 몇 번째'를 덧붙인다(기록에 있는 사실만).
 *  - 문구 변형: 반복이 잦은 이벤트(휴식·부진·출전 불만·빈볼 시비·부상 복귀·병역)의 첫 문장을 여러 변형 중에서 고르고, 직전에 쓴 변형은 피한다.
 *    변형은 상황을 꾸미는 도입 문장일 뿐 수치·결과·선택지는 원래 이벤트 그대로다.
 *  - 업무 알림 정리: 부상 복귀 선수가 1군 최약체보다 낫지 않으면(추천이 '2군 조절') 결정 카드 대신 소식 한 줄로 알린다(기본 선택과 같은 결과).
 *    1군 콜업이 추천되는 경우만 결정 카드로 남는다. 부상 자동 관리를 '직접'으로 두면 예전처럼 모든 복귀가 결정 카드로 온다.
 *  - (C) 확률 범위: 결정 카드의 성공·재발·확률 숫자(부호 없는 n%)는 '55~70%' 같은 범위로 보여 준다. 범위 폭은 총괄 코치(mgmt) 수준에 따라 좁아지고(⚠ 가정),
 *    실제 확률은 항상 범위 안에 있다(범위의 어디인지는 이벤트마다 정해진 값). 설정 '정확한 확률 보기'(S.oddsExact)를 켜면 숫자 그대로.
 *  - (C) 같은 선수에게 같은 '외면' 선택(무시·방치·거절 등)을 한 시즌에 두 번째 이상 하면 충성도 −1(관계 누적)과 선수 반응 한 줄이 붙는다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, news, KO0, clamp } = LG.OFFC;
  const K = { keep: 6, years: 5 };
  const LEAD = {
    'dec:rest': ['트레이너가 출전 기록표를 들고 감독실을 찾았습니다.', '코칭스태프 회의에서 휴식 이야기가 나왔습니다.', '연속 출장이 길어지자 수석코치가 의견을 묻습니다.', '경기 전 브리핑에서 체력 관리 안건이 올라왔습니다.'],
    slump: ['최근 경기 기록지가 감독실에 올라왔습니다.', '코칭스태프가 최근 경기 영상을 다시 돌려 봤습니다.', '기자들이 부진 이유를 묻기 시작했습니다.', '전력분석팀이 최근 흐름을 보고했습니다.'],
    grievance: ['퓨처스 감독이 면담 요청을 전해 왔습니다.', '매니저를 통해 면담 요청이 들어왔습니다.', '2군 훈련장에서 면담 요청서가 올라왔습니다.'],
    feud: ['더그아웃에서 고성이 오갔습니다.', '양 팀 벤치가 서로를 노려봅니다.', '심판진이 양 팀 더그아웃에 주의를 줬습니다.'],
    return: ['재활 담당이 복귀 소견서를 보냈습니다.', '의무팀이 복귀 가능 판정을 내렸습니다.', '트레이닝 파트가 복귀 보고를 올렸습니다.'],
    military: ['운영팀이 병역 일정 검토를 요청했습니다.', '선수 측이 입대 시기 상담을 요청했습니다.', '단장실에서 병역 계획 보고가 올라왔습니다.']
  };
  const keyOf = e => e.type === 'dec' ? 'dec:' + ((e.data && e.data.kind) || '') : e.type;
  const whoOf = e => e.data ? (e.data.pid || (e.data.opp ? 'T:' + e.data.opp : null)) : null;
  const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };
  proto.storyTerms = function () { return { keep: K.keep, years: K.years, lead: Object.keys(LEAD), neg: Array.from(NEG) }; };
  proto._evMemAll = function () { const S = this.S; return S.evMem = S.evMem || {}; };
  proto.evMem = function (key, who) { const M = this._evMemAll(); return ((M[key] || {})[who] || []).slice(); };
  proto.evMemOf = function (pid) { const M = this._evMemAll(), out = []; for (const k of Object.keys(M)) for (const x of (M[k][pid] || [])) out.push(Object.assign({ key: k }, x)); return out.sort((a, b) => b.y - a.y || b.d - a.d); };
  const dstr = (L, y, d) => y === L.S.year && d !== undefined && L.S.phase !== 'offseason' ? L.dateStr(Math.min(d, L.S.schedule.length - 1)) : `${y}년`;
  /* 기억 줄: 지난 기록이 있으면 그때의 선택(실제 기록) */
  proto._evMemLine = function (key, who) {
    const m = this.evMem(key, who); if (!m.length) return '';
    const last = m[m.length - 1], nY = m.filter(x => x.y === this.S.year).length;
    return `\n📎 지난번(${dstr(this, last.y, last.d)}): '${last.label}'${nY ? ` · 올 시즌 ${nY + 1}번째` : m.length >= 2 ? ` · 통산 ${m.length + 1}번째` : ''}`;
  };
  /* 도입 문장: 직전에 쓴 변형은 피한다 */
  proto._evLead = function (key, salt) {
    const vs = LEAD[key]; if (!vs) return ''; const S = this.S, last = (S.evLead = S.evLead || {})[key];
    let i = Math.floor(rngFor(S.seed, S.year, S.day, 7300 + hash(key) + (salt || 0)).random() * vs.length); if (vs.length > 1 && i === last) i = (i + 1) % vs.length;
    S.evLead[key] = i; return vs[i] + ' ';
  };
  const ODDS = /(성공 확률|성공|재발 위험|확률|가능성 약|가능성)(\s*)(\d{1,3})%(?![p\d])/g, ODDS2 = /(^|[\s(·])(\d{1,3})%:/g;
  proto.oddsWidth = function () { let m = 45; try { if (this.S.coach && this.coachRating) m = this.coachRating(this.S.userTeam, 'mgmt'); } catch (x) { /* 코치 정보 없음 */ } return clamp(Math.round((80 - m) * 0.5 / 5) * 5 + 5, 10, 25); };
  proto.oddsRange = function (pv, salt) { if (pv <= 0 || pv >= 100) return [pv, pv]; const w = this.oddsWidth(), S = this.S, off = Math.floor(rngFor(S.seed, S.year, S.day, 7400 + (salt % 997)).random() * (w - 4)); let lo = Math.floor((pv - off) / 5) * 5; lo = Math.max(0, Math.min(lo, pv)); const hi = Math.min(100, Math.max(pv, Math.ceil((lo + w) / 5) * 5)); return [lo, hi]; };
  proto._oddsText = function (str, salt) { if (typeof str !== 'string' || this.S.oddsExact) return str; let i = 0;
    return str.replace(ODDS, (m, a, sp, v) => { const [lo, hi] = this.oddsRange(+v, salt + 31 * ++i); return `${a}${sp}${lo === hi ? lo : lo + '~' + hi}%`; }).replace(ODDS2, (m, pre, v) => { const [lo, hi] = this.oddsRange(+v, salt + 31 * ++i); return `${pre}${lo === hi ? lo : lo + '~' + hi}%:`; }); };
  const NEG = new Set(['ignore', 'leave', 'stand', 'refuse', 'deny', 'cold']);
  { const o = proto._evAdd; proto._evAdd = function (e) {
    const key = keyOf(e), who = whoOf(e);
    if (e.type === 'return' && e.rec === 'stay' && e.data && this.S.players[e.data.pid] && this.injAuto && this.injAuto() !== 'off') {   /* 업무 알림 정리: 추천이 '2군 조절'이면 카드 대신 소식 한 줄(기본 선택과 같은 결과) */
      const p = this.S.players[e.data.pid]; news(this, `${p.ko} 부상 복귀 — 1군 최약체보다 낫지 않아 2군에서 컨디션을 조절합니다(직접 콜업 가능).`);
      (this.S.retQuiet = this.S.retQuiet || []).push({ y: this.S.year, d: this.S.day, pid: p.id }); if (this.S.retQuiet.length > 40) this.S.retQuiet.shift();
      return { id: null, quiet: true, type: 'return', data: e.data, status: 'done' };
    }
    if (LEAD[key] && typeof e.text === 'string') e.text = this._evLead(key, hash(who || '')) + e.text;
    if (who && typeof e.text === 'string') e.text += this._evMemLine(key, who);
    const salt = hash(key + (who || '') + (e.title || ''));
    if (!this.S.oddsExact) { if (typeof e.text === 'string') e.text = this._oddsText(e.text, salt); if (Array.isArray(e.choices)) for (const c of e.choices) if (c && typeof c.hint === 'string') c.hint = this._oddsText(c.hint, salt + hash(c.k || '')); }
    return o.call(this, e);
  }; }
  /* 선택 기록: 처리 성공 시 */
  { const o = proto.resolveEvent; proto.resolveEvent = function (id, k) {
    const S = this.S, e = ((S.events || {}).list || []).find(x => x.id === id && x.status === 'open'), r = o.apply(this, arguments);
    try { if (e && r && r.ok !== false && e.status !== 'open') { const who = whoOf(e); if (who) { const key = keyOf(e), M = this._evMemAll(), k0 = k === undefined || k === null ? e.def : k, c0 = (e.choices || []).find(x => x.k === k0), kk = c0 && typeof c0.req === 'string' && c0.req ? e.def : k0, c = (e.choices || []).find(x => x.k === kk);   /* 잠긴 선택지를 자동 처리하면 원본처럼 기본값으로 기록 */
      const arr = ((M[key] = M[key] || {})[who] = M[key][who] || []); if (c && c.label) { arr.push({ y: S.year, d: S.day, k: c.k, label: c.label }); while (arr.length > K.keep) arr.shift(); }
        const p = S.players[who]; if (c && NEG.has(c.k) && p && p.team === S.userTeam && arr.filter(x => x.y === S.year && x.k === c.k).length >= 2) { p.loyAdj = clamp((p.loyAdj || 0) - 1, -15, 15); const say = { clutch: '"또 이렇게 넘어가는군요."', shy: '…말없이 고개를 숙입니다.', leader: '"구단이 제 얘기를 듣고는 있는 건지 모르겠습니다."', model: '"알겠습니다. 다만 섭섭한 건 사실입니다."', free: '"뭐, 예상은 했습니다."' }[this.traitOf(p)] || '"…알겠습니다."'; const add = ` 올 시즌 같은 대응이 반복되자 ${p.ko}의 반응: ${say} (충성도 −1)`; if (typeof e.result === 'string') e.result += add; if (r && typeof r.msg === 'string') r.msg += add; (S.evRepeat = S.evRepeat || []).push({ y: S.year, d: S.day, pid: p.id, key, k: c.k }); if (S.evRepeat.length > 40) S.evRepeat.shift(); } } } } catch (x) { /* 진행 우선 */ }
    return r;
  }; }
  /* 오래된 기억 정리(새 시즌) */
  proto._evMemPrune = function () { const M = this._evMemAll(), y = this.S.year;
    for (const k of Object.keys(M)) { for (const w of Object.keys(M[k])) { M[k][w] = M[k][w].filter(x => y - x.y < K.years); if (!M[k][w].length) delete M[k][w]; } if (!Object.keys(M[k]).length) delete M[k]; } };
  { const o = proto.startNewSeason; proto.startNewSeason = function () { const r = o.apply(this, arguments); this._evMemPrune(); return r; }; }
});
