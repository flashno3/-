/* 구장(로드맵 S1~S5): 좌석 증설 · 지자체 협의 · 사용권 계약 · 일정 연동. 대관 시설(S4)은 invest.js 프로젝트 'event'.
 *  [사실] game/data/stadium_rights_2026.csv(보도 기준): 10개 구장 모두 지자체 소유 → 구단 혼자 증축할 수 없고 지자체와 협의해야 한다.
 *   사용권 종료 연도는 보도로 확인된 구단만(삼성 2040·NC 2044·한화 2049) 규칙에 쓴다(KIA는 기산점 불명 → 미사용).
 *   증설 단가 = 대전 볼파크 외야 3,000석 증축 협약(2026-10 보도: 최대 사업비 130억, 구단 25%) → 1석 약 433만 원.
 *  [S5 일정] 데이터에 있는 실제 계획과 충돌하지 않게 증설 협의를 막는다: 예정된 좌석 변화(한화 2028 증축, 잠실 2027 임시·2032 돔)가 끝나기 전,
 *   고척(돔 구조)·잠실(임시 구장 → 돔)·SSG(2028 청라돔 이전)·롯데(2028~2030 재건축 계획, 임시·새 구장 좌석 수 미확인 → 좌석 변화 미반영).
 *  [게임 설정 ⚠] 증설 규모 +2,000석(공사 1시즌)/+4,000석(2시즌), 구장당 누적 +6,000석까지, 공사 중 좌석 −5%.
 *   구단 분담 25%(실제 대전 사례)/50%/75%: 분담이 클수록 승인 쉬움. 승인 확률은 게임 안 상태로만 — 기본 20% + 좌석 점유율(95%↑ +20%p, 90%↑ +10%p, 80%↓ −15%p)
 *   + 분담(50% +20%p, 75% +35%p) + 직전 순위 5위 이내 +10%p − 4,000석 −5%p, 5~85%. 거절되면 2시즌 뒤 재협의. 분담 50% 이상이면 사용권 10년 연장(맞교환).
 *   사용권 만료 3시즌 전 갱신 협상: 25년 갱신(연 사용료 = 처음 부담액 ÷ 25 × 1.5) / 10년 단기(그 ×1.2) / 거부(만료 뒤 시 직영: MD 등 기타 수입 −20%·대관 시설 효과 없음). AI 구단은 25년 갱신. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, clamp, news } = LG.OFFC;
  const r1 = x => Math.round(x * 10) / 10;
  const SEAT_COST = 130 / 3000, SIZES = { 2000: 1, 4000: 2 }, SHARES = [0.25, 0.5, 0.75], MAX_ADD = 6000, BUILD_CUT = 0.05, COOL = 2;
  const K = { base: 0.2, occHi: 0.2, occMid: 0.1, occLo: -0.15, share: { 0.25: 0, 0.5: 0.2, 0.75: 0.35 }, rank: 0.1, big: -0.05, min: 0.05, max: 0.85, ext: 10, fee: 1.5, short: 1.2, lostOther: 0.8, warn: 3 };
  const BLOCK = { Heroes: '고척스카이돔은 돔 구조라 좌석 증설을 할 수 없습니다(게임 규칙).', Twins: '잠실은 2027~2031 임시 구장(잠실 주경기장)과 2032 잠실돔이 계획되어 있어 증설 협의를 할 수 없습니다.', Bears: '잠실은 2027~2031 임시 구장(잠실 주경기장)과 2032 잠실돔이 계획되어 있어 증설 협의를 할 수 없습니다.', Landers: '2028 청라돔(약 2만 3천 석) 이전이 계획되어 있어 문학구장 증설 협의를 할 수 없습니다.', Giants: '사직야구장 재건축(2028~2030 공사, 2031 개장 목표)이 계획되어 있어 증설 협의를 할 수 없습니다. 임시 구장·새 구장 좌석 수는 확인되지 않아 게임 좌석은 바꾸지 않았습니다(⚠).' };
  /* 실제 자료 */
  { const oc = LG.OFFC.League.create; LG.OFFC.League.create = function (base) { const L = oc.apply(this, arguments); try { if (base && base.stadium2026) L.S.stadRef = JSON.parse(JSON.stringify(base.stadium2026)); L._stadInit(); } catch (e) { /* 진행 우선 */ } return L; }; }
  proto.stadRef = function (t) { const R = this.S.stadRef; return R && R[t] ? R[t] : null; };
  proto._stad = function (t) { const S = this.S, A = S.stad = S.stad || {}; if (!A[t]) { const r = this.stadRef(t); A[t] = { add: 0, proj: null, cool: 0, asks: [], spent: {}, rights: r && r.to ? { to: r.to, from: r.from, burden: r.burden, fee: 0, next: null, lost: false, asked: false } : null }; } return A[t]; };
  proto._stadInit = function () { for (const t of Object.keys(this.S.teams)) this._stad(t); };
  /* 원래 좌석(시설 투자의 프리미엄석 전환 전): finance 의 cap·capchg 그대로 */
  const rawCap = (L, t, y) => { const f = L.S.fin.teams[t]; let c = f.cap; for (const [yy, v] of f.capchg) if (y >= yy) c = v; return c; };
  proto.stadBlock = function (t) {
    const S = this.S; t = t || S.userTeam; if (!this.finReady()) return '재정 정보가 없습니다.'; if (BLOCK[t]) return BLOCK[t]; const f = S.fin.teams[t], st = this._stad(t);
    const fut = f.capchg.filter(([y]) => y > S.year); if (fut.length && !st.proj) return `예정된 구장 변화(${fut.map(([y, v]) => `${y}년 ${v.toLocaleString()}석`).join(', ')})가 끝난 뒤에 협의할 수 있습니다.`;
    if (st.proj) return `증설 공사 중입니다(+${st.proj.seats.toLocaleString()}석, ${st.proj.open}년 개막 완공).`;
    if (st.add >= MAX_ADD) return `이 구장은 이미 +${st.add.toLocaleString()}석을 늘려 더 늘릴 수 없습니다(구장당 +${MAX_ADD.toLocaleString()}석까지).`;
    if (S.phase !== 'offseason') return '증설 협의는 오프시즌에만 할 수 있습니다.';
    if (st.cool > S.year) return `지자체가 최근 거절해 ${st.cool}년 오프시즌부터 다시 협의할 수 있습니다.`;
    return null;
  };
  proto.stadCost = function (seats, share) { return { total: r1(seats * SEAT_COST), club: r1(seats * SEAT_COST * share), build: SIZES[seats] }; };
  proto.stadOdds = function (seats, share, t) {
    const S = this.S; t = t || S.userTeam; const f = S.fin.teams[t], occ = this.finAtt(t) / Math.max(1, this.finCap(t)), h = S.fin.hist || [], last = h.length ? h[h.length - 1].teams[t] : null, why = [];
    let p = K.base; why.push(`기본 ${K.base * 100}%`);
    const o = occ >= 0.95 ? K.occHi : occ >= 0.9 ? K.occMid : occ < 0.8 ? K.occLo : 0; if (o) { p += o; why.push(`좌석 점유율 ${Math.round(occ * 100)}% ${o > 0 ? '+' : ''}${Math.round(o * 100)}%p`); }
    const sh = K.share[share] || 0; if (sh) { p += sh; why.push(`구단 분담 ${share * 100}% +${Math.round(sh * 100)}%p`); }
    if (last && last.rank && last.rank <= 5) { p += K.rank; why.push(`직전 시즌 ${last.rank}위 +10%p`); }
    if (seats >= 4000) { p += K.big; why.push('4,000석 규모 −5%p'); }
    return { p: clamp(p, K.min, K.max), why, occ };
  };
  /* 협의 요청(오프시즌 1회): 승인되면 착공, 첫 분담금은 다음 시즌 재정에 */
  proto.stadAsk = function (seats, share, t) {
    const S = this.S; t = t || S.userTeam; seats = +seats; share = +share; if (!SIZES[seats] || !SHARES.includes(share)) return { ok: false, msg: '잘못된 값입니다.' };
    const bl = this.stadBlock(t); if (bl) return { ok: false, msg: bl }; const st = this._stad(t); if (st.add + seats > MAX_ADD) return { ok: false, msg: `구장당 +${MAX_ADD.toLocaleString()}석까지입니다.` };
    const o = this.stadOdds(seats, share, t), win = rngFor(S.seed, S.year, 9400, Object.keys(S.teams).indexOf(t)).random() < o.p, rec = { y: S.year, seats, share, p: Math.round(o.p * 100), ok: win }; st.asks.push(rec); if (st.asks.length > 10) st.asks.shift();
    const KO = LG.KO || {}, nm = (this.stadRef(t) || {}).park || '홈구장', mine = t === S.userTeam;
    if (!win) { st.cool = S.year + 1 + COOL; if (mine) news(this, `구장 증설 협의 결렬: ${nm} +${seats.toLocaleString()}석(구단 분담 ${share * 100}%) 안을 지자체가 받아들이지 않았습니다(승인 확률 ${rec.p}%). ${st.cool}년 오프시즌부터 다시 협의할 수 있습니다.`); return { ok: true, win: false, p: rec.p, msg: `결렬 — ${st.cool}년 오프시즌부터 재협의` }; }
    const c = this.stadCost(seats, share), y1 = S.year + 1, open = y1 + c.build, f = S.fin.teams[t], base = rawCap(this, t, y1), per = r1(c.club / c.build);
    f.capchg = f.capchg.filter(([y]) => y <= S.year).concat([[y1, Math.round(base * (1 - BUILD_CUT))], [open, base + seats]]).sort((a, b) => a[0] - b[0]);
    st.proj = { seats, share, total: c.total, club: c.club, per, left: c.build - 1, start: y1, open }; f.evCost = r1((f.evCost || 0) + per); st.spent[y1] = r1((st.spent[y1] || 0) + per);
    if (share >= 0.5 && st.rights) { st.rights.to += K.ext; rec.ext = st.rights.to; }
    news(this, `구장 증설 확정: ${KO[t] || t} ${nm} +${seats.toLocaleString()}석(총 ${c.total}억, 구단 ${share * 100}% ${c.club}억 · ${c.build}시즌 분할), 공사 중 좌석 −5%, ${open}년 개막 완공${rec.ext ? ` · 사용권 ${rec.ext}년까지 연장` : ''}.`);
    this.invalidate(); return { ok: true, win: true, p: rec.p, msg: `승인 — ${open}년 개막 완공` };
  };
  /* 개막: 분담금 분할 납부 · 완공 · 사용권 갱신 적용 */
  proto._stadSeason = function () {
    const S = this.S; if (!this.finReady() || !S.stad) return;
    for (const t of Object.keys(S.teams)) { const st = this._stad(t), f = S.fin.teams[t]; if (!f) continue;
      if (st.proj) { const P = st.proj; if (S.year >= P.open) { st.add += P.seats; if (t === S.userTeam) news(this, `구장 증설 완공: 좌석 +${P.seats.toLocaleString()}석(${this.finCap(t).toLocaleString()}석).`); st.proj = null; }
        else if (S.year > P.start && P.left > 0) { P.left--; f.evCost = r1((f.evCost || 0) + P.per); st.spent[S.year] = r1((st.spent[S.year] || 0) + P.per); } }
      const R = st.rights; if (R && R.next && S.year === R.to + 1) { const n = R.next; R.to += n.years; R.fee = n.fee; f.opex = r1(f.opex + n.fee - (n.prevFee || 0)); R.next = null; R.lost = false; if (t === S.userTeam) news(this, `구장 사용권 갱신 발효: ${R.to}년까지, 연 사용료 ${n.fee}억(운영비에 반영).`); }
      else if (R && !R.next && S.year === R.to + 1 && !R.lost) { R.lost = true; if (t === S.userTeam) news(this, `구장 사용권 만료: 갱신하지 않아 구장을 지자체가 직영합니다(MD 등 기타 수입 −20%, 대관 시설 효과 없음). 오프시즌에 재계약할 수 있습니다.`); }
    }
  };
  { const o = proto.newSeasonSetup; proto.newSeasonSetup = function () { const r = o.apply(this, arguments); try { this._stadSeason(); } catch (e) { /* 진행 우선 */ } return r; }; }
  /* 사용권 갱신 협상: 만료 3시즌 전부터(오프시즌). AI 구단은 25년 갱신 */
  proto.rightsFee = function (t, kind) { const R = this._stad(t).rights; if (!R || !R.burden) return 0; const base = R.burden / 25 * K.fee; return r1(kind === 'short' ? base * K.short : base); };
  proto.rightsDecide = function (kind, t) {
    const S = this.S; t = t || S.userTeam; const st = this._stad(t), R = st.rights; if (!R) return '사용권 자료가 없는 구장입니다.'; if (!['long', 'short', 'decline'].includes(kind)) return '잘못된 값입니다.';
    if (kind === 'decline') { R.next = null; R.asked = true; return null; }
    const fee = this.rightsFee(t, kind), years = kind === 'long' ? 25 : 10; R.next = { years, fee, prevFee: R.fee || 0 }; R.asked = true;
    if (R.lost) { R.to = S.year; }   /* 만료 뒤 재계약: 다음 개막에 바로 발효(한 시즌 직영 뒤) */
    if (t === S.userTeam) news(this, `구장 사용권 ${years}년 갱신 합의: 연 사용료 ${fee}억, ${R.to + 1}년부터 적용.`); this.invalidate(); return null;
  };
  proto.rightsStatus = function (t) { const S = this.S; t = t || S.userTeam; const st = this._stad(t), R = st.rights; if (!R) return null; return { to: R.to, fee: R.fee, next: R.next, lost: R.lost, due: R.to - S.year <= K.warn, long: this.rightsFee(t, 'long'), short: this.rightsFee(t, 'short') }; };
  { const o = proto.startOffseason; proto.startOffseason = function () { const r = o.apply(this, arguments); try { const S = this.S; for (const t of Object.keys(S.teams)) { const R = this._stad(t).rights; if (!R || R.next) continue; const due = R.to - S.year <= K.warn || R.lost; if (!due) continue; if (t !== S.userTeam) { this.rightsDecide('long', t); continue; } if (!R.asked || R.lost) news(this, `구장 사용권 갱신 협상: 현재 사용권은 ${R.to}년까지입니다. 운영 → 투자 센터 → 구장에서 25년 갱신(연 ${this.rightsFee(t, 'long')}억)·10년 단기(연 ${this.rightsFee(t, 'short')}억)·거부 중에 고르세요.`); } } catch (e) { /* 진행 우선 */ } return r; }; }
  /* 사용권 만료(직영): 기타 수입 −20%, 대관 수입 없음 */
  { const o = proto.finPreview; proto.finPreview = function (t) { const v = o.apply(this, arguments); try { const st = this.S.stad && this.S.stad[t]; if (st && st.rights && st.rights.lost) { const cut = v.other - (v.evtInv || 0); const d = cut * (1 - K.lostOther) + (v.evtInv || 0); v.other -= d; v.rev -= d; v.op -= d; v.lostRights = r1(d); } } catch (e) { /* 진행 우선 */ } return v; }; }
  /* 화면용 */
  proto.stadInfo = function (t) {
    const S = this.S; t = t || S.userTeam; if (!this.finReady()) return null; const f = S.fin.teams[t], st = this._stad(t), r = this.stadRef(t), cap = this.finCap(t), att = this.finAtt(t), dem = Math.round(this._dem(f));
    return { ref: r, cap, att, dem, occ: att / Math.max(1, cap), add: st.add, proj: st.proj, cool: st.cool, asks: st.asks.slice(-5), block: this.stadBlock(t), rights: this.rightsStatus(t), sizes: Object.keys(SIZES).map(Number), shares: SHARES.slice(), max: MAX_ADD, sched: f.capchg.filter(([y]) => y > S.year), spent: st.spent };
  };
  proto.stadTerms = function () { return { SEAT_COST, SIZES, SHARES, MAX_ADD, BUILD_CUT, COOL, K }; };
  proto.stadSpent = function (y, t) { const st = this.S.stad && this.S.stad[t || this.S.userTeam]; return st && st.spent ? st.spent[y] || 0 : 0; };
});
