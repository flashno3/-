(function () {
  'use strict';
  const { League, KO, POSS, ACTIVE_MAX } = KBOLeague, JF = h => typeof h !== 'string' ? h : h.split(/(<textarea[\s\S]*?<\/textarea>)/).map((x, i) => i % 2 ? x : asmFold(KBOLeague.josaFix(x))).join(''),   /* 화면 문구 정리(조사·⚠ 접기). 백업 텍스트 등 입력창 내용은 건드리지 않는다 */ E0 = KBOEngine, TEAMS = E0.TEAMS, PARK = E0.PARKNAME;
  /* 홈 구장 공식 명칭(풀네임). PARK(짧은 이름)는 파크팩터 키로만 쓴다. 명칭은 구단 발표 기준이며 명명권 변경 시 갱신 필요 */
  const STAD0 = { Bears: '서울종합운동장 야구장(잠실야구장)', Twins: '서울종합운동장 야구장(잠실야구장)', Heroes: '고척스카이돔', Landers: '인천SSG랜더스필드', Wiz: '수원케이티위즈파크', Eagles: '대전한화생명볼파크', Tigers: '광주기아챔피언스필드', Giants: '사직야구장', Dinos: '창원NC파크', Lions: '대구삼성라이온즈파크' };   // 공식 명칭(사용자 제공)
  const STAD = new Proxy(STAD0, { get: (o, t) => (t === 'Bears' || t === 'Twins') && L && L.S && L.S.year >= 2027 ? '서울올림픽주경기장(임시 홈)' : o[t] });   // 2027년부터 LG·두산은 서울올림픽주경기장 사용(파크팩터는 잠실 값을 그대로 가정)
  const park = t => STAD[t] || PARK[t] || '';
  const COL = { Bears: '#1A1748', Twins: '#C30452', Heroes: '#820024', Landers: '#CE0E2D', Wiz: '#6B6B6B', Eagles: '#FF6600', Tigers: '#EA0029', Giants: '#0B2A56', Dinos: '#315288', Lions: '#0A5BC4' };
  // 팀 색(테마용). 로고는 사용자가 제공한 이미지(KBO_LOGOS)를 사용한다.
  const BADGE = { Bears: { p: '#131230' }, Twins: { p: '#C30452' }, Heroes: { p: '#820024' }, Landers: { p: '#CE0E2D' }, Wiz: { p: '#1C1C1C' }, Eagles: { p: '#F26A1B' }, Tigers: { p: '#E4002B' }, Giants: { p: '#0A2547' }, Dinos: { p: '#1E3F78' }, Lions: { p: '#0A5BC4' } };
  const logo = (t, size) => (KBO_LOGOS[t] ? `<img class="logo" src="${KBO_LOGOS[t]}" alt="${KO[t]}" style="height:${size || 22}px;width:${Math.round((size || 22) * 1.45)}px">` : '');   // 로고 원본 비율이 제각각이라 같은 크기의 상자 안에 맞춰 넣는다
  /* 팀 색 파생: --tp-deep = 흰 글씨 대비 4.5:1이 되는 만큼만 어둡게(밝은 팀 색이 갈색으로 탁해지지 않게), --tp-hi = 짙은 바탕 위에서 보이는 밝기 */
  const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }, rgbHex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const teamTones = hex => { let c = hexRgb(hex); for (let i = 0; i < 20 && 1.05 / (lum(c) + 0.05) < 4.5; i++) c = c.map(v => v * 0.94); let h = hexRgb(hex); for (let i = 0; i < 20 && lum(h) < 0.16; i++) h = h.map(v => v + (255 - v) * 0.12); return { deep: rgbHex(c), hi: rgbHex(h) }; };
  const applyTheme = () => { const r = document.documentElement.style, tp = L ? BADGE[L.S.userTeam].p : (ui && BADGE[ui.team] ? BADGE[ui.team].p : '#1D7A4E'), tt = teamTones(tp); r.setProperty('--tp', tp); r.setProperty('--tp-deep', tt.deep); r.setProperty('--tp-hi', tt.hi); };   // 시작 화면: 고른 구단 색 미리보기
  const SAVE_KEY = 'kbo.mgr.save.v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };
  let L = null, preview = null;
  const ui = { fold: {}, saveText: '', screen: 'home', rf: { f: 'act', s: 'ovr' }, live: null, trade: { team: null, give: new Set(), get: new Set() }, market: 'trade', faSort: 'war', toast: null, modal: null, liveMode: true, pick: null, team: 'Lions', seed: '', postPrompt: false, confirm: null };

  const P = id => L.S.players[id];
  const U = () => L.S.userTeam;
  const tier = v => (v >= 70 ? 4 : v >= 60 ? 3 : v >= 50 ? 2 : v >= 42 ? 1 : 0);
  const ovrChip = v => `<span class="ovr" data-t="${tier(v)}">${v}</span>`;
  /* 선수 아바타(만화풍, SVG): 선수 ID로 얼굴형·피부톤·머리·눈썹·수염이 고정되고, 모자·유니폼은 지금 소속 구단 색. 표정은 상태(컨디션·불만·각성·부상)를 따른다.
   *  실존 인물의 외모를 흉내 내지 않는 일반 캐릭터이며, 피부톤은 국적과 무관하게 같은 범위에서 고른다(연출용) */
  const AV_SKIN = ['#F3D5B5', '#EBC39C', '#DFAF86', '#CC966B', '#B07A52'], AV_HAIR = ['#211a15', '#2f241b', '#3d2c1f', '#1a1614', '#5a3f2a'];
  const avTint = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return '#eee'; const n = parseInt(m[1], 16), c = k => Math.round(((n >> k) & 255) * 0.16 + 255 * 0.84); return `rgb(${c(16)},${c(8)},${c(0)})`; };
  const AV_INIT = { Bears: 'B', Twins: 'T', Heroes: 'H', Landers: 'L', Wiz: 'W', Eagles: 'E', Tigers: 'T', Giants: 'G', Dinos: 'D', Lions: 'L' };
  /* 선수 아바타(50단계, 중계 화면 선수 사진형): 밝은 팀 색 원형 배경 + 흰 홈 유니폼(팀 색 테두리) + 모자, 실제 비율의 얼굴(턱선·모자챙 그림자·옆 음영).
   *  외형(피부·머리색·얼굴형·수염·안경)은 선수 id 해시로 고정. 컨디션은 표정 대신 오른쪽 아래 배지(부상 +, 성장 ★, 호조 ▲, 부진 ▼, 불만 !), 이탈은 흑백 */
  /* 등번호·투타(KBO 공식 선수 등록 현황 2026, game/data/kbo_register_2026.csv) */
  const noTag = p => (p && p.no !== undefined && p.no !== '' ? `<span class="pno">${esc(p.no)}</span>` : '');
  const tbLabel = p => (p && p.throws && p.bats ? `${p.throws === 'L' ? '좌' : '우'}${p.under ? '언' : '투'}${{ L: '좌', R: '우', S: '양' }[p.bats] || ''}타` : '');
  function avatar(p, sz, opt) {
    if (!p) return ''; sz = sz || 32; opt = opt || {};
    let h = 2166136261; for (const ch of String(p.id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; h ^= h >>> 16; return (h >>> 0) / 4294967296; };
    const pick = a => a[Math.floor(rnd() * a.length)];
    const team = p.team in KO ? p.team : (p.milTeam || (p.faInfo && p.faInfo.from) || U()), tc = BADGE[team] ? BADGE[team].p : '#555', tt = teamTones(tc), age = p.age || 25;
    const skin = pick(AV_SKIN), hairC = age >= 36 ? '#8a8580' : pick(AV_HAIR), fw = 10.4 + rnd() * 2.2, fh = 12.8 + rnd() * 2, jaw = 0.55 + rnd() * 0.25, gap = 4.4 + rnd() * 1, browS = Math.floor(rnd() * 3), noseS = Math.floor(rnd() * 2);
    const fhr = rnd(), facialK = age < 24 ? (fhr < 0.85 ? 0 : 1) : fhr < 0.5 ? 0 : fhr < 0.65 ? 1 : fhr < 0.77 ? 2 : fhr < 0.89 ? 3 : 4, glasses = rnd() < 0.08, side = rnd() < 0.5 ? -1 : 1;
    const mine = p.team === U(), m = mine && L.moodOf ? L.moodOf(p) : 0, un = p.unrest && p.unrest.stage, inj = L.isInj && L.isInj(p) && !(p.inj && p.inj.unrest), rise = (p.devLog || []).some(x => x.y === L.S.year && x.v >= 2 && /각성|도약/.test(x.why));
    const mood = opt.mood !== undefined ? opt.mood : un === 'slack' || un === 'awol' || un === 'request' ? -3 : m >= 2 ? 2 : m > 0 ? 1 : m <= -2 ? -2 : 0;
    const cx = 32, top = 22, cyF = top + fh * 0.55, chin = top + fh * 1.45, ex = cx - gap, ex2 = cx + gap, ey = top + fh * 0.62, shade = 'rgba(40,20,10,.16)', line = 'rgba(40,22,14,.55)';
    const id = 'av' + String(p.id).replace(/[^A-Za-z0-9]/g, '');
    const bg = `<defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hexMix(tt.hi, '#FFFFFF', 0.22)}"/><stop offset="1" stop-color="${hexMix(tt.hi, '#FFFFFF', 0.48)}"/></linearGradient><clipPath id="${id}c"><circle cx="32" cy="32" r="32"/></clipPath></defs><circle cx="32" cy="32" r="32" fill="url(#${id}g)"/>`;
    const body = `<path d="M6 66 Q8 50 22 46.5 L42 46.5 Q56 50 58 66Z" fill="#FBFCFD" stroke="rgba(0,0,0,.08)" stroke-width=".8"/><path d="M22 46.5 L32 55 L42 46.5" fill="none" stroke="${tt.deep}" stroke-width="2.6" stroke-linejoin="round"/><path d="M8 58 Q12 50 20 47.5 M56 58 Q52 50 44 47.5" stroke="${tt.deep}" stroke-width="1.6" fill="none"/>`;
    const neck = `<path d="M${cx - 4.6} ${chin - 4} L${cx - 5} 48 Q${cx} 51 ${cx + 5} 48 L${cx + 4.6} ${chin - 4}Z" fill="${skin}"/><path d="M${cx - 4.6} ${chin - 2} Q${cx} ${chin + 2} ${cx + 4.6} ${chin - 2} L${cx + 4.6} ${chin + 0.6} Q${cx} ${chin + 4} ${cx - 4.6} ${chin + 0.6}Z" fill="${shade}"/>`;
    const headPath = `M${cx - fw} ${cyF} Q${cx - fw} ${top - 2} ${cx} ${top - 2} Q${cx + fw} ${top - 2} ${cx + fw} ${cyF} Q${cx + fw} ${chin - fh * 0.35} ${cx + fw * jaw} ${chin - 2} Q${cx} ${chin + 1.4} ${cx - fw * jaw} ${chin - 2} Q${cx - fw} ${chin - fh * 0.35} ${cx - fw} ${cyF}Z`;
    const ears = `<ellipse cx="${cx - fw}" cy="${ey + 1}" rx="1.9" ry="2.8" fill="${skin}"/><ellipse cx="${cx + fw}" cy="${ey + 1}" rx="1.9" ry="2.8" fill="${skin}"/>`;
    const face = `${ears}<path d="${headPath}" fill="${skin}"/>`;
    const sideburn = `<path d="M${cx - fw + 0.2} ${top + 2} L${cx - fw + 2.4} ${top + 2} L${cx - fw + 2} ${ey - 0.5} L${cx - fw + 0.6} ${ey - 0.5}Z M${cx + fw - 0.2} ${top + 2} L${cx + fw - 2.4} ${top + 2} L${cx + fw - 2} ${ey - 0.5} L${cx + fw - 0.6} ${ey - 0.5}Z" fill="${hairC}"/>`;
    const facial = facialK === 1 ? `<path d="M${cx - fw + 1} ${ey + 3} Q${cx - fw + 1.5} ${chin - 1} ${cx} ${chin + 1} Q${cx + fw - 1.5} ${chin - 1} ${cx + fw - 1} ${ey + 3} Q${cx} ${chin - 2} ${cx - fw + 1} ${ey + 3}Z" fill="${hairC}" opacity=".22"/>` : facialK === 2 ? `<path d="M${cx - 3.6} ${ey + 6.2} Q${cx} ${ey + 4.8} ${cx + 3.6} ${ey + 6.2}" stroke="${hairC}" stroke-width="1.6" fill="none" stroke-linecap="round"/>` : facialK === 3 ? `<path d="M${cx - 2.2} ${chin - 2.6} Q${cx} ${chin + 1.6} ${cx + 2.2} ${chin - 2.6}Z" fill="${hairC}" opacity=".85"/>` : facialK === 4 ? `<path d="M${cx - fw + 0.6} ${ey + 1} Q${cx - fw + 1} ${chin} ${cx} ${chin + 1.6} Q${cx + fw - 1} ${chin} ${cx + fw - 0.6} ${ey + 1} L${cx + fw - 3} ${ey + 3} Q${cx} ${ey + 9} ${cx - fw + 3} ${ey + 3}Z" fill="${hairC}" opacity=".9"/>` : '';
    const by = ey - 3, browOne = (x0, x1) => browS === 1 ? `<path d="M${x0} ${by + 0.5} Q${(x0 + x1) / 2} ${by - 0.9} ${x1} ${by + 0.3}" stroke="${hairC}" stroke-width="1.3" fill="none" stroke-linecap="round"/>` : `<path d="M${x0} ${by + (browS === 2 ? 0.6 : 0)} L${x1} ${by}" stroke="${hairC}" stroke-width="${browS === 2 ? 1.6 : 1.2}" stroke-linecap="round"/>`;
    const brows = browOne(ex - 2.4, ex + 2) + browOne(ex2 + 2.4, ex2 - 2);
    const eyes = `<ellipse cx="${ex}" cy="${ey}" rx="1.5" ry="1.05" fill="#1E1A18"/><ellipse cx="${ex2}" cy="${ey}" rx="1.5" ry="1.05" fill="#1E1A18"/>` + (glasses ? `<rect x="${ex - 2.8}" y="${ey - 2}" width="5.6" height="4" rx="1.6" fill="none" stroke="#2A2A2E" stroke-width=".9"/><rect x="${ex2 - 2.8}" y="${ey - 2}" width="5.6" height="4" rx="1.6" fill="none" stroke="#2A2A2E" stroke-width=".9"/><path d="M${ex + 2.8} ${ey - 0.6} L${ex2 - 2.8} ${ey - 0.6}" stroke="#2A2A2E" stroke-width=".9"/>` : '');
    const nose = noseS ? `<path d="M${cx + 0.4 * side} ${ey + 0.6} L${cx + 1.4 * side} ${ey + 4.6} L${cx - 0.6 * side} ${ey + 4.8}" stroke="${line}" stroke-width=".9" fill="none" stroke-linejoin="round" opacity=".7"/>` : `<path d="M${cx - 1.4} ${ey + 4.6} Q${cx} ${ey + 5.4} ${cx + 1.4} ${ey + 4.6}" stroke="${line}" stroke-width=".9" fill="none" stroke-linecap="round" opacity=".7"/>`;
    const my = ey + 8, mouth = mood >= 1 ? `<path d="M${cx - 2.8} ${my - 0.4} Q${cx} ${my + 1.8} ${cx + 2.8} ${my - 0.4}" stroke="${line}" stroke-width="1.1" fill="none" stroke-linecap="round"/>` : mood <= -2 ? `<path d="M${cx - 2.6} ${my + 0.8} Q${cx} ${my - 0.8} ${cx + 2.6} ${my + 0.8}" stroke="${line}" stroke-width="1.1" fill="none" stroke-linecap="round"/>` : `<path d="M${cx - 2.4} ${my} L${cx + 2.4} ${my}" stroke="${line}" stroke-width="1.1" stroke-linecap="round"/>`;
    const capTop = top - 3.2, capW = fw + 1.4;
    const cap = `<path d="M${cx - capW} ${top + 3} Q${cx - capW} ${capTop - 8} ${cx} ${capTop - 8.5} Q${cx + capW} ${capTop - 8} ${cx + capW} ${top + 3}Z" fill="${tt.deep}"/><path d="M${cx - capW + 2} ${top + 1} Q${cx} ${capTop - 7.5} ${cx + capW - 2} ${top + 1}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1"/><path d="M${cx - capW} ${top + 3} Q${cx} ${top + 1} ${cx + capW + 6 * side} ${top + 4} Q${cx} ${top + 6.4} ${cx - capW} ${top + 3}Z" fill="${hexMix(tt.deep, '#000000', 0.78)}"/><path d="M${cx - fw + 1} ${top + 5.4} Q${cx} ${top + 8} ${cx + fw - 1} ${top + 5.4}" stroke="rgba(0,0,0,.18)" stroke-width="2.4" fill="none"/><circle cx="${cx}" cy="${capTop - 8.2}" r="1.1" fill="${tt.deep}"/><circle cx="${cx}" cy="${top - 4}" r="2.2" fill="${tt.hi}" opacity=".95"/>`;
    const badge = inj ? ['#E5484D', '<path d="M-2.6 0 H2.6 M0 -2.6 V2.6" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>'] : rise ? ['#E3A008', '<path d="M0 -3 l.9 1.9 2.1.3 -1.5 1.5 .4 2.1 -1.9-1 -1.9 1 .4-2.1 -1.5-1.5 2.1-.3Z" fill="#fff"/>'] : mood <= -3 ? ['#E5484D', '<path d="M0 -2.8 V0.8" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="0" cy="2.6" r=".9" fill="#fff"/>'] : mood >= 2 ? ['#1F9D55', '<path d="M-2.4 1.2 L0 -1.4 L2.4 1.2" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'] : mood <= -2 ? ['#D97706', '<path d="M-2.4 -1.2 L0 1.4 L2.4 -1.2" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'] : null;
    const bdg = badge ? `<g transform="translate(53 53)"><circle r="7.4" fill="${badge[0]}" stroke="#fff" stroke-width="1.6"/>${badge[1]}</g>` : '';
    const gray = un === 'awol' ? ' style="filter:grayscale(1);opacity:.6"' : '';
    const num = sz >= 40 && p.no !== undefined && p.no !== '' ? `<text x="44" y="62" text-anchor="middle" font-size="8.5" font-weight="700" font-family="'Barlow Condensed',sans-serif" fill="${tt.deep}">${esc(p.no)}</text>` : '';
    return `<svg class="avatar" width="${sz}" height="${sz}" viewBox="0 0 64 64" aria-hidden="true"${gray}>${bg}<g clip-path="url(#${id}c)">${body}${num}${neck}${face}${sideburn}${facial}${cap}${brows}${eyes}${nose}${mouth}</g>${bdg}</svg>`;
  }

  const teamTag = t => (BADGE[t] ? `<span class="team">${logo(t, 24)}${KO[t]}</span>` : `<span class="team">${KO[t] || ''}</span>`);
  const pct3 = x => (x >= 1 ? x.toFixed(3) : x.toFixed(3).replace(/^0/, ''));   // 1 이상(OPS 1.013 등)은 그대로 — 예전엔 1.000으로 잘림
  const money = x => (Math.round(x * 10) / 10).toFixed(1) + '억';
  const sgn = n => (n > 0 ? '+' + n : String(n));
  const posName = { C: '포수', '1B': '1루', '2B': '2루', '3B': '3루', SS: '유격', LF: '좌익', CF: '중견', RF: '우익', DH: '지명', SP: '선발', RP: '구원' };
  const pos = p => (p.type === 'B' ? posName[p.pos] : (p.role === 'SP' ? '선발' : '구원'));

  /* ---------------- 저장 ---------------- */
  let saveTimer = null;
  function autosave() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { if (L) store.set(SAVE_KEY, L.save()); }, 300); }
  /* 터치로 스크롤하는 동안에는 화면을 다시 그리지 않는다(드래프트 발표처럼 주기적으로 다시 그리면 손가락 스크롤이 계속 끊긴다) */
  let touchAt = 0, scrollAt = 0, softT = null;
  document.addEventListener('touchstart', () => { touchAt = Date.now(); }, { passive: true });
  ['touchend', 'touchcancel'].forEach(ev => document.addEventListener(ev, () => { touchAt = 0; scrollAt = Date.now(); }, { passive: true }));
  window.addEventListener('scroll', () => { scrollAt = Date.now(); }, { passive: true });
  const busyScrolling = () => (touchAt && Date.now() - touchAt < 8000) || Date.now() - scrollAt < 350;
  function softRender() { if (busyScrolling()) { if (!softT) softT = setTimeout(() => { softT = null; softRender(); }, 250); return; } render(); }
  /* ⚠ 가정 표기 접기: 본문 속 "(… ⚠ …)" 괄호 설명을 ⓘ 표시로 바꾼다. 내용은 지우지 않고 ⓘ에 마우스를 올리거나 누르면 그대로 보인다(정합성 표기 유지).
   * 태그 속성 안(title 등)에 있는 괄호는 건드리지 않는다. */
  function asmFold(h) {
    if (typeof h !== 'string' || h.indexOf('⚠') < 0) return h;
    return h.replace(/ ?\(([^()<>]*⚠[^()<>]*)\)/g, (m, inner, off, all) => {
      if (all.lastIndexOf('<', off) > all.lastIndexOf('>', off)) return m;   // 태그 속성 안
      const tx = inner.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/⚠\s*/g, '').replace(/^[\s·,]+|[\s·,]+$/g, '') || '확인이 필요한 값';
      const t = '게임 가정: ' + tx;
      return `<span class="asm" role="button" tabindex="0" data-act="asmTip" data-a="${esc(t)}" title="${esc(t)}" aria-label="${esc(t)}">ⓘ</span>`;
    });
  }
  function toast(msg) { ui.toast = msg; render(); clearTimeout(toast.t); toast.t = setTimeout(() => { ui.toast = null; const t = $('.toast'); if (t) t.remove(); }, 3800); }

  /* ---------------- 통계 문자열 ---------------- */
  function batLine(id, farm) { const c = (farm ? L.S.stats2 : L.S.stats).bat[id]; if (!c || !c.PA) return '<span class="muted">-</span>'; const ab = c.PA - c.BB - c.HBP - c.SF, h = c['1B'] + c['2B'] + c['3B'] + c.HR; return `${pct3(ab ? h / ab : 0)} · ${c.HR}홈런 · ${c.RBI}타점`; }
  function pitLine(id, farm) { const c = (farm ? L.S.stats2 : L.S.stats).pit[id]; if (!c || !c.outs) return '<span class="muted">-</span>'; return `${Math.floor(c.outs / 3)}${c.outs % 3 ? '.' + (c.outs % 3) : ''}이닝 · ${L.erComplete() && c.ER !== undefined ? 'ERA ' + (c.ER * 27 / c.outs).toFixed(2) : 'RA9 ' + (c.R * 27 / c.outs).toFixed(2)} · ${c.K}K`; }
  const statLine = p => (p.type === 'B' ? batLine(p.id) : pitLine(p.id));
  const subHtml = p => { const s = L.sub(p); return '<span class="sub">' + Object.entries(s).map(([k, v]) => `<span>${k} <b>${v}</b></span>`).join('') + '</span>'; };
  const fitBadge = (p, ps) => { if (p.type !== 'B' || ps === 'DH') return ''; const l = L.fitLevel(p, ps), g = p.gs[ps] || 0; return l === 2 ? '<span class="chip in">주포지션</span>' : l === 1 ? `<span class="chip">소화 가능 (${g}경기)</span>` : g > 0 ? `<span class="chip bad">경험 적음 (${g}경기) · 수비 하락</span>` : `<span class="chip bad">부적합 · 수비 크게 하락</span>`; };

  /* ---------------- 시작 화면 ---------------- */
  function teamRating(Lg, t) {
    const lu = Lg.bestLineup(Lg.hitters(t)).map(x => Lg.ovr(Lg.S.players[x.id])), P2 = Lg.pitchers(t).slice().sort((a, b) => Lg._runsP(b) - Lg._runsP(a)), sp = P2.filter(p => p.role === 'SP').slice(0, 5), rp = P2.filter(p => !sp.includes(p)).slice(0, 6);
    const m = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 40;
    return { bat: m(lu), sp: m(sp.map(p => Lg.ovr(p))), rp: m(rp.map(p => Lg.ovr(p))) };
  }
  let bgPrev = null;
  function renderProfile() {   /* 새 게임 2단계: 감독 배경(mgrbg.js) + 취임 미리보기 — 미리보기는 고른 구단의 시작 상태로 계산 */
    if (!bgPrev || bgPrev.S.userTeam !== ui.team) bgPrev = League.create(KBO_BASE, ui.team, 1);
    const list = bgPrev.mgrBgList(), k = ui.mgrBg && list.some(x => x.k === ui.mgrBg) ? ui.mgrBg : 'coach', cur = list.find(x => x.k === k), pv = bgPrev.mgrBgPreview(k), b = pv.before, a = pv.after;
    const chips = x => x.pro.map(t => `<span class="chip bgp">▲ ${esc(t)}</span>`).join('') + x.con.map(t => `<span class="chip bgn">▼ ${esc(t)}</span>`).join('') + (x.pro.length + x.con.length ? '' : '<span class="chip">보정 없음</span>');
    const rows = list.map(x => `<button class="bgopt" data-act="pickBg" data-a="${x.k}" aria-pressed="${x.k === k}"><span class="bgic">${x.ic}</span><span class="bgtx"><b>${esc(x.n)}</b> <span class="small muted">${esc(x.sub)}</span><span class="bgch">${chips(x)}</span></span></button>`).join('');
    const d = (v0, v1) => v0 === null || v1 === null ? '' : v1 === v0 ? `<b>${v0}</b> <span class="muted">(변화 없음)</span>` : `<b>${v0} → <span class="${v1 > v0 ? 'pos' : 'neg'}">${v1}</span></b>`;
    const meter = (lab, v0, v1, max) => `<div class="bgm"><div class="small">${lab} ${d(v0, v1)}</div><div class="bgbar"><i style="width:${Math.round(Math.max(0, Math.min(1, (v1 === null ? 0 : v1) / max)) * 100)}%"></i></div></div>`;
    return `<div class="start"><header><h1>KBO 감독 모드</h1></header>
      <div class="bgsteps"><button class="bgst" data-act="startBack">① 구단 선택 · ${KO[ui.team]}</button><span class="bgst on">② 감독 프로필</span></div>
      <div class="bgwrap"><div class="card"><h2 style="margin:0 0 6px">어떤 길을 걸어온 감독입니까?</h2><div class="small muted" style="margin-bottom:6px">장점·단점이 하나씩이며 기존 값의 시작값만 조금 바꿉니다. 충성도 보정은 시즌이 지나며 옅어지고, 배경은 시작 뒤 바꿀 수 없습니다.</div>${rows}</div>
        <div class="card"><h2 style="margin:0">취임 미리보기</h2><div class="small muted" style="margin:4px 0 10px">${KO[ui.team]} 2027 시작 상태 기준 · 왼쪽 = 기본(코치 경력)</div>
          ${meter('이사회 신뢰', b.trust, a.trust, 100)}${meter('선수단 감독 지지도', b.sup, a.sup, 100)}${meter('팀 리더 지지도', b.lead, a.lead, 100)}${meter('골수 팬', b.fan, a.fan, 60)}
          <div class="small">첫 시즌 팀 훈련 누적 ${a.train > b.train ? `<b class="pos">+${a.train - b.train}일</b>` : '<span class="muted">변화 없음</span>'}${k === 'analyst' ? ' · 첫 시즌 스카우트 관찰 한도 <b class="pos">+1</b>' : ''}</div>
          <div class="bgnews"><b>취임 기사 예고</b><div class="small muted">${esc(cur.head)}</div></div>
          <div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap"><label class="small" style="display:flex;align-items:center;gap:6px">감독 이름 <input id="mgrNameIn" type="text" maxlength="10" value="${esc(ui.mgrName || '')}" placeholder="나" style="width:110px"></label><span class="sp"></span><button class="big" data-act="startBack">← 구단</button><button class="primary big" data-act="newgame">감독 시작</button></div></div></div></div>`;
  }
  function renderStart() {
    if (ui.startStep === 2) return renderProfile();
    if (!preview) preview = League.create(KBO_BASE, 'Bears', 1);
    const has = !!store.get(SAVE_KEY);
    const rt = Object.fromEntries(TEAMS.map(t => { const r = teamRating(preview, t); return [t, (r.bat + r.sp + r.rp) / 3]; })), rk = TEAMS.slice().sort((a, b) => rt[b] - rt[a]);   // 전력 순위(이 게임의 2027 개막 전 능력치 기준)
    const tier = t => { const i = rk.indexOf(t); return i < 3 ? ['우승 후보', '쉬움', 'easy'] : i < 7 ? ['중위권', '보통', 'mid'] : ['리빌딩', '어려움', 'hard']; };
    const cards = TEAMS.map(t => {
      const r = teamRating(preview, t), stars = preview.players(t).sort((a, b) => preview.ovr(b) - preview.ovr(a)).slice(0, 3), tr = tier(t);
      return `<button class="teamcard" style="--tc:${BADGE[t] ? BADGE[t].p : 'var(--accent)'}" data-act="pickteam" data-a="${t}" aria-pressed="${ui.team === t}"><div class="tierrow"><span class="tier ${tr[2]}" title="이 게임의 개막 전 전력(타선·선발·불펜 OVR 평균) 순위 ${rk.indexOf(t) + 1}위 기준">${tr[0]} · ${tr[1]}</span><span class="small muted">전력 ${rk.indexOf(t) + 1}위</span></div><div class="nm">${logo(t, 44)}${KO[t]}</div>
        <div class="small muted tc-park">${park(t)} · 연봉 ${money(preview.cbtPay(t))}</div>
        <div class="row small"><span>타선 <b class="num">${r.bat.toFixed(0)}</b></span><span>선발 <b class="num">${r.sp.toFixed(0)}</b></span><span>불펜 <b class="num">${r.rp.toFixed(0)}</b></span></div>
        <div class="small">${stars.map(p => `${esc(p.ko)} ${ovrChip(preview.ovr(p))}`).join(' ')}</div></button>`;
    }).join('');
    return `<div class="start"><header><h1>KBO 감독 모드</h1><p class="muted" style="margin:6px 0 0">구단을 골라 라인업·로테이션·불펜을 짜고, 경기를 직접 지휘하고, 트레이드·FA·드래프트로 팀을 키우세요. 정규시즌 144경기 뒤 포스트시즌이 이어지고, 시즌이 끝나면 다음 시즌으로 계속됩니다.</p></header>
      <div class="teamcards">${cards}</div>
      <div class="card row startbar"><div><h2>${KO[ui.team]}으로 시작</h2><div class="small muted">2027 시즌 · 구단은 신임 감독인 나에게 선수단 구성과 운영 전권(FA·트레이드·재정)을 맡겼습니다. 원래 감독은 퇴임한 것으로 처리합니다. 선수 능력치는 2024~2026 기록을 합산해 평균으로 보정한 값입니다.</div></div><span class="sp"></span>
        <button class="primary big" data-act="startNext">다음: 감독 프로필 →</button>${has ? '<button class="big" data-act="continue">이어하기</button>' : ''}</div>
      <details class="card adv" ${ui.seed ? 'open' : ''}><summary class="small">고급 설정</summary><div class="small muted" style="margin:6px 0">시드: 성장·부상·드래프트·경기 결과 등 모든 우연의 출발값입니다. 비워 두면 게임마다 무작위로 정해지고, 같은 숫자와 같은 선택이면 같은 결과가 재현됩니다.</div>
        <label class="small muted">시드(선택) <input type="text" id="seedIn" inputmode="numeric" value="${esc(ui.seed)}" style="width:110px" placeholder="무작위"></label></details></div>`;
  }

  /* ---------------- 공통 셸 ---------------- */
  const NAV = [['home', '대시보드'], ['roster', '로스터'], ['lineup', '라인업'], ['pitching', '투수진'], ['train', '훈련'], ['schedule', '일정·결과'], ['standings', '순위·기록'], ['records', '선수 기록'], ['teams', '팀 정보'], ['story', '스토리'], ['mood', '분위기'], ['finance', '재정'], ['coach', '코치진'], ['scout', '스카우팅'], ['market', '이적시장'], ['offseason', '오프시즌'], ['save', '저장·설정']];
  /* 메뉴를 5개 묶음으로 단순화: 대시보드 · 선수단 · 리그 · 운영 · 설정(+오프시즌). 묶음 안의 화면은 상단 탭으로 전환 */
  const SCR = { inbox: '수신함', dash: '감독실', medical: '의료센터', news: '뉴스', intl: '국제대회', home: '홈', desk: '프런트 데스크', roster: '로스터', depth: '뎁스 차트', draft: '신인 드래프트', farm: '퓨처스', lineup: '라인업', pitching: '투수진', train: '훈련', schedule: '일정·결과', opp: '전력분석', standings: '순위', records: '기록', awards: '수상·연대기', career: '감독 커리어', teams: '팀 정보', story: '시즌 스토리', album: '시즌 스토리', mood: '분위기', finance: '재정', invest: '투자 센터', coach: '코치진', scout: '스카우팅', market: '이적시장', offseason: '오프시즌', save: '저장·설정' };
  const GROUPS = [['home', '홈', ['home', 'inbox']], ['team', '선수단', ['roster', 'farm', 'depth', 'lineup', 'pitching', 'train', 'mood', 'medical']], ['league', '리그', ['news', 'schedule', 'intl', 'opp', 'standings', 'records', 'awards', 'teams', 'story', 'career']], ['ops', '운영', ['finance', 'invest', 'coach', 'scout', 'draft', 'market']], ['offseason', '오프시즌', ['offseason']], ['save', '설정', ['save']]];
  const faOpen = () => { const S = L.S; return !!(S.faMkt && !S.faMkt.closed && S.phase !== 'offseason'); };   // 개막 전 FA 협상 기간(시즌 경기는 FA 마감 뒤에 진행)
  /* 시즌 막판(남은 30경기 이하) 매일 갱신되는 매직·트래직넘버 칩. 확정·탈락 뒤에는 결과 칩 */
  function rainTag(g) { if (!L.rainForecast) return ''; const fc = L.rainForecast(), mk = L.rainList(U()).find(x => x.to === g.day && x.h === g.home);
    return (fc && fc.d === g.day && fc.p >= 0.3 ? ` <span class="chip warn" title="비 예보 — 우천 취소 가능성 약 ${Math.round(fc.p * 100)}%">☔ ${Math.round(fc.p * 100)}%</span>` : '') + (mk ? ` <span class="chip" title="${esc(L.dateStr(mk.d))} 우천 취소분">순연</span>` : ''); }
  function nextChip() {   // 상단 바 다음 경기 칩 → 전력분석
    const S = L.S; if (S.phase !== 'regular' && S.phase !== 'preseason') return ''; if (S.faMkt && !S.faMkt.closed) return ''; const g = nextGames(1)[0]; if (!g) return ''; const t = U(), o = g.home === t ? g.away : g.home;
    return `<button class="chip fmc hm-t nxchip" data-act="go" data-a="opp" title="다음 경기 · 전력분석 열기">${g.day === S.day ? '오늘' : L.dateStr(g.day)} ${g.home === t ? 'vs' : '@'} ${logo(o, 16)}${esc(KO[o])}</button>`;
  }
  function mgChip() {
    const S = L.S; if (S.phase !== 'regular' || !L.magicNumber) return '';
    const c = L.postClinch ? L.postClinch(U()) : null; if (c) return `<span class="chip fmc ${c === 'in' ? 'in' : ''}">${c === 'in' ? '가을야구 확정' : '가을야구 탈락'}</span>`;
    const m = (L.magicNumber(U()) || [])[0]; if (!m) return '';
    const t = `${m.t} ${m.n} (${KO[m.vs]} 기준) — 언론식 계산(내 승 + 상대 패)으로, 승률 동률·무승부 때문에 실제 확정과 1경기 안팎 다를 수 있음`;
    return `<span class="chip fmc ${m.k === 'tragic' ? 'warn' : 'in'}" title="${esc(t)}" aria-label="${esc(t)}">${m.k === 'tragic' ? '트래직' : '매직'} ${m.n}</span>`;
  }
  function statusText(my) { const S = L.S; return S.phase === 'offseason' ? '오프시즌' : faOpen() ? `FA 협상 기간 · 개막까지 ${L.faDaysLeft()}일` : (my.w + my.l + my.d === 0 ? '개막 전' : `${my.rank}위 · ${my.w}승 ${my.l}패${my.d ? ' ' + my.d + '무' : ''}`); }
  function primary() {
    const S = L.S, st = L.standings(), my = st.find(x => x.team === U());
    if (S.phase === 'offseason') return { label: S.off && OFF_STEP[S.off.step] ? `오프시즌 · ${OFF_STEP[S.off.step]}` : '오프시즌 진행', act: 'go', a: 'offseason' };
    if (faOpen()) return L.faDaysLeft() > 0 ? { label: 'FA 하루 진행', act: 'faDay', a: 1 } : { label: 'FA 마감 · 개막', act: 'faClose' };   // 이 기간에는 경기 진행 버튼 대신 FA 일정을 진행
    if (S.phase === 'post_done') return { label: '오프시즌 시작', act: 'toOff' };
    if (S.phase === 'post') return L.userInPost() ? { label: '내 경기 진행', act: 'postNext' } : { label: '포스트시즌 진행', act: 'postNext' };
    if (S.phase === 'regular_done') return my.rank <= 5 ? { label: '포스트시즌 시작', act: 'startPost' } : { label: '시즌 종료 · 오프시즌', act: 'startPost' };
    const due = L.decDue ? L.decDue() : []; if (due.length) return { label: `결정 필요 · ${due.length}건`, act: 'decGo', due: true };   /* 필수 결정 마감(decflow.js): 처리하거나 위임할 때까지 진행하지 않는다 */
    const g = L.userGameToday(), opp = g ? (g[0] === U() ? g[1] : g[0]) : null;
    return { label: g ? (ui.liveMode ? `경기 시작 · vs ${KO[opp]}` : `다음 경기 · vs ${KO[opp]}`) : (S.phase === 'regular' || S.phase === 'preseason') ? '하루 진행 · 경기 없음' : '하루 진행', act: 'adv', a: 1 };
  }
  const OFF_STEP = { review: '결산·재계약', draft: '신인 드래프트', fa: 'FA 시장' };
  function phaseLabel() { const S = L.S; if (faOpen()) return L.faDateStr(S.faMkt.day); return S.phase === 'offseason' ? '오프시즌' : S.phase === 'post' || S.phase === 'post_done' ? '포스트시즌 · ' + L.postDateStr() : S.phase === 'regular_done' ? '정규시즌 종료' : L.dateStr(Math.min(S.day, 143)); }
  /* ---------------- FM식 화면 틀: PC 사이드바 · 태블릿 아이콘 레일 · 휴대폰 하단 탭 + 전체 메뉴 시트 ----------------
   * 메뉴 목록(NAVS) 하나로 세 기기의 메뉴를 모두 만든다. 항목: [키, 아이콘, 이름, 이 항목에 속한 화면들(첫 화면으로 이동)] */
  const NAVS = [
    ['', [['home', '⌂', '홈', ['home']], ['inbox', '✉', '수신함', ['inbox']], ['news', '📰', '뉴스·커뮤니티', ['news']]]],
    ['팀', [['roster', '👥', '선수단', ['roster', 'depth']], ['farm', '🌱', '퓨처스', ['farm']], ['lineup', '📋', '라인업', ['lineup']], ['pitching', '⚾', '투수진', ['pitching']], ['train', '📈', '육성·훈련', ['train']], ['coach', '🧑‍🏫', '코치진', ['coach']], ['medical', '✚', '의료센터', ['medical']], ['mood', '🔥', '라커룸', ['mood']]]],
    ['프런트', [['market', '⇄', '이적시장', ['market']], ['scout', '🔎', '스카우트·드래프트', ['scout', 'draft']], ['finance', '₩', '재정', ['finance']], ['invest', '🏟', '투자·시설', ['invest']]]],
    ['리그', [['schedule', '📅', '일정·결과', ['schedule', 'intl']], ['opp', '🎯', '전력분석', ['opp']], ['standings', '📊', '순위·기록', ['standings', 'records', 'awards']], ['teams', '🏛', '구단 정보', ['teams']], ['story', '📖', '이야기·커리어', ['story', 'career']]]]
  ];
  const navCur = () => { const sc = ui.screen; if (sc === 'offseason') return 'offseason'; if (sc === 'save') return 'save'; for (const [, it] of NAVS) for (const x of it) if (x[3].includes(sc)) return x[0]; return 'home'; };
  const navItem = k => { for (const [, it] of NAVS) for (const x of it) if (x[0] === k) return x; return k === 'offseason' ? ['offseason', '🗓', '오프시즌 진행', ['offseason']] : k === 'save' ? ['save', '⚙', '저장·설정', ['save']] : null; };
  /* 메뉴 선 아이콘(24 격자, 1.8px 선 — 직접 그린 단순 도형). 이모지 대신 같은 굵기로 통일 */
  const NAVICON = {"home": "<path d=\"M3 11l9-7 9 7\"/><path d=\"M5 10v10h14V10\"/><path d=\"M10 20v-6h4v6\"/>", "inbox": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M3 7l9 6 9-6\"/>", "news": "<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"2\"/><path d=\"M8 8h8M8 12h8M8 16h5\"/>", "roster": "<circle cx=\"9\" cy=\"8\" r=\"3\"/><path d=\"M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6\"/><circle cx=\"17\" cy=\"9\" r=\"2.5\"/><path d=\"M16 14c2.8 0 5 2.2 5 5\"/>", "depth": "<rect x=\"4\" y=\"4\" width=\"16\" height=\"4\" rx=\"1\"/><rect x=\"4\" y=\"10\" width=\"16\" height=\"4\" rx=\"1\"/><rect x=\"4\" y=\"16\" width=\"10\" height=\"4\" rx=\"1\"/>", "farm": "<path d=\"M12 20V10\"/><path d=\"M12 12c0-4 3-6 7-6 0 4-3 6-7 6z\"/><path d=\"M12 14c0-3-2.5-5-6-5 0 3 2.5 5 6 5z\"/>", "lineup": "<rect x=\"5\" y=\"4\" width=\"14\" height=\"17\" rx=\"2\"/><path d=\"M9 4V3h6v1\"/><path d=\"M8.5 10h7M8.5 14h7M8.5 18h4\"/>", "pitching": "<circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M7.5 6.5c1.8 1.6 2.5 3.5 2.5 5.5s-.7 3.9-2.5 5.5M16.5 6.5c-1.8 1.6-2.5 3.5-2.5 5.5s.7 3.9 2.5 5.5\"/>", "train": "<path d=\"M4 18l5-6 4 3 7-8\"/><path d=\"M15 7h5v5\"/>", "coach": "<rect x=\"4\" y=\"5\" width=\"16\" height=\"11\" rx=\"1.5\"/><path d=\"M8 20l4-4 4 4\"/><path d=\"M8 10h5\"/>", "medical": "<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"3\"/><path d=\"M12 8v8M8 12h8\"/>", "mood": "<circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M8.5 14c1 1.3 2.1 2 3.5 2s2.5-.7 3.5-2\"/><path d=\"M9 9.5h.01M15 9.5h.01\"/>", "market": "<path d=\"M4 8h13l-3-3\"/><path d=\"M20 16H7l3 3\"/>", "scout": "<circle cx=\"11\" cy=\"11\" r=\"6\"/><path d=\"M20 20l-4.5-4.5\"/>", "finance": "<rect x=\"3\" y=\"6\" width=\"18\" height=\"12\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"2.5\"/><path d=\"M6 9v.01M18 15v.01\"/>", "invest": "<path d=\"M4 20h16\"/><path d=\"M6 20V10l6-5 6 5v10\"/><path d=\"M10 20v-5h4v5\"/>", "schedule": "<rect x=\"4\" y=\"5\" width=\"16\" height=\"15\" rx=\"2\"/><path d=\"M4 10h16M9 3v4M15 3v4\"/>", "opp": "<circle cx=\"12\" cy=\"12\" r=\"8\"/><circle cx=\"12\" cy=\"12\" r=\"4\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/>", "standings": "<path d=\"M5 20V11M12 20V5M19 20v-6\"/>", "teams": "<path d=\"M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z\"/>", "story": "<path d=\"M4 5c3-1 5.5-1 8 1v14c-2.5-2-5-2-8-1z\"/><path d=\"M20 5c-3-1-5.5-1-8 1v14c2.5-2 5-2 8-1z\"/>", "intl": "<circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M4 12h16\"/><path d=\"M12 4c2.5 2.5 3.5 5 3.5 8s-1 5.5-3.5 8c-2.5-2.5-3.5-5-3.5-8s1-5.5 3.5-8z\"/>", "save": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1\"/>", "offseason": "<rect x=\"4\" y=\"5\" width=\"16\" height=\"15\" rx=\"2\"/><path d=\"M4 10h16M9 3v4M15 3v4\"/><path d=\"M9 15l2 2 4-4\"/>", "all": "<rect x=\"4\" y=\"4\" width=\"6\" height=\"6\" rx=\"1\"/><rect x=\"14\" y=\"4\" width=\"6\" height=\"6\" rx=\"1\"/><rect x=\"4\" y=\"14\" width=\"6\" height=\"6\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"6\" height=\"6\" rx=\"1\"/>"};
  const nIc = k => NAVICON[k] ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NAVICON[k]}</svg>` : '';
  const navBtn = (x, cur, evn) => `<button data-act="go" data-a="${x[0]}" ${cur === x[0] ? 'aria-current="true"' : ''} title="${esc(x[2])}"><i aria-hidden="true">${nIc(x[0]) || x[1]}</i><span class="lb">${esc(x[2])}</span>${x[0] === 'inbox' && evn ? `<span class="nb">${evn}</span>` : ''}</button>`;
  function navSheetHtml(cur, evn) {
    if (!ui.navSheet) return ''; const S = L.S;
    const sec = NAVS.slice(1).map(([h, it]) => `<div class="nsh">${h}</div><div class="nsg">${it.map(x => `<button data-act="go" data-a="${x[0]}" ${cur === x[0] ? 'aria-current="true"' : ''}><i aria-hidden="true">${nIc(x[0]) || x[1]}</i>${esc(x[2])}</button>`).join('')}</div>`).join('');
    return `<div class="sheet-bg" data-act="navSheet"><div class="sheet navsheet" data-stop="1" role="dialog" aria-label="전체 메뉴"><div class="grabber"></div>${S.phase === 'offseason' ? `<button class="primary" style="width:100%;min-height:44px" data-act="go" data-a="offseason">🗓 오프시즌 진행</button>` : ''}${sec}<div class="nsh"></div><div class="nsg">${navBtn(navItem('save'), cur, 0).replace('<span class="lb">', '<span>')}</div></div></div>`;
  }
  function shell(content) {
    const S = L.S, st = L.standings(), my = st.find(x => x.team === U()), pr = primary(), evn = L.eventsOpen().length + (L.validateEntry && L.validateEntry().length ? 1 : 0), cur = navCur(), it = navItem(cur) || navItem('home');
    const subs = it[3].length > 1 ? `<div class="tabs sub grp" role="tablist">${it[3].map(sc => `<button role="tab" aria-selected="${ui.screen === sc}" data-act="go" data-a="${sc}">${sc === 'home' ? '개요' : SCR[sc]}</button>`).join('')}</div>` : '';
    const side = `<nav class="fmnav" aria-label="메뉴"><div class="club">${logo(U(), 30)}<span class="lb">${KO[U()]}</span></div>${S.phase === 'offseason' ? `<div class="nsec">${navBtn(navItem('offseason'), cur, 0).replace('data-act="go"', 'class="offs" data-act="go"')}</div>` : ''}${NAVS.map(([h, xs]) => `<div class="nsec">${h ? `<div class="nh">${h}</div>` : ''}${xs.map(x => navBtn(x, cur, evn)).join('')}</div>`).join('')}<div class="nfoot">${navBtn(navItem('save'), cur, 0)}</div></nav>`;
    const goBtn = cls => `<button class="primary ${cls}${pr.due ? ' due' : ''}" data-act="${pr.act}" ${pr.a !== undefined ? `data-a="${pr.a}"` : ''}>${pr.label}${cls === 'fmgo' ? '<kbd>SPACE</kbd>' : ''}</button>`;
    const top = `<header class="fmtop"><b class="crumb">${esc(it[2])}</b><span class="chip fmc">${S.year} · ${phaseLabel()}</span><span class="chip fmc hm-t">${statusText(my)}</span>${mgChip()}${nextChip()}${evn ? `<button class="chip fmc warn" data-act="go" data-a="inbox">결정 대기 <b>${evn}</b></button>` : ''}<span class="sp"></span>
      <button class="sm ic" data-act="undo" title="${L.undoLabel() ? '되돌리기: ' + esc(L.undoLabel()) : '되돌릴 변경 없음'}" aria-label="되돌리기" ${L.undoLabel() ? '' : 'disabled'}>↶</button>${(S.phase === 'regular' || S.phase === 'preseason') && !(S.faMkt && !S.faMkt.closed) ? '<button class="sm ic" data-act="advMoment" title="다음 중요 순간까지" aria-label="다음 중요 순간까지">⏭</button>' : ''}<button class="sm fmsearch" data-act="searchOpen" aria-label="검색 (⌘K 또는 /)" title="검색 (⌘K 또는 /)">🔍<span class="hm-t"> 검색</span><kbd class="hm-t hm-tab">⌘K</kbd></button>${goBtn('fmgo')}</header>`;
    const tab = `<nav class="fmtab" aria-label="빠른 메뉴"><button data-act="go" data-a="home" ${cur === 'home' ? 'aria-current="true"' : ''}><i>${nIc('home')}</i>홈</button><button data-act="go" data-a="inbox" ${cur === 'inbox' ? 'aria-current="true"' : ''}><i>${nIc('inbox')}</i>수신함${evn ? `<span class="nb">${evn}</span>` : ''}</button>${goBtn('fmgo2')}<button data-act="go" data-a="news" ${cur === 'news' ? 'aria-current="true"' : ''}><i>${nIc('news')}</i>뉴스</button><button data-act="navSheet" ${ui.navSheet ? 'aria-current="true"' : ''}><i>${nIc('all')}</i>전체</button></nav>`;
    return `<div class="fmapp">${side}<div class="fmmain">${top}<main class="content">${subs}${content}</main></div>${tab}</div>${navSheetHtml(cur, evn)}`;
  }

  /* ---------------- 대시보드 ---------------- */
  function nextGames(n) {
    const S = L.S, out = [];
    for (let d = S.day; d < S.schedule.length && out.length < n; d++) { const g = S.schedule[d].find(x => x[0] === U() || x[1] === U()); if (g) out.push({ day: d, home: g[0], away: g[1] }); }
    return out;
  }
  function injCard() {
    const list = L.absentList(U()).inj;
    if (!list.length) return '';
    return `<div class="card"><h2>부상자 명단 (${list.length}명)</h2><div class="tablewrap"><table><thead><tr><th class="l">선수</th><th class="l">부상</th><th>복귀 예정</th><th>남은 일수</th></tr></thead><tbody>${list.map(p => `<tr class="click" data-act="player" data-a="${p.id}"><td class="l"><b>${esc(p.ko)}</b> <span class="muted small">${pos(p)} · OVR ${L.ovr(p)}</span></td><td class="l small">${esc(p.inj.dx)}</td><td class="n">${L.injDateStr(p)}</td><td class="n">${L.injLeft(p)}일</td></tr>`).join('')}</tbody></table></div><div class="small muted">부상자는 1군에 등록할 수 없습니다. 복귀 예정일이 지나면 2군에서 대기하며, 직접 1군에 등록하세요. 초기 장기 부상자는 뉴스 기반이며(복귀 시점은 추정 포함), 시즌 중 부상은 확률로 발생합니다.</div></div>`;
  }
  /* 대시보드 상단: 구단 색 띠 위에 '우리 팀 지금 어떤가' — 순위·성적·연속·최근 10경기·가을야구 확률·다음 경기·주목할 선수. 모두 기존 값의 읽기 전용 요약 */
  /* 첫 게임 안내(3단계, 닫을 수 있음): 진행 상황은 실제 상태로 판정(FA 마감·라인업 화면 방문·첫 경기) */
  function guideCard() {
    if (pref('guide_off', '') === '1') return ''; const S = L.S, my = L.standings().find(x => x.team === U()), played = my.w + my.l + my.d;
    if (S.year > 2027 || played >= 3) return '';
    const st = [[!(S.faMkt && !S.faMkt.closed), 'FA 협상 마무리', '이적시장 > FA 시장에서 영입을 검토하고, 주 버튼으로 날짜를 넘기거나 「FA 마감 · 개막」을 누르세요.', 'market'],
      [pref('seen_lineup', '') === '1', '라인업·로테이션 확인', '선수단 > 라인업·투수진에서 자동 편성을 확인하거나 바꾸세요.', 'lineup'],
      [played > 0, '첫 경기', '주 버튼으로 경기를 진행하세요. 「직접 지휘」를 켜면 타석마다 작전을 낼 수 있습니다.', 'home']];
    const n = st.filter(x => x[0]).length;
    return `<div class="card guide">${mascot(56, n === 0 ? '안녕하세요, 감독님! 세 가지만 하면 시즌을 시작할 수 있어요.' : n === 3 ? '완벽해요! 이제 우승을 향해 가 봐요!' : `좋아요, ${n}/3 했어요. 조금만 더!`)}<div class="row"><h2 style="margin:0">처음 시작하기</h2><span class="chip">${n}/3</span><span class="sp"></span><button class="sm" data-act="guideOff">안내 닫기</button></div>${st.map((x, i) => `<div class="gstep ${x[0] ? 'done' : ''}"><span class="gnum">${x[0] ? '✓' : i + 1}</span><div><b>${x[1]}</b><div class="small muted">${x[2]}</div></div>${x[0] || x[3] === 'home' ? '' : `<button class="sm" data-act="go" data-a="${x[3]}">열기</button>`}</div>`).join('')}</div>`;
  }
  function seasonLine() {   // 시즌 진행 막대: 지금 위치와 올스타·트레이드 마감·확대 엔트리·종료 표시
    const S = L.S; if (S.phase !== 'regular' || !L.seasonMarks) return ''; const sm = L.seasonMarks(), day = Math.min(S.day, sm.len), pc = d => Math.min(100, Math.max(0, d / Math.max(1, sm.len - 1) * 100));
    const nx = sm.marks.find(m => m.d >= day && m.k !== 'end') || sm.marks[sm.marks.length - 1], left = Math.max(0, nx.d - day);
    return `<div class="sline" title="${esc(sm.marks.map(m => `${L.dateStr(m.d)} ${m.t}`).join(' · '))}"><div class="sbar"><i style="width:${pc(day)}%"></i>${sm.marks.filter(m => m.k !== 'end').map(m => `<u class="${m.k} ${m.d <= day ? 'past' : ''}" style="left:${pc(m.d)}%" title="${esc(L.dateStr(m.d) + ' ' + m.t)}"></u>`).join('')}</div><div class="snext"><span>${day}/${sm.len}일차</span><span>다음 · ${esc(nx.t)} ${left ? `${left}일 뒤 (${L.dateStr(nx.d)})` : '오늘'}</span></div></div>`;
  }
  function chemChip() { if (!L.chemistry || L.S.phase === 'offseason') return ''; const c = L.chemistry(); return `<button class="hchip chem" data-act="go" data-a="mood" title="${esc(`라커룸 분위기 ${c.v}/100 — ${c.items.map(x => `${x[0]} ${x[1] > 0 ? '+' : ''}${x[1]}`).join(' · ') || '기본 50'}${c.mood ? ` · 선수 컨디션 ${c.mood > 0 ? '+1' : '−1'}` : ''}`)}">라커룸 ${c.v} · ${c.tag}</button>`; }
  function celebrate() {   // 큰 순간은 한 번만(브라우저에 기록): 가을야구 확정·우승
    const S = L.S; if (S.clinch && S.clinch.y === S.year && S.clinch.k === 'in') FX.once(`clinch_${S.seed}_${S.year}`, () => { FX.play('fanfare'); FX.vib([60, 40, 120]); });
    if (S.post && S.post.champion === U()) FX.once(`champ_${S.seed}_${S.year}`, () => { FX.play('roar'); FX.play('fanfare'); FX.vib([100, 60, 100, 60, 240]); ui.champEnd = true; render(); });
  }
  /* ---------------- 기념의 순간: 신문 1면 · 선수 카드 · 앨범 ---------------- */
  const wrapKo = (t, n) => { const out = []; let cur = ''; for (const w of String(t).split(' ')) { if ((cur + ' ' + w).trim().length > n && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } if (cur) out.push(cur); return out.slice(0, 3); };
  function frontSvg(f) {
    const S = L.S, p = f.pid ? S.players[f.pid] : null, t = f.kind === 'champ' || f.kind === 'clinch' || !p ? U() : (p.team in KO ? p.team : U()), tc = BADGE[t] ? BADGE[t].p : '#333', dt = L.dateStr ? `${f.y}년 ${L.dateStr(Math.min(f.d || 0, 143))}` : `${f.y}`;
    const lines = wrapKo(f.head, 11), hy = 128, big = lines.length > 2 ? 30 : 36, ph = p ? avatar(p, 150, { mood: 2 }).replace('<svg class="avatar"', '<svg x="18" y="' + (hy + lines.length * (big + 6) + 6) + '"') : `<g transform="translate(18 ${hy + lines.length * (big + 6) + 6})"><rect width="150" height="150" rx="8" fill="${tc}"/><text x="75" y="88" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="Arial,sans-serif">${esc(KO[t] || '')}</text></g>`;
    const py = hy + lines.length * (big + 6) + 6, facts = (f.facts || []).filter(Boolean);
    return `<svg class="frontsvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 480" width="360" height="480" font-family="'Noto Sans KR',sans-serif"><rect width="360" height="480" fill="#f6f1e4"/><rect x="0" y="0" width="360" height="62" fill="#1b1b1b"/><text x="18" y="40" font-size="26" font-weight="900" fill="#fff" letter-spacing="1">다이아몬드 스포츠</text><text x="342" y="26" text-anchor="end" font-size="10" fill="#ccc">${esc(dt)}</text><text x="342" y="44" text-anchor="end" font-size="10" fill="#ccc">제${(S.frontSeq || 1) + 1000}호 · 1면</text>
      <rect x="18" y="74" width="${Math.min(324, 70 + (KO[t] || '').length * 14)}" height="22" fill="${tc}"/><text x="26" y="90" font-size="12" font-weight="800" fill="#fff">${esc({ walkoff: '끝내기', clinch: '가을야구', champ: '우승', sign: 'FA 대형 계약', legend: '영구결번', intl: '국가대표' }[f.kind] || '특보')} · ${esc(KO[t] || '')}</text>
      ${lines.map((l, i) => `<text x="18" y="${hy + i * (big + 6)}" font-size="${big}" font-weight="900" fill="#111">${esc(l)}</text>`).join('')}
      ${ph}<text x="180" y="${py + 22}" font-size="15" font-weight="700" fill="#333">${esc(f.sub || '')}</text>${facts.map((x, i) => `<text x="180" y="${py + 50 + i * 22}" font-size="12" fill="#555">· ${esc(x)}</text>`).join('')}
      <line x1="18" x2="342" y1="452" y2="452" stroke="#bbb"/><text x="18" y="470" font-size="9" fill="#888">KBO 감독 모드 · 게임 속 기록으로 만든 가상 신문입니다</text></svg>`;
  }
  function cardHtml(c, isNew, delay) {
    const p = L.S.players[c.pid] || { id: c.pid, ko: c.ko, team: c.team, age: c.age }, tc = BADGE[c.team] ? BADGE[c.team].p : '#555';
    return `<div class="pcardx ${c.rarity}${isNew ? ' new' : ''}" style="--tc:${tc}${delay ? `;animation-delay:${delay}s` : ''}"><div class="pcin"><div class="pcfront"><div class="pctop"><span>${c.y}</span><span>${esc(KO[c.team] || '')}</span></div>${avatar(p, 92, { mood: 2 })}<b>${esc(c.ko)}</b><span class="pct">${esc(c.title)}</span><span class="pcl">${esc(c.line || '')}</span><span class="pcr">${{ holo: '홀로그램', gold: '골드', silver: '실버', common: '일반' }[c.rarity] || ''}</span></div><div class="pcback"><span>KBO 감독 모드</span></div></div></div>`;
  }
  function champEnding() {   // 우승 엔딩: 중계 그래픽형 우승 패널(한국시리즈 실제 전적·경기 점수) + 시즌 요약(실제 기록)
    const S = L.S, t = U(), tc = BADGE[t] ? BADGE[t].p : '#c3262b', me = L.standings().find(x => x.team === t), best = L.players(t).slice().sort((a, b) => L.war(b) - L.war(a)).slice(0, 3), fr = (S.front || []).filter(f => f.y === S.year), wo = fr.filter(f => f.kind === 'walkoff').length;
    const ks = S.post && (S.post.rounds || []).filter(r => r && r.name === '한국시리즈' && r.winner === t).pop(), opp = ks ? (ks.hi === t ? ks.lo : ks.hi) : null, w = ks && ks.w ? ks.w[t] || 0 : null, l = ks && ks.w && opp ? ks.w[opp] || 0 : null, dr = ks ? (ks.games || []).filter(g => g.draw).length : 0;
    const games = ks ? (ks.games || []).map((g, i) => { const my = g.home === t ? g.rh : g.ra, op = g.home === t ? g.ra : g.rh; return `<span class="cg ${my > op ? 'w' : my < op ? 'l' : ''}"><i>${i + 1}차전</i>${my}:${op}</span>`; }).join('') : '';
    const panel = `<div class="champpanel" style="--tc:${tc}"><div class="cprule"></div><div class="cpk">${S.year} KBO 한국시리즈</div><div class="cpt">${esc(KO[t])} 우승</div>${ks ? `<div class="cps">${w}승 ${l}패${dr ? ` ${dr}무` : ''} · 상대 ${esc(KO[opp] || '')}</div>${games ? `<div class="cpg">${games}</div>` : ''}` : ''}</div>`;
    return `<div class="sheet-bg" data-act="champClose"><div class="sheet champsheet" data-stop="1" role="dialog" aria-label="우승"><div class="grabber"></div>${panel}
      <div class="kpis small3" style="margin-top:8px"><div class="kpi"><div class="l">정규시즌</div><div class="v">${me.w}승 ${me.l}패${me.d ? ' ' + me.d + '무' : ''}</div></div><div class="kpi"><div class="l">순위</div><div class="v">${me.rank}위</div></div><div class="kpi"><div class="l">끝내기 승</div><div class="v">${wo}번</div></div></div>
      <div class="small" style="margin-top:8px"><b>올해의 주역</b> ${best.map(p => `${esc(p.ko)} WAR ${L.war(p).toFixed(1)}`).join(' · ')}</div>${fr.length ? `<div class="small muted" style="margin-top:4px">올해의 1면: ${fr.slice(0, 5).map(f => esc(f.head)).join(' / ')}</div>` : ''}
      <button class="primary" style="width:100%;margin-top:10px" data-act="champClose">계속</button></div></div>`;
  }
  function momentSheet() {
    if (!L || ui.live || ui.modal || ui.comp || ui.sheet) return ''; if (ui.screen !== 'home' && ui.screen !== 'news' && !ui.frontView) return '';   // 새 1면·카드·우승 엔딩은 대시보드에서만(다른 화면 작업을 가로막지 않게), 앨범에서 고른 1면은 어디서나
    if (ui.champEnd) return champEnding(); const S = L.S, view = ui.frontView ? (S.front || []).find(f => f.id === ui.frontView) : null, f = view || (ui.screen === 'news' ? L.frontUnseen() : null);   /* 새 1면은 뉴스 화면에서(D7) */
    if (f) return `<div class="sheet-bg" data-act="frontClose" data-a="${f.id}"><div class="sheet frontsheet" data-stop="1" role="dialog" aria-label="신문 1면"><div class="grabber"></div>${frontSvg(f)}<div class="row" style="gap:6px;margin-top:8px"><button class="primary" data-act="frontSave" data-a="${f.id}">이미지로 저장</button><button data-act="frontNews" data-a="${f.id}">1면 모음</button><span class="sp"></span><button data-act="frontClose" data-a="${f.id}">닫기</button></div></div></div>`;
    const nw = (S.cardNew || []).map(id => (S.cards || []).find(c => c.id === id)).filter(Boolean);
    if (nw.length) return `<div class="sheet-bg" data-act="cardsClose"><div class="sheet cardsheet" data-stop="1" role="dialog" aria-label="새 선수 카드"><div class="grabber"></div><h2>새 선수 카드 ${nw.length}장!</h2><div class="small muted">이번 시즌 기록으로 얻은 카드입니다. 앨범에 모입니다.</div><div class="cardgrid" style="margin-top:10px">${nw.map((c, i) => cardHtml(c, true, i * 0.25)).join('')}</div><button class="primary" style="width:100%;margin-top:10px" data-act="cardsClose">앨범에 넣기</button></div></div>`;
    return '';
  }
  /* 국제대회(42단계): 일정(확인/가정 표시) · 올림픽 출전권 · 대회별 대표 명단·경기·병역 특례 */
  function screenIntl() {
    if (!L.intlSummary) return '';
    const S = L.S, I = L.intlSummary(), N = I.nat, me = U(), MED = { 1: '🥇', 2: '🥈', 3: '🥉' };
    const grpOf = p => p.type === 'P' ? '투수' : p.pos === 'C' ? '포수' : ['LF', 'CF', 'RF'].includes(p.pos) ? '외야수' : '내야수';
    const mon = e => e.kind === 'P12' ? '11월' : e.kind === 'OQT' ? '3월' : e.kind === 'OLY' ? '7월 13~19일' : e.kind === 'WBC' ? '3월(가정)' : '11월(가정)';
    const nx = I.next.map(e => `<div class="stl"><span class="d">${e.y} ${mon(e)}</span><span><b>${esc(e.name)}</b> ${e.ok ? '<span class="chip in">일정 확인</span>' : '<span class="chip warn">⚠ 가정</span>'}${e.cond ? ` <span class="chip">${esc(e.cond)}</span>` : ''}${e.kind === 'OLY' || e.kind === 'AG' ? ` <span class="chip">${e.kind === 'OLY' ? '3위 이상' : '금메달'} → 병역 특례</span>` : ''}<br><span class="small muted">${esc(e.src)}</span></span></div>`).join('') || '<div class="small muted">예정된 대회가 없습니다.</div>';
    const oly = I.olyField ? `<div class="small" style="margin-top:6px"><b>LA 올림픽 출전국</b> ${I.olyField.filter(Boolean).map(t => `<span class="chip ${t === 'KOR' ? 'in' : ''}">${esc(N[t] || t)}</span>`).join(' ')} — 한국 ${I.olyQ ? '<b>출전 확정</b>' : '미확정'}</div>` : '';
    const cur = I.cur ? (() => { const ps = I.cur.sel.ids.map(id => S.players[id]).filter(Boolean); return `<div class="card"><h2>${I.cur.camp ? '소집 중' : '대표 명단 발표'}: ${esc((L.intlEvents().find(e => e.id === I.cur.id) || {}).name || '')}</h2><div class="small muted">${I.cur.camp ? '대표 선수는 복귀(7월 21일)까지 소속팀 경기에 나서지 않습니다.' : '7월 6일 소집 전까지는 소속팀 경기에 정상 출전합니다. 그 전에 다치면 같은 포지션 선수로 바뀝니다.'}</div>${roster(ps, [], [])}</div>`; })() : '';
    function roster(ps, ex, wc) { const g = {}; for (const p of ps) (g[grpOf(p)] = g[grpOf(p)] || []).push(p); return ['투수', '포수', '내야수', '외야수'].filter(k => g[k]).map(k => `<div class="small" style="margin-top:6px"><b>${k}</b> ${g[k].map(p => `<span class="chip ${(p.team === me || p.milTeam === me) ? 'in' : ''}" data-act="player" data-a="${p.id}" style="cursor:pointer">${esc(p.ko)}<span class="muted"> ${esc(KO[p.team] || (p.team === 'MIL' ? '상무' : p.team === 'FA' ? 'FA' : ''))}</span>${ex.includes(p.id) ? ' · 특례' : ''}${wc.includes(p.id) ? ' · WC' : ''}</span>`).join(' ')}</div>`).join(''); }
    const hist = I.hist.map(h => h.out ? `<div class="card"><h3 style="margin:0">${esc(h.name)}</h3><div class="small muted">${esc(h.note)}</div></div>` : `<div class="card"><div class="row"><h3 style="margin:0">${h.kind === 'WBC' ? (h.place === 1 ? '🏆' : '') : MED[h.place] || ''} ${esc(h.name)}</h3><span class="sp"></span><b>${h.res || h.medal || h.place + '위'}</b></div>
      <div class="small muted" style="margin-top:2px">${h.games.filter(g => g.ks > g.os).length}승 ${h.games.filter(g => g.ks < g.os).length}패 · 전력 지수 ${h.kor}${h.note ? ' · ' + esc(h.note) : ''} · 상위: ${h.top.map(t => esc(N[t] || t)).join(' > ')}</div>
      <div class="small" style="margin-top:6px">${h.games.map(g => `<span class="chip ${g.ks > g.os ? 'in' : 'warn'}">${esc(g.st)} ${esc(N[g.opp] || g.opp)} ${g.ks}-${g.os}</span>`).join(' ')}</div>
      ${h.exempt.length ? `<div class="small" style="margin-top:6px"><b>병역 특례 ${h.exempt.length}명</b>: ${h.exempt.map(id => S.players[id] ? esc(S.players[id].ko) : '').join(', ')}</div>` : ''}
      <details style="margin-top:6px"><summary class="small">대표 명단 ${h.players.length}명${h.players.some(p => p.team === me || p.milTeam === me) ? ` (우리 구단 ${h.players.filter(p => p.team === me || p.milTeam === me).length}명)` : ''}</summary>${roster(h.players, h.exempt, h.wc || [])}</details></div>`).join('');
    return `<div class="card"><h2>국제대회 일정</h2>${nx}${oly}<div class="small muted" style="margin-top:8px">대표는 KBO 선수 중 포지션별 가치 상위로 뽑습니다(아시안게임: 만 25세 이하 또는 입단 4년 차 이하 + 만 29세 이하 와일드카드 3명). 경기 결과는 국가별 전력 가정(⚠)으로 정합니다. 올림픽 3위 이상·아시안게임 금메달이면 대표팀의 미필 선수가 병역 특례(필)로 바뀝니다.</div></div>${cur}${hist || `<div class="card">${mascot(48, '첫 국제대회는 2027년 11월 WBSC 프리미어12입니다. 올림픽 출전권이 걸려 있어요!')}</div>`}`;
  }
  function frontsCard() {
    const S = L.S, fr = S.front || [];
    return `<div class="card"><h2>신문 1면</h2>${fr.length ? `<div class="frontlist">${fr.map(f => `<button class="frontthumb" data-act="frontView" data-a="${f.id}"><span class="small muted">${f.y} · ${esc({ walkoff: '끝내기', clinch: '가을야구', champ: '우승', sign: 'FA', legend: '영구결번', intl: '국가대표' }[f.kind] || '')}</span><b>${esc(f.head)}</b></button>`).join('')}</div>` : mascot(48, '끝내기 승리·가을야구 확정·우승·대형 FA 영입·영구결번 지정이 생기면 1면에 실려요!')}</div>`;
  }
  function screenAlbum() {
    const S = L.S, fr = S.front || [], cards = (S.cards || []).slice().sort((a, b) => (L.cardRarityRank(b.rarity) - L.cardRarityRank(a.rarity)) || (b.y - a.y)), cnt = r => cards.filter(c => c.rarity === r).length;
    return `<div class="card"><div class="row"><h2 style="margin:0">선수 카드</h2><span class="sp"></span><span class="small muted">홀로그램 ${cnt('holo')} · 골드 ${cnt('gold')} · 실버 ${cnt('silver')}</span></div>${cards.length ? `<div class="cardgrid" style="margin-top:10px">${cards.map(c => cardHtml(c)).join('')}</div>` : mascot(48, '시즌이 끝나면 수상·30홈런·100타점·3할·150탈삼진·에이스·WAR 5 기록과 영구결번으로 카드가 생겨요!')}</div>`;
  }
  /* 감독실 허브(대시보드 맨 위): 물건을 누르면 해당 화면으로. 표시 내용은 실제 상태(1면·언론·할 일·다음 경기·순위·라인업·우승·카드) */
  const hexMix = (a, b, k) => { const p = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h); return m ? parseInt(m[1], 16) : 0x888888; }, x = p(a), y = p(b), c = sh => Math.round(((x >> sh) & 255) * k + ((y >> sh) & 255) * (1 - k)); return `rgb(${c(16)},${c(8)},${c(0)})`; };
  /* 감독실(중계 화면형): 야구장 파노라마(SVG 배경) 위에 유리 패널 — 다음 경기 · 오늘 라인업 · 우승·헤드라인·할 일. 글자는 HTML(본문 글꼴)로 */
  function hubStadium(day, tt) {
    const sky = day ? ['#5FA8DD', '#BFE0F4'] : ['#070C18', color(tt.deep, '#16223B', 0.22)], stand = day ? '#3E4A58' : '#0E1420', grass = day ? ['#3F9150', '#4FA65E'] : ['#1E5B2C', '#256B34'];
    const towers = [60, 200, 340].map(x => `<rect x="${x - 0.8}" y="38" width="1.6" height="42" fill="${day ? '#6C7A89' : '#2A3446'}"/><rect x="${x - 9}" y="32" width="18" height="8" rx="1.5" fill="${day ? '#8A97A5' : '#1D2635'}"/>${[0, 1, 2, 3].map(i => `<circle cx="${x - 6 + i * 4}" cy="36" r="1.2" fill="${day ? '#EEF2F5' : '#FFF4C8'}"/>`).join('')}${day ? '' : `<circle cx="${x}" cy="36" r="34" fill="url(#hbGlow)"/><path d="M${x - 8} 40 L${x - 60} 160 L${x + 60} 160 L${x + 8} 24Z" fill="url(#hbBeam)" opacity=".5"/>`}`).join('');
    const stripes = [0, 1, 2, 3, 4, 5].map(i => `<ellipse cx="200" cy="232" rx="${300 - i * 34}" ry="${142 - i * 16}" fill="${i % 2 ? grass[0] : grass[1]}"/>`).join('');
    return `<svg class="hub2bg" viewBox="0 0 400 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="hbSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient>
        <radialGradient id="hbGlow"><stop offset="0" stop-color="#FFF3C0" stop-opacity=".75"/><stop offset="1" stop-color="#FFF3C0" stop-opacity="0"/></radialGradient>
        <linearGradient id="hbBeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6D6" stop-opacity=".35"/><stop offset="1" stop-color="#FFF6D6" stop-opacity="0"/></linearGradient>
        <linearGradient id="hbShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#05080F" stop-opacity=".72"/><stop offset=".55" stop-color="#05080F" stop-opacity=".18"/><stop offset="1" stop-color="#05080F" stop-opacity=".6"/></linearGradient></defs>
      <rect width="400" height="160" fill="url(#hbSky)"/>${day ? '' : '<circle cx="110" cy="12" r=".8" fill="#fff" opacity=".8"/><circle cx="285" cy="9" r=".7" fill="#fff" opacity=".7"/><circle cx="380" cy="30" r=".8" fill="#fff" opacity=".6"/>'}
      ${towers}<path d="M0 78 Q200 50 400 78 L400 112 L0 112Z" fill="${stand}"/><path d="M0 92 Q200 66 400 92" stroke="${day ? '#55636F' : '#1A2232'}" stroke-width="1" fill="none"/><path d="M0 84 Q200 58 400 84 L400 88 Q200 62 0 88Z" fill="${tt.deep}" opacity="${day ? '.55' : '.8'}"/>
      ${stripes}<path d="M200 98 L246 124 L200 150 L154 124Z" fill="${day ? '#B9824F' : '#8C5F38'}" opacity=".95"/><path d="M200 103 L238 124 L200 145 L162 124Z" fill="${grass[1]}"/><path d="M200 150 L120 104 M200 150 L280 104" stroke="#F4F4EE" stroke-width=".9" opacity=".75"/><circle cx="200" cy="124" r="3" fill="${day ? '#C99462' : '#9A6B42'}"/>
      <rect width="400" height="160" fill="url(#hbShade)"/></svg>`;
  }
  const color = (a, b, k) => hexMix(a, b, k);
  /* 개막 전 히어로 칸: 비어 있는 성적 대신 개막까지·개막전·연봉 순위·부상자 */
  function preHero(t, nx, opp, sp) {
    const S = L.S, pays = TEAMS.map(x => [x, L.finPay ? L.finPay(x) : 0]).sort((a, b) => b[1] - a[1]), pr = pays.findIndex(x => x[0] === t) + 1, inj = L.absentList(t).inj.length, dl = faOpen() && L.faDaysLeft ? L.faDaysLeft() : null;
    return `<div class="hstats"><div><b>${dl !== null ? `D-${dl}` : '개막 전'}</b><span>개막까지</span></div><div><b>${nx ? `${nx.home === t ? 'vs' : '@'} ${KO[opp]}` : '-'}</b><span>개막전 ${nx ? L.dateStr(nx.day) : ''}</span></div><div><b>${sp ? esc(sp.ko) : '-'}</b><span>개막전 선발</span></div><div><b>${pr ? pr + '위' : '-'}</b><span>연봉 총액 순위${inj ? ` · 부상 ${inj}명` : ''}</span></div></div>`;
  }
  function heroCard() {
    const S = L.S, st = L.standings(), my = st.find(x => x.team === U()), g = my.w + my.l + my.d, t = U();
    const games = S.results.filter(x => x.home === t || x.away === t), wl = x => { const h = x.home === t, a = h ? x.rh : x.ra, b = h ? x.ra : x.rh; return a === b ? 'D' : a > b ? 'W' : 'L'; };
    const l10 = games.slice(-10).map(wl), strk = (() => { let n = 0, k = null; for (const r of games.slice().reverse().map(wl)) { if (k === null) k = r; if (r !== k) break; n++; } return k && k !== 'D' ? `${n}${k === 'W' ? '연승' : '연패'}` : ''; })();
    const top = st[0], fifth = st[4], gb = (a, b) => ((a.w - b.w) - (a.l - b.l)) / 2, gtxt = my.rank === 1 ? (st[1] ? `2위와 ${Math.max(0, gb(my, st[1])).toFixed(1)}경기 차` : '') : my.rank <= 5 ? `1위와 ${gb(top, my).toFixed(1)}경기 차` : `5위와 ${gb(fifth, my).toFixed(1)}경기 차`;
    const reg = S.phase === 'regular' && g >= 10, od = reg ? ((ui._odds && ui._odds.k === S.year + ':' + S.day) ? ui._odds.v : (ui._odds = { k: S.year + ':' + S.day, v: L.playoffOdds(200) }).v) : null, top5 = od && od[t] ? Math.round(od[t].top5) : null;
    const ng = S.phase === 'offseason' ? [] : nextGames(1), nx = ng[0], opp = nx ? (nx.home === t ? nx.away : nx.home) : null, rot = S.teams[t].set.rotation, sp = rot && rot.length ? P(rot[S.teams[t].set.rotIdx % rot.length]) : null;
    const act = L.players(t).filter(p => p.active && !L.isInj(p)), form = act.map(p => ({ p, f: L._arcForm ? L._arcForm(p) : null })).filter(x => x.f !== null), hot = form.filter(x => x.f >= 1).sort((a, b) => b.f - a.f).slice(0, 2), cold = form.filter(x => x.f <= -1.2).sort((a, b) => a.f - b.f).slice(0, 1);
    const unrest = L.unrestInfo ? L.unrestInfo().filter(x => x.stage && x.stage !== 'grumble') : [], rise = L.players(t).filter(p => (p.devLog || []).some(x => x.y === S.year && x.v >= 2 && /각성|도약/.test(x.why))).slice(0, 2), inj = L.absentList(t).inj.length;
    const pc = (p, cls, tip) => `<button class="hchip ${cls}" data-act="player" data-a="${p.id}" title="${esc(tip)}">${avatar(p, 20)}${esc(p.ko)}</button>`;
    const watch = [...hot.map(x => pc(x.p, 'hot', '최근 흐름 좋음')), ...cold.map(x => pc(x.p, 'cold', '최근 흐름 부진')), ...rise.map(p => pc(p, 'rise', '올해 성장 상한이 크게 오른 유망주')), ...unrest.slice(0, 2).map(x => pc(P(x.id), 'warn', `불만: ${L.unrestStageName ? L.unrestStageName(x.stage) : x.stage}`))].join('');
    const dots = l10.length ? `<span class="l10" aria-label="최근 ${l10.length}경기">${l10.map(r => `<i class="${r}"></i>`).join('')}</span>` : '';
    const status = S.phase === 'offseason' ? '오프시즌' : faOpen() ? 'FA 협상 기간' : g === 0 ? '개막 전' : `${my.rank}위`;
    const cz = S.clinch && S.clinch.y === S.year && S.clinch.k && S.day - S.clinch.d <= 3 ? S.clinch : null, czHtml = cz ? `<div class="hclinch ${cz.k}">${cz.k === 'in' ? '🎉 가을야구 진출 확정!' : '가을야구 탈락이 확정됐습니다. 남은 경기는 내년을 위한 시간입니다.'}</div>` : '';
    return `<section class="hero" aria-label="우리 팀 현황">${czHtml}<div class="hrow">${logo(t, 40)}<div class="hname"><b>${KO[t]}</b><span>${S.year} 시즌 · ${status}</span></div><span class="sp"></span>${(() => { const cl = S.phase === 'regular' && g > 0 && L.postClinch ? L.postClinch(t) : null; return cl ? `<div class="hodds" title="남은 경기 결과와 관계없이 정해진 상태입니다(승률 기준)."><b>${cl === 'in' ? '진출 확정' : '탈락 확정'}</b><span>가을야구</span></div>` : top5 !== null ? `<div class="hodds" title="남은 경기를 200번 시뮬레이션한 5위 이내 확률(참고용)"><b>${top5 === 0 && od[t].top5 > 0 ? '1% 미만' : top5 === 100 && od[t].top5 < 100 ? '99% 이상' : top5 + '%'}</b><span>가을야구 확률</span></div>` : ''; })()}</div>${seasonLine()}
      ${g === 0 && S.phase !== 'offseason' ? preHero(t, nx, opp, sp) : `<div class="hstats"><div><b>${g ? `${my.w}승 ${my.l}패${my.d ? ' ' + my.d + '무' : ''}` : '-'}</b><span>${g ? `승률 ${pct3(my.pct)}` : '성적'}</span></div>${(() => { const mg = L.magicNumber ? L.magicNumber(t) : null, m = mg && mg[0]; return m ? `<div title="${esc(`${m.t}: 남은 경기에서 우리 승리 + ${KO[m.vs]}의 패배가 이 수만큼 나오면 ${m.k === 'tragic' ? '탈락' : '확정'}(무승부 제외 근사, 실제 확정과 1경기 안팎 차이 가능)`)}"><b>${m.k === 'tragic' ? '트래직' : '매직'} ${m.n}</b><span>${m.k === 'tragic' ? `탈락까지 · ${KO[m.vs]} 기준` : `가을야구 · ${KO[m.vs]} 기준`}${mg[1] ? ` · 1위 매직 ${mg[1].n}` : ''}</span></div>` : `<div><b>${g ? gtxt : '-'}</b><span>순위 경쟁</span></div>`; })()}<div><b>${strk || '-'}</b><span>연속</span></div><div><b>${dots || '-'}</b><span>최근 10경기</span></div></div>`}
      ${nx || watch || inj ? `<div class="hfoot">${nx && !(g === 0 && S.phase !== 'offseason') ? `<span class="hnext">다음 · ${L.dateStr(nx.day)} ${nx.home === t ? '홈' : '원정'} ${logo(opp, 18)}${KO[opp]}${sp ? ` · 선발 ${esc(sp.ko)}` : ''}</span>` : ''}${watch ? `<span class="hwatch">주목 ${watch}</span>` : ''}${inj && !(g === 0 && S.phase !== 'offseason') ? `<span class="hinj">부상 ${inj}명</span>` : ''}${chemChip()}</div>` : ''}</section>`;
  }
  /* 진행 카드(내 경기 방식·자동 진행·멈춤 조건) 또는 FA 협상 카드: 홈 상단에 한 번만 */
  function homeAct() {
    const S = L.S, live = (S.phase === 'regular' || S.phase === 'preseason');
    const fam = S.faMkt && !S.faMkt.closed && S.phase === 'preseason';
    const act = fam ? `<div class="card"><h2>FA 협상 기간 · ${L.faDateStr(S.faMkt.day)}</h2><div class="small muted">시즌 개막 전에 FA 계약을 마무리해야 합니다. 개막 ${L.faDaysLeft()}일 전 — 날짜를 하루씩 진행하며 경쟁 구단의 입찰을 보고 금액을 조정하세요.</div><div class="row" style="margin-top:8px"><button class="primary" data-act="openFAMarket">FA 시장 열기</button></div></div>` : live ? `<div class="card"><h2>진행</h2><div class="row"><label class="row small" style="gap:6px">내 경기 <select id="playMode"><option value="auto" ${!ui.liveMode ? 'selected' : ''}>자동 진행</option><option value="highlight" ${ui.liveMode && ui.hl ? 'selected' : ''}>접전만 직접 지휘</option><option value="full" ${ui.liveMode && !ui.hl ? 'selected' : ''}>처음부터 직접 지휘</option></select></label>${!ui.liveMode && L.clutchMode ? `<label class="row small" style="gap:6px">승부처 <select id="clutchMode"><option value="key" ${L.clutchMode() === 'key' ? 'selected' : ''}>8회 이후 접전</option><option value="all" ${L.clutchMode() === 'all' ? 'selected' : ''}>7회 이후 접전</option><option value="off" ${L.clutchMode() === 'off' ? 'selected' : ''}>묻지 않음</option></select></label>` : ''}<span class="sp"></span>
      <button class="primary" data-act="advMoment" title="새 소식·부상·트레이드 마감·확률 변화 같은 중요한 순간까지 자동으로 진행합니다">다음 중요 순간까지</button><button data-act="adv" data-a="1">${ui.liveMode ? '경기 시작' : '하루 진행'}</button><button data-act="advAuto" data-a="7">1주 자동</button><button data-act="advAuto" data-a="30">1개월 자동</button><button data-act="advAuto" data-a="999">시즌 끝까지</button></div>
      ${ui.lastStop ? `<div class="small" style="margin-top:8px"><b>멈춘 이유</b> · ${esc(ui.lastStop)}</div>` : ''}
      <details style="margin-top:6px"><summary class="small">멈춤 조건 설정</summary><div class="row" style="margin-top:6px;gap:8px 14px">${[['event', '새 소식'], ['injury', '내 선수 부상'], ['trade', '트레이드 제안(새 소식을 꺼도)'], ['deadline', '트레이드 마감 5일 전'], ['odds', '가을야구 확률 구간 변화'], ['goal', '시즌 목표 달성 여부 변화'], ['month', '월초 점검']].map(([k, l]) => `<label class="row small" style="gap:4px"><input type="checkbox" data-act="stopSet" data-a="${k}" ${L.stopOpts()[k] ? 'checked' : ''}>${l}</label>`).join('')}</div></details>
      <p class="small muted" style="margin:8px 0 0">직접 지휘를 켜면 내 경기 직전에 멈춰 타석 단위로 진행합니다. 자동 진행은 설정한 라인업·로테이션·불펜대로 경기를 처리합니다.</p></div>` : '';
    return act;
  }
  function screenHome(extra) {
    const S = L.S, st = L.standings(), my = st.find(x => x.team === U()), ng = nextGames(5);
    const rot = S.teams[U()].set.rotation, nextSp = P(rot[S.teams[U()].set.rotIdx % rot.length]);
    const live = (S.phase === 'regular' || S.phase === 'preseason');
    const rows = st.filter(x => x.rank <= 5 || x.team === U()).map(x => `<tr class="click ${x.team === U() ? 'me' : ''} ${x.rank === 5 ? 'cut' : ''}" data-act="team" data-a="${x.team}"><td class="l n">${x.rank}</td><td class="l">${teamTag(x.team)}</td><td class="n">${x.w}-${x.l}${x.d ? '-' + x.d : ''}</td><td class="n">${pct3(x.pct)}</td><td class="n ${x.rs - x.ra >= 0 ? 'pos' : 'neg'}">${sgn(x.rs - x.ra)}</td></tr>`).join('');
    const news = L.newsStory(8).map(n => `<li><span class="d">${n.year}</span><span>${esc(n.text)}</span></li>`).join('') || '<li class="muted">아직 소식이 없습니다.</li>';
    const act = homeAct();
    const pv = ng.length && S.phase !== 'offseason' ? previewCard(ng[0]) : '';
    const nxt = ng.length ? `<div class="card"><h2>다음 경기</h2><div class="tablewrap"><table><tbody>${ng.map((g, i) => { const opp = g.home === U() ? g.away : g.home; return `<tr><td class="l">${L.dateStr(g.day)}</td><td class="l"><span class="ha">${g.home === U() ? '홈' : '원정'}</span>${teamTag(opp)}${L.isRival(U(), opp) ? ` <span class="chip warn">${esc(L.rivalName(U(), opp))}</span>` : ''}</td><td class="l small muted">${park(g.home)}</td>${i === 0 ? `<td class="l small">선발 <b>${esc(nextSp.ko)}</b></td>` : '<td></td>'}</tr>`; }).join('')}</tbody></table></div></div>` : '';
    const kp = `<div class="kpis"><div class="kpi"><div class="l">득점 / 실점</div><div class="v">${my.rs} / ${my.ra}</div></div><div class="kpi"><div class="l">경기 진행</div><div class="v">${Math.min(S.day, 144)} / 144</div></div></div>`;
    return `${screenPhaseBanner()}${act}${extra || ''}<div class="dash"><div class="dcol">${pv}${nxt}${allStarCard()}${newsCard(news)}</div><div class="dcol">${kp}${goalCard()}${injCard()}<div class="card"><div class="row"><h2 style="margin:0">순위</h2><span class="sp"></span><button class="sm" data-act="go" data-a="standings">전체 순위·기록</button></div><div class="tablewrap"><table><tbody>${rows}</tbody></table></div></div></div></div>`;
  }
  /* 리그 뉴스(47단계): 리그 전체 주요 사건을 기사 형식으로 — 분류 필터·우리 구단 관련·주요 기사 */
  const NEWS_CAT = ['경기', '순위', '기록', '드래프트', '규정', '수상 레이스', '라이벌', '트레이드', '이적설', 'FA', '연재', '우천 취소', '부상', '감독', '연승·연패', '파워랭킹', '포스트시즌', '국제대회'];
  const newsWhen = x => x.ph === 'regular' || x.ph === 'preseason' ? `${x.y} ${L.dateStr(Math.min(x.d, 143))}` : x.ph === 'offseason' ? `${x.y} 오프시즌` : x.ph && x.ph.startsWith('post') ? `${x.y} 가을야구` : `${x.y}`;
  const newsLogos = x => (x.teams || []).filter(t => t in KO).slice(0, 2).map(t => logo(t, 22)).join('');
  /* 경기 기사: 스코어 줄 · 가상 코멘트 · 가상 팬 반응(기사 id로 고정 — 다시 그려도 같은 내용, 저장하지 않음) */
  const CITY = { Eagles: '대전', Twins: '잠실', Bears: '잠실', Landers: '인천', Lions: '대구', Tigers: '광주', Giants: '사직', Dinos: '창원', Wiz: '수원', Heroes: '고척' };
  /* 팬 반응(가상): 커뮤니티 댓글 형식. 경기 기사는 그 경기의 실제 기록(it.fx: 수훈 타자 줄·투수 줄·결승 이닝·팀 안타·경기 직후 순위·연승연패)만 인용한다.
     기록이 없는 사실(시즌 타율, '요즘 감', 불펜 운용 등)은 말하지 않는다. 닉네임·추천 수·시각은 기사 id로 고정한 가상 값 */
  const NICK = { Eagles: ['대전보살', '한밭', '독수리둥지'], Twins: ['잠실1루', '쌍둥이', '유광점퍼'], Bears: ['잠실3루', '곰돌이', '허슬두'], Landers: ['인천짠물', '문학', '랜더스필드'], Lions: ['대구', '푸른피', '라팍'], Tigers: ['광주', '챔필', '호랑이굴'], Giants: ['사직갈매기', '부산', '봉다리'], Dinos: ['창원', '마산아재', '공룡'], Wiz: ['수원', '위즈파크', '마법사'], Heroes: ['고척돔', '영웅', '버건디'] };
  const NICK0 = ['야구보는', '중립팬', '야알못', '직관러', '퇴근길', '야구중독'];
  const NEWSFAN = {
    'FA': ['금액이 적정했는지는 시즌 끝나 봐야 안다', '계약 기간이 길긴 하다', '이 정도면 잘 잡은 듯', '남은 FA 행선지도 궁금하다'],
    '트레이드': ['당장 손익은 모르겠고 2~3년은 봐야 함', '양 팀 다 필요한 걸 채운 거래 같다', '이건 좀 의외인데', '새 팀에서 기회는 더 받겠네'],
    '부상': ['복귀 일정이 제일 중요하다', '무리하지 말고 확실히 낫고 왔으면', '대체 자원이 누가 될지가 관건', '시즌 계산이 좀 꼬였다'],
    '순위': ['아직 경기 많이 남았다', '이 순위 싸움 끝까지 갈 듯', '맞대결 결과가 결국 갈라놓을 것', '승차 생각보다 안 크네'],
    '연승·연패': ['흐름이라는 게 참 무섭다', '이럴 때일수록 선발이 버텨 줘야 함', '연승이든 연패든 언젠가는 끊긴다'],
    '드래프트': ['몇 년 뒤에 평가하자', '1군 올라오는 데 시간 좀 걸릴 듯', '뎁스 생각하면 괜찮은 선택'],
    _: ['이건 좀 지켜봐야 할 듯', '생각보다 큰 소식이네', '다음 경기 결과가 더 궁금하다', '시즌 판도에 영향 있을까']
  };
  const hh = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const fnm = id => { const p = id && P(id); return p ? p.ko : null; };
  /* 한 팀 팬 입장의 댓글 후보: [우선순위, 문장]. 숫자는 전부 fx·스코어에서 그대로 가져온다 */
  function fanLines(x, t, won, fx, my, op, sd) {
    const L0 = [], add = (pr, tx) => { if (tx) L0.push([pr, tx]); }, rc = fx.rec && fx.rec[t], hit = fx.hits && fx.hits[t], oppK = KO[x.sc[0] === t ? x.sc[2] : x.sc[0]], v = k => (sd >>> k) % 3;
    if (won) {
      if (fx.k === 'walk') add(9, [`${fx.n}회말 끝내기. 끝까지 본 보람 있다`, `${fx.wb && fnm(fx.wb) ? fnm(fx.wb) + ' 끝내기' : '끝내기'}, 집에서 소리 지를 뻔`, `끝내기는 언제 봐도 다르다. ${my}-${op}`][v(1)]);
      if (fx.cb >= 3) add(8, [`${fx.cb}점 끌려가던 걸 뒤집네`, `${fx.cb}점 차에서 채널 돌렸으면 큰일 날 뻔`, `${fx.cb}점 뒤지다 ${my}-${op}. 오늘은 타선이 끈질겼다`][v(2)]);
      if (fx.hero && fnm(fx.hero.id)) add(7, [`${fnm(fx.hero.id)} ${fx.hero.ln}. 오늘 수훈선수는 이견 없음`, `${fnm(fx.hero.id)} ${fx.hero.ln}, 이런 날은 뭘 해도 된다`, fx.m <= 3 ? `오늘 ${fnm(fx.hero.id)} 아니었으면 어려웠다. ${fx.hero.ln}` : `${fnm(fx.hero.id)} ${fx.hero.ln}. 타선 중심에서 제 몫 했다`][v(3)]);
      if (fx.wp && fx.wp.ln && fnm(fx.wp.id)) add(fx.wp.o >= 18 && fx.wp.r <= 3 ? 7 : 5, fx.wp.o >= 18 && fx.wp.r <= 3 ? `${fnm(fx.wp.id)} ${fx.wp.ln}. 선발이 이 정도 던져 주면 이긴다` : fx.wp.o >= 15 && fx.wp.r <= 3 ? `${fnm(fx.wp.id)} ${fx.wp.ln}, 선발 몫은 했다` : `승리투수 ${fnm(fx.wp.id)}(${fx.wp.ln})`);
      if (fx.sv && fnm(fx.sv.id)) add(4, fx.sv.ln ? (fx.sv.r === 0 ? `${fnm(fx.sv.id)} 세이브까지 무실점으로 마무리` : `${fnm(fx.sv.id)} ${fx.sv.r}실점은 했지만 세이브는 세이브`) : `${fnm(fx.sv.id)} 세이브`);
      if (fx.go && fx.k !== 'walk') add(6, parseInt(fx.go.t, 10) <= 2 ? `${fx.go.t} ${fx.go.r}점 먼저 내고 한 번도 안 뒤집혔다` : [`${fx.go.t} ${fx.go.r}점으로 앞서 나간 뒤 끝까지 지켰다`, `결국 ${fx.go.t} ${fx.go.r}점 낸 게 컸다`][v(4) % 2]);
      if (fx.k === 'shutout') add(6, `${oppK} 상대로 무실점. 투수진 오늘은 할 말이 없다`);
      if (fx.k === 'blowout') add(5, `${my}-${op}. 이런 경기는 편하게 본다`);
      if (fx.k === 'extra') add(5, `${fx.n}회까지 가서 이겼으면 됐다`);
      if (fx.m === 1 && fx.k !== 'walk') add(5, `한 점 차라 끝까지 조마조마했다`);
      if (op >= 5) add(4, `이기긴 했는데 ${op}실점은 짚고 넘어가야 함`);
      if (rc) { if (rc.s >= 3) add(6, `이걸로 ${rc.s}연승. ${rc.w}승 ${rc.l}패 ${rc.rk}위`); else add(3, `${rc.w}승 ${rc.l}패, ${rc.rk}위`); }
      add(1, ['내일도 이렇게만 하자', '오늘은 기분 좋게 잔다', '이긴 날은 하이라이트 세 번 본다'][v(5)]);
    } else {
      if (fx.k === 'walk') add(9, `${fx.n}회말에 끝내기 맞는 건 진짜 아프다`);
      if (fx.cb >= 3) add(8, `${fx.cb}점 앞서다가 이걸 진다고`);
      if (fx.lp && fx.lp.ln && fnm(fx.lp.id)) add(6, fx.lp.o >= 15 && fx.lp.r <= 3 && my <= 3 ? `${fnm(fx.lp.id)} ${fx.lp.ln}. 선발은 할 만큼 했는데 ${my}득점으로는 못 이긴다` : fx.lp.r >= 4 ? `${fnm(fx.lp.id)} ${fx.lp.ln}. 오늘은 안 되는 날` : `패전투수 ${fnm(fx.lp.id)}(${fx.lp.ln})`);
      if (fx.go && fx.k !== 'walk') add(6, parseInt(fx.go.t, 10) <= 2 ? `${fx.go.t}에 ${fx.go.r}점 주고 끝까지 못 따라갔다` : `${fx.go.t}에 ${fx.go.r}점 준 게 너무 컸다`);
      if (fx.k === 'shutout') add(7, hit !== undefined ? `영봉패. ${hit}안타로는 할 말이 없다` : `영봉패. 타선이 오늘 너무 조용했다`);
      else if (my <= 2 && hit !== undefined) add(6, `${hit}안타 ${my}득점. 찬스에서 한 방이 안 나온다`);
      if (my >= 7) add(5, `${my}점을 내고도 진 건 마운드 문제`);
      if (fx.k === 'blowout') add(5, `${op}실점. 오늘 경기는 빨리 잊자`);
      if (fx.m === 1 && fx.k !== 'walk') add(5, `한 점 차라 더 아깝다`);
      if (rc) { if (rc.s <= -3) add(7, `벌써 ${-rc.s}연패. 분위기를 바꿀 뭔가가 필요하다`); else if (rc.left > 30) add(3, `${rc.rk}위(${rc.w}승 ${rc.l}패). 아직 ${rc.left}경기 남았다`); else add(4, `${rc.rk}위에 남은 경기 ${rc.left}. 이제 한 경기 한 경기가 크다`); }
      add(1, ['내일 경기나 잡자', '그래도 응원은 한다', '오늘은 하이라이트 안 본다'][v(6)]);
    }
    return L0;
  }
  function fanReacts(x, n) {
    const sd = hh(String(x.id) + x.head), out = [], who = (t, k) => { const pool = (t && NICK[t]) || NICK0, h = hh(`${x.id}:${k}`); return `${pool[h % pool.length]}${h % 5 ? (h >>> 4) % 100 : ''}`; };
    const when = k => { const m = 2 + (hh(`${x.id}:m${k}`) % 55); return x.cat === '경기' ? `경기 종료 후 ${m}분` : `${m}분 전`; };
    const like = k => Math.round((4 + hh(`${x.id}:l${k}`) % 60) * (1 + 0.6 * ((x.imp || 1) - 1)));
    if (x.cat === '경기' && x.sc) {
      const [a, ra, h, rh] = x.sc, fx = x.fx || { k: x.kind, m: Math.abs(ra - rh), cb: 0 }, w = rh > ra ? h : ra > rh ? a : null;
      if (!w) { const tl = ['비긴 게 다행인지 아쉬운지 모르겠다', fx.n ? `${fx.n}회까지 하고 무승부면 힘만 뺐다` : '끝까지 했는데 결과가 무승부라니', '승부를 못 가른 게 제일 찜찜하다']; for (let i = 0; i < Math.min(n, tl.length); i++) { const t = i % 2 ? a : h; out.push({ who: who(t, i), t, when: when(i), text: tl[((sd >>> 3) + i) % tl.length], like: like(i) }); } return out.sort((p, q) => q.like - p.like); }
      const l = w === h ? a : h, ws = Math.max(ra, rh), ls = Math.min(ra, rh), byPr = arr => arr.map((z, i) => [z[0] * 100 + (hh(`${x.id}:${i}`) % 97), z[1]]).sort((p, q) => q[0] - p[0]).map(z => z[1]);
      const W = byPr(fanLines(x, w, true, fx, ws, ls, sd)), Lz = byPr(fanLines(x, l, false, fx, ls, ws, sd)), seq = [[w, W], [l, Lz], [w, W], [l, Lz]];
      const used = new Set(); let k = 0;
      for (const [t, arr] of seq) { if (out.length >= n) break; const tx = arr.find(z => !used.has(z)); if (!tx) continue; used.add(tx); out.push({ who: who(t, k), t, when: when(k), text: tx, like: like(k) }); k++; }
    } else {
      const pool = NEWSFAN[x.cat] || NEWSFAN._, used = new Set();
      for (let i = 0; i < n && used.size < pool.length; i++) { let k = (sd >>> (i * 4)) % pool.length; while (used.has(k)) k = (k + 1) % pool.length; used.add(k); const t = (x.teams || [])[i % Math.max(1, (x.teams || []).length)]; out.push({ who: who(t in KO ? t : null, i), t, when: when(i), text: pool[k], like: like(i) }); }
    }
    return out.sort((p, q) => q.like - p.like);
  }
  const scoreLine = x => { if (!x.sc) return ''; const [a, ra, h, rh] = x.sc; return `<div class="nscore">${logo(a, 20)}<b class="${ra > rh ? 'w' : ''}">${KO[a]} ${ra}</b><span class="muted">:</span><b class="${rh > ra ? 'w' : ''}">${rh} ${KO[h]}</b>${logo(h, 20)}</div>`; };
  const quoteHtml = (x, n) => (x.q || []).slice(0, n).map(q => `<div class="nq"><b>${esc(q.who)}</b> “${esc(q.text)}” <span class="muted small">(가상)</span></div>`).join('');
  const fanHtml = (x, n) => `<div class="nfan">${fanReacts(x, n).map(f => `<div class="nfr"><span class="nfw">${f.t in KO ? logo(f.t, 14) + ' ' : ''}${esc(f.who)} <span class="muted small">· ${esc(f.when)}</span></span><span class="nft">${esc(f.text)}</span><span class="muted small">추천 ${f.like}</span></div>`).join('')}<div class="muted small">가상 팬 반응 · ${x.fx ? '경기 기록 인용' : '기록 인용 없음'}</div></div>`;
  function newsItem(x, big) { const p = x.pid ? P(x.pid) : null; return `<div class="nitem${big ? ' big' : ''}${x.teams && x.teams.includes(U()) ? ' mine' : ''}"><div class="row small" style="gap:6px"><span class="chip ncat">${esc(x.cat)}</span><span class="muted">${esc(newsWhen(x))}</span><span class="sp"></span>${newsLogos(x)}</div><div class="nhead">${esc(x.head)}</div>${scoreLine(x)}${x.body ? `<div class="small nbody">${esc(x.body)}</div>` : ''}${quoteHtml(x, big ? 2 : 1)}${big ? fanHtml(x, 3) : (x.cat === '경기' ? `<details class="dmore nfd"><summary>팬 반응</summary>${fanHtml(x, 3)}</details>` : '')}${p && p.team in KO ? `<button class="linkbtn small" data-act="player" data-a="${p.id}">${esc(p.ko)} 선수 정보</button>` : ''}</div>`; }
  /* 1면: 오늘의 톱기사(큰 제목·부제·주인공·구단 색) + 나머지 주요 기사 3개 */
  function frontPage(lead, subs) {
    if (!lead) return ''; const p = lead.pid ? P(lead.pid) : null, t = (p && p.team in KO) ? p.team : (lead.teams || []).find(x => x in KO), tc = t && BADGE[t] ? BADGE[t].p : 'var(--accent)';
    const first = (lead.body || '').split(/(?<=다\.)\s/)[0], rest = (lead.body || '').slice(first.length).trim();
    return `<div class="card fp" style="--fpc:${tc}"><div class="fpmast"><b>감독 모드 데일리</b><span class="muted small">${esc(newsWhen(lead))} · 게임 기록으로 쓴 가상 신문</span></div>
      <div class="fplead">${p ? `<div class="fpav">${avatar(p, 76)}</div>` : ''}<div class="fptx"><span class="chip ncat">${esc(lead.cat)}</span><h1 class="fph">${esc(lead.head)}</h1>${scoreLine(lead)}<div class="fpsub">${esc(first)}</div></div></div>
      ${rest ? `<div class="small nbody">${esc(rest)}</div>` : ''}${quoteHtml(lead, 2)}${fanHtml(lead, 3)}
      ${subs.length ? `<div class="fpsubs">${subs.map(x => `<div class="fpsi"><span class="chip ncat">${esc(x.cat)}</span><b>${esc(x.head)}</b>${x.sc ? `<span class="muted small">${KO[x.sc[0]]} ${x.sc[1]} : ${x.sc[3]} ${KO[x.sc[2]]}</span>` : ''}</div>`).join('')}</div>` : ''}</div>`;
  }
  /* 속보 전광판(대시보드): 가장 최근 날짜의 주요 기사 제목이 흐른다. 동작 줄이기 설정이면 멈춘 목록 */
  /* 우리 경기 결과 소식(수신함에서 옮김 — 수신함은 결정·보고만) */
  function gameNewsCard() {
    const S = L.S; L._newsNorm(); const g = (S.news || []).filter(n => !n.op && ibKind(n.text) === 'game').slice(0, 10);
    if (!g.length) return ''; const when = n => n.year === S.year && n.day !== undefined && S.phase !== 'offseason' ? L.dateStr(Math.min(n.day, 143)) : String(n.year);
    return `<div class="card">${foldGroup('nw_games', '우리 경기 결과', `최근 ${g.length}경기 · ${esc(g[0].text.slice(0, 30))}`, g.map(n => `<div class="stl"><span class="d">${esc(when(n))}</span><span>${esc(n.text)}</span></div>`).join('') + '<div class="row" style="justify-content:flex-end;margin-top:6px"><button class="sm" data-act="go" data-a="schedule">일정·결과 ›</button></div>', false)}</div>`;
  }
  function newsGrouped(list) {
    const out = []; let cur = null;   /* 연달아 나오는 같은 분류의 다른 구단 기사(중요도 3 미만)는 첫 건만 펼치고 나머지는 접는다 */
    for (const x of list) { const key = x.teams && x.teams.includes(U()) || x.imp >= 3 ? null : x.cat; if (key && cur && cur.key === key) { cur.more.push(x); continue; } cur = { key, x, more: [] }; out.push(cur); }
    return out.map(g => newsItem(g.x) + (g.more.length ? `<details class="nmore"><summary class="small">다른 구단 ${esc(g.x.cat)} 소식 ${g.more.length}건 더</summary>${g.more.map(y => newsItem(y)).join('')}</details>` : '')).join('');
  }
  /* 이적 소문(rumors.js): 진행 중·최근 결과·등급별 적중률 */
  function rumChip(p) { const r = L.rumActive ? L.rumActive(p.id) : null; return r ? ` <span class="chip warn" title="${esc(KO[r.a] || r.a)} 관심 소문(${L.rumCredName(r.cred)}) — 진행 중에는 관심 구단·원소속 구단이 트레이드 평가에서 5% 높게 봅니다">이적설 · ${esc(KO[r.a] || r.a)}</span>` : ''; }
  function rumCard(mine) {
    if (!L.rumors) return ''; const all = L.rumors(mine ? { mine: true } : null), open = all.filter(x => !x.res).slice(0, 8), done = all.filter(x => x.res).slice(0, 8), st = L.rumStats(), T = L.rumTerms();
    if (!all.length) return '';
    const where = r => r.kind === 'fa' ? 'FA' : esc(KO[r.from] || r.from), who = r => r.kind === 'fa' ? (r.bid || []).map(t => esc(KO[t] || t)).join('·') : esc(KO[r.a] || r.a);
    const res = r => r.res === 'hit' ? '<span class="chip in">성사</span>' : r.res === 'other' ? `<span class="chip">다른 구단행${r.to ? ' · ' + esc(KO[r.to] || r.to) : ''}</span>` : '<span class="chip warn">무산</span>';
    const row = r => `<tr><td class="l small">${r.y} ${r.ph === 'offseason' || r.kind === 'fa' ? '비시즌' : L.dateStr(r.d)}</td><td class="l"><span class="chip ${r.cred === 'hi' ? 'in' : r.cred === 'lo' ? '' : 'warn'}">${L.rumCredName(r.cred)}</span></td><td class="l"><a data-act="player" data-a="${r.pid}">${esc(r.name)}</a> <span class="muted small">${esc(r.pos)} · ${where(r)}</span></td><td class="l small">${who(r)}${r.kind === 'mine' ? ' → 우리 선수' : ''}</td><td class="l">${r.res ? res(r) : '<span class="chip">진행 중</span>'}</td></tr>`;
    const hr = c => { const x = st[c]; return x.n ? `${Math.round(x.hit / x.n * 100)}% (${x.hit}/${x.n})` : '—'; };
    return `<div class="card"><div class="row"><h2 style="margin:0">이적 소문</h2><span class="sp"></span><span class="small muted">적중률 유력 ${hr('hi')} · 관측 ${hr('mid')} · 추측 ${hr('lo')}</span></div>
      <div class="small muted" style="margin:4px 0 6px">유력·관측 소문은 AI 구단이 실제로 검토하는 맞교환 후보와 FA 시장의 실제 입찰에서 나오고, 추측은 근거 없는 기사입니다. 관심 구단으로 옮기면 성사, 시즌 중 ${T.win}일(FA는 시장 마감)까지 그대로면 무산. 우리 선수 소문이 나면 그 선수 기분이 ${T.moodDays}일간 조금 나빠집니다(⚠ 게임 설정).</div>
      <div class="tablewrap"><table><thead><tr><th class="l">때</th><th class="l">등급</th><th class="l">선수</th><th class="l">관심 구단</th><th class="l">결과</th></tr></thead><tbody>${open.concat(done).map(row).join('')}</tbody></table></div></div>`;
  }
  const SNS_CM = { win: ['오늘 경기 최고였다', '이 맛에 야구 본다', '다음 경기도 이렇게만'], walk: ['끝내기는 못 참지', '집에서 소리 질렀다', '끝까지 본 보람'], loss: ['다음엔 이기자', '그래도 응원합니다', '내일은 다르겠지'], draw: ['아쉽지만 지지는 않았다', '긴 경기 수고했어요'],
    record: ['역사의 한 장면', '축하합니다!', '레전드의 길'], sign: ['환영합니다!', '잘 부탁해요', '기대가 크다'], trade: ['새 팀에서 잘하길', '이적 환영', '아쉽지만 응원'], inj: ['쾌유를 빕니다', '무리하지 말고 확실히', '빨리 돌아와요'], back: ['돌아와서 반가워요', '기다리고 있었다'], hello: ['새 감독님 환영합니다', '올 시즌 기대합니다'] };
  function snsCard(full) {   /* 구단 공식 SNS(가상, sns.js): 기록된 우리 구단 소식에서만 만든 게시물 */
    if (!L.snsFeed) return ''; const ps = L.snsFeed(full ? 40 : 3), fol = L.snsFollowers(), nf = v => v >= 10000 ? (v / 10000).toFixed(1).replace(/\.0$/, '') + '만' : v.toLocaleString();
    const old = ps.length ? ps[ps.length - 1].fol : fol, dlt = fol - old, t = U();
    const post = x => `<div class="snsp"><div class="snsh">${logo(t, 22)}<b>${KO[t]} 공식</b> <span class="small muted">· ${x.y} ${L.dateStr(Math.min(x.d, 143))}</span></div><div class="snst">${esc(x.text).replace(/\n/g, '<br>')} <span class="snstag">${esc(x.tag)}</span></div>
      <div class="small muted snsm">♥ ${nf(x.likes)} · 💬 ${nf(x.cm)}</div>${full ? `<div class="small snsc">${(SNS_CM[x.kind] || []).filter((_, i) => (parseInt(x.id, 36) >>> i) % 2 === 0).slice(0, 2).map((c, i) => `<span class="muted">${esc(NICK0[(parseInt(x.id, 36) + i) % NICK0.length])}</span> ${esc(c)}`).join('<br>')}</div>` : ''}</div>`;
    return `<div class="card"><div class="row"><h2 style="margin:0">구단 SNS</h2><span class="sp"></span><span class="small muted">팔로워 <b>${nf(fol)}</b>${dlt ? ` <span class="${dlt > 0 ? 'pos' : 'neg'}">${dlt > 0 ? '+' : ''}${nf(dlt)}</span>` : ''} (가상)</span></div>
      <div class="small muted" style="margin-top:4px">우리 구단 기록(경기 결과·기록·영입·부상·복귀)으로 만든 가상 게시물입니다. 팔로워는 팬층(골수·일반·신규)에서 계산하고, 반응 수는 게시 시점에 고정됩니다. 경기·재정에는 영향이 없습니다.</div>
      ${ps.length ? ps.map(post).join('') : '<div class="small muted" style="margin-top:8px">아직 게시물이 없습니다. 경기를 치르면 결과가 올라옵니다.</div>'}${!full && ps.length ? '<div class="row" style="justify-content:flex-end;margin-top:6px"><button class="sm" data-act="newsCat" data-a="SNS">SNS 전체 보기</button></div>' : ''}</div>`;
  }
  function screenNews() {
    if (ui.newsCat === 'SNS') return `<div class="card"><div class="row"><h2 style="margin:0">리그 뉴스</h2></div><div class="chips" style="margin-top:8px"><button class="sm" data-act="newsCat" data-a="">← 뉴스로</button><button class="sm" aria-pressed="true">구단 SNS</button></div></div>${snsCard(true)}`;
    if (!L.lgNewsList) return ''; const cat = ui.newsCat || '', mine = !!ui.newsMine, all = L.lgNewsList({ cat, mine }), n = ui.newsN || 30;
    const chips = [['', '전체']].concat(NEWS_CAT.map(c => [c, c])).map(([k, t]) => `<button class="sm" aria-pressed="${cat === k}" data-act="newsCat" data-a="${k}">${t}</button>`).join('') + `<button class="sm" aria-pressed="${mine}" data-act="newsMine">우리 구단 관련</button>` + `<button class="sm" data-act="newsCat" data-a="SNS">구단 SNS</button>`;
    const lead = !cat && !mine ? (L.lgNewsList().slice(0, 15).find(x => x.imp >= 3) || L.lgNewsList()[0]) : null;
    const subs = lead ? L.lgNewsList().slice(0, 20).filter(x => x !== lead && x.imp >= 2).slice(0, 3) : [];
    const rest = all.filter(x => x !== lead).slice(0, n);
    return `<div class="card"><div class="row"><h2 style="margin:0">리그 뉴스</h2><span class="sp"></span><span class="small muted">게임 속 기록으로 만든 가상 기사입니다</span></div><div class="chips" style="margin-top:8px">${chips}</div></div>
      ${lead ? frontPage(lead, subs) : ''}${!cat && !mine ? reportsCard() + frontsCard() + snsCard(false) + gameNewsCard() : ''}${!cat || cat === '이적설' ? rumCard(mine) : ''}
      <div class="card">${rest.length ? newsGrouped(rest) : mascot(48, '아직 이 분류의 기사가 없습니다. 시즌이 진행되면 순위 변화·기록·트레이드·부상 소식이 쌓입니다.')}${all.length - (lead ? 1 : 0) > n ? '<div class="row" style="justify-content:center;margin-top:8px"><button class="sm" data-act="newsMore">기사 더 보기</button></div>' : ''}</div>`;
  }
  /* 소식(화면 정리): 이야기 중·언론·팬 반응·보고서·구단 소식·최근 처리한 소식을 한 카드에 접어 둔다 */
  function newsCard(news) {
    const inner = h => (h || '').replace(/^\s*<div class="card">/, '').replace(/<\/div>\s*$/, '');
    const arc = arcCard(), pr = pressCard(), rp = reportsCard(), un = L.reportsUnread ? L.reportsUnread() : 0, eh = evHistory();
    const lg = L.lgNewsList ? L.lgNewsList().slice(0, 5) : [], lgh = lg.length ? `${lg.map(x => `<div class="stl"><span class="d"><span class="chip ncat">${esc(x.cat)}</span></span><span>${esc(x.head)}</span></div>`).join('')}<div class="row" style="justify-content:flex-end"><button class="sm" data-act="go" data-a="news">리그 뉴스 전체</button></div>` : '';
    const rm = L.S.phase === 'regular' && L.awardRace ? raceMine(L.awardRace()) : [], rmh = rm.length ? `<div class="chiprow">${rm.slice(0, 6).map(m => `<span class="chip${m.win ? ' ks' : ''}">${esc(m.name)} ${esc(m.txt)}</span>`).join('')}</div><div class="row" style="justify-content:flex-end"><button class="ghost" data-act="go" data-a="standings">수상 레이스 전체</button></div>` : '';
    return `<div class="card"><h2>소식</h2>${foldGroup('nw_lg', '리그 뉴스', lg.length ? lg[0].head : '', lgh, true)}${foldGroup('nw_race', '수상 레이스', rm.length ? `우리 선수 ${rm.length}건` : '', rmh, false)}${foldGroup('nw_arc', '이야기 중', '', inner(arc), true)}${foldGroup('nw_press', '언론·팬 반응', '', pr ? pr.replace(/<h2[^>]*>언론·팬 반응<\/h2>/, '') : '', false)}${foldGroup('nw_rpt', '보고서', un ? `새 보고서 ${un}` : '', inner(rp), !!un)}${foldGroup('nw_news', '구단 소식', '', `<ul class="news">${news}</ul>`, true)}${foldGroup('home_ev', '최근 처리한 소식', '', inner(eh), false)}</div>`;
  }
  /* 화면 정리 도우미: 최상위 카드(<div class="card">) 단위로 나눠 제목으로 고른 카드를 접기 묶음으로 옮긴다(참고·가정 자료처럼 자주 안 보는 카드) */
  function splitCards(html) {
    const out = []; let i = 0, last = 0;
    while (true) { const a = html.indexOf('<div class="card"', i); if (a < 0) break; let d = 0, j = a;
      while (j < html.length) { const o = html.indexOf('<div', j), c = html.indexOf('</div>', j); if (c < 0) { j = html.length; break; } if (o >= 0 && o < c) { d++; j = o + 4; } else { d--; j = c + 6; if (d === 0) break; } }
      if (a > last) out.push({ raw: html.slice(last, a) }); const card = html.slice(a, j), h = /<h2[^>]*>([\s\S]*?)<\/h2>/.exec(card); out.push({ card, title: h ? h[1].replace(/<[^>]+>/g, '').trim() : '' }); last = i = j; }
    if (last < html.length) out.push({ raw: html.slice(last) }); return out;
  }
  function foldCards(html, re, key, label) {
    const parts = splitCards(html), keep = [], moved = [];
    for (const x of parts) { if (x.card && re.test(x.title)) moved.push(x.card); else keep.push(x.card || x.raw); }
    return keep.join('') + (moved.length ? `<div class="card">${foldGroup(key, label, `${moved.length}개`, moved.join(''), false)}</div>` : '');
  }
  /* 프런트 점검(화면 정리): 예전 '프런트 데스크' 탭의 처리할 일·마감·선수단 점검·계약 요약을 대시보드의 접기 카드로(긴급한 일이 있으면 펼침) */
  function deskFold() {
    if (!L.deskInfo || L.S.phase === 'offseason') return ''; const d = L.deskInfo(), urgent = d.todo.some(x => x.sev >= 3);
    const inner = screenDesk().replace(/^\s*<div class="card">/, '<div class="deskhead">');   // 머리 카드만 일반 블록으로(닫는 태그는 그대로 두어 구조 유지)
    return `<div class="card deskfold">${foldGroup('desk', '프런트 점검', `처리할 일 ${d.todo.length}${urgent ? ' · 긴급' : ''}`, inner, urgent)}</div>`;
  }
  function screenPhaseBanner() {
    const S = L.S, my = L.standings().find(x => x.team === U());
    if (S.phase === 'regular_done') return `<div class="card"><h2>정규시즌 종료</h2><p style="margin:0 0 10px">${my.rank <= 5 ? `${my.rank}위로 포스트시즌에 진출했습니다.` : `${my.rank}위로 포스트시즌 진출에 실패했습니다.`}</p><button class="primary" data-act="startPost">${my.rank <= 5 ? '포스트시즌 시작' : '시즌 종료 · 오프시즌'}</button></div>`;
    if (S.phase === 'post' || S.phase === 'post_done') return screenPost();
    return '';
  }

  /* ---------------- 포스트시즌 ---------------- */
  function seriesCard(s, seeds) {
    const sd = t => { const i = seeds.indexOf(t); return i >= 0 ? `${i + 1}위` : ''; };
    const side = (t, w, win) => `<div class="side2 ${win ? 'win' : ''}"><span>${teamTag(t)} <span class="small muted">${sd(t)}</span></span><span class="sc">${w === null ? '' : w}</span></div>`;
    const w = s.wc ? { [s.hi]: s.winner ? s.w[s.hi] : 1 + (s.hiAdv ? 1 : 0), [s.lo]: s.loWins } : s.w;
    const games = s.games.map((g, i) => `<li class="small">${i + 1}. ${KO[g.away]} <b>${g.ra}</b> : <b>${g.rh}</b> ${KO[g.home]}${g.draw ? ' (무승부)' : ''}</li>`).join('');
    return `<div class="series"><div class="name"><span>${s.name}</span><span>${s.wc ? '4위 1승 어드밴티지' : s.need === 4 ? '7전 4선승' : '5전 3선승'}</span></div>${side(s.hi, w[s.hi], s.winner === s.hi)}${side(s.lo, w[s.lo], s.winner === s.lo)}${games ? `<details><summary class="small muted">경기 결과</summary><ul style="margin:6px 0 0;padding-left:18px">${games}</ul></details>` : ''}</div>`;
  }
  function screenPost() {
    const S = L.S, P2 = S.post; if (!P2) return ''; L._postHeal();   // 손상된 대진 자가 복구
    const seeds = P2.seeds, rounds = P2.rounds.filter(Boolean);
    let head = '';
    if (P2.done) head = `<div class="champ"><div><div class="small muted">한국시리즈 우승</div><div class="t">${teamTag(P2.champion)}</div></div>${P2.champion === U() ? '<span class="chip ks">우승!</span>' : ''}</div>`;
    else if (L.userInPost()) head = `<div class="card"><h2>내 경기</h2><div class="row"><span>${esc(P2.cur.name)} · ${KO[L.postNextGame().home]} 홈구장 ${park(L.postNextGame().home)}</span><span class="sp"></span><button class="primary" data-act="postLive">직접 지휘</button><button data-act="postAuto">자동 진행</button></div></div>`;
    else head = `<div class="card row"><span>${esc(P2.cur ? P2.cur.name : '')} 진행 중${S.phase === 'post' && !P2.seeds.includes(U()) ? ' · 내 팀은 탈락/미진출' : ''}</span><span class="sp"></span><button data-act="postNext">다음 경기</button><button data-act="postAll">내 경기 전까지 진행</button></div>`;
    return `<div class="card"><h2>포스트시즌</h2>${head}<div class="bracket" style="margin-top:12px">${rounds.map(s => seriesCard(s, seeds)).join('')}</div></div>`;
  }

  /* ---------------- 로스터 ---------------- */
  function entryStrip(n1) {
    const cnt = { P: n1.filter(p => p.type === 'P').length, B: n1.filter(p => p.type === 'B').length, C: n1.filter(p => p.pos === 'C').length }, chip = (l, v, min, max) => `<span class="chip ${v < min || (max && v > max) ? 'warn' : 'in'}">${l} ${v}${min ? ` (최소 ${min})` : ''}</span>`;
    return `<div class="row" style="margin-top:8px"><b class="small">1군 엔트리 ${n1.length}/${L.activeMax()}</b>${chip('투수', cnt.P, 13)}${chip('타자', cnt.B, 13)}${chip('포수', cnt.C, 2)}<span class="small muted">행 오른쪽 <b>1군/2군</b> 버튼으로 바로 이동합니다(2군 말소 후 10경기일은 재등록 불가).</span></div>`;
  }
  /* 상단 한 줄 요약: 1군 인원·구성 + 점검/변경 배지. 누르면 변경 내역·확정/취소·점검 목록이 펼쳐진다 */
  function arbSheet() {   // 연봉조정(중재) 신청·결과
    const id = ui.arb; if (!id || !L || !L.S.off) return ''; const c = L.arbCase(id); if (!c) { ui.arb = null; return ''; }
    const p = c.p, off = L.S.off, d = off.arbPending && off.arbPending[id], rv = c.review;
    const body = d ? `<div class="small" style="margin-top:6px">선수 희망 <b>${money(d.playerAsk)}</b> vs 구단 제시 <b>${money(d.clubFig)}</b> → 위원회가 <b>${d.win === 'player' ? '선수안' : '구단안'}</b>을 채택했습니다.</div>
        <div class="kpis" style="margin-top:8px"><div class="kpi"><div class="l">중재 금액(1년)</div><div class="v">${money(d.final)}</div><div class="small muted">전년 ${money(c.prev)}</div></div></div>
        <div class="small muted" style="margin-top:6px">중재 결과는 구속력이 있습니다. 수용하면 이 금액으로 1년 계약하고, 거부하면 선수는 자유계약선수가 됩니다. 조정을 거치면 선수와의 관계가 다소 불편해집니다${d.win === 'club' ? '(선수가 졌으니 더 큼)' : ''}.</div>
        <div class="row" style="margin-top:10px;gap:8px"><button class="primary" data-act="arbAccept" data-a="${id}">수용하고 계약</button><button class="sm" data-act="arbRefuse" data-a="${id}">거부(자유계약)</button></div>`
      : `<div class="small muted" style="margin-top:4px">구단과 선수가 각자 원하는 연봉을 내고, 중재위원회가 평가액에 더 가까운 쪽을 채택합니다(규약 제75~80조 · 결정 방식은 관행에 따른 ⚠ 가정). 활동 ${c.svc}년.</div>
        <div class="tablewrap" style="margin-top:8px"><table><tbody><tr><td class="l">전년 연봉</td><td class="n"><b>${money(c.prev)}</b></td></tr><tr><td class="l">선수 희망(요구)</td><td class="n"><b>${money(c.playerAsk)}</b> <span class="muted small">${rv.pct > 0 ? '+' : ''}${Math.round(rv.pct * 100)}%</span></td></tr>
        <tr><td class="l">구단 제시 <span class="muted small">(직접 정하세요)</span></td><td class="n"><input class="num" type="number" step="0.1" min="${L.minSal()}" max="${c.playerAsk}" data-sel="arbclub" value="${ui.arbClub !== null && ui.arbClub !== undefined ? ui.arbClub : c.clubDefault}"></td></tr>
        <tr><td class="l">위원회 평가 예상</td><td class="n">${money(c.hint[0])} ~ ${money(c.hint[1])}</td></tr></tbody></table></div>
        <div class="small muted" style="margin-top:6px">근거: ${rv.reasons.map(esc).join(' · ')}. 구단안을 평가액에 가깝게 낼수록 채택될 가능성이 높지만, 너무 낮으면 선수안이 채택되어 요구액을 그대로 지급합니다.</div>
        <div class="row" style="margin-top:10px;gap:8px"><button class="primary" data-act="arbFile" data-a="${id}">연봉조정 신청</button><button class="sm" data-act="arbRefuse" data-a="${id}" title="합의를 거부하고 자유계약선수로 공시">합의 거부(FA 공시)</button></div>`;
    return `<div class="sheet-bg" data-act="arbClose"><div class="sheet" data-stop="1" role="dialog" aria-label="연봉조정"><div class="grabber"></div><h2>${esc(p.ko)} 연봉조정 <span class="muted small">${pos(p)} · OVR ${L.ovr(p)}</span></h2>${body}<button style="width:100%;min-height:44px;margin-top:8px" data-act="arbClose">닫기</button></div></div>`;
  }
  function changeBar() {
    const d = L.diffSinceBase(), w = L.validateEntry().filter(x => !/^1군 엔트리/.test(x) || true); if (!d && !w.length) return '';
    const items = d ? d.up.map(p => `↑ ${esc(p.ko)} 콜업`).concat(d.down.map(p => `↓ ${esc(p.ko)} 강등`), d.ch.map(esc)) : [];
    return `<div class="card ${w.length ? 'warncard' : ''}"><div class="row"><b>변경 ${d ? d.n : 0}건</b>${w.length ? `<span class="chip warn">점검 ${w.length}</span>` : '<span class="chip in">규칙 이상 없음</span>'}<span class="sp"></span>${d ? '<button class="sm primary" data-act="chgConfirm">확정</button><button class="sm" data-act="chgRevert">전체 취소</button>' : ''}</div>
      ${items.length ? `<details style="margin-top:4px"><summary class="small">변경 내역 보기</summary><div class="small" style="margin-top:4px">${items.map(x => '• ' + x).join('<br>')}</div></details>` : ''}
      ${w.length ? `<div class="small neg" style="margin-top:4px">${w.map(x => '⚠ ' + esc(x)).join('<br>')}</div>` : ''}<div class="small muted" style="margin-top:4px">변경은 바로 적용됩니다. 확정하지 않아도 하루가 지나면 확정되며, 확정 전에는 전체 취소로 되돌릴 수 있습니다.</div></div>`;
  }
  function rosterBar(n1) {
    const d = L.diffSinceBase(), w = L.validateEntry(), cnt = { P: n1.filter(p => p.type === 'P').length, B: n1.filter(p => p.type === 'B').length, C: n1.filter(p => p.pos === 'C').length };
    const chip = (l, v, min) => `<span class="chip ${v < min ? 'warn' : 'in'}">${l} ${v}</span>`;
    const items = d ? d.up.map(p => `↑ ${esc(p.ko)} 콜업`).concat(d.down.map(p => `↓ ${esc(p.ko)} 강등`), d.ch.map(esc)) : [];
    const sum = `<b>1군 ${n1.length}/${L.activeMax()}</b> ${chip('투수', cnt.P, 13)}${chip('타자', cnt.B, 13)}${chip('포수', cnt.C, 2)}${w.length ? `<span class="chip warn">점검 ${w.length}</span>` : ''}${d ? `<span class="chip">변경 ${d.n}건</span>` : ''}`;
    return `<details class="card rbar ${w.length ? 'warncard' : ''}" data-fold="rb_chk" ${foldOpen('rb_chk', false) ? 'open' : ''}><summary>${sum}</summary>
      <div style="margin-top:8px">${d ? `<div class="row"><b class="small">변경 ${d.n}건</b><span class="sp"></span><button class="sm primary" data-act="chgConfirm">확정</button><button class="sm" data-act="chgRevert">전체 취소</button></div><div class="small" style="margin-top:4px">${items.map(x => '• ' + x).join('<br>')}</div>` : ''}
      ${w.length ? `<div class="small neg" style="margin-top:6px">${w.map(x => '⚠ ' + esc(x)).join('<br>')}</div>` : '<div class="small muted" style="margin-top:6px">규칙 이상 없음</div>'}
      <div class="small muted" style="margin-top:6px">변경은 바로 적용되고, 확정하지 않아도 하루가 지나면 확정됩니다. 행 오른쪽 <b>1군/2군</b> 버튼으로 이동하며 2군 말소 후 10경기일은 재등록할 수 없습니다.</div></div></details>`;
  }
  function screenFarm() {
    const S = L.S, list = L.callupList(), nRec = list.filter(x => x.rec).length, lockTxt = x => x.lock > 0 ? `<span class="chip warn">재등록 ${x.lock}일 뒤</span>` : '<span class="chip in">등록 가능</span>';
    const fm = x => { const f = formOf(x.p); return !f ? '<span class="muted small">2군 기록 없음</span>' : `<span class="small">${f.txt}</span>${f.ok ? ` <span class="${f.score >= 1 ? 'pos' : f.score <= -1 ? 'neg' : 'muted'} small">${f.score > 0 ? '+' : ''}${f.score.toFixed(1)}</span>` : ` <span class="chip ghost" title="최근 10경기 표본이 ${f.need} 미만이면 폼 점수를 0으로 둡니다">표본 부족</span>`}`; };
    const row = x => `<tr class="${x.rec ? 'me' : ''}"><td class="l"><button class="linkbtn" data-act="player" data-a="${x.p.id}"><b>${esc(x.p.ko)}</b></button> <span class="muted small">${esc(posName[x.p.pos] || x.p.pos || '')} · ${x.p.age}세</span></td><td>${x.ovr}</td><td class="l">${fm(x)}</td><td><b>${x.sc.toFixed(1)}</b></td><td class="l small">${x.down ? `${esc(x.down.ko)} <span class="muted">OVR ${L.ovr(x.down)}</span>` : '-'}</td><td class="${x.gap > 1 ? 'pos' : 'muted'}">${x.gap === null ? '-' : (x.gap > 0 ? '+' : '') + x.gap.toFixed(1)}</td><td>${lockTxt(x)}</td><td>${x.rec ? `<button class="sm" data-act="swapFarm" data-a="${x.p.id}|${x.down.id}">교체</button>` : ''}</td></tr>`;
    const tbl = (ty, h) => { const r = list.filter(x => x.type === ty); return `<div class="card"><h2>${h} <span class="chip">${r.length}명</span></h2>${r.length ? `<div class="tablewrap"><table><thead><tr><th class="l">선수</th><th>OVR</th><th class="l">2군 최근 10경기</th><th title="OVR + 2군 폼 점수">점수</th><th class="l" title="같은 유형 1군 중 라인업·로테이션·마무리를 뺀 최약체">비교 1군</th><th>차이</th><th>등록</th><th></th></tr></thead><tbody>${r.slice(0, 12).map(row).join('')}</tbody></table></div>` : '<div class="small muted">2군에 해당 선수가 없습니다.</div>'}</div>`; };
    const ps2 = L.players(U()).filter(p => !p.active), b2 = ps2.filter(p => p.type === 'B' && (S.stats2.bat[p.id] || {}).PA), p2 = ps2.filter(p => p.type === 'P' && (S.stats2.pit[p.id] || {}).outs);
    const stat = `<div class="card"><h2>${S.year} 2군 시즌 기록</h2><div class="tablewrap"><table><thead><tr><th class="l">타자</th><th class="l">시즌 기록</th></tr></thead><tbody>${b2.map(p => `<tr class="click" data-act="player" data-a="${p.id}"><td class="l"><b>${esc(p.ko)}</b> <span class="muted small">${esc(posName[p.pos] || p.pos || '')}</span></td><td class="l small">${batLine(p.id, true)}</td></tr>`).join('') || '<tr><td class="l muted small" colspan="2">기록 없음</td></tr>'}</tbody></table></div><div class="tablewrap" style="margin-top:8px"><table><thead><tr><th class="l">투수</th><th class="l">시즌 기록</th></tr></thead><tbody>${p2.map(p => `<tr class="click" data-act="player" data-a="${p.id}"><td class="l"><b>${esc(p.ko)}</b> <span class="muted small">${esc(posName[p.pos] || p.pos || '')}</span></td><td class="l small">${pitLine(p.id, true)}</td></tr>`).join('') || '<tr><td class="l muted small" colspan="2">기록 없음</td></tr>'}</tbody></table></div></div>`;
    return `<div class="card"><div class="row"><h2 style="margin:0">퓨처스(2군)</h2><span class="sp"></span><span class="small muted">추천 ${nRec}건</span><button class="sm" data-act="go" data-a="roster">선수단 ›</button></div><div class="small muted" style="margin-top:4px">점수 = OVR + 2군 최근 10경기 폼(±3). 표본이 타자 15타수·투수 3이닝 미만이면 폼은 0으로 둡니다. 차이가 +1을 넘고 재등록 제한이 없으면 추천(강조된 줄)입니다.</div></div>${tbl('B', '콜업 후보 · 타자')}${tbl('P', '콜업 후보 · 투수')}${stat}<div class="card">${farmExtras()}</div>`;
  }
  function farmExtras() {   // 2군 구분 아래쪽 보조 정보(기본 접힘)
    const S = L.S, st2 = L.standings2();
    return foldGroup('fm_train', '2군 훈련·육성', '훈련 방침 · 개별 훈련', trainCard(), false) + foldGroup('fm_mil', '상무 야구단', '입대·전역 현황', milCard(), false)
      + foldGroup('fm_rank', `${S.year} 2군 순위`, `${st2.find(x => x.team === U()).rank}위`, `<div class="card"><div class="tablewrap"><table><thead><tr><th class="l">순위</th><th class="l">팀</th><th>승</th><th>패</th><th>무</th><th>승률</th><th>득점</th><th>실점</th></tr></thead><tbody>${st2.map(x => `<tr class="${x.team === U() ? 'me' : ''}"><td class="l">${x.rank}</td><td class="l">${teamTag(x.team)}</td><td>${x.w}</td><td>${x.l}</td><td>${x.d}</td><td>${((x.w + x.l) ? x.w / (x.w + x.l) : 0).toFixed(3).slice(1)}</td><td>${x.rs}</td><td>${x.ra}</td></tr>`).join('')}</tbody></table></div></div>`, false);
  }
  function screenRoster() {
    const S = L.S, t = U(), all = L.players(t), f = ui.rf.f, v = ui.rf.v || 'pos', sk = ui.rf.s, PAGE = 20, more = ui.rmore = ui.rmore || {};
    const potv = p => (p.peak !== undefined && p.scout ? Math.max(L.ovr(p), p.scout.ceil) : L.ovr(p));
    const hasPot = p => p.peak !== undefined && p.scout && !p.foreign;
    const flt = { all: () => true, act: p => p.active, res: p => !p.active, inj: p => L.isInj(p), exp: p => p.contract.years <= 1 && !p.foreign, frn: p => p.foreign, young: p => p.age <= 25 && hasPot(p) && 'ABC'.includes(L.potLetter(p)) };
    const key = { ovr: (a, b) => L.ovr(b) - L.ovr(a), age: (a, b) => a.age - b.age, sal: (a, b) => b.contract.salary - a.contract.salary, pot: (a, b) => potv(b) - potv(a) };
    const rank = p => (p.active ? 0 : L.isInj(p) ? 2 : 1);   // 1군 → 2군(건강) → 부상자 명단
    const cmp = (a, b) => (v === 'pos' ? rank(a) - rank(b) : 0) || key[sk](a, b) || L.ovr(b) - L.ovr(a);
    const rows = all.filter(flt[f] || flt.all).sort(cmp);
    const n1 = all.filter(p => p.active), avg = (arr, fn) => arr.length ? arr.reduce((s, p) => s + fn(p), 0) / arr.length : 0;
    /* 정렬 기준에 해당하는 값 하나만 오른쪽에 보여준다(능력치순은 연봉) */
    const valHead = sk === 'age' ? '나이' : '연봉';   // 잠재는 정렬과 상관없이 항상 별도 열로 보여준다
    const potCell = p => `<td>${hasPot(p) && p.age <= 25 ? `<span class="pot" data-l="${L.potLetter(p)}" title="잠재력 ${L.potLetter(p)} · ${L.tierLabel(potv(p))}">${L.potLetter(p)}</span>` : `<span class="muted" title="${p.foreign ? '외국인은 잠재력을 표시하지 않습니다' : '26세 이상은 성장 여력을 표시하지 않습니다(완성 단계)'}">-</span>`}</td>`;
    const valCell = p => { if (sk === 'age') return `<td class="n">${p.age}세</td>`; const c = p.contract; return `<td class="n">${money(c.salary)}${c.amort ? '<span class="muted small">+</span>' : ''}${c.years > 1 ? `<span class="small muted yr"> ${c.years}년</span>` : ''}</td>`; };   // 1년 계약은 표시를 생략(다년만 연수 표기)
    const status = p => `${p.foreign ? ` <span class="chip">${p.aq ? 'AQ' : '외'}</span>` : ''}${injChip(p).replace(/>부상 ~[^<]*</, '>부상<')}${moodChip(p).replace(/>(▲호조|▼부진)[\d.]+</, (m, a) => '>' + a[0] + '<')}${L.S.captain === p.id ? ' <span class="chip in" title="주장">C</span>' : ''}${L.isInj(p) ? '' : unrestChip(p)}`;   // 목록에서는 상태를 짧은 아이콘으로(자세한 내용은 칩에 마우스를 올리거나 상세에서)
    const mgBtn = p => p.active ? `<button class="sm" data-act="toggleActive" data-a="${p.id}" title="2군으로 내림">2군</button>` : L.isInj(p) ? '<span class="muted small" title="복귀 전 등록 불가">IL</span>' : `<button class="sm primary" data-act="toggleActive" data-a="${p.id}" title="1군 등록">1군</button>`;
    const rowOf = p => `<tr class="click${p.active ? '' : ' dim'}" data-act="player" data-a="${p.id}"><td class="l">${avatar(p, 24)}${noTag(p)}<b>${esc(p.ko)}</b>${status(p)}<span class="small muted vm"> ${pos(p)}·${p.age}세</span></td><td class="l hm">${pos(p)} · ${p.age}세</td><td>${ovrChip(L.ovr(p))}</td>${potCell(p)}${valCell(p)}<td class="l hm">${subHtml(p)}</td><td class="l small hm">${statLine(p)}</td><td data-stop="1">${mgBtn(p)}</td></tr>`;
    const head = `<thead><tr><th class="l">선수</th><th class="l hm">포지션</th><th>OVR</th><th title="스카우트 추정 성장 상한(25세 이하만 표시)">잠재</th><th>${valHead}</th><th class="l hm">세부 능력</th><th class="l hm">올 시즌</th><th title="1군↔2군 이동">이동</th></tr></thead>`;
    const groups = [['선발투수', p => p.type === 'P' && p.role === 'SP'], ['구원투수', p => p.type === 'P' && p.role !== 'SP'], ['포수', p => p.pos === 'C'], ['내야수', p => ['1B', '2B', '3B', 'SS'].includes(p.pos)], ['외야수', p => ['LF', 'CF', 'RF'].includes(p.pos)], ['지명타자', p => p.type === 'B' && p.pos === 'DH']];
    const arrow = p => { const f = formOf(p); return f ? `<span class="${f.score >= 1 ? 'pos' : f.score <= -1 ? 'neg' : 'muted'}">${f.score >= 1 ? '▲' : f.score <= -1 ? '▼' : '–'}</span> <span class="small">${f.txt}</span>` : '<span class="muted small">기록 없음</span>'; };
    const srow = p => `<tr class="click${p.active ? '' : ' dim'}" data-act="player" data-a="${p.id}"><td class="l">${avatar(p, 24)}${noTag(p)}<b>${esc(p.ko)}</b>${status(p)}<span class="small muted vm"> ${pos(p)} · ${p.age}세</span></td><td class="l hm">${pos(p)}</td><td>${ovrChip(L.ovr(p))}</td><td class="l small">${statLine(p)}</td><td class="l">${arrow(p)}</td><td data-stop="1">${mgBtn(p)}</td></tr>`;
    const shead = '<thead><tr><th class="l">선수</th><th class="l hm">포지션</th><th>OVR</th><th class="l">올 시즌</th><th class="l" title="최근 경기 폼(▲호조 ▼부진)">최근 폼</th><th>이동</th></tr></thead>';
    /* 한 묶음에 20명씩만 먼저 보여주고 '더 보기'로 늘린다 */
    const pageRows = (k, r, fn, cols) => { const n = more[k] || PAGE; return r.slice(0, n).map(fn).join('') + (r.length > n ? `<tr><td colspan="${cols}" style="text-align:center"><button class="sm" data-act="rmore" data-a="${k}">더 보기 (남은 ${r.length - n}명)</button></td></tr>` : ''); };
    /* 묶음은 표 안의 머리줄(누르면 접기·펼치기, 상태는 이 기기에 저장) — 카드 여러 장 대신 표 하나로 촘촘하게 */
    const grpRows = (list, k0, fn, cols, sumOf) => list.map(([nm, g]) => { const r = rows.filter(g); if (!r.length) return ''; const k = k0 + nm + f, op = foldOpen(k, r.length <= 16);
      return `<tr class="grp" data-act="rgFold" data-a="${k}" data-open="${op ? 1 : 0}" aria-expanded="${op}"><td class="l" colspan="${cols}"><span class="gar">${op ? '▾' : '▸'}</span> <b>${nm}</b> <span class="muted">${sumOf(r)}</span></td></tr>${op ? pageRows(k, r, fn, cols) : ''}`; }).join('');
    const body = v === 'stat' ? `<div class="card tcard"><div class="tablewrap"><table class="rost">${shead}<tbody>${grpRows([['타자', p => p.type === 'B'], ['투수', p => p.type === 'P']], 'rg_s_', srow, 6, r => `${r.length}명 · 올 시즌 기록과 최근 경기 폼`)}</tbody></table></div></div>`
      : v === 'pos' ? `<div class="card tcard"><div class="tablewrap"><table class="rost">${head}<tbody>${grpRows(groups, 'rg_p_', rowOf, 8, r => { const a1 = r.filter(p => p.active); return `${r.length}명${f === 'act' ? '' : ' · 1군 ' + a1.length} · 평균 OVR ${avg(r, p => L.ovr(p)).toFixed(1)} · ${avg(r, p => p.age).toFixed(1)}세`; })}</tbody></table></div></div>`
      : `<div class="card tcard"><div class="tablewrap"><table class="rost">${head}<tbody>${pageRows('rg_l' + f, rows, rowOf, 8)}</tbody></table></div></div>`;
    const cntOf = k => all.filter(flt[k]).length, main = [['act', '1군'], ['res', '2군'], ['inj', '부상·이탈'], ['all', '전체']], moreF = [['exp', '계약 1년 이하'], ['frn', '외국인'], ['young', '유망주(25세↓ 잠재 C+)']];
    const sortName = { ovr: '능력치(OVR) 높은 순', age: '나이 어린 순', sal: '연봉 높은 순', pot: '잠재력 높은 순' }[sk];
    const ch = L.clubhouse(), clubFold = foldGroup('rg_club', '클럽하우스', `주장 ${ch.captain ? esc(ch.captain.ko) : '없음'} · 팀 컨디션 ${ch.mood >= 0 ? '+' : ''}${ch.mood} · 불만 ${ch.unhappy}명`, clubCard(), false);
    /* 촘촘한 도구 막대(A안): 제목·구분·보기·정렬·추가 필터를 한 줄, 1군 요약·부상 자동 관리를 둘째 줄로 */
    const seg = (items, act, cur, attr, aria) => `<div class="tseg" role="${attr === 'aria-selected' ? 'tablist' : 'group'}" aria-label="${aria}">${items.map(x => `<button ${attr === 'aria-selected' ? 'role="tab" ' : ''}${attr}="${cur === x[0]}" data-act="${act}" data-a="${x[0]}"${x[2] ? ` title="${x[2]}"` : ''}>${x[1]}</button>`).join('')}</div>`;
    const ia = L.injAuto(), iaDesc = { off: '부상자가 생기면 직접 콜업·교체합니다. 모든 복귀 선수를 결정 카드로 묻습니다.', fill: '부상으로 비는 1군 자리를 같은 유형(같은 포지션 우선)의 건강한 2군 선수로 자동 채웁니다.', full: '자동 대체에 더해, 복귀한 선수가 1군 최저 선수보다 낫다면 자동으로 1군에 올립니다.' };
    const mx = ui.rtMore || moreF.some(x => x[0] === f);   /* 휴대폰: 추가 필터·부상 자동 관리는 [필터·설정]으로 펼침(적용 중인 추가 필터가 있으면 펼친 채) */
    return `<div class="card rtool${mx ? ' more' : ''}"><div class="rtrow"><h2>로스터</h2><span class="muted small">${all.length}명</span><button class="sm rtxbtn" data-act="rtMore" aria-expanded="${mx}">필터·설정 ${mx ? '▴' : '▾'}</button>
        ${seg(main.map(x => [x[0], `${x[1]} <b>${cntOf(x[0])}</b>`]), 'rfilter', f, 'aria-selected', '구분')}
        ${seg([['pos', '포지션별'], ['stat', '성적·폼'], ['list', '한 줄']], 'rview', v, 'aria-selected', '보기')}
        <select data-sel="rsort" title="정렬: ${sortName}${v === 'pos' ? ' (그룹 안에서 1군 → 2군 → 부상자)' : ''}" aria-label="정렬 기준"><option value="ovr" ${sk === 'ovr' ? 'selected' : ''}>능력치순</option><option value="pot" ${sk === 'pot' ? 'selected' : ''}>잠재력순</option><option value="age" ${sk === 'age' ? 'selected' : ''}>나이순</option><option value="sal" ${sk === 'sal' ? 'selected' : ''}>연봉순</option></select>
        <span class="rtx">${seg(moreF.map(x => [x[0], `${x[1]} ${cntOf(x[0])}`]), 'rfilter', f, 'aria-pressed', '추가 필터')}</span></div>
      <div class="rtrow small"><span class="muted">1군 평균 OVR <b class="fg">${avg(n1, p => L.ovr(p)).toFixed(1)}</b> · <b class="fg">${avg(n1, p => p.age).toFixed(1)}</b>세 · 연봉(상위 40) <b class="fg">${L.cbtPay(t)}</b> / 상한 ${L.cbtCap().toFixed(1)}억</span><span class="sp"></span>
        <span class="rtx rtia"><span class="muted" title="${esc(iaDesc[ia] || '')} 결과는 구단 소식에 남고, 라인업·로테이션은 자동 보정됩니다.">부상 자동 관리</span>${seg([['off', '직접', iaDesc.off], ['fill', '자동 대체', iaDesc.fill], ['full', '대체+복귀', iaDesc.full]], 'injAuto', ia, 'aria-pressed', '부상 자동 관리')}</span></div></div>
      ${rosterBar(n1)}
      ${L.openSlots() > 0 && L.callupPlan().length ? `<div class="card" style="border-color:var(--accent,#2a7)"><div class="row" style="flex-wrap:nowrap"><span class="small" style="flex:1"><b>1군 빈 자리 ${L.openSlots()}명</b><br><span class="muted">필요 포지션 → OVR 순으로 2군에서만 올립니다(교체 없음).</span></span><button class="primary" data-act="autoCallup">자동 콜업 ${Math.min(L.openSlots(), L.callupPlan().length)}명</button></div></div>` : ''}
      ${body || '<div class="card muted">조건에 맞는 선수가 없습니다.</div>'}
      ${f === 'res' ? '<div class="card"><div class="row small"><span>콜업 후보 비교·2군 기록·2군 훈련·상무·2군 순위는 <b>퓨처스</b> 화면에 모았습니다.</span><span class="sp"></span><button class="sm" data-act="go" data-a="farm">퓨처스 ›</button></div></div>' : ''}${clubFold}`;
  }
  /* 선수 상세 오른쪽: 올 시즌 기본 기록 + 세이버 지표(리그 백분위 막대). 1군/2군 전환 */
  const SB_B = [['wOBA', 'wOBA', 'r3'], ['wRC+', 'wRC+', 'i'], ['OPS+', 'OPS+', 'i'], ['ISO', 'ISO', 'r3'], ['BABIP', 'BABIP', 'r3'], ['K%', '삼진%', '%'], ['BB%', '볼넷%', '%'], ['BB/K', 'BB/K', 'f2'], ['SB%', '도루 성공', '%'], ['bat', '타격 득점', 's1'], ['run', '주루 득점', 's1'], ['def', '수비 득점', 's1'], ['WAR', 'WAR', 'f1']];
  const SB_P = [['ERA', 'ERA', 'f2'], ['FIP', 'FIP', 'f2'], ['K%', '삼진%', '%'], ['BB%', '볼넷%', '%'], ['K-BB%', 'K−BB%', '%'], ['WHIP', 'WHIP', 'f2'], ['BABIP', '피BABIP', 'r3'], ['K/9', 'K/9', 'f2'], ['BB/9', 'BB/9', 'f2'], ['HR/9', 'HR/9', 'f2'], ['WAR', 'WAR', 'f1']];
  const SB_TIP = { wOBA: '가중 출루율: 출루 방법별 득점 가치를 반영한 출루율(리그 평균 = 리그 출루율)', 'wRC+': '구장 보정 득점 창출력(100 = 리그 평균)', 'OPS+': '구장 보정 OPS(100 = 리그 평균)', ISO: '순장타율(장타율 − 타율)', BABIP: '인플레이 타구 안타 비율', 'BB/K': '볼넷 ÷ 삼진', 'SB%': '도루 성공률(시도 3회 이상)', bat: '리그 평균 타자 대비 타격으로 더 만든 득점(구장 보정)', run: '도루·도루자로 더 만든 득점(리그 평균 대비)', def: '수비 능력 + 포지션 보정 득점(⚠ 출전 타석 비례 추정)', WAR: '대체 선수 대비 승리 기여(FanGraphs 방식, 게임 리그 상수)', ERA: '평균자책점(9이닝당 자책점)', FIP: '수비 무관 평균자책점: 삼진·볼넷·사구·홈런만으로 계산(ERA 척도)', 'K-BB%': '삼진% − 볼넷%', WHIP: '이닝당 출루 허용(피안타+볼넷)', 'K/9': '9이닝당 삼진', 'BB/9': '9이닝당 볼넷', 'HR/9': '9이닝당 피홈런' };
  const sbFmt = (f, v) => v === null || v === undefined || !isFinite(v) ? '-' : f === 'r3' ? pct3(v) : f === 'i' ? Math.round(v) : f === '%' ? (v * 100).toFixed(1) + '%' : f === 'f2' ? v.toFixed(2) : f === 'f1' ? v.toFixed(1) : f === 's1' ? (v > 0 ? '+' : '') + v.toFixed(1) : v;
  function statPanel(p) {
    const isB = p.type === 'B', has2 = !!(isB ? L.S.stats2.bat[p.id] : L.S.stats2.pit[p.id]), farm = ui.mrec === 'farm' && has2, t = isB ? 'B' : 'P';
    const seg = `<div class="seg pseg" role="group" aria-label="기록 구분"><button class="sm" aria-pressed="${!farm}" data-act="mrec" data-a="main">1군</button><button class="sm" aria-pressed="${farm}" data-act="mrec" data-a="farm" ${has2 ? '' : 'disabled title="올 시즌 2군 기록 없음"'}>2군</button></div>`;
    const head = `<div class="row" style="flex-wrap:nowrap;align-items:center"><h3 style="flex:1">${L.S.year} 시즌 기록</h3>${seg}</div>`;
    const c = recCounters(p.id, t, farm ? 'farm' : 'main');
    if (!c || !(isB ? c.PA : c.outs)) return `<div class="pstc">${head}<div class="small muted" style="margin-top:8px">올 시즌 ${farm ? '2군' : '1군'} 기록이 없습니다.</div></div>`;
    const r = recDerive(c, t), m = isB ? L.saberB(p, farm, c) : L.saberP(p, farm, c), pool = L.saberPool(t, farm);
    const cols = isB ? [['PA', '타석'], ['AVG', '타율'], ['OBP', '출루율'], ['SLG', '장타율'], ['OPS', 'OPS'], ['HR', '홈런'], ['RBI', '타점'], ['SB', '도루'], ['BB', '볼넷'], ['K', '삼진']]
      : [['G', '경기'], ['WL', '승-패'], ['SV', '세이브'], ['HLD', '홀드'], ['IP', '이닝'], ['ERA', 'ERA'], ['K', '탈삼진'], ['BB', '볼넷'], ['WHIP', 'WHIP'], ['R', '실점']];
    const cell = k => k === 'WL' ? (r.W === null ? '-' : `${r.W}-${r.L}`) : recFmt(k, r[k]);
    const basic = `<div class="pbas">${cols.map(x => `<div><span>${x[1]}</span><b class="num">${cell(x[0])}</b></div>`).join('')}</div>`;
    const few = (isB ? c.PA : c.outs) < pool.min, rows = (isB ? SB_B : SB_P).filter(x => !(x[0] === 'SB%' && m.sbA < 3)).map(([k, lab, f]) => {
      const v = m[k], pc = (k === 'bat' || k === 'run' || k === 'def') ? L.saberPct(t, k, v, farm) : L.saberPct(t, k, v, farm), col = pc === null ? '' : pc >= 70 ? 'hi' : pc <= 30 ? 'lo' : 'mid';
      return `<div class="pcr" title="${esc(SB_TIP[k] || lab)}"><span>${lab}</span><b class="num">${sbFmt(f, v)}</b><div class="ptrk">${pc === null ? '' : `<b class="${col}" style="left:${Math.max(4, Math.min(96, pc))}%">${pc}</b>`}</div></div>`; }).join('');
    const erNote = !isB && m.ERA === null ? ' · ERA: 이 시즌은 자책점 집계 이전에 시작돼 다음 시즌부터 표시' : '';
    const note = `백분위: ${farm ? '2군' : '1군'} ${isB ? pool.min + '타석' : Math.floor(pool.min / 3) + '이닝'} 이상 ${pool.n}명 기준, 100 = 최고(낮을수록 좋은 지표는 뒤집어 표시)${few ? ' · <b>표본 적음</b>(기준 미달 — 참고용)' : ''}${farm ? '' : ` · 구장 보정 ${m.pf.toFixed(3)}`}${erNote}`;
    return `<div class="pstc">${head}${basic}<div class="psec">세이버 지표</div><div class="pctl">${rows}</div><div class="small muted pnote">${note}</div></div>`;
  }
  /* 선수 상세: 수비 숙련(위치별 경험) + 포지션 변경 훈련 */
  function posBlock(p, mine) {
    const I = L.posTrainInfo(), cur = mine ? L.posTrainOf(p.id) : null;
    const chips = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'].map(ps => { const l = L.fitLevel(p, ps), e = Math.round(L.posExp(p, ps) * 10) / 10, px = (p.px && p.px[ps]) || 0; return `<span class="chip ${l === 2 ? 'ks' : l === 1 ? 'in' : ''}" title="실전 경험 ${(p.gs && p.gs[ps]) || 0}${px ? ' + 훈련 ' + Math.round(px * 10) / 10 : ''}">${posName[ps]}${l === 2 ? ' ●' : l === 1 ? ' ○' : ''}${l < 2 && e > 0 ? ' <span class="muted">' + e + '</span>' : ''}</span>`; }).join(' ');
    let tr = '';
    if (mine) {
      const can = I.targets.filter(q => q !== p.pos && !L.posTrainCan(p, q)), full = !cur && L.posTrainList().length >= L.posTrainLimit();
      const mains = I.targets.filter(q => L.posTrainState(p, q).canMain);
      const now = cur ? (() => { const st = L.posTrainState(p, cur.to); return `<div class="small" style="margin-top:4px">포지션 훈련 중: <b>${posName[cur.to]}</b> — 경험 ${st.exp}/${I.FAM} · 하루 +${st.rate}${st.lv >= 1 ? ' · <span class="pos">소화 가능</span>' : st.fitDays !== null ? ` · 약 ${st.fitDays}일 뒤 소화 가능` : ' · 훈련만으로는 부족(실전 필요)'} <button class="sm" data-act="posTrainStopA" data-a="${p.id}">중단</button></div>`; })() : '';
      tr = `<div class="small" style="margin-top:6px"><b>포지션 변경 훈련</b> <span class="muted">${L.posTrainList().length}/${L.posTrainLimit()}명</span></div>${now}${can.length ? `<div class="chips wrap" style="margin-top:4px">${can.map(q => { const st = L.posTrainState(p, q); return `<button class="sm ${cur && cur.to === q ? 'primary' : ''}" data-act="posTrainA" data-a="${p.id}|${q}" ${full ? 'disabled' : ''} title="하루 +${st.rate}${st.lv >= 1 ? ' · 이미 소화 가능(주 포지션 전환용 경험)' : st.fitDays !== null ? ' · 약 ' + st.fitDays + '일 뒤 소화 가능' : ''}">${posName[q]}${st.lv >= 1 ? ' ○' : st.fitDays !== null ? ' ' + st.fitDays + '일' : ''}</button>`; }).join('')}</div>` : ''}${full ? '<div class="small muted">동시 훈련 인원이 찼습니다(훈련 센터에서 정리).</div>' : ''}${mains.length ? `<div class="chips wrap" style="margin-top:4px">${mains.map(q => `<button class="sm primary" data-act="posMainA" data-a="${p.id}|${q}">주 포지션을 ${posName[q]}로 전환</button>`).join('')}</div>` : ''}`;
    }
    return `<div class="small">수비 숙련: ${chips}</div><div class="small muted">● 주포지션 ○ 소화 가능(경험 ${I.FAM} 이상). 숫자 = 경험(실전 선발 경기 — 지난 시즌은 해마다 0.8배로 줄여 환산 — + 포지션 훈련). 경험이 적을수록 수비가 크게 떨어집니다.</div>${tr}`;
  }
  function modalPlayer(id) {
    const p0 = P(id); if (L.hiddenForeign(p0)) { const e = L.fEst(p0); return `<div class="modal-bg" data-act="closeModal"><div class="modal" data-stop="1" role="dialog" aria-label="선수 상세"><div class="mhead"><div class="row" style="flex-wrap:nowrap"><h2 style="flex:1;margin:0">${esc(p0.ko)}</h2><button class="sm primary" data-act="closeModal" aria-label="닫기">✕</button></div></div><div class="mbody"><div class="small">${pos(p0)} · ${p0.age}세 · ${foreignOvr(p0)} <span class="muted">(추정, 조사 ${e.n}회)</span></div><div class="small muted">KBO 기록이 없는 외국인이라 능력은 스카우트 조사로만 정확해집니다. 영입하면 진짜 능력을 알 수 있습니다.</div></div></div></div>`; }
    const p = p0, mine = p.team === U(), s = L.sub(p);
    const bars = Object.entries(s).map(([k, v]) => `<span>${k}</span><div class="bar"><i style="width:${(v - 20) / 60 * 100}%"></i></div><b class="num">${v}</b>`).join('');
    const fits = p.type === 'B' ? posBlock(p, mine) : '';
    const pot = p.peak !== undefined && p.scout ? `<span class="chip" title="스카우트 추정 성장 상한입니다. 실제 정점은 달라질 수 있고, 시즌을 거치며 평가가 정확해집니다.">잠재력 ${L.potLetter(p)} · ${L.tierLabel(Math.max(L.ovr(p), p.scout.ceil))}</span>` : (p.age <= 25 ? `<span class="chip" title="예상 정점 기준: A 슈퍼스타급(68+) · B 확실한 주전급(57+) · C 준주전급(48+) · D 후보급(38+) · E 육성급. 스카우트 추정이며 시즌을 거치며 정확해집니다.">잠재력 ${L.potLetter(p)}</span>` : '');
    const dhChip = p.dh ? `<span class="chip" title="${esc(p.dh.school)} · ${p.dh.kind}${p.dh.pick ? ' ' + p.dh.pick + '순위' : ''}${p.dh.deb ? ' · 1군 데뷔 ' + p.dh.deb + ' · KBO ' + p.dh.ss + '시즌 출전' : ' · 1군 미데뷔'}">${p.dh.y}년 입단 · ${p.dh.univ ? '대졸' : '고졸'}${p.dh.round ? ' ' + p.dh.round + 'R' : p.dh.kind === '1차' ? ' 1차' : ''}</span>` : '';
    const draftChip = p.draft ? `<span class="chip" title="2027 신인 드래프트 ${p.draft.round}라운드 · ${esc(p.draft.school)}">드래프트 ${p.draft.round}R${p.bonus ? ' · 계약금 ' + p.bonus + '억' : ''}${p.twoWay ? ' · 투타겸업' : ''}</span>` : '';
    const lo = L.loyalty(p), ld = lo ? L.loyDiscount(p, lo.team) : 0, loyChip = lo ? `<span class="chip ${lo.v >= 70 ? 'in' : ''}" title="${esc(lo.items.map(x => x[0] + ' +' + x[1]).join(' · ') || '근속·연고 정보 없음')} · 기본 40${ld > 0 ? ' · 원소속 계약 시 요구액 −' + Math.round(ld * 1000) / 10 + '%' : ''}">${KO[lo.team] || ''} 충성도 ${lo.v}${ld > 0 ? ' · 할인 −' + Math.round(ld * 1000) / 10 + '%' : ''}</span>` : '';
    const holdChip = p.hold ? `<span class="chip in" title="KBO 2027 FA 자격 유보선수(비FA 다년계약·옵션 등으로 자격은 충족했으나 계약 기간이 남아 FA 신청 불가, 계약 만료 시점까지 자격 유지)">FA 자격 유보</span>` : '';
    const birthChip = p.birth ? `<span class="chip" title="생년월일 ${p.birth}">${p.birth.slice(0, 4)}년생</span>` : '';
    const fChip = (p.virtual ? '<span class="chip" title="실제 자료가 없는 선수라 능력치는 2026 외국인 분포에서 뽑은 가상 값입니다.">가상 능력치</span>' : '') + (p.assumed ? '<span class="chip" title="2027 계약이 뉴스로 확정되지 않아 가정한 외국인입니다.">2027 계약 미확정(가정)</span>' : '') + (p.f27 && p.f27.total ? `<span class="chip in" title="${p.f27.date} 확정 · ${p.f27.status}">2027 계약 확정 ${(p.f27.total / 10000).toFixed(1)}만$</span>` : (p.f27 ? '<span class="chip in">2027 재계약 확정</span>' : ''));
    const milChip = p.team === 'MIL' ? `<span class="chip" title="상무 야구단 복무 중이라 전역 전에는 뛸 수 없습니다.">상무 복무 · ${milText(p)} 전역 예정</span>` : '' + (p.team === 'VOL' && p.volRet ? `<span class="chip bad" title="임의해지선수(KBO 규약 제31조)는 자유계약선수가 아니며, 공시일부터 1년이 지나야 복귀를 신청할 수 있습니다(제66조).">임의해지 · 전 소속 ${esc(KO[p.volRet.team] || p.volRet.team)} · ${p.volRet.y} 시즌 뒤 복귀 신청 가능</span>` : '');
    const src = p.src === 'F' ? `<span class="chip" title="2026 퓨처스 기록을 1군 능력치로 환산한 값입니다. 기록이 적을수록 평균에 가깝게 보정됩니다.">퓨처스 환산</span>${p.posEst ? '<span class="chip" title="세부 포지션(1B/2B/3B/SS, LF/CF/RF)과 수비 능력은 데이터가 없어 추정한 값입니다.">포지션 추정</span>' : ''}${p.roleEst ? '<span class="chip" title="선발 기록(GS)이 없어 경기당 이닝으로 선발/구원과 체력을 추정했습니다.">보직 추정</span>' : ''}${p.ageEst ? '<span class="chip" title="명단에 생년월일이 없어 나이를 추정했습니다.">나이 추정</span>' : ''}` : '';
    const favBtn = `<button class="sm" data-act="fav" data-a="${p.id}" aria-label="관심 선수">${favs().includes(p.id) ? '★ 관심' : '☆ 관심'}</button>`;
    const acts = mine ? `<div class="row">${favBtn}<button data-act="toggleActive" data-a="${p.id}" ${L.isInj(p) ? 'disabled title="부상자 명단"' : ''}>${p.active ? '2군으로 내림' : L.isInj(p) ? '부상자 명단' : '1군 등록'}</button>${p.foreign ? '' : `<button data-act="captain" data-a="${p.id}">${L.S.captain === p.id ? '주장 해임' : '주장 임명'}</button>`}<button class="warn" data-act="releaseAsk" data-a="${p.id}">${ui.confirm === p.id ? '정말 방출(되돌릴 수 없음)' : '방출'}</button></div>${ui.confirm === p.id ? relCost(p) : ''}` : `<div class="row">${favBtn}</div>`;
    const exBlock = mine && !p.foreign ? L.negBlock(p.id, 'extend') : '비FA 다년계약은 우리 팀 국내 선수만 대상입니다.', mtBlock = mine ? L.meetBlock(p.id) : '우리 팀 선수만 면담할 수 있습니다.';
    const negEntry = mine ? `<div class="card" style="margin:8px 0"><b>협상·면담</b><div class="row" style="gap:6px;margin-top:6px"><button class="sm primary" data-act="negOpen" data-a="${p.id}|extend" ${exBlock ? 'disabled' : ''}>비FA 다년계약 협상</button><button class="sm" data-act="negOpen" data-a="${p.id}|meeting|checkin" ${mtBlock ? 'disabled' : ''}>면담</button>${(() => { const f = L._pFacts ? L._pFacts(p) : null; return f && f.vsLg !== null && f.vsLg !== undefined && f.vsLg < 0 ? `<button class="sm" data-act="negOpen" data-a="${p.id}|meeting|slump" ${mtBlock ? 'disabled' : ''} title="1군 기록이 리그 평균보다 낮습니다(${esc(f.l1)})">부진 상담</button>` : ''; })()}</div>${exBlock || mtBlock ? `<div class="small muted" style="margin-top:4px">${[exBlock, mtBlock].filter(Boolean).map(esc).join('<br>')}</div>` : ''}</div>` : '';
    const dl = (p.devLog || []).filter(x => x.y >= L.S.year - 1), devChip = dl.length ? `<span class="chip ${dl.reduce((a, x) => a + x.v, 0) >= 0 ? 'in' : 'bad'}" title="${esc(dl.map(x => `${x.y}${x.d !== undefined ? ' ' + L.dateStr(x.d) : ''} · ${x.why} ${x.v > 0 ? '+' : ''}${x.v}`).join('\n'))}">성장 상한 변화 ${(r => (r > 0 ? '+' : '') + Math.round(r * 10) / 10)(dl.reduce((a, x) => a + x.v, 0))}</span>` : '';
    const tab = ui.mtab || 'sum', chips = `${pot}${devChip}${dhChip}${draftChip}${birthChip}${holdChip} ${loyChip}${moodChip(p)}${myChip(p)}${lockChip(p)}${traitChip(p)}${fChip}${faStatus(p)}${src}${milChip}`;
    const contract = `<div class="small muted">${teamTag(p.team in KO ? p.team : U())} · 연봉 ${money(p.contract.salary)}${p.contract.amort ? ' + 계약금 상각 ' + p.contract.amort + '억/년' : ''} · 계약 ${p.contract.years}년 남음${p.contract.tOpt ? ` · +1년 구단 옵션(${p.contract.tOpt.y}년 ${money(p.contract.tOpt.sal)}, 포기 시 바이아웃 ${money(p.contract.tOpt.buy)})` : ''}${p.contract.total ? ` · FA 계약 총 ${p.contract.total}억${p.contract.bonus ? '(계약금 ' + p.contract.bonus + '억)' : ''}${p.contract.end ? ' ~' + p.contract.end : ''}${p.contract.opt ? ' · 옵션 ' + esc(p.contract.opt) : ''}${p.contract.est ? ' · 기간 추정' : ''}` : ''} · 시장 가치 ${money(L.marketValue(p))}</div>`;
    const evalHtml = p.eval ? `<div class="card" style="margin:8px 0"><b>평가(사용자 제공)</b><div class="small">${esc(p.eval.text)}</div><div class="small muted">${esc(p.eval.src)} — 잠재력 하한 ${esc(p.eval.floor)}등급 이상으로 반영${p.eval.role === 'SP' ? ', 선발 후보 보직' : ''}</div></div>` : '';
    const dev = devBlock(p) || roleBlock(p) + (mine ? `<div class="card" style="margin:8px 0"><b>육성 방향</b><div class="small muted">${!L.S.coach ? '코치진 정보가 없어 육성 방향을 정할 수 없습니다.' : '30세 이상 선수는 육성 방향을 정하지 않습니다(성장보다 유지 단계). 대신 팀 훈련 방침이 적용됩니다.'}</div></div>` : '<div class="small muted">우리 팀 선수만 육성·훈련을 정할 수 있습니다.</div>');
    const slotNow = mine ? L.trainSlots().find(x => x.id === p.id) : null, trainInfo = mine ? `<div class="card" style="margin:8px 0"><b>훈련</b><div class="small muted">팀 훈련(타자/투수 집중 분야·강도)은 훈련 센터에서, 선수별 육성 방향은 위에서 정합니다. 이 선수만 따로 훈련시키려면 개별 훈련에 추가하세요.</div>${slotNow ? `<div class="small" style="margin-top:4px">개별 훈련 중: <b>${esc(L.trainFocusInfo(p.type === 'P' ? 'P' : 'B')[slotNow.focus].n)}</b> (${L.trainIntenName(slotNow.inten)}) ${riskChip(L.trainRisk(p))}</div>` : `<div class="small muted" style="margin-top:4px">${riskChip(L.trainRisk(p))}</div>`}<div class="row" style="gap:6px;margin-top:6px"><button class="sm primary" data-act="goTrain">훈련 센터 열기</button>${slotNow ? `<button class="sm" data-act="slotRemoveA" data-a="${p.id}">개별 훈련 종료</button>` : `<button class="sm" data-act="slotAddDo" data-a="${p.id}">개별 훈련에 추가</button>`}</div></div>` : '';
    const body = tab === 'sum' ? `${p.abroad ? `<div class="card" style="margin:8px 0"><b>✈ 해외에서 뛰는 중</b> <span class="small muted">${p.abroad.via === 'posting' ? '포스팅' : '해외 FA'} ${p.abroad.yrs}년 ${L.usdText(p.abroad.guar)}</span>${abroadDetail(p)}</div>` : ''}${injBlock(p)}<div class="psum"><div class="psl">${ovrTrend(p)}${prospectBlockFor(p)}<div class="pstc"><h3>세부 능력치</h3><div class="pbars">${bars}</div></div>${fits}${p.lockUntil > L.S.day && p.team === U() && !p.active ? `<div class="small muted">1군 재등록 잠금: ${L.lockLeft(p)}경기일 남음</div>` : ''}</div><div class="psr">${statPanel(p)}</div></div>`
      : tab === 'car' ? careerPanel(p) : tab === 'grow' ? `${dev}${trainInfo}` : `${contract}${negEntry}<div class="row" style="gap:6px">${chips}</div>${evalHtml}`;
    const tabs = [['sum', '능력·기록'], ['grow', '육성·훈련'], ['info', '계약·정보'], ['car', '커리어']].map(([k, t]) => `<button role="tab" aria-selected="${tab === k}" data-act="mtab2" data-a="${k}">${t}</button>`).join('');
    return `<div class="modal-bg" data-act="closeModal"><div class="modal${tab === 'sum' ? ' wide' : ''}" data-stop="1" role="dialog" aria-label="선수 상세"><div class="mhead"><div class="row" style="flex-wrap:nowrap"><button class="sm" data-act="mnav" data-a="-1" aria-label="이전 선수">◀</button><span class="mav">${avatar(p, 52)}</span><h2 style="flex:1;min-width:0;text-align:center;margin:0">${esc(p.name === p.ko ? p.ko : p.name)}</h2><button class="sm" data-act="mnav" data-a="1" aria-label="다음 선수">▶</button><button class="sm primary" data-act="closeModal" aria-label="닫기">✕</button></div>
      <div class="row" style="justify-content:center">${(() => { const pn = L.profileNote ? L.profileNote(p) : null; return p.no !== undefined && p.no !== null && p.no !== '' ? `<span class="chip pnochip"${p.virtNo ? ` title="${p.noBump ? esc(KO[p.team] || p.team) + ' No.' + esc(p.noPrev) + '을(를) ' + esc(p.noBump) + '이(가) 달게 되어 게임이 배정한 번호(실제 새 번호 아님)' : p.noRookie ? '신인 — 구단 발표 전이라 게임이 무작위로 배정한 번호(실제 번호 아님)' : p.noAuto ? 'KBO 등록 자료에 번호가 없어 게임이 무작위로 배정한 번호(실제 번호 아님)' : L.isVirtualPerson(p) ? '가상 선수 — 게임이 배정한 번호' : '게임 안 이적 — 게임이 배정한 번호'}"` : ''}>No.${esc(p.no)}${p.virtNo ? `<small> ${p.noRookie || p.noAuto ? '배정' : '가상'}</small>` : ''}</span>` : pn && pn.no ? `<span class="chip muted" title="${esc(pn.no)}">No.미정</span>` : ''; })()}<span class="chip">${pos(p)}</span>${tbLabel(p) ? `<span class="chip">${tbLabel(p)}</span>` : ''}<span class="chip" title="${p.birth ? esc(p.birth) + ' 생' : ''}">${p.age}세</span>${(() => { const pn = L.profileNote ? L.profileNote(p) : null; return p.ht ? `<span class="chip"${p.virtBody ? ' title="가상 선수 — 실제 KBO 선수 분포로 만든 체격"' : ''}>${p.ht}cm·${p.wt || '-'}kg${p.virtBody ? '<small> 가상</small>' : ''}</span>` : pn && pn.body ? `<span class="chip muted" title="${esc(pn.body)}">체격 미정</span>` : ''; })()}${ovrChip(L.ovr(p))}<button class="sm" data-act="cmpAdd" data-a="${p.id}" aria-label="비교에 추가">⚖ 비교</button>${(() => { const ms = L.milStatus ? L.milStatus(p) : null; return ms && ms.st !== 'unknown' ? `<span class="chip ${ms.st === 'pending' || ms.st === 'sangmu27' || ms.st === 'apply' ? 'warn' : ms.st === 'serving' ? '' : 'in'}" title="병역(사용자 제공 2026년 11월 말 목록 + 검색 정정·게임 안 입대·국제대회 특례 기준)">${esc(ms.label)}</span>` : ''; })()}${(() => { const c = L.intlCaps ? L.intlCaps(p) : []; return c.length ? `<span class="chip in" title="${esc(c.map(x => `${x.name} ${x.medal || x.place + '위'}${x.ex ? ' · 병역 특례' : ''}`).join(' / '))}">국가대표 ${c.length}회${c.some(x => x.medal) ? ' 🏅' : ''}</span>` : ''; })()}${p.active ? '<span class="chip in">1군</span>' : p.team === U() ? '<span class="chip">2군</span>' : ''}${favs().includes(p.id) ? '<span class="chip in">★</span>' : ''}</div>
      ${statusStrip(p)}<div class="tabs" role="tablist" style="margin:6px 0 0">${tabs}</div></div>
      <div class="mbody">${body}${acts}</div></div></div>`;
  }

  /* ---------------- 라인업 ---------------- */
  const lineupP = i => { const set = L.team(U()).set; return set.lineup[i]; };
  /* 팀 운영 방침: 시뮬레이션 입력(이닝·주루)과 부상 위험에 실제로 반영된다 */
  function policyCard(kind) {
    const pol = L.policy(), opt = {
      pitch: { title: '투수 운용 방침', cur: pol.pitch, items: [['save', '아끼기', '선발 이닝 −10% · 투수 부상 위험 −20% (불펜 부담↑)'], ['normal', '보통', '기본'], ['push', '밀어붙이기', '선발 이닝 +10% · 투수 부상 위험 +30%']] },
      run: { title: '주루 방침', cur: pol.run, items: [['low', '소극적', '도루 시도 −40% · 부상 위험 −5%'], ['normal', '보통', '기본'], ['high', '적극적', '도루 시도 +50% · 타자 부상 위험 +10%']] },
      rest: { title: '주전 휴식 정책', cur: pol.rest, items: [['star', '주전 우선', '자동 휴식 없음'], ['bal', '균형', '32세 이상·포수는 12경기 연속 선발 뒤 하루 휴식'], ['rest', '휴식 우선', '30세 이상·포수 7경기, 나머지 14경기 연속 선발 뒤 하루 휴식']] }
    }[kind], sel = opt.items.find(x => x[0] === opt.cur);
    const PL = L.plan(), pbtn = (k, items) => items.map(([v, lab, tip]) => `<button class="sm ${PL[k] === v ? 'primary' : ''}" data-act="plan" data-a="${k}:${v}" title="${esc(tip || '')}">${lab}</button>`).join(''), onoff = (k, lab, tip) => `<div class="row small" style="gap:6px;margin-top:6px"><span style="min-width:112px">${lab}</span>${pbtn(k, [[true, '켬', tip], [false, '끔', '']])}</div>`;
    const planHtml = kind === 'rest' ? (() => { const rs = L.restStatus().filter(x => x.lim); return `<div class="small muted" style="margin-top:6px">쉬는 날은 저장 라인업은 그대로 두고 그 경기만 같은 수비 위치의 최적 후보가 나섭니다. 쉰 선수는 그날 부상 판정에서 빠집니다(경기력 회복 보너스는 없음).</div>${rs.length ? `<div class="chiprow" style="margin-top:6px">${rs.map(x => `<span class="chip${x.cs >= x.lim - 1 ? ' bad' : ''}">${esc(P(x.id).ko)} 연속 ${x.cs}/${x.lim}</span>`).join('')}</div>` : ''}`; })() : kind === 'pitch' ? `<div style="margin-top:8px;border-top:1px solid var(--line);padding-top:6px"><b class="small">경기 계획 (자동 진행에 적용)</b>
      <div class="row small" style="gap:6px;margin-top:6px"><span style="min-width:112px">선발 교체 시점</span>${pbtn('starter', [['quick', '빠르게', '4실점·피로 2 또는 예정 이닝 −1이닝'], ['normal', '기본', '6실점·피로 3'], ['long', '오래', '8실점·피로 4 또는 예정 +1이닝']])}</div>
      <div class="row small" style="gap:6px;margin-top:6px"><span style="min-width:112px">마무리 투입</span>${pbtn('closer', [['ninth', '9회 세이브만', '9회 1~3점 차'], ['flex', '8회 위기부터', '8회 1~2점 차 리드에서도 마무리 투입']])}</div>
      ${onoff('infIn', '전진 수비', '7회 이후 0~2점 차, 3루 주자·2사 미만이면 전진 수비')}${onoff('hold', '주자 견제', '1루에 발 빠른 주자(주력 58+)가 있으면 견제')}${onoff('careful', '접전 신중한 승부', '8회 이후 1~2점 차 리드·주자 있을 때 신중한 승부')}</div>` : `<div style="margin-top:8px;border-top:1px solid var(--line);padding-top:6px"><b class="small">경기 계획 (자동 진행에 적용)</b>${onoff('contact', '득점권 컨택 접근', '3루 주자·2사 미만·2점 차 이내: 삼진을 줄이고 땅볼·플라이로도 득점')}
      <div class="row small" style="gap:6px;margin-top:6px"><span style="min-width:112px">접전 직접 지휘</span>${pbtn('hlFrom', [[6, '6회~', ''], [7, '7회~', ''], [8, '8회~', '']])}<span class="muted">'접전만 직접 지휘' 모드에서 2점 차 이내가 되면 직접 지휘로 전환</span></div></div>`;
    return `<div class="card"><div class="row"><h2 style="margin:0">${opt.title}</h2><span class="sp"></span>${opt.items.map(x => `<button class="sm ${x[0] === opt.cur ? 'primary' : ''}" data-act="policy" data-a="${kind}:${x[0]}" title="${esc(x[2])}">${x[1]}</button>`).join('')}</div><div class="small muted" style="margin-top:4px">현재: <b>${sel[1]}</b> — ${sel[2]}. 내 팀 경기 시뮬레이션에 바로 반영됩니다.</div>${planHtml}</div>`;
  }
  function screenLineup() { return screenLineup0() + policyCard('run') + policyCard('rest') + presetCard(); }
  const statusMini = p => injChip(p).replace(/>부상 ~[^<]*</, '>부상<') + moodChip(p).replace(/>(▲호조|▼부진)[\d.]+</, (m, a) => '>' + a[0] + '<');   // 목록용 짧은 상태 아이콘
  /* 라인업 3패널의 수비 배치 패널(PC·태블릿): 위치를 누르면 그 타순이 선택된다(타순 표를 누른 것과 같음) */
  const LU_XY = { CF: [50, 9], LF: [17, 22], RF: [83, 22], SS: [35, 41], '2B': [65, 41], '3B': [20, 60], '1B': [80, 60], C: [50, 90] };
  function luField(set, sel) {
    const S = L.S, rot = set.rotation, sp = rot && rot.length ? P(rot[set.rotIdx % rot.length]) : null;
    const chips = set.lineup.map((x, i) => { const p = P(x.id), xy = LU_XY[x.pos]; if (!xy || !p) return ''; return `<button class="luf ${sel && sel.i === i ? 'on' : ''} ${L.fitLevel(p, x.pos) === 0 ? 'bad' : ''}" style="left:${xy[0]}%;top:${xy[1]}%" data-act="lTap" data-a="${i}" title="${i + 1}번 ${esc(p.ko)} · ${posName[x.pos]}"><span>${x.pos}</span>${esc(p.ko)}</button>`; }).join('');
    const dh = set.lineup.map((x, i) => [x, i]).filter(([x]) => x.pos === 'DH').map(([x, i]) => `<button class="luf dh ${sel && sel.i === i ? 'on' : ''}" data-act="lTap" data-a="${i}"><span>DH</span>${esc(P(x.id).ko)}</button>`).join('');
    return `<div class="card lu3f"><h3 style="margin:0 0 8px">수비 배치</h3><div class="lufield"><div class="ludia"></div>${chips}<div class="luf sp0" style="left:50%;top:62%"><span>P</span>${sp ? esc(sp.ko) : '선발 미정'}</div></div><div class="row small" style="margin-top:8px;gap:8px"><span class="muted">지명타자</span>${dh || '<span class="muted">없음</span>'}</div><div class="small muted" style="margin-top:6px">위치를 누르면 그 타순이 선택됩니다. 다른 타순·후보를 눌러 바꾸세요.</div></div>`;
  }
  function screenLineup0() {
    const set = L.team(U()).set, H = L.hitters(U(), true), inL = new Set(set.lineup.map(x => x.id)), bench = H.filter(h => !inL.has(h.id)), sel = ui.sel && ui.sel.kind === 'lu' ? ui.sel : null, pins = new Set(L.pins());
    const rows = set.lineup.map((x, i) => { const p = P(x.id), isSel = sel && sel.i === i; return `<tr class="click lrow ${isSel ? 'sel' : ''}" data-act="lTap" data-a="${i}" data-lu="${i}"><td class="n"><span class="dgrip" data-drag="${i}" title="끌어서 타순 변경">⠿</span> ${i + 1}</td><td class="l"><b>${esc(p.ko)}</b>${statusMini(p)}</td><td data-stop="1"><button class="sm" data-act="lposPick" data-a="${i}">${posName[x.pos]} ▾</button>${(() => { const l = L.fitLevel(p, x.pos), g = p.gs[x.pos] || 0; return l === 2 || x.pos === 'DH' ? '' : l === 1 ? `<span class="chip" title="소화 가능(${g}경기)">${g}경기</span>` : `<span class="chip bad" title="${g > 0 ? '경험 적음(' + g + '경기) · 수비 하락' : '부적합 · 수비 크게 하락'}">${g > 0 ? '경험↓' : '부적합'}</span>`; })()}</td><td>${ovrChip(L.ovr(p))}</td><td class="l small hm">${batLine(p.id)}</td><td data-stop="1"><button class="sm${pins.has(x.id) ? ' primary' : ''}" data-act="lpin" data-a="${x.id}" title="자동 설정 때 이 선수를 반드시 넣습니다" aria-pressed="${pins.has(x.id)}">📌</button><button class="sm" data-act="lmove" data-a="${i}" data-b="-1">▲</button><button class="sm" data-act="lmove" data-a="${i}" data-b="1">▼</button></td></tr>`; }).join('');
    const nBad = set.lineup.filter(x => L.fitLevel(P(x.id), x.pos) === 0).length;
    const fixes = set.lineup.map((x, i) => ({ x, i, cur: P(x.id) })).filter(o => L.fitLevel(o.cur, o.x.pos) === 0).map(o => { let best = null, bd = 0; for (const c of bench) { const d = L.posScore(c, o.x.pos) - L.posScore(o.cur, o.x.pos); if (d > bd) { bd = d; best = c; } } return best ? { i: o.i, cur: o.cur, pos: o.x.pos, c: best, d: bd } : null; }).filter(Boolean);
    const fixHtml = fixes.length ? `<div class="advice" style="margin-bottom:8px">${fixes.map(f => `<div class="adv"><span>${posName[f.pos]}: <b>${esc(f.cur.ko)}</b>은 이 포지션이 부적합합니다. 후보 <b>${esc(f.c.ko)}</b>(${f.c.pos === f.pos ? '주포지션' : (f.c.gs[f.pos] ? posName[f.pos] + ' ' + f.c.gs[f.pos] + '경기' : '경험 없음')}, 종합 ${L.ovr(f.c)})로 바꾸면 나아집니다.</span><button class="sm" data-act="lfix" data-a="${f.i}" data-b="${f.c.id}">교체 적용</button></div>`).join('')}</div>` : '';
    const spos = sel ? set.lineup[sel.i].pos : null, ordered = bench.slice().sort((p, q) => spos ? L.posScore(q, spos) - L.posScore(p, spos) : L.ovr(q) - L.ovr(p));
    const br = ordered.map(p => { const fm = formOf(p); return `<tr class="click" data-act="${sel ? 'lBench' : 'player'}" data-a="${p.id}"><td class="l"><b>${esc(p.ko)}</b>${statusMini(p)}<span class="small muted"> ${posName[p.pos]}${spos ? '·' + fitBadge(p, spos).replace(/<[^>]+>/g, '') : ''}</span></td><td>${ovrChip(L.ovr(p))}</td><td class="l small hm">${batLine(p.id)}${fm ? ' · 최근 ' + esc(fm.txt) : ''}</td></tr>`; }).join('');
    return `<div class="lu3">${luField(set, sel)}<div class="card lu3o"><div class="row"><h2>선발 라인업</h2><span class="sp"></span><button data-act="autoLineup" title="📌 고정한 선수는 반드시 넣고 나머지를 최적 배치">자동 설정${pins.size ? ` (📌${pins.size})` : ''}</button></div>
      ${fixHtml}${nBad ? `<p class="chip bad" style="display:block;padding:6px 10px;margin:0 0 8px">익숙하지 않은 포지션에 선 선수가 ${nBad}명 있습니다. 해당 포지션의 수비 범위가 크게 줄고 실책이 늘어 안타를 더 맞습니다. [자동 설정]으로 최적 배치를 받을 수 있습니다.</p>` : ''}
      <p class="small muted" style="margin:0 0 8px">타순을 누르면 선택되고, <b>다른 타순을 누르면 타순이 서로 바뀌고</b> <b>아래 후보를 누르면 그 자리의 선수가 교체</b>됩니다. 수비 위치는 위치 버튼으로, 순서는 ⠿를 끌어서 바꿀 수 있습니다. 익숙하지 않은 포지션에 서면 수비가 크게 나빠집니다.</p>
      <div class="tablewrap"><table class="rost lu"><thead><tr><th>타순</th><th class="l">선수</th><th class="l">수비</th><th>OVR</th><th class="l hm">올 시즌</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>
      <div class="card lu3b ${sel ? 'selcard' : ''}"><div class="row"><h2 style="margin:0">${sel ? `${sel.i + 1}번 ${esc(P(set.lineup[sel.i].id).ko)}(${posName[spos]})와 바꿀 후보` : '후보 (1군 야수)'}</h2><span class="sp"></span>${sel ? '<button class="sm" data-act="selClear">선택 취소</button>' : ''}</div>${sel ? `<div class="small muted">${posName[spos]} 수비에 맞는 선수부터 보여줍니다.</div>` : ''}${br ? `<div class="tablewrap"><table class="rost lu"><tbody>${br}</tbody></table></div>` : '<p class="muted">후보 야수가 없습니다. 로스터에서 1군에 등록하세요.</p>'}</div></div>`;
  }
  function posPickSheet() {
    const i = ui.posPick; if (i === null || i === undefined || !L) return ''; const set = L.team(U()).set, x = set.lineup[i]; if (!x) return ''; const p = P(x.id);
    return `<div class="sheet-bg" data-act="lposClose"><div class="sheet" data-stop="1" role="dialog" aria-label="수비 위치"><div class="grabber"></div><h2>${esc(p.ko)} 수비 위치 <span class="muted small">현재 ${posName[x.pos]}</span></h2><div class="small muted">다른 선수가 서 있는 위치를 고르면 서로 위치가 바뀝니다.</div>
      ${POSS.map(q => { const holder = set.lineup.find(y => y.pos === q && y !== x), fb = fitBadge(p, q); return `<button data-act="lposSet" data-a="${i}:${q}" style="width:100%;display:flex;gap:8px;align-items:center;min-height:48px;margin-top:6px;text-align:left" ${q === x.pos ? 'class="primary"' : ''}><b style="min-width:44px">${posName[q]}</b><span style="flex:1">${fb || (q === 'DH' ? '<span class="chip">지명타자</span>' : '')}</span><span class="muted small">${holder ? esc(P(holder.id).ko) + ' 교대' : ''}</span></button>`; }).join('')}
      <button style="width:100%;min-height:44px;margin-top:8px" data-act="lposClose">닫기</button></div></div>`;
  }

  /* ---------------- 투수진 ---------------- */
  function pitchSlots() {
    const set = L.team(U()).set, b = set.bullpen, out = [];
    set.rotation.forEach((id, i) => out.push({ g: '선발 로테이션', l: `${i + 1}선발`, k: 'rot', i, id }));
    out.push({ g: '불펜', l: '마무리', k: 'close', i: 0, id: b.closer });
    b.setup.forEach((id, i) => out.push({ g: '불펜', l: `셋업 ${i + 1}`, k: 'setup', i, id }));
    b.middle.forEach((id, i) => out.push({ g: '불펜', l: `중간 ${i + 1}`, k: 'mid', i, id }));
    b.long.forEach((id, i) => out.push({ g: '불펜', l: `롱릴리프 ${i + 1}`, k: 'long', i, id }));
    return out;
  }
  function screenPitching() { const pol = L.policy().pitch; return screenPitching0() + `<div class="card">${foldGroup('pol_pitch', '투수 운용 방침 · 경기 계획', pol === 'save' ? '아끼기' : pol === 'push' ? '밀어붙이기' : '보통', policyCard('pitch'), false)}</div>`; }   // 요약(로테이션·불펜) 먼저, 방침은 접어서
  function screenPitching0() {
    const set = L.team(U()).set, A = L.pitchers(U(), true), slots = pitchSlots(), S = L.S, nextI = set.rotIdx % set.rotation.length, sel = ui.sel && ui.sel.kind === 'p' ? ui.sel : null;
    const label = {}; slots.forEach(s => { label[s.id] = s.l; });
    const nxs = S.phase !== 'offseason' && L.rotNextStarts ? L.rotNextStarts(14) : {}, nx1 = S.phase !== 'offseason' && L._myNext ? L._myNext(1)[0] : null, firstId = nx1 ? Object.keys(nxs).find(id => nxs[id] === nx1.d) || null : null;
    const rows = slots.map(s => { const p = P(s.id); if (!p) return ''; const isSel = sel && sel.k === s.k && sel.i === s.i;
      return `<tr class="click pslot ${isSel ? 'sel' : ''}" data-act="pTap" data-a="${s.k}:${s.i}"><td class="l small muted">${s.l}</td><td class="l"><b>${esc(p.ko)}</b>${s.k === 'rot' && (firstId ? s.id === firstId : s.i === nextI) ? ' <span class="chip in" title="다음 선발">다음</span>' : ''}${statusMini(p)}</td><td>${ovrChip(L.ovr(p))}</td><td class="l">${gauge(p)}</td><td class="l small hm">${pitLine(p.id)}</td></tr>`; }).join('');
    const cur = sel ? slots.find(s => s.k === sel.k && s.i === sel.i) : null;
    const cands = A.slice().sort((x, y) => L.restInfo(y).left - L.restInfo(x).left || L.ovr(y) - L.ovr(x));
    const candRows = cands.map(q => `<tr class="click" data-act="pAssign" data-a="${q.id}"><td class="l"><b>${esc(q.ko)}</b><span class="muted small"> ${q.role === 'SP' ? '선발' : '구원'}${label[q.id] ? '·' + label[q.id] : ''}</span></td><td>${ovrChip(L.ovr(q))}</td><td class="l">${gauge(q)}</td><td class="l small hm">${pitLine(q.id)}</td></tr>`).join('');
    const spCards = S.phase === 'offseason' ? '' : `<div class="card"><h2>선발 로테이션 <span class="muted small">다음 등판은 순번·4일 휴식 규칙으로 계산</span></h2><div class="spcards">${set.rotation.map((id, i) => { const p = P(id); if (!p) return ''; const r = L.restInfo(p), nd = nxs[id], rest = p.lastStart === undefined || p.lastStart < 0 ? null : S.day - p.lastStart;
      return `<div class="spc ${id === firstId ? 'on' : ''}"><div class="row" style="gap:6px"><span class="muted small">${i + 1}선발</span><button class="lnk" data-act="player" data-a="${id}"><b>${esc(p.ko)}</b></button><span class="sp"></span>${ovrChip(L.ovr(p))}</div>${gauge(p)}<div class="small"><span class="muted">다음 등판</span> <b>${nd !== undefined ? L.dateStr(nd) + (nd === S.day ? ' (오늘)' : '') : '2주 안 없음'}</b>${rest !== null ? ` <span class="muted">· 지난 등판 뒤 ${rest}일</span>` : ''}</div><div class="small muted">${pitLine(id)}</div>${id === firstId ? `<button class="sm" data-act="skipStart" style="margin-top:6px">다음 등판 거르기</button>` : ''}</div>`; }).join('')}</div></div>`;
    return spCards + `<div class="card"><div class="row"><h2>투수진 운용</h2><span class="sp"></span><button data-act="autoPitch">자동 설정</button></div>
      <p class="small muted" style="margin:0 0 8px">자리를 누른 뒤 후보를 누르면 바뀝니다(다른 자리의 투수를 고르면 서로 맞바꿈). 선발은 로테이션 순서대로 등판하고 4일 이상 쉬어야 합니다. 불펜은 마무리(세이브 상황)·셋업(7~8회 박빙)·롱릴리프(큰 점수 차)·중간 순으로 투입되며, 체력이 낮은 투수는 쉬어야 합니다. 경기 중에는 직접 교체할 수 있습니다.</p>
      <div class="tablewrap"><table class="rost lu"><thead><tr><th class="l">역할</th><th class="l">선수</th><th>OVR</th><th class="l">체력·등판</th><th class="l hm">올 시즌</th></tr></thead><tbody>${rows}</tbody></table></div></div>
      ${sel ? `<div class="card selcard"><div class="row"><h2 style="margin:0">${cur ? cur.l : ''} 후보</h2><span class="sp"></span><button class="sm" data-act="selClear">선택 취소</button></div><div class="small muted">체력이 많은 투수부터 보여줍니다. 누르면 ${cur ? esc(P(cur.id).ko) : ''}와 바뀝니다.</div><div class="tablewrap"><table class="rost lu"><tbody>${candRows}</tbody></table></div></div>` : '<div class="small muted">자리를 눌러 선수를 바꾸세요.</div>'}${S.phase !== 'offseason' && L.myPenUse ? penCard(L.myPenUse(), 'medical') : ''}`;
  }

  /* 일정 달력(월간, FM식): 날짜 칸 = 상대·결과·리그 일정, 옆 패널 = 그날 상세 + '이 날 경기 전까지 진행' */
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  /* ---------------- 상대 전력분석(oppscout.js): 폰 = 홈 브리핑(A) + 3연전 보드(C), 태블릿·PC = 탭형 리포트(B) ---------------- */
  const HC2 = { L: '좌', R: '우', S: '양' }, o3 = v => L.oppOps3(v);
  const oHand = h => h ? `<span class="chip oh${h}">${HC2[h] || h}</span>` : '';
  const oName = x => x ? `<button class="lnk" data-act="player" data-a="${x.id}">${esc(x.ko)}</button>` : '-';
  const oScope = g => g.scope === 'fixed' ? '<span class="chip in" title="다음 경기 선발은 KBO처럼 전날 발표됩니다. 당일 부상·말소가 생기면 바뀔 수 있습니다">발표</span>' : g.scope === 'pred' ? '<span class="chip" title="상대 로테이션 순서·휴식일로 계산한 예상. 부상·트레이드·1군 변동이 생기면 빗나갈 수 있습니다">예상</span>' : '<span class="chip ghost" title="스카우팅·데이터 센터 투자 단계를 올리면 더 앞 경기까지 예상합니다">범위 밖</span>';
  const oDots = r => `<span class="oacc" title="분석 범위: 다음 ${r.scope}경기 선발까지 (스카우팅·데이터 센터 ${r.lv}단계 — 1단계 2경기, 3단계 3경기)">${[1, 2, 3].map(i => `<i class="${i <= r.scope ? 'on' : ''}"></i>`).join('')}</span>`;
  const oAccT = r => r.acc.n ? `올해 선발 예상 적중 ${r.acc.hit}/${r.acc.n} (${Math.round(r.acc.hit / r.acc.n * 100)}%)` : '적중 기록은 경기가 진행되면 쌓입니다';
  const oDay = g => `${L.dateStr(g.d)}${g.today ? ' · 오늘' : ''}`;
  const oSp = s => s ? `${oHand(s.hand)} ${oName(s)} <span class="small muted">${s.ra9 !== null ? '실점률 ' + s.ra9.toFixed(2) : 'OVR ' + s.ovr}${s.ipgs ? ' · ' + s.ipgs + '이닝/선발' : ''}${s.restAt !== null && s.restAt !== undefined ? ' · ' + s.restAt + '일 휴식' : ''}</span>` : '<span class="muted small">-</span>';
  const oL10 = a => `<span class="otl">${a.map(x => `<i class="${x === 'W' ? 'w' : x === 'L' ? 'x' : 'd'}">${x === 'W' ? '승' : x === 'L' ? '패' : '무'}</i>`).join('')}</span>`;
  function oppPoints(r) {   // 핵심 포인트: 모두 계산된 값에서만
    const out = [], g0 = r.series.games[0], m0 = r.match[0];
    if (r.penOut.length) out.push(`상대 구원 ${r.penOut.slice(0, 3).map(x => esc(x.ko)).join('·')} 피로 누적 → <b>${g0.today ? '오늘' : '1차전'} 등판 불가</b>(피로 35 이상은 등판하지 않음)`);
    if (g0.opp && m0) { const bad = m0.rows.filter(x => x.plat === 'bad').length, good = m0.rows.filter(x => x.plat === 'good').length; out.push(`${g0.today ? '오늘' : '1차전'} 상대 ${HC2[g0.opp.hand] || ''}투 ${esc(g0.opp.ko)} — 우리 타자 상성 유리 ${good}명 · 불리 ${bad}명`); }
    if (m0 && m0.swaps.length) out.push(`추천 교체 ${m0.swaps.length}명: ${m0.swaps.map(s => `${esc(s.out.ko)} → <b>${esc(s.in.ko)}</b>`).join(', ')} <span class="muted">(경기당 득점 +${m0.gain.toFixed(2)} 예상)</span>`);
    const hot = r.lineup.filter(x => x.trend === 'up').slice(0, 2); if (hot.length) out.push(`최근 10경기 타격이 좋은 타자: ${hot.map(x => `${esc(x.ko)} ${o3(x.r10.avg)}`).join(', ')} <span class="muted">(기록 — 엔진에 흐름 효과는 없음)</span>`);
    const pf = r.park; if (pf && pf.hr >= 1.08) out.push(`${esc(park(r.team.park))}: 타자 친화(홈런 ${pf.hr.toFixed(2)})`); else if (pf && pf.hr <= 0.85) out.push(`${esc(park(r.team.park))}: 투수 친화(홈런 ${pf.hr.toFixed(2)})`);
    return out;
  }
  const oppSpTable = r => `<div class="tablewrap"><table class="otab"><thead><tr><th class="l">날짜</th><th class="l">상대 선발</th><th class="l"></th><th class="l">우리 선발</th></tr></thead><tbody>${r.series.games.map(g => `<tr><td class="l">${oDay(g)}</td><td class="l">${g.scope === 'out' ? '<span class="muted small">분석 범위 밖</span>' : oSp(g.opp)}</td><td class="l">${oScope(g)}</td><td class="l">${oSp(g.mine)}</td></tr>`).join('')}</tbody></table></div>`;
  const oTrend = x => x.trend === 'up' ? '<span class="chip bad" title="최근 10경기 타율이 시즌보다 .060 이상 높음(기록)">▲</span>' : x.trend === 'down' ? '<span class="chip in" title="최근 10경기 타율이 시즌보다 .060 이상 낮음(기록)">▼</span>' : '';
  const oppLineupTable = (r, n) => `<div class="tablewrap"><table class="otab"><thead><tr><th class="l">타자</th><th title="엔진의 출전 비중">출전</th><th>OPS</th><th title="엔진 상성 기준 리그 평균 좌투 상대 예상 OPS">vs좌</th><th title="엔진 상성 기준 리그 평균 우투 상대 예상 OPS">vs우</th><th>최근10 타율</th></tr></thead><tbody>${r.lineup.slice(0, n).map(x => { const lo = x.vsL !== null && x.vsR !== null && x.vsL < x.vsR - 0.05 ? 'L' : x.vsR !== null && x.vsL !== null && x.vsR < x.vsL - 0.05 ? 'R' : ''; return `<tr><td class="l">${oHand(x.hand)} ${oName(x)} <span class="muted small">${esc(posName[x.pos] || x.pos || '')}</span></td><td>${x.pr}%</td><td>${o3(x.ops)}</td><td class="${lo === 'L' ? 'neg' : ''}">${o3(x.vsL)}</td><td class="${lo === 'R' ? 'neg' : ''}">${o3(x.vsR)}</td><td>${x.r10 ? o3(x.r10.avg) : '-'} ${oTrend(x)}</td></tr>`; }).join('')}</tbody></table></div><div class="small muted" style="margin-top:4px">상대 주전 ${r.hands.L + r.hands.R + r.hands.S}명: 좌타 ${r.hands.L} · 우타 ${r.hands.R}${r.hands.S ? ' · 양타 ' + r.hands.S : ''}. 빨간 값 = 그 타자가 약한 투수 손(좌우 차 .050 이상).</div>`;
  const oFat = f => f >= 35 ? 'c3' : f >= 25 ? 'c2' : f > 0 ? 'c1' : 'c0';
  const oppPenTable = (r, n) => `<div class="tablewrap"><table class="otab oheat"><thead><tr><th class="l">구원</th><th title="엔진이 구원을 고르는 가중치(구원 이닝 비중)">비중</th><th title="최근 3일 잡은 아웃 수">3일 전</th><th>2일 전</th><th>어제</th><th>피로</th>${r.series.games.map((g, k) => `<th>${k + 1}차전</th>`).join('')}</tr></thead><tbody>${r.pen.slice(0, n).map(x => `<tr><td class="l">${oHand(x.hand)} ${oName(x)}</td><td>${x.share}%</td>${x.days3.map(o => `<td class="${o ? (o >= 4 ? 'c2' : 'c1') : 'c0'}">${o ? o + '아웃' : '-'}</td>`).join('')}<td class="${oFat(x.fat)}">${x.fat}</td>${x.avail.map((a, k) => `<td>${a ? '<span class="pos">가능</span>' : '<span class="neg">불가</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="small muted" style="margin-top:4px">피로 35 이상 구원은 등판하지 않습니다(우리 팀과 같은 규칙). 2차전부터는 그 사이 추가 등판이 없다고 가정한 회복치(하루 8)입니다. ⚠ 상대 구원은 마무리·필승조 구분 없이 비중대로 나옵니다.</div>`;
  const oPlat = p => p === 'good' ? '<span class="chip in">유리</span>' : p === 'bad' ? '<span class="chip bad">불리</span>' : '<span class="chip ghost">보통</span>';
  function oppMatch(r, k, compact) {
    const g = r.series.games[k], m = r.match[k]; if (!g) return ''; if (!g.opp || !m) return `<div class="small muted">${g.scope === 'out' ? '분석 범위 밖 경기입니다 — 선발이 예상되면 매치업이 계산됩니다.' : '상대 선발이 정해지지 않아 매치업을 계산할 수 없습니다.'}</div>`;
    const sw = m.swaps.length ? `<div class="oswap">${m.swaps.map(s => `<div><span class="neg">− ${esc(s.out.ko)} <span class="small">${o3(s.out.exp)}</span></span> → <span class="pos">+ ${esc(s.in.ko)} <span class="small">${o3(s.in.exp)}</span></span> <span class="small muted">${esc(posName[s.pos] || s.pos)} · +${s.gain.toFixed(2)}점</span></div>`).join('')}</div>` : '<div class="small muted">현재 라인업이 이 선발 상대로 가장 낫습니다(경기당 0.05점 이상 나은 교체 없음).</div>';
    const btn = m.canApply ? `<button class="primary sm" data-act="oppApply">오늘 경기에 추천 라인업 적용</button>` : m.swaps.length && !g.today ? '<span class="small muted">적용은 경기 당일에 할 수 있습니다.</span>' : '';
    const rows = compact ? '' : `<div class="tablewrap" style="margin-top:6px"><table class="otab"><thead><tr><th class="l">우리 타자</th><th>시즌 OPS</th><th title="이 선발 상대 엔진 예상 OPS">이 선발 상대</th><th class="l">상성</th></tr></thead><tbody>${m.rows.map(x => `<tr><td class="l">${oHand(x.hand)} ${oName(x)} <span class="muted small">${esc(posName[x.pos] || x.pos)}</span></td><td>${o3(x.ops)}</td><td>${o3(x.exp)}</td><td class="l">${oPlat(x.plat)}</td></tr>`).join('')}</tbody></table></div>`;
    return `<div class="small"><b>${oDay(g)}</b> 상대 ${oSp(g.opp)}</div>${rows}<div style="margin-top:6px"><b class="small">추천 교체</b>${sw}</div><div style="margin-top:6px">${btn}</div>`;
  }
  const oppAcc = r => { const a = r.acc; return `<div class="small">${oAccT(r)}</div><div class="small muted" style="margin-top:2px">${a.by.map((x, k) => x.n ? `${k ? k + 1 + '경기 앞' : '다음 경기'} ${x.hit}/${x.n}` : '').filter(Boolean).join(' · ')}</div>${a.last.length ? `<div class="tablewrap" style="margin-top:6px"><table class="otab"><thead><tr><th class="l">날짜</th><th class="l">상대</th><th class="l">예상</th><th class="l">실제</th><th></th></tr></thead><tbody>${a.last.slice().reverse().map(x => `<tr><td class="l">${L.dateStr(x.d)}</td><td class="l">${KO[x.opp] || ''}</td><td class="l">${x.pred && P(x.pred) ? esc(P(x.pred).ko) : '미정'}</td><td class="l">${P(x.act) ? esc(P(x.act).ko) : '-'}</td><td>${x.pred === x.act ? '<span class="pos">적중</span>' : '<span class="neg">빗나감</span>'}</td></tr>`).join('')}</tbody></table></div>` : ''}<div class="small muted" style="margin-top:4px">처음 예상한 선발과 실제 선발을 비교합니다. 빗나감은 부상·말소·트레이드로 로테이션이 바뀐 경우입니다.</div>`; };
  const oppHead = r => { const t = r.team; return `<div class="row" style="gap:8px;align-items:center">${logo(t.opp, 32)}<div><b style="font-size:16px">${KO[t.opp]}</b> <span class="small muted">${t.rank}위 · ${t.w}승 ${t.l}패${t.d ? ' ' + t.d + '무' : ''} · 우리와 ${t.gb === 0 ? '같은 승률' : Math.abs(t.gb).toFixed(1) + '경기 ' + (t.gb > 0 ? '앞섬' : '뒤짐')}</span><div class="small muted">${r.series.home ? '홈' : '원정'} ${r.series.n}연전 · 맞대결 ${t.h2h[0]}승 ${t.h2h[1]}패${t.h2h[2] ? ' ' + t.h2h[2] + '무' : ''} · 득점 ${t.rsRank}위 · 실점 적은 순 ${t.raRank}위</div></div></div><div class="row small" style="margin-top:6px;gap:6px">${oL10(t.last)}<span class="muted">최근 10경기</span><span class="sp"></span><span class="muted">분석 정확도</span>${oDots(r)}</div>`; };
  /* A: 폰 홈 브리핑 */
  function oppBrief() {
    const r = L.oppReport(); if (!r) return ''; const pts = oppPoints(r);
    return `<div class="card fmp dnarrow obrief"><h3>${KO[r.team.opp]} ${r.series.n}연전 전력분석 <span class="muted">${oDots(r)}</span></h3>${oppHead(r)}
      <div class="osec"><b>① 선발</b>${oppSpTable(r)}</div>
      ${pts.length ? `<div class="osec"><b>핵심 포인트</b><div class="small">${pts.map(x => '• ' + x).join('<br>')}</div></div>` : ''}
      <div class="osec"><b>② 상대 타선</b>${oppLineupTable(r, 5)}</div>
      <div class="osec"><b>③ 상대 불펜</b>${oppPenTable(r, 5)}</div>
      <div class="osec"><b>④ 매치업 · ${r.series.games[0].today ? '오늘' : '1차전'}</b>${oppMatch(r, 0, true)}</div>
      <div class="osec"><b>⑤ 적중 기록</b><div class="small">${oAccT(r)}</div></div>
      <div class="row" style="margin-top:8px;gap:6px"><button class="primary sm" data-act="go" data-a="opp">3연전 매치업 보드 ›</button></div></div>`;
  }
  /* C: 폰 3연전 보드 */
  function oppBoard(r) {
    const days = r.series.games.map((g, k) => `<div class="card oday"><div class="row"><b>${k + 1}차전 · ${oDay(g)}</b><span class="sp"></span>${oScope(g)}</div>
      <div class="ovs"><div>${g.scope === 'out' ? '<span class="muted small">분석 범위 밖</span>' : oSp(g.opp)}</div><div class="muted small">vs</div><div>${oSp(g.mine)}</div></div>${oppMatch(r, k, false)}</div>`).join('');
    return `<div class="card">${oppHead(r)}</div>${days}<div class="card"><h2>상대 불펜 피로</h2>${oppPenTable(r, 8)}</div><div class="card"><h2>상대 타선 · 최근 흐름</h2>${oppLineupTable(r, 10)}</div><div class="card"><h2>적중 기록</h2>${oppAcc(r)}</div>`;
  }
  /* B: 태블릿·PC 탭형 리포트 */
  const OTABS = [['sum', '요약'], ['sp', '선발'], ['bat', '타선'], ['pen', '불펜'], ['match', '매치업'], ['acc', '적중 기록']];
  function oppWide(r) {
    const tab = OTABS.some(x => x[0] === ui.oppTab) ? ui.oppTab : 'sum', k = Math.min(ui.oppK || 0, r.series.games.length - 1), pts = oppPoints(r);
    const days = `<div class="odays">${r.series.games.map((g, i) => `<div class="oday2"><div class="row small"><b>${i + 1}차전 ${oDay(g)}</b><span class="sp"></span>${oScope(g)}</div><div class="small" style="margin-top:4px">${g.scope === 'out' ? '<span class="muted">분석 범위 밖</span>' : oSp(g.opp)}</div><div class="small muted">우리 ${g.mine ? esc(g.mine.ko) : '-'}</div></div>`).join('')}</div>`;
    const body = tab === 'sum' ? `${days}<div class="card" style="margin-top:10px"><h3>핵심 포인트 <span class="muted">— 모두 기록·엔진 값에서 계산</span></h3><div class="small">${pts.length ? pts.map(x => '• ' + x).join('<br>') : '<span class="muted">특별히 짚을 점이 없습니다.</span>'}</div>${r.match[0] && r.match[0].canApply ? '<div style="margin-top:8px"><button class="primary sm" data-act="oppApply">오늘 경기에 추천 라인업 적용</button></div>' : ''}</div>`
      : tab === 'sp' ? oppSpTable(r) + '<div class="small muted" style="margin-top:6px">상대 구단도 로테이션 순서대로, 4일 이상 쉰 투수가 선발로 나옵니다(우리 팀과 같은 규칙). 다음 경기 선발은 발표되고, 그 뒤 경기는 분석 범위 안에서 예상합니다.</div>'
      : tab === 'bat' ? oppLineupTable(r, 10) : tab === 'pen' ? oppPenTable(r, 10)
      : tab === 'match' ? `<div class="row" style="gap:6px;margin-bottom:8px">${r.series.games.map((g, i) => `<button class="sm ${i === k ? 'primary' : ''}" data-act="oppK" data-a="${i}">${i + 1}차전</button>`).join('')}</div>${oppMatch(r, k, false)}` : oppAcc(r);
    return `<div class="card"><div class="otabs">${OTABS.map(([a, n]) => `<button class="${tab === a ? 'on' : ''}" data-act="oppTab" data-a="${a}">${n}</button>`).join('')}</div>
      <div class="oside"><div><div class="card osoft">${oppHead(r)}</div><div class="card osoft"><div class="small muted">분석 정확도</div><div class="small">${oDots(r)} 다음 ${r.scope}경기 선발까지 · 스카우팅·데이터 센터 ${r.lv}단계</div><div class="small" style="margin-top:4px">${oAccT(r)}</div>${r.scope < 3 ? `<div class="small muted" style="margin-top:4px">${r.scope < 2 ? '1단계' : '3단계'}로 올리면 ${r.scope + 1}경기 앞까지 예상합니다.</div>` : ''}</div></div><div>${body}</div></div></div>`;
  }
  function screenOpp() {
    const r = L.oppReport(); if (!r) return `<div class="card"><h2>전력분석</h2><div class="small muted">정규시즌 경기 일정이 있을 때 다음 상대를 분석합니다.</div></div>`;
    return `<div class="dwide">${oppWide(r)}</div><div class="dnarrow">${oppBoard(r)}</div>`;
  }
  function calendarCard() {
    const S = L.S, rg = L.calRange(); if (!rg.length) return '';
    const td = L.calToday(), cur = ui.calYM && rg.some(x => x.y === ui.calYM.y && x.m === ui.calYM.m) ? ui.calYM : (td ? { y: td.y, m: td.m } : rg[0]), M = L.calMonth(cur.y, cur.m), ix = rg.findIndex(x => x.y === cur.y && x.m === cur.m);
    const inMonth = d => M.cells.some(c => c.d === d), selD = ui.calSel !== undefined && ui.calSel !== null && inMonth(ui.calSel) ? ui.calSel : (td && inMonth(td.d) ? td.d : (M.cells.find(c => c.game) || {}).d);
    const me = L.standings().find(x => x.team === U()), mt = { rain: '순연 경기', op: '개막', as: '올스타 휴식기 →', dl: '트레이드 마감', sep: '확대 엔트리', dr: '신인 드래프트', end: '정규시즌 종료' };
    const res = g => !g.res ? '' : g.res.my > g.res.op ? `<span class="pos">승 ${g.res.my}-${g.res.op}</span>` : g.res.my < g.res.op ? `<span class="neg">패 ${g.res.my}-${g.res.op}</span>` : `<span class="muted">무 ${g.res.my}-${g.res.op}</span>`;
    const cell = c => { const g = c.game, cls = `cal-c${c.d === null || !g ? ' off' : ''}${c.today ? ' today' : ''}${c.d !== null && c.d === selD ? ' sel' : ''}${g && g.res ? (g.res.my > g.res.op ? ' w' : g.res.my < g.res.op ? ' l' : '') : ''}`;
      const inner = `<span class="cal-n">${c.dd}<i>${DOW[c.dow]}</i></span>${g ? `<span class="cal-o">${g.home ? 'vs' : '@'} ${logo(g.opp, 14)}<b>${esc(KO[g.opp])}</b></span><span class="cal-r">${g.res ? res(g) : c.today ? '<span class="cal-td">오늘</span>' : '<span class="muted">예정</span>'}</span>` : `<span class="cal-r muted">${esc(c.off || '')}</span>`}${c.marks.length ? `<span class="cal-ev">${c.marks.map(x => esc(mt[x.k] || x.t)).join(' · ')}</span>` : ''}`;
      return c.d !== null ? `<button class="${cls}" data-act="calSel" data-a="${c.d}">${inner}</button>` : `<div class="${cls}">${inner}</div>`; };
    const grid = `${['월', '화', '수', '목', '금', '토', '일'].map(x => `<div class="cal-h">${x}</div>`).join('')}${'<div></div>'.repeat(M.lead)}${M.cells.map(cell).join('')}`;
    const x = L.calDay(selD), regular = L.calLive(), faO = S.faMkt && !S.faMkt.closed;
    let side = '<div class="small muted">날짜를 누르면 그날 일정을 봅니다.</div>';
    if (x) { const g = x.game;
      side = `<h3>${x.m}월 ${x.dd}일 (${DOW[x.dow]})</h3>${g ? `<div class="cal-big">${g.home ? 'vs' : '@'} ${teamTag(g.opp)} <span class="small muted">${g.home ? '홈' : '원정'} · ${esc(park(g.home ? U() : g.opp))}</span></div>
        <div class="small" style="margin-top:4px">${x.series.n > 1 ? `${x.series.n}연전 중 ${x.series.k}번째 경기` : '단일 경기'} · ${esc(KO[g.opp])} 상대 시즌 전적 <b>${x.h2h.w}승 ${x.h2h.l}패${x.h2h.t ? ' ' + x.h2h.t + '무' : ''}</b></div>
        ${x.opp ? `<div class="small muted">${esc(KO[g.opp])} 현재 ${x.opp.rank}위 · ${x.opp.w}승 ${x.opp.l}패${x.opp.d ? ' ' + x.opp.d + '무' : ''}</div>` : ''}
        ${g.res ? `<div style="margin-top:8px;font-size:16px"><b>${res(g)}</b></div>` : ''}` : '<div class="small muted">우리 경기가 없는 날입니다.</div>'}
        ${x.marks.length ? `<div class="cal-evs">${x.marks.map(m => `📌 ${esc(m.t)}`).join('<br>')}</div>` : ''}
        ${regular && x.ahead > 0 ? `<div class="small" style="margin-top:10px">오늘부터 <b>${x.ahead}경기일</b> 뒤 · 그 전에 우리 경기 ${x.gamesBefore}경기${x.passMarks.length ? `<br><span class="warn">가는 길에: ${x.passMarks.map(m => esc(m.t)).join(', ')}</span>` : ''}</div>
          <button class="primary" style="width:100%;margin-top:8px" data-act="calGo" data-a="${x.d}">이 날 경기 전까지 자동 진행 ▶▶</button><div class="small muted" style="margin-top:4px">그 사이 우리 경기 ${x.gamesBefore}경기는 현재 라인업·운영 설정대로 자동으로 치릅니다(직접 지휘 안 함). 결정이 필요한 새 소식이 오거나 드래프트 날이 끼어 있으면 그날 멈춥니다.</div>`
        : faO ? `<div class="small muted" style="margin-top:10px">지금은 FA 협상 기간(${L.faDateStr(S.faMkt.day)})입니다. FA 시장을 마감하면 개막과 함께 날짜가 진행됩니다.</div>`
        : regular && x.ahead === 0 ? `<div class="small" style="margin-top:10px"><b>오늘</b>입니다.</div><button class="sm" style="margin-top:6px" data-act="go" data-a="home">홈에서 경기 시작</button>` : ''}`; }
    return `<div class="card calcard"><div class="cal-hd"><button class="sm" data-act="calMove" data-a="${ix - 1}" ${ix <= 0 ? 'disabled' : ''} aria-label="이전 달">◀</button><h2>${cur.y}년 ${cur.m}월</h2><button class="sm" data-act="calMove" data-a="${ix + 1}" ${ix >= rg.length - 1 ? 'disabled' : ''} aria-label="다음 달">▶</button><span class="sp"></span><span class="small">${faO ? 'FA 협상 기간' : S.phase === 'offseason' ? '오프시즌' : S.phase === 'post' || S.phase === 'post_done' ? '포스트시즌' : me && me.w + me.l + me.d ? `${me.rank}위 · ${me.w}승 ${me.l}패${me.d ? ' ' + me.d + '무' : ''}` : ''}</span>${td ? `<button class="sm" data-act="calToday">오늘</button>` : ''}</div>
      ${faO ? `<div class="cal-note">오늘은 <b>${L.faDateStr(S.faMkt.day)}</b>(FA 협상 기간)입니다. 개막(${L.dateStr(0)})까지 ${L.faDaysLeft()}일 — 달력의 '오늘'은 개막 뒤부터 표시됩니다.</div>` : S.phase === 'offseason' ? `<div class="cal-note">오프시즌입니다. 지난 ${S.year} 정규시즌 일정·결과를 보여 줍니다.</div>` : ''}<div class="cal-body"><div><div class="cal-g">${grid}</div><div class="small muted" style="padding:0 10px 10px">금색 띠 = 리그 일정 · 굵은 테두리 = 오늘 · 칸을 누르면 오른쪽(휴대폰은 아래)에 상세</div></div><div class="cal-side">${side}</div></div></div>`;
  }
  function screenSchedule() {
    const S = L.S, mine = S.results.filter(r => r.home === U() || r.away === U()).slice().reverse();
    const pb = S.pbp || [], rows = mine.slice(0, 40).map(r => { const home = r.home === U(), opp = home ? r.away : r.home, my = home ? r.rh : r.ra, th = home ? r.ra : r.rh, w = my > th, t = my === th, pr = r.user ? L.pbpFind(r.day, r.home, r.away) : null;
      return `<tr><td class="l">${L.dateStr(r.day)}</td><td class="l"><span class="ha">${home ? '홈' : '원정'}</span>${teamTag(opp)}</td><td class="n"><b class="${t ? '' : w ? 'pos' : 'neg'}">${t ? '무' : w ? '승' : '패'}</b> ${my}:${th}</td><td class="l small muted">${r.user ? '직접 지휘/설정 반영' : ''}${pr ? ` <button class="sm" data-act="pbpView" data-a="${pb.indexOf(pr)}">📝 중계 기록</button>` : ''}</td></tr>`; }).join('');
    const pbPost = pb.map((r, i) => r.post && r.y === S.year ? `<button class="sm" data-act="pbpView" data-a="${i}">📝 ${esc(KO[r.away] || r.away)} ${r.ra}:${r.rh} ${esc(KO[r.home] || r.home)}</button>` : '').filter(Boolean).join(' ');
    const up = nextGames(10).map(g => `<tr><td class="l">${L.dateStr(g.day)}</td><td class="l"><span class="ha">${g.home === U() ? '홈' : '원정'}</span>${teamTag(g.home === U() ? g.away : g.home)}</td><td class="l small muted">${park(g.home)}${rainTag(g)}</td></tr>`).join('');
    return calendarCard() + `<div class="grid"><div class="card"><h2>최근 결과</h2>${pbPost ? `<div class="small" style="margin-bottom:6px">포스트시즌 중계 기록 ${pbPost}</div>` : ''}${rows ? `<div class="tablewrap"><table><tbody>${rows}</tbody></table></div>` : '<p class="muted">아직 치른 경기가 없습니다.</p>'}</div><div class="card"><h2>예정 경기</h2>${up ? `<div class="tablewrap"><table><tbody>${up}</tbody></table></div>` : '<p class="muted">남은 정규시즌 경기가 없습니다.</p>'}</div></div>`;
  }

  /* ---------------- 순위·기록 ---------------- */
  /* ---------------- 2군 ---------------- */
  const formOf = p => {   // 표시용 문구만 만들고 점수는 L.recentForm(단일 기준)
    const f = L.recentForm(p); if (!f) return null;
    return { n: f.n, ok: f.ok, need: f.need, score: f.score, txt: p.type === 'B' ? `${pct3(f.ab ? f.h / f.ab : 0)} (${f.ab}타수\u00a0${f.h}안타)` : `RA9 ${f.ra9.toFixed(2)} (${Math.floor(f.o / 3)}${f.o % 3 ? '.' + (f.o % 3) : ''}이닝 ${f.K}K)` };
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function farmRecs() {   // 유형별 1순위 추천만(L.callupList 기준)
    const out = []; for (const type of ['B', 'P']) { const c = L.callupList().find(x => x.type === type && x.rec); if (c) out.push({ up: { p: c.p, f: formOf(c.p), sc: c.sc }, down: c.down }); }
    return out;
  }
  /* FA 표시: 등급·보상 안내 */
  const gradeTip = { A: '보호선수 20명 외 1명 + 전년 연봉 200%, 또는 300%', B: '보호선수 25명 외 1명 + 전년 연봉 100%, 또는 200%', C: '보상선수 없이 전년 연봉 150%' };
  const faChip = p => { if (p.foreign) return `<span class="chip" title="외국인은 FA 제도 대상이 아닙니다(일반 3명 + 아시아쿼터 1명, 신규 상한 ${p.aq ? '2.8억' : '14억'})">${p.aq ? '아시아쿼터' : '외국인'}</span>`; const g = p.faInfo && p.faInfo.grade; return g ? `<span class="chip ${g === 'C' ? '' : 'in'}" title="${gradeTip[g]}">${g}등급 FA</span>` : '<span class="muted small">자유계약</span>'; };
  const faStatus = p => { if (p.foreign || !p.fa) return ''; if (L.faEligible(p)) return `<span class="chip in" title="FA 자격 취득(${p.fa.used ? '재취득' : p.fa.univ ? '대졸 7시즌' : '고졸 8시즌'})">FA 자격 · 예상 ${L.faGrade(p)}등급</span>`; return `<span class="chip" title="1군 등록 145일을 1시즌으로 계산합니다">FA 자격까지 약 ${L.faSeasonsLeft(p)}시즌</span>`; };
  const milText = p => `${Math.floor(p.milReturn / 12)}.${String(p.milReturn % 12 + 1).padStart(2, '0')}`;
  function milCard() {
    const S = L.S, mine = (S.mil || []).map(id => P(id)).filter(p => p && p.milTeam === U()).sort((a, b) => a.milReturn - b.milReturn), all = (S.mil || []).length;
    const out = `<div class="card"><h2>군 복무 (상무)</h2><div class="small muted">상무에서 뛰는 선수는 전역 월이 되면 원소속 구단 2군으로 돌아옵니다(복무 18개월). 복무 중에는 로스터에서 빠지고 연봉 상한 산정에서도 제외됩니다. 리그 전체 ${all}명.</div>${mine.length ? `<div class="tablewrap"><table><thead><tr><th class="l">선수</th><th class="l">포지션</th><th>나이</th><th>OVR</th><th>입대</th><th>전역 예정</th></tr></thead><tbody>${mine.map(p => `<tr class="click" data-act="player" data-a="${p.id}"><td class="l"><b>${esc(p.ko)}</b></td><td class="l">${pos(p)}</td><td class="n">${p.age}</td><td>${ovrChip(L.ovr(p))}</td><td class="n">${p.milFrom || '-'}</td><td class="n">${milText(p)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="small muted" style="margin-top:8px">우리 팀에서 상무에 가 있는 선수가 없습니다.</div>'}</div>`;
    return out + milPlanCard();
  }
  function milPlanCard() {   // 내 구단 병역 현황(사용자 제공 2026년 11월 말 목록 + 게임 안 입대·전역)
    if (!L.milSummary) return ''; const t = U(), c = L.milSummary(t), pend = L.players(t).filter(p => !p.foreign && p.mil && (p.mil.st === 'pending' || p.mil.st === 'sangmu27' || p.mil.st === 'apply')).sort((a, b) => b.age - a.age), al = L.milAllowance(t);
    const lab = { done: '필', ag: 'AG 혜택', serving: '복무 중', pending: '미필', apply: '상무 지원 중', sangmu27: '2027 상무 합격', unknown: '정보 없음' };
    return `<div class="card"><h2>병역 현황</h2><div class="chips">${Object.keys(lab).filter(k => c[k]).map(k => `<span class="chip ${k === 'pending' || k === 'sangmu27' ? 'warn' : k === 'unknown' ? '' : 'in'}">${lab[k]} ${c[k]}</span>`).join('')}</div>
      ${pend.length ? `<div class="tablewrap" style="margin-top:6px"><table><thead><tr><th class="l">미필 선수</th><th>나이</th><th>OVR</th><th class="l">메모</th></tr></thead><tbody>${pend.map(p => `<tr class="click" data-act="player" data-a="${p.id}"><td class="l"><b>${esc(p.ko)}</b></td><td class="n">${p.age}</td><td>${ovrChip(L.ovr(p))}</td><td class="l small">${p.mil.st === 'sangmu27' ? '2027년 3월 29일 상무 입대 예정' : p.mil.st === 'apply' ? '상무 지원 — 새 시즌 직전 발표' : p.age > 27 ? '상무 지원 나이 초과(⚠) — 현역만 가능' : p.age >= 26 ? '입대 시기 임박' : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <div class="small muted" style="margin-top:6px">24세 이상 미필 선수는 시즌이 끝나면 입대 계획(상무 지원·현역·미루기)을 정합니다. 상무는 연 2회(12월·3월 말) 선발하며, 연간 인원은 다음 1년 전역 예정 ±2명(상무 약 42명 이내), 지원자 중 최근 WAR 순입니다${L.S.milSel ? ` — 지난 선발: 지원 ${L.S.milSel.apps}명 중 ${L.S.milSel.win}명` : ''}. 복무 중인 선수의 군보류수당(규약 제62조 ④: 연봉 25%, 최대 0.12억): 올해 ${al}억. 병역 정보는 사용자 제공 2026년 11월 말 목록 기준이며, 목록에 없는 선수는 '정보 없음'으로 두고 입대 대상에서 뺍니다.</div></div>`;
  }
  /* 경쟁균형세 표시: 상위 40명 합계(신인·외국인 제외) / 상한 */
  function salCell(p) { const c = p.contract; return c.amort ? `${money(c.salary)}<div class="muted small wrapok">+ 계약금 ${c.amort}억/년 (총 ${c.bonus}억)</div>` : money(c.salary); }
  function cbtText(t) { const v = L.cbtPreview(t), fl = v.fl !== null ? ` · 하한 ${v.fl.toFixed(1)}` : ''; return `연봉(상위 40) ${v.pay} / 상한 ${v.cap.toFixed(1)}억${fl}${v.kind === 'over' ? ` ⚠ 초과 시 기금 ${v.fee.toFixed(1)}억` : v.kind === 'under' ? ` ⚠ 하한 미달 시 기금 ${v.fee.toFixed(1)}억` : ''}`; }
  /* 래리 버드 룰 안내: FA가 끝난 시점에 추천(보수 최고 자격 선수) 지정 내용을 알리고 확정·변경 */
  function excPromptCard() {
    const c = L.S.cbt, pr = c && c.excPrompt; if (!pr || !L.S.off) return ''; const t = U(), cur = P(c.exc[t]); if (!cur) return '';
    const el = L.players(t).filter(p => L.excEligible(p, t)).sort((a, b) => L.cbtVal(b) - L.cbtVal(a));
    return `<div class="card" style="border-color:var(--accent,#2a7)"><div class="row"><h2 style="margin:0">래리 버드 룰 — 예외 선수 지정 안내</h2></div>
      <div class="small" style="margin-top:6px">FA 계약이 모두 끝났습니다. 우리 구단 7시즌 이상 등록 선수 중 <b>보수가 가장 높은 ${esc(P(pr.id).ko)}</b>(${L.cbtVal(P(pr.id)).toFixed(1)}억 · 소속 ${P(pr.id).tn}시즌)${c.exc[t] === pr.id ? '을(를) 예외 선수로 지정했습니다' : '이(가) 추천되었으나 현재 ' + esc(cur.ko) + '(으)로 바꿔 두었습니다'}. 이 선수 보수의 <b>50%</b>가 경쟁균형세 산정에서 제외됩니다.</div>
      <div class="small muted" style="margin-top:4px">내년 경쟁균형세 산정액(상위 40명) ${pr.pay0} → <b>${L.cbtPay(t, true)}</b>억 · 상한 ${L.cbtCap(L.S.year + 1).toFixed(1)}억${pr.prev && pr.prev !== pr.id && P(pr.prev) ? ` · 기존 지정: ${esc(P(pr.prev).ko)}` : ''}</div>
      <div class="row" style="margin-top:8px;gap:8px;flex-wrap:wrap"><select data-sel="excprompt">${el.slice(0, 40).map(p => `<option value="${p.id}" ${c.exc[t] === p.id ? 'selected' : ''}>${esc(p.ko)} · ${L.cbtVal(p).toFixed(1)}억 · ${p.tn}시즌</option>`).join('')}</select><button class="primary" data-act="excConfirm">이 선수로 확정</button></div>
      <div class="small muted" style="margin-top:4px">확정하지 않아도 위 선수로 적용된 채 새 시즌이 시작됩니다.</div></div>`;
  }
  function cbtCard() {
    const S = L.S, rows = TEAMS.map(t => ({ t, v: L.cbtPreview(t), fee: (S.cbt.fees || {})[t] || 0 })).sort((a, b) => b.v.pay - a.v.pay), cap = rows[0].v.cap;
    const last = (S.cbt.log || []).filter(x => x.team === U()).slice(-3).reverse();
    const ex = L.cbtExc(U()), el = L.players(U()).filter(p => L.excEligible(p, U())).sort((a, b) => L.cbtVal(b) - L.cbtVal(a)), g = L.capGrowth();
    const capHtml = `<div class="setrow"><label class="row small" style="gap:6px;margin:0"><input type="checkbox" data-act="allowOver" ${S.cbt && S.cbt.allowOver ? 'checked' : ''}><b>상한 초과 영입 허용</b></label><span class="small muted">꺼짐이면 상한을 넘기는 FA 계약을 막습니다</span>${moreTip('기본 꺼짐 — 켜지 않으면 FA 영입으로 상위 40명 합계가 상한을 넘는 계약은 예산이 남아도 막힙니다. 1~2년 상한을 깨고 우승에 도전할 때만 켜세요.')}</div>`;
    const excHtml = `<div class="setrow"><div class="small"><b>래리 버드 룰</b> · 7시즌 이상 뛴 1명의 보수 50%를 합계에서 제외 — ${ex ? `현재 <b>${esc(ex.ko)}</b> ${(L.cbtVal(ex) / 2).toFixed(1)}억 제외${S.cbt.excManual && S.cbt.excManual[U()] ? '' : ' (자동)'}` : '지정 가능한 선수 없음'}</div>
      ${el.length ? `<div class="row" style="gap:6px;margin-top:4px"><select data-sel="excsel">${el.slice(0, 40).map(p => `<option value="${p.id}" ${ex && ex.id === p.id ? 'selected' : ''}>${esc(p.ko)} · ${L.cbtVal(p).toFixed(1)}억 · ${p.tn}시즌</option>`).join('')}</select><button class="sm" data-act="setExc">지정</button></div>` : ''}${moreTip(`우리 구단에 7시즌 이상 소속(등록)한 선수 1명을 지정하면 그 선수 보수(계약금·옵션 포함)의 50%가 상위 40명 합계에서 제외됩니다(KBO 2027~).${ex ? ` 현재 ${esc(ex.ko)}: 보수 ${L.cbtVal(ex).toFixed(1)}억 → ${(L.cbtVal(ex) / 2).toFixed(1)}억 제외, 소속 ${ex.tn}시즌.` : ''}`)}</div>
      <div class="setrow"><div class="row small" style="gap:6px;flex-wrap:wrap"><b>2029년~ 상한 인상률</b> <span class="muted">⚠ 가정</span><select data-sel="capg">${[0, 0.03, 0.05, 0.07].map(v => `<option value="${v}" ${Math.abs(g - v) < 1e-9 ? 'selected' : ''}>${v === 0 ? '동결' : '+' + Math.round(v * 100) + '%/년'}</option>`).join('')}</select><span class="muted">2029 ${L.cbtCap(2029).toFixed(1)}억 · 2032 ${L.cbtCap(2032).toFixed(1)}억</span></div>${moreTip('공식 확정은 2028년까지 매년 5% 인상입니다. 2029년 이후 상한·하한 인상률은 정해지지 않아 가정으로 고릅니다.')}</div>`;
    return `<div class="card"><h2>팀 연봉 현황 (경쟁균형세)</h2><div class="small muted">연봉 상위 40명 합계(신인·외국인 제외). 상한 ${cap.toFixed(1)}억 초과 시 초과분의 30%(2회 연속 50%, 3회 연속 100%)를 야구발전기금으로 내고, 3회 연속이면 다음 드래프트 1라운드 지명이 9단계 내려갑니다. 2027년부터 하한 ${L.cbtFloor(Math.max(2027, S.year)).toFixed(1)}억 미달 시에도 같은 비율로 납부합니다. 시즌 종료 시 정산합니다.</div>${capHtml}${excHtml}
      <div class="tablewrap"><table><thead><tr><th class="l">팀</th><th>상위 40 합계</th><th class="l">상한 대비</th><th>상태</th><th class="hm">누적 기금</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.t === U() ? 'me' : ''}"><td class="l">${teamTag(r.t)}</td><td class="n">${r.v.pay}</td><td class="l"><div class="bar"><i style="width:${Math.min(100, r.v.pay / cap * 100)}%"></i></div></td><td>${r.v.kind === 'over' ? '<span class="chip warn">초과</span>' : r.v.kind === 'under' ? '<span class="chip warn">하한 미달</span>' : '<span class="chip in">정상</span>'}</td><td class="n hm">${r.fee ? r.fee.toFixed(1) + '억' : '-'}</td></tr>`).join('')}</tbody></table></div>
      ${last.length ? `<div class="small muted">내 팀 정산 기록: ${last.map(x => `${x.year} ${x.pay}억 ${x.kind === 'over' ? `초과 ${x.n}회차 기금 ${x.fee}억${x.drop ? ' · 지명 9단계 하락' : ''}` : x.kind === 'under' ? `미달 ${x.n}회차 기금 ${x.fee}억` : '정상'}`).join(' / ')}</div>` : ''}</div>`;
  }
  function monthCard(me, mv) {
    const snap = me.snap || [], dead = (me.dead || []).filter(x => x.year >= L._finYear()), sg1 = x => (x >= 0 ? '+' : '') + f1(x);
    const tags = [me.evRev ? `스폰서·행사 수입 +${f1(me.evRev)}억` : '', me.evCost ? `팬 이벤트·행사 비용 −${f1(me.evCost)}억` : '', me.boardExtra ? `이사회 추가 예산 +${f1(me.boardExtra)}억` : '', L.deadNow(U()) ? `방출 위약금 −${f1(L.deadNow(U()))}억(올 시즌)` : '', me.promo && L.S.day < me.promo.until ? `팬 이벤트 진행 중(~${L.dateStr(me.promo.until)})` : ''].filter(Boolean);
    const rows = snap.map((s, i) => { const prev = i ? snap[i - 1].op : null; return `<tr><td class="l">${s.m}월</td><td class="n">${s.w}-${s.l}</td><td class="n">${s.rank}위</td><td class="n hm">${s.att.toLocaleString()}명</td><td class="n ${s.op >= 0 ? 'pos' : 'neg'}">${sg1(s.op)}억${prev !== null ? `<div class="small ${s.op - prev >= 0 ? 'pos' : 'neg'}">${s.op - prev >= 0 ? '▲' : '▼'}${f1(Math.abs(s.op - prev))}</div>` : ''}</td><td class="n hm">${f1(s.room)}억</td><td class="n hm">${f1(s.trust)}</td></tr>`; }).join('');
    return `<div class="card"><h2>시즌 중 재정 변화 (월말 기준)</h2><div class="small muted">성적(승률)·티켓 정책·이벤트·방출 위약금에 따라 시즌 예상 손익이 달라집니다. 지금 예상 손익 <b class="${mv.op >= 0 ? 'pos' : 'neg'}">${sg1(mv.op)}억</b>, 평균 관중 ${mv.att.toLocaleString()}명.</div>
      ${tags.length ? `<div class="row" style="margin:6px 0">${tags.map(t => `<span class="chip">${t}</span>`).join('')}</div>` : ''}
      ${rows ? `<div class="tablewrap"><table><thead><tr><th class="l">월</th><th>성적</th><th>순위</th><th class="hm">평균 관중</th><th>예상 손익</th><th class="hm">FA 여유</th><th class="hm">신뢰도</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted small">시즌이 시작되면 월별로 기록됩니다.</p>'}
      ${dead.length ? `<div class="small muted" style="margin-top:6px">방출 위약금: ${dead.map(x => `${esc(x.who)} ${x.year}년 ${f1(x.amt)}억`).join(' · ')}</div>` : ''}</div>`;
  }
  /* 재정이 게임에 주는 영향 한눈에: 예산 → FA·코치 여유 → 신뢰도 → 설득·허용 적자 */
  const legendChip = p => {   // 영구결번 후보 배지(한 구단 선수·구단 WAR 회색선 이상)
    if (!L.legendBound) return ''; const from = (p.faInfo && p.faInfo.from) || p.team, lb = L.legendBound(p, from); if (!lb) return '';
    return ` <span class="chip ${lb.tier === 'sure' ? 'ks' : 'in'}" title="${esc(KO[from] || '')}에서만 뛴 선수 · 구단 WAR ${lb.war.toFixed(1)} · 이적하면 후보에서 빠지고 원소속 팬 충성도가 크게 떨어집니다">영구결번 후보${lb.tier === 'sure' ? '(확실)' : ''} ${lb.war.toFixed(0)}</span>`;
  };
  function fanBaseCard() {   // 팬층 성장(L2): 골수·일반·신규 팬 지수(2026 = 100) — 인원(명)이 아니라 지수
    if (!L.finReady() || !L.fanInfo || L.S.fansOff) return ''; const fi = L.fanInfo(), tot = Math.max(1, fi.c + fi.g + fi.n), w = x => (x / tot * 100).toFixed(1);
    const h = fi.hist.slice(-8), rk = L.fanRanking(), myRk = rk.findIndex(x => x.me) + 1;
    const bar = `<div style="display:flex;height:14px;border-radius:7px;overflow:hidden;margin:8px 0 4px" role="img" aria-label="골수 ${fi.c} · 일반 ${fi.g} · 신규 ${fi.n}"><div style="width:${w(fi.c)}%;background:var(--brand)"></div><div style="width:${w(fi.g)}%;background:var(--accent)"></div><div style="width:${w(fi.n)}%;background:var(--gold)"></div></div>`;
    const leg = `<div class="small muted"><span style="color:var(--brand)">■</span> 골수 ${fi.c.toFixed(1)} · <span style="color:var(--accent)">■</span> 일반 ${fi.g.toFixed(1)} · <span style="color:var(--gold)">■</span> 신규 ${fi.n.toFixed(1)}</div>`;
    const trend = h.length ? `<div class="small" style="margin-top:6px">${h.map(x => `${x.y} <b>${x.size.toFixed(0)}</b>`).join(' → ')}</div>` : '<div class="small muted" style="margin-top:6px">첫 시즌 결산 뒤부터 추이가 쌓입니다.</div>';
    return `<div class="card"><h2>팬층</h2><div class="kpis"><div class="kpi"><div class="l">팬층 지수(2026 = 100)</div><div class="v">${fi.size.toFixed(1)}</div></div><div class="kpi"><div class="l">리그 순위</div><div class="v">${myRk}위</div></div><div class="kpi"><div class="l">기타 수입 보정</div><div class="v">×${fi.md.toFixed(3)}</div></div><div class="kpi"><div class="l">${fi.dark ? '암흑기' : '연속 가을야구'}</div><div class="v">${fi.dark ? fi.dark + '년' : fi.ps + '년'}</div></div></div>
      ${bar}${leg}${trend}
      <div style="margin-top:8px"><b class="small">팬 여론</b>${fi.voice.map(v => `<div class="small" style="margin-top:3px">· ${esc(v.txt)}</div>`).join('')}</div>
      ${fi.why.length ? `<div class="small muted" style="margin-top:6px">지난 결산: ${esc(fi.why.join(' · '))}</div>` : ''}
      ${fi.fr.length ? `<div class="small muted" style="margin-top:3px">프랜차이즈 스타: ${esc(fi.fr.join(', '))} — 떠나면 골수 팬이 빠집니다</div>` : ''}
      ${moreTip('팬층은 관중 수와 별개로 해마다 쌓이고 빠집니다(인원 자료가 없어 지수만 씁니다, 시작 구성 35/50/15는 모든 구단 같음). 가을야구·우승·우리 출신 스타는 새 팬을, 연속 가을야구·프랜차이즈 스타는 골수 팬을 늘리고, 암흑기·저조한 승률·입장권 가격 120% 이상·프랜차이즈 스타 이탈은 팬을 줄입니다. 골수 팬이 많으면 관중 수요가 덜 줄고(지금 감소폭 ×' + fi.prot.toFixed(2) + '), 신규 팬이 많으면 더 늘며(증가폭 ×' + fi.amp.toFixed(2) + '), 골수 팬 비중만큼 MD·기타 수입이 달라집니다. 모든 수치는 게임 설정입니다(ASSUMPTIONS.md).')}</div>`;
  }
  function fanCard() {   // 팬 충성도 지수: 영구결번 후보를 놓치면 하락 → 관중·MD 수입 감소
    if (!L.finReady() || !L.fanImpact) return ''; const t = U(), f = L.S.fin.teams[t], im = L.fanImpact(t), log = (f.flLog || []).slice(-3).reverse();
    if (im.fl >= 99.95 && !log.length) return '';
    return `<div class="card"><h2>팬 충성도</h2><div class="kpis"><div class="kpi"><div class="l">팬 충성도 지수</div><div class="v ${im.fl < 90 ? 'neg' : ''}">${im.fl.toFixed(0)}</div></div><div class="kpi"><div class="l">관중 감소</div><div class="v">${im.att ? '−' + Math.round(im.attPct * 100) + '%' : '없음'}</div></div><div class="kpi"><div class="l">연 수입 감소(예상)</div><div class="v ${im.total > 0 ? 'neg' : ''}">${im.total > 0 ? '−' + im.total.toFixed(1) + '억' : '없음'}</div></div></div>
      <div class="small muted" style="margin-top:6px">영구결번 후보를 FA·트레이드·방출로 놓치면 지수가 내려갑니다(평년 100). 지수가 낮으면 관중 수요가 줄고 MD·기타 수입이 줄어듭니다${im.total > 0 ? ` — 입장 −${im.gate.toFixed(1)}억, MD −${im.md.toFixed(1)}억(연)` : ''}. 해마다 격차의 25%씩 회복되고 우승하면 +3입니다(⚠ 가정).</div>
      ${log.length ? log.map(x => `<div class="small" style="margin-top:3px">${x.y} · <b>${esc(x.name)}</b> 놓침 → 지수 −${x.hit}</div>`).join('') : ''}</div>`;
  }
  /* 재정 흐름 폭포 그래프: 작년 매출 → 운영비 → 허용 적자 → (이사회 추가) → 예산 → 선수단 보수 → FA 여유자금. 아래 표와 같은 값(읽기 전용) */
  function finWaterfall(t) {
    const f = L.S.fin.teams[t], st = [['작년 매출', f.lastRev, 'up'], ['운영비', -f.opex, 'dn'], ['허용 적자', L.finAllowed(t), 'up']].concat(f.boardExtra ? [['이사회 추가', f.boardExtra, 'up']] : []);
    const budget = L.finBudget(t), pay = L.finPay(t), room = L.faRoom(t), capCut = L.finPayCap && !L.S.payCapOff ? Math.max(0, L.finBudgetBase(t) - L.finPayCap(t)) : 0; let run = 0; const bars = [];
    if (capCut > 0.05) { const i = st.findIndex(x => x[0] === '허용 적자'); st.splice(i + 1, 0, ['연봉 예산 한도', -capCut, 'dn']); }   /* 이사회 연봉 예산(A2)에 걸린 만큼 */
    for (const [l, v, k] of st) { bars.push({ l, a: run, b: run + v, k, v }); run += v; }
    bars.push({ l: '예산', a: 0, b: budget, k: 'tot', v: budget }); bars.push({ l: '선수단 보수', a: budget, b: budget - pay, k: 'dn', v: -pay }); bars.push({ l: 'FA 여유자금', a: 0, b: room, k: room >= 0 ? 'tot' : 'neg', v: room });
    const W = 360, H = 170, pl = 6, pr = 6, pt = 16, pb = 30, lo = Math.min(0, ...bars.map(x => Math.min(x.a, x.b))), hi = Math.max(...bars.map(x => Math.max(x.a, x.b))), Y = v => pt + (hi - v) / Math.max(1, hi - lo) * (H - pt - pb), bw = (W - pl - pr) / bars.length;
    const g = bars.map((x, i) => { const y1 = Y(Math.max(x.a, x.b)), y2 = Y(Math.min(x.a, x.b)), xx = pl + i * bw + bw * 0.15, w = bw * 0.7; return `<rect class="w-${x.k}" x="${xx.toFixed(1)}" y="${y1.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1, y2 - y1).toFixed(1)}" rx="2"><title>${x.l} ${x.v >= 0 ? '+' : ''}${f1(x.v)}억</title></rect><text class="wv" x="${(xx + w / 2).toFixed(1)}" y="${(y1 - 3).toFixed(1)}" text-anchor="middle">${x.v >= 0 && x.k !== 'tot' && x.k !== 'neg' ? '+' : ''}${Math.round(x.v)}</text>${(() => { const parts = x.l.split(' '), l1 = parts.length > 1 ? parts.slice(0, -1).join(' ') : x.l, l2 = parts.length > 1 ? parts[parts.length - 1] : ''; return `<text class="wl" x="${(xx + w / 2).toFixed(1)}" y="${H - 16}" text-anchor="middle">${l1}</text>${l2 ? `<text class="wl" x="${(xx + w / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle">${l2}</text>` : ''}`; })()}`; }).join('');
    return `<svg class="wfall" viewBox="0 0 ${W} ${H}" role="img" aria-label="재정 흐름: 작년 매출에서 FA 여유자금까지(억 원)"><line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" class="w0"/>${g}</svg>`;
  }
  function finImpactCard() {
    if (!L.finReady()) return '';
    const S = L.S, t = U(), f = S.fin.teams[t], v = L.finPreview(t), allowed = L.finAllowed(t), per10 = allowed / (0.5 + f.trust / 100) * 0.1, room = L.faRoom(t);
    const tier = f.trust >= 70 ? ['높음', 'pos', '이사회가 적자를 넉넉히 허용합니다. 대형 영입·코치 투자 여력이 큽니다.'] : f.trust >= 40 ? ['보통', '', '허용 적자가 중간입니다. 무리한 영입은 설득이 필요합니다.'] : ['낮음', 'neg', '허용 적자가 크게 줄어 FA·코치 영입이 막히고 설득 성공률도 낮습니다. 흑자·성적으로 신뢰를 회복하세요.'];
    const row = (l, x, note) => `<tr><td class="l">${l}</td><td class="n"><b>${x}</b></td><td class="l small muted">${note || ''}</td></tr>`;
    return `<div class="card"><h2>재정이 게임에 미치는 영향</h2><div class="small muted">핵심은 <b>FA 여유자금</b>입니다. 여유자금이 FA·코치 영입과 방출 위약금·보상금을 결정하고, 시즌 손익과 성적은 <b>이사회 신뢰도</b>를 바꿔 다음 시즌 예산(허용 적자)을 키우거나 줄입니다.</div>
      ${finWaterfall(t)}
      <div class="tablewrap"><table><tbody>
        ${row('① 작년 매출', f1(f.lastRev) + '억', '입장·광고·중계 등. 성적·티켓 가격·이벤트로 변동')}
        ${row('② 고정 운영비', '−' + f1(f.opex) + '억', '프런트·경기진행·구장 등(감사보고서 기준)')}
        ${row('③ 허용 적자(신뢰도 ' + f1(f.trust) + ' · ' + tier[0] + ')', '+' + f1(allowed) + '억', '신뢰도 +10 → 약 +' + f1(per10) + '억')}
        ${(() => { const base = L.finBudgetBase ? L.finBudgetBase(t) : 0, cap = L.finPayCap && !S.payCapOff ? L.finPayCap(t) : Infinity; return base > cap + 0.05 ? row('④ 이사회 연봉 예산 한도', '−' + f1(base - cap) + '억', `선수단 예산은 작년 매출 × ${(L.payCapRatio(t) * 100).toFixed(1)}%(리그 평균 비율 × 1.25 또는 우리 구단 시작 비율 × 1.1 중 큰 값) = ${f1(cap)}억까지`) : ''; })()}
        ${f.boardExtra ? row('⑤ 이사회 추가 예산', '+' + f1(f.boardExtra) + '억', '설득·중간 점검으로 승인') : ''}
        ${row('= 선수단 예산', f1(L.finBudget(t)) + '억', '여기서 선수단 보수를 뺀 금액이 FA 여유자금')}
        ${row('− 선수단 보수(연봉+계약금 상각+위약금·보상금)', '−' + f1(L.finPay(t)) + '억', [v.dead ? `방출 위약금 ${f1(v.dead)}억 포함` : '', f.payCut ? `무단이탈·정지 감액 ${f1(f.payCut)}억은 시즌 손익에만 반영` : '', (() => { const oi = L.fOptInfo ? L.fOptInfo(t) : null; return oi && oi.max > 0 ? `외국인 옵션 최대 ${f1(oi.max)}억 포함(예산은 최대치로 잡고, 시즌 손익은 미지급 예상 ${f1(oi.unpaid)}억을 뺌)` : ''; })()].filter(Boolean).join(' · '))}
        ${row('= FA 여유자금', `<span class="${room >= 0 ? 'pos' : 'neg'}">${room >= 0 ? '+' : ''}${f1(room)}억</span>`, '영입 가능액 · 부족하면 이사회 설득(확률은 신뢰도에 비례)')}
      </tbody></table></div>
      <div class="small" style="margin-top:6px"><b class="${tier[1]}">신뢰도 ${tier[0]}</b> — ${tier[2]}</div>
      <div class="small muted" style="margin-top:4px">시즌 종료 시 신뢰도 변화: 우승 +12 · 준우승 +6 · 가을야구 +3 · 하위권 −3~−6 · 약정 예산 안 +1 · 초과 −6 · 자체 수입 비중 상승 +1. 올 시즌 예상 손익(참고) ${v.op >= 0 ? '+' : ''}${f1(v.op)}억(방출·이벤트·상한 초과 기금 반영).</div></div>`;
  }
  function econCard() {
    const E = L.econ(), me = L.S.fin && L.S.fin.teams[U()], g = v => (v * 100).toFixed(2).replace(/\.?0+$/, '') + '%';
    const rows = [['객단가 인상', `연 ${g(E.price)}(잠실 LG·두산 2028~2031 ${g(E.priceJam)}, 2032 잠실돔 개장 +${g(E.jamJump)})`, '실측 2022~2026 연평균 +5.69%·2019~2026 +6.66%의 중간값, 잠실은 1~2층 위주 운영으로 둔화'], ['MD·기타 수입', `(1 + 관중 증가율) × (1 + ${E.mdK} × 객단가 인상률) − 1`, '관중·1인당 소비 증가에 연동(제공 프록시)'], ['모기업 광고·후원', `연 +${g(E.par)}`, '독립채산 가정(적자 보전형은 미구현)'], ['운영비', `연 +${g(E.cost)}`, '비용 쪽 가정(선수단운영비 +11.2%(2025)·연봉 +5% 수준)'], ['시장 연봉(계약 요구액)', `2028년부터 연 +${g(E.sal)}`, '경쟁균형세 상한 증액 5%와 같은 속도(제공: 연 +4.5~5.5%)'], ['중계권', '2027~2031 균등 분배 144억 고정', '실제 계약'], ['모기업 지원 자동 조정', '영업이익(포스트시즌 배당 제외)이 정규 매출의 3%를 넘으면 다음 시즌 모기업 광고·지원을 초과분의 50%만큼 감액, 못 미치면 같은 비율로 복원(기준 지원액의 30~100%)', '2025 감사보고서 10개 구단 영업이익 평균 약 35억(매출의 약 4.5%), 절반 가까이 적자 — 모기업이 적자를 메우고 흑자면 지원을 줄이는 구조(⚠ 계수는 게임 설정)']];
    return `<div class="card"><div class="row"><h2 style="margin:0">재정 성장 가정</h2><span class="chip warn">가정값</span><span class="sp"></span><button class="sm ${E.on ? 'primary' : ''}" data-act="econToggle" aria-pressed="${E.on}">${E.on ? '켜짐' : '꺼짐'}</button></div>
      <div class="small muted" style="margin:4px 0">${E.on ? '매 시즌이 끝날 때 다음 시즌의 객단가·수입·비용이 아래 비율로 올라갑니다. 예산(FA 여유자금) 기준 매출에도 확정된 성장분이 더해집니다.' : '꺼져 있어 객단가·광고·MD·운영비·시장 연봉이 매년 그대로입니다(이전 방식).'}${me ? ` 현재 객단가 ${Math.round(me.price * 1e8).toLocaleString()}원.` : ''}</div>
      <div class="tablewrap"><table><thead><tr><th class="l">항목</th><th class="l">가정</th><th class="l">근거</th></tr></thead><tbody>${rows.map(r => `<tr><td class="l">${r[0]}</td><td class="l">${esc(r[1])}</td><td class="l small muted">${esc(r[2])}</td></tr>`).join('')}</tbody></table></div></div>`;
  }
  /* 예산 약정·집행 평가·자체 수입 비중·추가 지원 요청(투자 심화 1-a) */
  /* U7 재정 한눈에: 월말 예상 손익 추이(실선) + 지금 예상(점선) · 수입/지출 2열 — 값은 모두 finPreview·월말 기록 그대로 */
  function finFlowCard(me, mv) {
    const f1 = x => (Math.round(x * 10) / 10).toFixed(1), sg = x => (x >= 0 ? '+' : '') + f1(x), snap = (me.snap || []).filter(s => s.op !== undefined);
    const pts = snap.map(s => ({ l: s.m + '월', v: s.op })), now = { l: '지금', v: Math.round(mv.op * 10) / 10 };
    let chart = '';
    if (pts.length) {
      const all = [...pts, now], W = 320, H = 120, px = 28, py = 14, vs = all.map(x => x.v), cross = Math.min(...vs) < 0 && Math.max(...vs) > 0, pad = Math.max(1, (Math.max(...vs) - Math.min(...vs)) * 0.25), lo = cross ? Math.min(...vs) : Math.min(...vs) - pad, hi = cross ? Math.max(...vs) : Math.max(...vs) + pad, rg = hi - lo || 1;
      const X = i => px + (W - 2 * px) * (all.length === 1 ? 0.5 : i / (all.length - 1)), Y = v => py + (H - 2 * py) * (1 - (v - lo) / rg);
      const solid = pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' '), k = pts.length - 1;
      chart = `<svg class="finflow" viewBox="0 0 ${W} ${H}" role="img" aria-label="월말 예상 영업이익 추이">${cross ? `<line x1="${px}" x2="${W - px}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" class="z"/>` : ''}<text x="2" y="${py + 3}" class="ax">${f1(hi)}</text><text x="2" y="${H - py - 8}" class="ax">${f1(lo)}</text><polyline points="${solid}" class="s"/><line x1="${X(k).toFixed(1)}" y1="${Y(pts[k].v).toFixed(1)}" x2="${X(k + 1).toFixed(1)}" y2="${Y(now.v).toFixed(1)}" class="d"/>${all.map((p, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="${i === all.length - 1 ? 4 : 3}" class="${i === all.length - 1 ? 'n' : 'p'}"><title>${p.l} ${sg(p.v)}억</title></circle><text x="${X(i).toFixed(1)}" y="${H - 1}" text-anchor="middle">${p.l}</text>`).join('')}<text x="${(X(all.length - 1) - 4).toFixed(1)}" y="${(Y(now.v) - 7).toFixed(1)}" text-anchor="end" class="nv">${sg(now.v)}억</text></svg>`;
    }
    const inc = [['입장', mv.gate], ['모기업·계열 광고·후원', mv.par], ['중계권 분배', mv.bc], ['MD·기타', mv.other], ['스폰서·행사', mv.ev]].filter(x => x[1]);
    const exp = [['선수단 보수', mv.pay], ['운영비', mv.opex], ['팬 이벤트·행사 비용', mv.evc], ['야구발전기금', mv.cbt]].filter(x => x[1]);
    const ti = inc.reduce((a, x) => a + x[1], 0), te = exp.reduce((a, x) => a + x[1], 0), mx = Math.max(ti, te) || 1;
    const col = (h, list, tot, cls) => `<div class="fcol"><div class="row small"><b>${h}</b><span class="sp"></span><b class="${cls}">${f1(tot)}억</b></div>${list.map(x => `<div class="fnb"><span class="small">${x[0]}</span><span class="small n">${f1(x[1])}</span><i class="${cls}" style="width:${(x[1] / mx * 100).toFixed(1)}%"></i></div>`).join('')}</div>`;
    return `<div class="card"><h2>손익 흐름 <span class="muted small">시즌 전체 환산 예상 영업이익(억 원) · 포스트시즌 수입 제외</span></h2>${chart || '<div class="small muted">시즌이 시작되면 월말마다 점이 찍힙니다. 지금 예상: <b>' + sg(now.v) + '억</b></div>'}${chart ? '<div class="small muted">실선 = 월말 기록 · 점선 = 지금 시점 예상(남은 홈 경기를 현재 관중으로 환산)</div>' : ''}
      <div class="fcols">${col('수입', inc, ti, 'pos')}${col('지출', exp, te, 'neg')}</div>${mv.optRef ? `<div class="small muted" style="margin-top:4px">선수단 보수에서 외국인 옵션 미지급 예상 <b>${f1(mv.optRef)}억</b>을 뺐습니다(시즌 중에는 절반 지급으로 보고, 결산 때 실제 WAR로 확정 — 아래 '외국인 옵션').</div>` : ''}<div class="small muted" style="margin-top:4px">수입 ${f1(ti)} − 지출 ${f1(te)} = <b class="${ti - te >= 0 ? 'pos' : 'neg'}">${sg(ti - te)}억</b> (위 예상 영업이익과 같은 값)</div></div>`;
  }
  /* V327 외국인 옵션: 선수별 옵션·지금 WAR·지급 조건 진행, 손익 반영액, 지난 결산 내역 */
  function optCard() {
    if (!L.fOptInfo) return ''; const f1 = x => (Math.round(x * 10) / 10).toFixed(1), oi = L.fOptInfo(U()), last = (L.S.optLog || []).find(x => x.mine); if (!oi.rows.length && !last) return '';
    const rows = oi.rows.map(r => `<tr><td class="l"><b>${esc(r.ko)}</b>${r.aq ? ' <span class="muted small">AQ</span>' : ''}</td><td class="n">${f1(r.gsal)}</td><td class="n">${f1(r.opt)}</td><td class="n">${r.war.toFixed(2)}</td><td style="min-width:90px"><span style="display:block;height:8px;border-radius:4px;background:var(--line)"><i style="display:block;height:8px;border-radius:4px;width:${Math.round(r.prog * 100)}%;background:var(--accent)"></i></span><span class="small muted">${Math.round(r.prog * 100)}%</span></td><td class="n">${r.fin ? `<b>${f1(r.paid)}</b>` : `${f1(r.paid)}<div class="small muted">예상</div>`}</td></tr>`).join('');
    return `<div class="card"><h2>외국인 옵션 <span class="muted small">억 원</span></h2><div class="small muted">계약 연봉 = 보장 + 옵션. 옵션은 결산 때 그 시즌 WAR ${oi.war} 이상이면 전액, 0 이하면 0, 그 사이는 비례로 지급합니다. 결산 전 손익 예상은 절반 지급으로 봅니다. FA 여유자금(예산)은 옵션 최대치를 보수로 잡습니다.</div>
      ${oi.rows.length ? `<div class="tablewrap"><table><thead><tr><th class="l">선수</th><th>보장</th><th>옵션</th><th>WAR</th><th class="l">지급 조건(WAR ${oi.war})</th><th>지급</th></tr></thead><tbody>${rows}</tbody></table></div><div class="small" style="margin-top:4px">옵션 최대 ${f1(oi.max)}억 · 지급 ${oi.rows.every(r => r.fin) ? '확정' : '예상'} ${f1(oi.paid)}억 · 미지급 ${f1(oi.unpaid)}억 → 선수단 보수에서 제외</div>` : '<div class="small muted">올해 옵션이 걸린 외국인 계약이 없습니다.</div>'}
      ${last ? `<div class="small muted" style="margin-top:6px">${last.y} 결산: 옵션 ${f1(last.mine.max)}억 중 ${f1(last.mine.paid)}억 지급 — ${last.mine.rows.map(r => `${esc(r.ko)} ${f1(r.paid)}/${f1(r.opt)}(WAR ${r.war.toFixed(1)})`).join(' · ')}</div>` : ''}</div>`;
  }
  function budgetCard() {
    if (!L.budgetPlan) return ''; const S = L.S, b = L.budgetPlan(), K = L.budgetTerms(), f1 = x => (Math.round(x * 10) / 10).toFixed(1), pc = x => (x * 100).toFixed(1) + '%', f = S.fin.teams[U()];
    const askErr = L.supportAskCheck(), cs0 = L.supportContractShort(), amt = ui.askAmt || (cs0 > 0 ? Math.ceil(cs0) : Math.max(1, Math.round(b.env * 0.02))), od = L.supportOdds(amt), hist = (f.askHist || []).slice(-3).reverse(), am = L.autonomyMult();
    return `<div class="card"><div class="row"><h2 style="margin:0">예산 약정과 집행</h2><span class="sp"></span><span class="chip ${b.ok ? 'in' : 'warn'}">${b.ok ? '약정 안' : '약정 초과 예상'}</span></div>
      <div class="tablewrap" style="margin-top:6px"><table><tbody>
        <tr><td class="l">자체 수입(입장·중계 분배·MD 등·행사)</td><td>${f1(b.self)}억</td></tr>
        <tr><td class="l">모기업·계열사 광고·후원 약정${b.parKnown ? '' : ' <span class="small muted">(감사보고서 비중 미확인 구단: 30% 가정)</span>'}${f.parsrc ? `<div class="small muted">근거: ${esc(f.parsrc)}</div>` : ''}</td><td>${f1(b.par)}억</td></tr>
        <tr><td class="l">이사회 승인 적자 한도(신뢰도 반영)</td><td>${f1(b.allow)}억</td></tr>${b.extra ? `<tr><td class="l">추가 승인 예산</td><td>${f1(b.extra)}억</td></tr>` : ''}
        <tr class="tot"><td class="l">약정 예산(지출 한도)</td><td><b>${f1(b.env)}억</b></td></tr>
        <tr><td class="l">예상 지출(선수단·운영비·행사·기금)</td><td>${f1(b.spend)}억</td></tr>
        <tr><td class="l">여유</td><td class="${b.room >= 0 ? 'pos' : 'neg'}"><b>${b.room >= 0 ? '+' : ''}${f1(b.room)}억</b></td></tr></tbody></table></div>
      <div class="bbar" title="예상 지출 ${f1(b.spend)}억 / 약정 예산 ${f1(b.env)}억"><i class="${b.spend > b.env ? 'neg' : 'pos'}" style="width:${Math.min(100, b.env > 0 ? b.spend / b.env * 100 : 100).toFixed(1)}%"></i></div><div class="small muted">예상 지출이 약정 예산의 <b>${b.env > 0 ? Math.round(b.spend / b.env * 100) : '-'}%</b></div>
      <div class="small" style="margin-top:6px">자체 수입 비중 <b>${pc(b.ratio)}</b> <span class="muted">(시작 ${pc(b.ratio0)} · 지난 시즌 ${pc(b.ratioPrev)})</span> · 투자 재량 예산 배수 <b>×${am.toFixed(2)}</b></div>
      <div class="small muted">시즌 종료 재정 평가: 약정 안 +${K.inside} · 초과 ${K.over} · 자체 수입 비중이 전년보다 ${Math.round(K.selfStep * 100)}%p 이상 오르면 +${K.selfUp}. 손익의 흑자·적자 여부는 평가하지 않습니다.</div>
      <div style="margin-top:8px"><b class="small">추가 지원 요청</b> <span class="small muted">(연 1회 · 오프시즌·개막 전)</span>
        ${askErr ? `<div class="small muted">${esc(askErr)}</div>` : `<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px"><label class="small">요청액 <input type="number" min="1" max="${od.max}" step="1" value="${amt}" data-sel="askamt" style="width:70px">억</label><span class="small">승인 확률 <b>${Math.round(od.p * 100)}%</b></span><button class="sm" data-act="supportAsk">요청</button></div>${od.contractShort > 0 ? `<div class="small">이사회가 이미 승인한 계약 때문에 FA 여유자금이 <b>${od.contractShort}억</b> 부족합니다 — 이 금액까지는 승인 확률이 더 높습니다.</div>` : ''}<div class="small muted">${od.why.map(esc).join(' · ')} · 최대 ${od.max}억</div>`}
        ${hist.length ? `<div class="small" style="margin-top:4px">${hist.map(h => `${h.y} · ${h.amt}억 ${h.ok ? '<span class="pos">승인</span>' : '<span class="neg">거절</span>'}(${h.p}%)`).join(' · ')}</div>` : ''}</div>
      ${moreTip('왜 손익이 아닌 예산 집행인가: KBO 구단의 영업손익은 모기업·계열사 광고·후원 매출 규모에 따라 0 근처로 맞춰지는 구조라 경영 성과 지표로 보기 어렵습니다. 그 이유로 흔히 세무·회계 정책이 거론되지만 구단별로 공식 확인된 사실이 아니라 게임 규칙의 근거로 쓰지 않습니다(해석). 사실로 쓰는 값: 2025 감사보고서의 매출과 특수관계자(모기업·계열사) 매출 비중. 모기업 지원 의지는 데이터로 알 수 없으므로 구단별 차이를 두지 않고, 추가 지원 승인 확률은 게임 안 상태(성적·관중 추세·예산 초과 이력·리빌딩 계약·요청 규모)로만 계산합니다. 자체 수입 비중이 오르면(수익화) 이사회가 투자 재량 예산을 넓혀 줍니다(배수 = 1 + 3 × 시작 대비 변화, 0.7~1.5). 수치는 모두 ⚠ 게임 설정.')}</div>`;
  }
  function screenFinance() {
    const S = L.S; if (!L.finReady()) return `<div class="card"><h2>재정</h2><div class="small muted">이 저장 데이터에는 재정 정보가 없습니다(예전 버전 저장). 새 게임을 시작하면 구단 재정이 반영됩니다.</div></div>`;
    const f1 = x => (Math.round(x * 10) / 10).toFixed(1), sg = x => (x >= 0 ? '+' : '') + f1(x);
    const rows = TEAMS.map(t => ({ t, f: S.fin.teams[t], v: L.finPreview(t) })).sort((a, b) => b.v.op - a.v.op);
    const me = S.fin.teams[U()], mv = L.finPreview(U()), hist = S.fin.hist.map(h => ({ year: h.year, r: h.teams[U()], ps: h.ps })).reverse();
    const nextCap = me.capchg.filter(c => c[0] >= S.year);
    return `<div class="kpis finsum"><div class="kpi"><div class="l">예상 영업이익(참고, 평가 아님)</div><div class="v ${mv.op >= 0 ? 'pos' : 'neg'}">${sg(mv.op)}억</div></div><div class="kpi"><div class="l">선수단 보수</div><div class="v">${f1(mv.pay)}억</div></div><div class="kpi"><div class="l">FA 여유자금</div><div class="v ${mv.room >= 0 ? '' : 'neg'}">${f1(mv.room)}억</div></div><div class="kpi"><div class="l">이사회 신뢰도</div><div class="v ${mv.trust < 30 ? 'neg' : ''}">${mv.trust}</div></div></div>${finFlowCard(me, mv)}${optCard()}${budgetCard()}${cbtCard()}
    ${finImpactCard()}
    ${fanCard()}
    ${fanBaseCard()}
    ${colorCard()}
    ${monthCard(me, mv)}
    <div class="card"><h2>티켓 가격 정책</h2><div class="small muted">가격을 올리면 객단가가 오르지만 관중이 줄어듭니다(탄력성 0.6, 가정). 시즌 중에도 바꿀 수 있고, 이후 경기부터 적용됩니다. 현재 홈 평균 관중 ${mv.att.toLocaleString()}명 / 좌석 ${mv.cap.toLocaleString()}</div>
      <div class="row" style="gap:6px;margin-top:6px">${[0.9, 1, 1.1, 1.2].map(m => `<button data-act="ticket" data-a="${m}" ${me.pm === m ? 'class="primary"' : ''}>${m === 1 ? '유지' : (m < 1 ? '' : '+') + Math.round((m - 1) * 100) + '%'}</button>`).join('')}</div></div>
    <div class="card"><h2>구단 재정 (정규시즌 예상, 억 원)</h2><div class="small muted">수입 = 입장(홈 관중 × 객단가) + 모기업·계열사 광고·후원(매출 × 의존도) + 중계권 KBOP 균등 분배(2027~ 구단당 144억) + MD·기타(2025 매출에서 역산, 고정). 비용 = 선수단 보수 + 운영비(2025 영업비용 − 보수) + 야구발전기금. 포스트시즌 배당·우승 보너스는 시즌 결산 때 더해집니다. FA 여유자금 = (직전 매출 − 운영비 + 허용 적자[매출 3% × (0.5 + 신뢰도/100)]) − 선수단 보수.</div>
      <div class="tablewrap"><table><thead><tr><th class="l">팀</th><th>평균 관중</th><th>입장</th><th>모기업·계열</th><th>중계분배</th><th>MD 등</th><th>선수단</th><th>운영비</th><th>기금</th><th>영업이익</th><th>FA 여유</th><th>신뢰</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.t === U() ? 'me' : ''}"><td class="l">${teamTag(r.t)}</td><td class="n">${r.v.att.toLocaleString()}<span class="muted small"> / ${r.v.cap.toLocaleString()}</span></td><td class="n">${f1(r.v.gate)}</td><td class="n">${f1(r.v.par)}${r.f.parKnown ? '' : '<span class="muted">*</span>'}</td><td class="n">${f1(r.v.bc)}</td><td class="n">${f1(r.v.other)}</td><td class="n">${f1(r.v.pay)}</td><td class="n">${f1(r.v.opex)}</td><td class="n">${r.v.cbt ? f1(r.v.cbt) : '-'}</td><td class="n ${r.v.op >= 0 ? 'pos' : 'neg'}"><b>${sg(r.v.op)}</b></td><td class="n ${r.v.room >= 0 ? '' : 'neg'}">${f1(r.v.room)}</td><td class="n">${r.f.trust}</td></tr>`).join('')}</tbody></table></div><div class="small muted">* 모기업 지원 의존도는 10개 구단 합산 약 25%(보도 평균 25%와 일치). 계열사(특수관계자) 거래 매출 비율(감사보고서): KT 44.0% · 삼성 37.3% · 롯데 33.7% · LG 31.7%(계열사 입장권 제외) · SSG 29.9% · 두산 24.1% · 한화 12.9% · NC 11.8% · KIA 6.3%(지원금 포함, 광고모델수입은 구분 없어 하한) · 키움 0%.</div></div>

    <div class="card"><h2>비용 구조 (2025 감사보고서 기준, 억 원)</h2><div class="small muted">선수단 보수는 현재 계약 연봉 합계(게임 값)이고, 나머지는 2025 영업비용을 감사보고서 항목으로 나눈 고정비입니다. 선수단 기타 = 선수단운영비 − 보수(인센티브·계약금 상각·원정·숙소·훈련·용품·의료 등, 세부 미공시). 프런트·직원 = 임직원 급여·퇴직·복리후생. 사업·구장 원가 = 상품·사업·광고·구장운영 원가.</div>
      <div class="tablewrap"><table><thead><tr><th class="l">팀</th><th>선수단 보수</th><th>선수단 기타</th><th>프런트·직원</th><th>경기진행</th><th>사업·구장 원가</th><th>기타</th><th>합계</th><th>매출 대비</th></tr></thead><tbody>${TEAMS.map(t => ({ t, f: S.fin.teams[t], v: L.finPreview(t) })).filter(r => r.f.parts).sort((a, b) => b.v.pay + b.v.opex - a.v.pay - a.v.opex).map(r => { const p = r.f.parts, tot = r.v.pay + r.v.opex; return `<tr class="${r.t === U() ? 'me' : ''}"><td class="l">${teamTag(r.t)}</td><td class="n">${f1(r.v.pay)}</td><td class="n">${f1(p.teamX)}${p.unsplit ? '<span class="muted">†</span>' : ''}</td><td class="n">${f1(p.staff)}</td><td class="n">${p.game ? f1(p.game) : '-'}</td><td class="n">${p.biz ? f1(p.biz) : '-'}</td><td class="n">${f1(p.other)}</td><td class="n"><b>${f1(tot)}</b></td><td class="n">${Math.round(tot / r.v.rev * 100)}%</td></tr>`; }).join('')}</tbody></table></div>
      <div class="small muted">† 두산은 선수단운영비와 사업원가를 분리해 공시하지 않아 매출원가 전체를 선수단 쪽에 넣었습니다. KT·LG는 농구단 운영 비용이 포함될 수 있고, 키움·KT는 경기진행·사업원가가 별도 공시되지 않아 '기타'에 포함됩니다. SSG의 사업·구장 원가는 일반운영비·판매촉진비로 추정 분류했습니다. ${esc(me.costNote || '')}</div></div>
    <div class="card"><h2>${KO[U()]} 재정 자료</h2><div class="small muted">2025 감사보고서·보도 기준 매출 ${f1(me.rev0)}억 · 영업이익 ${sg(me.op0)}억 · 구장 ${esc(me.park)} 좌석 ${me.cap.toLocaleString()}석(${esc(me.capsrc || '')}) · 객단가 ${Math.round(me.price * 1e8).toLocaleString()}원${me.gateKnown ? ' (2026 입장수입 ÷ 2026 총관중)' : ' <span class="chip warn">입장수입 미공시 → 다른 구단 평균 객단가 가정</span>'}<br>${nextCap.map(c => `${c[0]}년부터 ${c[1].toLocaleString()}석 <span class="chip warn">${esc(me.chgsrc || '')}</span>`).join('<br>')}${nextCap.length ? '<br>' : ''}${esc(me.note || '')}</div>
      ${me.audit && me.audit.length ? `<details style="margin-top:6px"><summary class="small">2025 감사보고서 항목(억 원)</summary><div class="tablewrap"><table><tbody>${me.audit.map(a => `<tr><td class="l">${esc(a[0])}</td><td class="l">${esc(a[1])}</td><td class="n">${a[2] ? f1(a[2]) : ''}</td><td class="l small muted">${esc(a[3] || '')}</td></tr>`).join('')}</tbody></table></div></details>` : '<div class="small muted">이 구단은 감사보고서에 항목별 수입 내역이 없습니다.</div>'}
      <div class="small muted" style="margin-top:6px">포스트시즌: 입장수입(경기당 좌석 × 4.5만 원, 매진 가정)에서 운영비 44%를 뺀 배당 재원을 정규시즌 1위 20%, 한국시리즈 우승 40%·준우승 19.2%, 플레이오프 패 11.2%, 준PO 패 7.2%, 와일드카드 패 2.4%로 나눕니다. 우승 시 모기업이 배당의 50%를 보너스로 주고, 그중 30%는 선수단 포상금으로 나갑니다(포상 비율은 가정).</div>
      ${hist.length ? `<div class="tablewrap"><table><thead><tr><th class="l">시즌</th><th>매출</th><th>PS 배당</th><th>모기업 보너스</th><th>선수단 보수</th><th>포상금</th><th>운영비</th><th>기금</th><th>영업이익</th><th title="영업이익(포스트시즌 배당 제외)이 정규 매출의 3%를 넘으면 다음 시즌 모기업 지원을 초과분의 절반만큼 줄이고, 못 미치면 되돌립니다(기준 지원액의 30~100%)">모기업 지원 조정</th><th>평균 관중</th><th>신뢰도</th></tr></thead><tbody>${hist.map(h => `<tr><td class="l">${h.year}</td><td class="n">${f1(h.r.rev)}</td><td class="n">${h.r.ps ? f1(h.r.ps) : '-'}</td><td class="n">${h.r.bonus ? f1(h.r.bonus) : '-'}</td><td class="n">${f1(h.r.pay)}</td><td class="n">${h.r.prize ? f1(h.r.prize) : '-'}</td><td class="n">${f1(h.r.opex)}</td><td class="n">${h.r.cbt ? f1(h.r.cbt) : '-'}</td><td class="n ${h.r.op >= 0 ? 'pos' : 'neg'}">${sg(h.r.op)}</td><td class="n">${h.r.parAdj ? `${sg(h.r.parAdj)} → ${f1(h.r.parNext)}` : '-'}</td><td class="n">${h.r.att.toLocaleString()}</td><td class="n">${h.r.trust} (${h.r.dTrust >= 0 ? '+' : ''}${h.r.dTrust})</td></tr>`).join('')}</tbody></table></div>` : '<div class="small muted">아직 결산 기록이 없습니다.</div>'}</div>${econCard()}`;
  }
  /* 팀 정보: 내 팀뿐 아니라 모든 구단의 성적·로스터·연봉·최근 경기를 볼 수 있다 */
  function aiWorldCard(t) {   // AI 구단 운영 성향 + 최근 구단 간 트레이드
    if (!L.aiStyle) return ''; const S = L.S, st = S.aiStyle || {}, trades = (S.aiTrades || []).slice(0, 6);
    const chip = k => `<span class="chip ${k === 'contend' ? 'ks' : k === 'rebuild' ? 'in' : ''}">${L.aiStyleName(k)}</span>`;
    const mine = t !== U() ? `<div class="small" style="margin-top:4px"><b>${esc(KO[t])}</b> 운영 성향: ${chip(L.aiStyle(t))} <span class="muted">${st[t] ? esc(st[t].how) + ' ' + st[t].rank + '위 기준' : ''}</span></div>` : '';
    return `<div class="card"><h2>리그 동향</h2>${mine}<div class="small muted" style="margin-top:4px">구단 성향: ${TEAMS.filter(x => x !== U()).map(x => `${esc(KO[x])} ${L.aiStyleName(L.aiStyle(x))}`).join(' · ')}</div>
      <div style="margin-top:6px"><b class="small">최근 구단 간 트레이드</b>${trades.length ? trades.map(x => `<div class="small">${x.y} · ${esc(KO[x.a])} <b>${esc(x.pa.ko)}</b>(${esc(x.pa.pos)}·${x.pa.age}세)${x.pa2 ? ` · <b>${esc(x.pa2.ko)}</b>(${esc(x.pa2.pos)}·${x.pa2.age}세)` : ''} ↔ ${esc(KO[x.b])} <b>${esc(x.pb.ko)}</b>(${esc(x.pb.pos)}·${x.pb.age}세)</div>`).join('') : '<div class="small muted">아직 없습니다. 시즌 10~104일차에 우승 도전 구단과 리빌딩 구단이 선수를 맞바꿉니다.</div>'}</div>
      ${(S.unrestLog || []).filter(x => x.t !== U()).slice(0, 5).length ? `<div style="margin-top:6px"><b class="small">타 구단 선수 불만 소식</b>${(S.unrestLog || []).filter(x => x.t !== U()).slice(0, 5).map(x => `<div class="small">${x.y} · ${esc(KO[x.t] || x.t)} — ${esc(x.text)}</div>`).join('')}</div>` : ''}
      <div class="small muted" style="margin-top:6px">우승 도전 구단은 즉시 전력을, 리빌딩 구단은 젊은 선수를 택합니다. 평소에는 1대1 맞교환이고, 80일차부터 5위 이내 우승 도전 구단은 젊은 선수 2명을 주고 베테랑 1명을 받는 마감 전 보강을 합니다. 외국인·부상자·영구결번 후보·팀 핵심 선수는 제외됩니다(⚠ 빈도·규칙은 게임 설정).</div></div>`;
  }
  /* 라이벌(지역 라이벌 + 악연, feud.js) */
  function rivalCard() {
    if (!L.feudList) return ''; const u = U(), fixed = TEAMS.filter(x => x !== u && L.isRival(u, x) && !L.isFeud(x)), fl = L.feudList().slice(0, 6);
    const rec = o => { const r = L.rivalRecord(o); return `${r.w}승 ${r.l}패${r.d ? ' ' + r.d + '무' : ''}`; };
    return `<div class="card"><h2>우리 구단 라이벌</h2>${fixed.map(o => `<div class="stl"><span class="d">${teamTag(o)}</span><span><b>${esc(L.rivalName(u, o))}</b> <span class="small muted">지역 라이벌 · 올해 ${rec(o)}</span></span></div>`).join('')}
      ${fl.map(f => `<div class="stl"><span class="d">${teamTag(f.team)}</span><span><b>${f.on ? esc(L.rivalName(u, f.team)) : '긴장 관계'}</b> <span class="chip ${f.on ? 'bad' : ''}">열기 ${f.v}${f.on ? '' : ' / 15'}</span> <span class="small muted">올해 ${rec(f.team)} · ${f.log.slice(0, 3).map(x => esc(x.why)).join(' · ')}</span></span></div>`).join('')}
      <div class="small muted" style="margin-top:6px">빈볼 시비·끝내기 패·싹쓸이·순위 경쟁·포스트시즌 맞대결이 쌓이면 '악연' 라이벌이 됩니다(열기 15 이상). 라이벌전은 관중이 늘고, 이기면 팀 컨디션 +1, 지면 −1(3일). 새 시즌에 열기 40% 감소.</div></div>`;
  }
  function screenTeams() {
    const S = L.S, st = L.standings(), t = (ui.viewTeam && ui.viewTeam in KO ? ui.viewTeam : ((nextGames(1)[0] && (nextGames(1)[0].home === U() ? nextGames(1)[0].away : nextGames(1)[0].home)) || U())), x = st.find(r => r.team === t), top = st[0];
    const chips = `<div class="chips">${st.map(r => `<button class="sm" aria-pressed="${r.team === t}" data-act="team" data-a="${r.team}">${r.rank}. ${KO[r.team]}</button>`).join('')}</div>`;
    const games = S.results.filter(g => g.home === t || g.away === t), last = games.slice(-10).reverse();
    const wl = g => { const home = g.home === t, my = home ? g.rh : g.ra, op = home ? g.ra : g.rh; return { opp: home ? g.away : g.home, home, my, op, r: my === op ? '무' : my > op ? '승' : '패' }; };
    const l10 = games.slice(-10).map(wl), rec10 = `${l10.filter(r => r.r === '승').length}승 ${l10.filter(r => r.r === '패').length}패${l10.some(r => r.r === '무') ? ' ' + l10.filter(r => r.r === '무').length + '무' : ''}`;
    const streak = (() => { let n = 0, k = null; for (const g of games.slice().reverse().map(wl)) { if (k === null) k = g.r; if (g.r !== k) break; n++; } return k && k !== '무' ? `${n}${k}` : '-'; })();
    const pl = L.players(t), act = pl.filter(p => p.active), set = S.teams[t].set, byId = id => S.players[id];
    const row = p => p ? `<tr class="click" data-act="player" data-a="${p.id}"><td class="l">${avatar(p, 24)}${noTag(p)}<b>${esc(p.ko)}</b>${injChip(p)}</td><td class="l">${pos(p)}</td><td class="n">${p.age}</td><td>${ovrChip(L.ovr(p))}</td><td class="n hm">${money(p.contract.salary)}</td></tr>` : '';
    const tbl = (title, ids, note) => ids && ids.length ? `<div class="card"><h2>${title}</h2>${note ? `<div class="small muted" style="margin:-6px 0 6px">${note}</div>` : ''}<div class="tablewrap"><table><thead><tr><th class="l">선수</th><th class="l">포지션</th><th>나이</th><th>OVR</th><th class="hm">연봉</th></tr></thead><tbody>${ids.map(id => row(typeof id === 'string' ? byId(id) : id)).join('')}</tbody></table></div></div>` : '';
    const lineup = (set.lineup && set.lineup.length === 9 ? set.lineup : L.bestLineup(L.hitters(t, true))), lu = lineup.map(x => x.id).filter(id => byId(id) && byId(id).team === t), rot = (set.rotation || []).filter(id => byId(id) && byId(id).team === t), bp = set.bullpen || {};
    const pen = [bp.closer, ...(bp.setup || []), ...(bp.middle || [])].filter(id => id && byId(id) && byId(id).team === t);
    const star = pl.filter(p => !p.foreign || true).sort((a, b) => L.ovr(b) - L.ovr(a)).slice(0, 8);
    const inj = pl.filter(p => L.isInj(p)), fr = L.foreignOf(t), cv = L.cbtPreview(t), mgr = S.coach && S.coach.mgr[t];
    const gb = x.rank === 1 ? '-' : (((top.w - x.w) + (x.l - top.l)) / 2).toFixed(1);
    const rc = last.map(wl);
    return `${chips}${aiWorldCard(t)}<div class="card"><div class="row"><h2 style="margin:0">${teamTag(t)}</h2><span class="muted small">${park(t)}${mgr ? ' · 감독 ' + esc(mgr.name) : ''}${t === U() ? ' · <b>내 팀</b>' : ''}</span></div>
      <div class="kpis" style="margin-top:10px"><div class="kpi"><div class="l">순위</div><div class="v">${S.phase === 'offseason' || x.w + x.l + x.d === 0 ? '-' : x.rank + '위'}</div></div><div class="kpi"><div class="l">성적</div><div class="v">${x.w}-${x.l}${x.d ? '-' + x.d : ''}</div><div class="small muted">승률 ${pct3(x.pct)} · 게임차 ${gb}</div></div><div class="kpi"><div class="l">득점 / 실점</div><div class="v">${x.rs} / ${x.ra}</div><div class="small muted">득실 ${sgn(x.rs - x.ra)}</div></div><div class="kpi"><div class="l">최근 10경기</div><div class="v">${l10.length ? rec10 : '-'}</div><div class="small muted">연속 ${streak}</div></div><div class="kpi"><div class="l">연봉(상위 40)</div><div class="v">${cv.pay}</div><div class="small muted">상한 ${cv.cap.toFixed(1)}억${cv.kind === 'over' ? ' · 초과' : cv.kind === 'under' ? ' · 하한 미달' : ''}</div></div><div class="kpi"><div class="l">보유</div><div class="v">${pl.length}명</div><div class="small muted">1군 ${act.length} · 외국인 ${fr.filter(p => !p.aq).length}+AQ ${fr.filter(p => p.aq).length}</div></div></div></div>
      ${rc.length ? `<div class="card"><h2>최근 경기</h2><div class="tablewrap"><table><tbody>${last.map((g, i) => `<tr><td class="l">${L.dateStr(g.day)}</td><td class="l"><span class="ha">${rc[i].home ? '홈' : '원정'}</span>${teamTag(rc[i].opp)}</td><td class="n"><b class="${rc[i].r === '승' ? 'pos' : rc[i].r === '패' ? 'neg' : ''}">${rc[i].r}</b> ${rc[i].my}:${rc[i].op}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
      <div class="grid">${tbl('주요 선수 (OVR 상위)', star)}${tbl('타순', lu, t === U() ? '현재 라인업 기준' : '현재 1군 타자로 구성한 예상 라인업')}${tbl('선발 로테이션', rot)}${tbl('불펜 (마무리·승리조·중간)', pen)}</div>
      ${inj.length ? `<div class="card"><h2>부상자</h2><div class="tablewrap"><table><tbody>${inj.map(p => `<tr class="click" data-act="player" data-a="${p.id}"><td class="l"><b>${esc(p.ko)}</b> <span class="muted small">${pos(p)}</span></td><td class="l small">${esc(p.inj.dx)}</td><td class="n small">~${L.injDateStr(p)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
  }
  /* 수상 기록: 실제 KBO MVP·신인왕·골든글러브(2020~2026, 2026 골든글러브는 2026-12-08 시상식)와 내 게임의 연도별 수상 */
  /* 수상 레이스(48단계): L.awardRace() = 시즌 뒤 시상과 같은 계산 → 레이스 1위는 "지금 시즌이 끝나면 받는 선수" */
  const ipTxt = o => `${Math.floor(o / 3)}${o % 3 ? ' ' + (o % 3) + '/3' : ''}이닝`;
  const vTxt = v => `기여 ${v >= 0 ? '+' : ''}${v.toFixed(1)}점`;
  const raceSum = x => (x.ops !== undefined ? `타율 ${pct3(x.avg)} ${x.HR}홈런 ${x.RBI}타점 OPS ${x.ops.toFixed(3)}` : `RA9 ${x.ra9.toFixed(2)} ${ipTxt(x.outs)} ${x.K}K`);
  function raceMine(R) {
    const t = U(), out = [];
    const add = (list, get, lab, top) => { list.slice(0, top).forEach((y, i) => { if (get(y).p.team === t) out.push({ id: get(y).p.id, name: get(y).p.ko, txt: `${lab} ${i + 1}위`, win: i === 0 }); }); };
    add(R.mvp, y => y.x, 'MVP', 5); add(R.rookie, y => y.x, '신인왕', 3);
    for (const [lab, list] of R.titles) add(list, y => y, lab.replace(/왕$/, ''), 3);
    for (const g of R.gg) g.list.slice(0, g.n).forEach(y => { if (y.p.team === t) out.push({ id: y.p.id, name: y.p.ko, txt: `골든글러브 ${g.lab} 수상권`, win: true }); });
    return out;
  }
  function awardRaceCard() {
    const S = L.S, R = L.awardRace(), fin = !['regular', 'preseason'].includes(S.phase), tt = x => teamTag(x.p.team in KO ? x.p.team : U());
    if (!R.mvp.length) return `<div class="card"><h2>수상 레이스</h2><span class="muted small">기록이 쌓이면 표시됩니다.</span></div>`;
    const row = (x, i, val, mark) => `<tr class="click ${x.p.team === U() ? 'me' : ''}" data-act="player" data-a="${x.p.id}"><td class="l n">${mark || i + 1}</td><td class="l">${esc(x.p.ko)}</td><td class="l">${tt(x)}</td><td class="l small">${val}</td></tr>`;
    const tbl = rows => `<div class="tablewrap"><table><tbody>${rows || '<tr><td class="muted">후보가 아직 없습니다.</td></tr>'}</tbody></table></div>`;
    const gapTxt = list => (list.length > 1 ? `<div class="small muted">1·2위 차이 ${(list[0].v - list[1].v).toFixed(1)}점</div>` : '');
    const mvp = tbl(R.mvp.slice(0, 5).map((m, i) => row(m.x, i, `${raceSum(m.x)} · ${vTxt(m.v)}`)).join(''));
    const rk = tbl(R.rookie.slice(0, 5).map((m, i) => row(m.x, i, `${raceSum(m.x)} · ${vTxt(m.v)}`)).join(''));
    const gg = tbl(R.gg.map(g => g.list.slice(0, g.n + 1).map((x, i) => row(x, i, `${raceSum(x)} · ${vTxt(x.val)}`, i < g.n ? `<b>${g.lab}</b>` : `<span class="muted">${g.lab} 차점</span>`)).join('')).join(''));
    const mine = raceMine(R), mh = mine.length ? `<div style="margin:4px 0 8px"><b>우리 선수</b> ${mine.map(m => `<span class="chip${m.win ? ' ks' : ''}">${esc(m.name)} ${esc(m.txt)}</span>`).join(' ')}</div>` : '';
    return `<div class="card"><h2>${S.year} 수상 레이스${fin ? ' (최종)' : ''}</h2><div class="small muted" style="margin:-6px 0 8px">${fin ? '정규시즌 최종 기준 — 시상 결과와 같습니다.' : '지금 시즌이 끝나면 받는 선수입니다(시즌 뒤 시상과 같은 계산).'} 규정 ${R.qPA}타석·${ipTxt(R.qOuts)}(우리 구단 ${R.games}경기 기준). 실제 KBO MVP·신인왕·골든글러브는 기자 투표지만, 게임은 리그 평균 대비 득점 기여(타자: OPS와 타석, 투수: 실점률과 이닝)로 정합니다. 타이틀 순위는 아래 기록 표와 같습니다.</div>${mh}
      <div class="grid"><div><h3>MVP</h3>${gapTxt(R.mvp)}${mvp}</div><div><h3>신인왕</h3><div class="small muted">입단 5년 이내·이전 기록 한도 이내, 60타석 또는 15이닝 이상</div>${rk}</div></div>
      ${foldGroup('race_gg', '골든글러브', `투수 규정이닝(${ipTxt(R.qOuts)}) 또는 10승·30세이브·30홀드(144경기 환산) · 야수 ${Math.ceil(R.qPA * 0.7)}타석·지명 ${Math.ceil(R.qPA * 2 / 3)}타석(주 포지션) · 타이틀 1위는 자동 후보`, gg, true)}</div>`;
  }
  function awardsCard() {
    const S = L.S, real = S.awardsReal || [], mine = S.awardsHist || [];
    const years = Array.from(new Set(real.map(x => x.y))).sort((a, b) => b - a);
    const realHtml = years.length ? `<details style="margin-top:6px"><summary><b>실제 KBO MVP·신인왕·골든글러브 (${years[years.length - 1]}~${years[0]})</b></summary>${years.map(y => { const mv = real.find(x => x.y === y && x.k === 'MVP'), rk = real.find(x => x.y === y && x.k === '신인왕'), gg = real.filter(x => x.y === y && x.k === '골든글러브');
      return `<div style="margin-top:8px"><b>${y}</b> <span class="small muted">MVP</span> ${mv ? `<b>${esc(mv.name)}</b> (${esc(mv.team)} ${esc(mv.pos)}) <span class="small muted">${esc(mv.note)}</span>` : '-'}<br><span class="small muted">신인왕</span> ${rk ? `<b>${esc(rk.name)}</b> (${esc(rk.team)} ${esc(rk.pos)}) <span class="small muted">${esc(rk.note)}</span>` : '-'}<div class="small" style="margin-top:2px">${gg.map(g => `<span class="chip" title="${esc(g.note)}">${esc(g.pos.replace('수', ''))} ${esc(g.name)}(${esc(g.team)})</span>`).join(' ')}</div></div>`; }).join('')}</details>` : '';
    const mineHtml = mine.length ? `<div style="margin-top:8px"><b>내 게임 수상 기록</b>${mine.slice().reverse().map(m => `<div class="small" style="margin-top:4px"><b>${m.year}</b> ${m.awards.filter(a => ['MVP', '신인왕', '홈런왕', '타율왕'].includes(a.label)).map(a => `${a.label} ${esc(a.name)}`).join(' · ')}</div>`).join('')}</div>` : '';
    return `<div class="card"><h2>수상 기록</h2>${mineHtml}${realHtml || '<span class="muted small">기록이 없습니다.</span>'}</div>`;
  }
  /* 리그 연대기·시대 변화(장기 C) */
  function chronCard() {
    if (!L.era) return ''; const S = L.S, C = (S.chron || []).slice().reverse(), E = (S.eras || []).slice().reverse(), era = L.era(), fx = L.eraFx(), pct = v => `${v >= 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`, nm = t => t ? esc(KO[t] || t) : '-';
    const rules = era.rules.slice().reverse().map(r => `<div class="small">${r.y}시즌 · <b>${esc(r.title)}</b> <span class="muted">(${esc(r.why)})</span></div>`).join('');
    const rows = C.map(x => `<tr><td class="l">${x.y}</td><td class="l">${nm(x.champ)}</td><td class="l">${nm(x.runner)}</td><td>${x.rg.toFixed(2)}</td><td>${x.hrg.toFixed(2)}</td><td class="l small">${x.hrKing ? esc(x.hrKing.name) + ' <span class="muted">' + esc(x.hrKing.txt.match(/\d+홈런/) ? x.hrKing.txt.match(/\d+홈런/)[0] : '') + '</span>' : '-'}</td><td class="l small">${x.mvp ? esc(x.mvp.name) + ' <span class="muted">' + nm(x.mvp.team) + '</span>' : '-'}</td><td class="l small">${x.rule ? esc(x.rule.title) + '(가상)' : ''}</td></tr>`).join('');
    return `<div class="card"><div class="row"><h2 style="margin:0">리그 연대기</h2><span class="sp"></span><button class="sm" aria-pressed="${era.on}" data-act="eraToggle">가상 규정 변화 ${era.on ? '켬' : '끔'}</button></div>
      ${E.length ? E.map(x => `<div style="margin-top:6px"><b>${x.from}~${x.to} · ‘${esc(x.name)}’</b> <span class="small muted">${esc(x.why)}</span></div>`).join('') : '<p class="small muted">5시즌마다 우승 구단과 득점 환경으로 시대 이름을 붙입니다(첫 평가는 2031 시즌 종료).</p>'}
      ${era.on ? `<div class="small" style="margin-top:6px">현재 리그 환경(가상 규정 누적): 홈런 ${pct(fx.hr)} · 삼진 ${pct(fx.k)} · 볼넷 ${pct(fx.bb)}${era.rules.length ? '' : ` · 첫 규정위원회 ${era.next}년 오프시즌`}</div>${rules}` : '<div class="small muted" style="margin-top:6px">가상 규정 변화가 꺼져 있습니다 — 2026년 실제 리그 환경 그대로 진행합니다.</div>'}
      ${rows ? `<div class="tablewrap" style="margin-top:8px"><table><thead><tr><th class="l">시즌</th><th class="l">우승</th><th class="l">준우승</th><th>경기당 득점</th><th>경기당 홈런</th><th class="l">홈런왕</th><th class="l">MVP</th><th class="l">규정 변화</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="small muted">첫 시즌이 끝나면 연대기가 시작됩니다.</p>'}
      ${moreTip('연대기는 게임 안 기록만 씁니다. 경기당 득점·홈런은 한 팀 한 경기 기준. 시대 이름(5시즌): 한 구단 우승 3회 이상 → ‘왕조’, 우승 구단 5곳 → ‘춘추전국’, 경기당 득점이 첫 시즌보다 7% 이상 많으면 ‘타고투저’, 적으면 ‘투고타저’. 가상 규정 변화는 2029년 오프시즌부터 4~6년마다 발표되며, 실제로 있었던 변화 유형(공인구 반발계수 조정 — KBO 2019년 하향, ABS 스트라이크존 — KBO 2024년 도입, 마운드 높이 — MLB 1969년 하향)을 참고한 가상 시나리오입니다. 2027년 이후 실제 KBO 규정을 뜻하지 않습니다. 효과는 경기 결과의 홈런·삼진·볼넷 빈도에만 반영되고 선수 능력치는 바뀌지 않으며, 누적 효과는 ±15% 안입니다(⚠ 게임 설정).')}</div>`;
  }
  function screenStandings(part) {
    const S = L.S, st = L.standings(), top = st[0];
    const rows = st.map(x => `<tr class="click ${x.team === U() ? 'me' : ''} ${x.rank === 5 ? 'cut' : ''}" data-act="team" data-a="${x.team}"><td class="l n">${x.rank}</td><td class="l">${teamTag(x.team)}</td><td class="n">${x.w + x.l + x.d}</td><td class="n">${x.w}</td><td class="n">${x.l}</td><td class="n hm">${x.d}</td><td class="n"><b>${pct3(x.pct)}</b></td><td class="n">${x.rank === 1 ? '-' : (((top.w - x.w) + (x.l - top.l)) / 2).toFixed(1)}</td><td class="n hm">${x.rs}</td><td class="n hm">${x.ra}</td><td class="n ${x.rs - x.ra >= 0 ? 'pos' : 'neg'}">${sgn(x.rs - x.ra)}</td></tr>`).join('');
    const R = L.awardRace(), bat = R.bat, q = R.titles[0][1], pit = R.pit, pq = R.titles[4][1];   // 타율·RA9 순위표 = 타이틀 계산과 같은 규정(48단계)
    const lead = (arr, key, fmt, n) => arr.slice().sort((a, b) => b[key] - a[key]).slice(0, n || 8).map((x, i) => `<tr class="click" data-act="player" data-a="${x.p.id}"><td class="l n">${i + 1}</td><td class="l">${esc(x.p.ko)}</td><td class="l">${teamTag(x.p.team in KO ? x.p.team : U())}</td><td class="n"><b>${fmt(x[key])}</b></td></tr>`).join('');
    const lt = (title, body) => `<div class="card"><h2>${title}</h2><div class="tablewrap"><table><tbody>${body || '<tr><td class="muted">기록이 아직 없습니다.</td></tr>'}</tbody></table></div></div>`;
    const me = st.find(x => x.team === U()), fifth = st[4], sixth = st[5], gbt = (a, b) => ((a.w - b.w) + (b.l - a.l)) / 2, hr = L.h2hRemain ? L.h2hRemain(U()) : null;
    const left = hr ? Object.values(hr).reduce((a, x) => a + x.left, 0) : 0, l10 = S.results.filter(r => r.home === U() || r.away === U()).slice(-10).map(r => { const us = r.home === U() ? r.rh : r.ra, th = r.home === U() ? r.ra : r.rh; return us > th ? 'W' : us < th ? 'L' : 'D'; });
    const cutTxt = !me || !fifth ? '' : me.rank <= 5 ? (sixth ? `6위 ${KO[sixth.team]}보다 <b class="pos">${gbt(me, sixth).toFixed(1)}경기</b> 앞섬` : '') : `5위 ${KO[fifth.team]}에 <b class="neg">${gbt(fifth, me).toFixed(1)}경기</b> 뒤짐`;
    const sum = S.phase === 'offseason' || !me ? '' : `<div class="card stsum"><div class="row" style="gap:10px;flex-wrap:wrap">${logo(U(), 34)}<div><div class="small muted">우리 팀</div><b style="font-size:20px">${me.rank}위</b> <span class="muted">${me.w}승 ${me.l}패${me.d ? ' ' + me.d + '무' : ''} · 승률 ${pct3(me.pct)}</span></div><span class="sp"></span><div class="small" style="text-align:right">${cutTxt}<br><span class="muted">남은 ${left}경기${l10.length ? ` · 최근 ${l10.length}경기 ${l10.filter(x => x === 'W').length}승 ${l10.filter(x => x === 'L').length}패` : ''}</span></div></div>
      ${hr ? `<div class="tablewrap" style="margin-top:8px"><table class="h2hr"><thead><tr><th class="l">상대</th><th>순위</th><th>상대 전적</th><th>남은 맞대결</th></tr></thead><tbody>${st.filter(x => x.team !== U()).map(x => { const h = hr[x.team]; return `<tr class="click" data-act="team" data-a="${x.team}"><td class="l">${teamTag(x.team)}</td><td class="n">${x.rank}</td><td class="n ${h.w > h.l ? 'pos' : h.w < h.l ? 'neg' : ''}">${h.w}-${h.l}${h.d ? '-' + h.d : ''}</td><td class="n">${h.left ? `<b>${h.left}</b>` : '<span class="muted">-</span>'}</td></tr>`; }).join('')}</tbody></table></div>` : ''}</div>`;
    if (part === 'rank') return sum + `<div class="card"><h2>${S.year} 정규시즌 순위</h2><div class="small muted" style="margin:-6px 0 8px">팀을 누르면 팀 정보를 볼 수 있습니다. 굵은 선 아래부터 가을야구 탈락권(5위까지 진출)입니다.</div><div class="tablewrap"><table class="stand"><thead><tr><th class="l">순위</th><th class="l">팀</th><th>경기</th><th>승</th><th>패</th><th class="hm">무</th><th>승률</th><th>게임차</th><th class="hm">득점</th><th class="hm">실점</th><th>득실</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    return `<div class="grid">${lt('홈런', lead(bat, 'HR', v => v))}${lt(`타율 (규정 ${R.qPA}타석)`, lead(q, 'avg', pct3))}${lt('안타', lead(bat, 'H', v => v))}${lt('타점', lead(bat, 'RBI', v => v))}${lt('도루', lead(bat, 'SB', v => v))}${R.decOk ? lt('다승', lead(pit, 'W', v => v)) + lt('세이브', lead(pit, 'SV', v => v)) + lt('홀드', lead(pit, 'HLD', v => v)) : ''}${lt('탈삼진 (투수)', pit.slice().sort((a, b) => b.K - a.K).slice(0, 8).map((x, i) => `<tr class="click" data-act="player" data-a="${x.p.id}"><td class="l n">${i + 1}</td><td class="l">${esc(x.p.ko)}</td><td class="l">${teamTag(x.p.team in KO ? x.p.team : U())}</td><td class="n"><b>${x.K}</b></td></tr>`).join(''))}${lt(`RA9 (규정 ${ipTxt(R.qOuts)}, 낮을수록 좋음)`, pq.slice().sort((a, b) => a.ra9 - b.ra9).slice(0, 8).map((x, i) => `<tr class="click" data-act="player" data-a="${x.p.id}"><td class="l n">${i + 1}</td><td class="l">${esc(x.p.ko)}</td><td class="l">${teamTag(x.p.team in KO ? x.p.team : U())}</td><td class="n"><b>${x.ra9.toFixed(2)}</b></td></tr>`).join(''))}</div>`;
  }

  /* ---------------- 선수 기록(세부 성적) ---------------- */
  const RZ = { B: ['PA', 'K', 'BB', 'HBP', 'HR', '1B', '2B', '3B', 'ROE', 'OUT', 'SF', 'RBI', 'SB', 'CS'], P: ['BF', 'K', 'BB', 'HBP', 'H', 'HR', 'outs', 'R', 'G', 'GS', 'W', 'L', 'SV', 'HLD', 'ER'] };
  const DECK = ['G', 'GS', 'W', 'L', 'SV', 'HLD'];   // 승패·세이브·홀드·등판: 집계가 온전하지 않은 시즌은 '-'(0으로 보이지 않게)
  const recCounters = (id, t, src) => { const out = {}; for (const k of RZ[t]) out[k] = 0; let any = false; for (const S of src === 'all' ? [L.S.stats, L.S.stats2] : [src === 'farm' ? L.S.stats2 : L.S.stats]) { const c = (t === 'B' ? S.bat : S.pit)[id]; if (c) { any = true; for (const k of RZ[t]) out[k] += c[k] || 0; } } if (any && t === 'P' && !L.decComplete()) out.noDec = true; if (any && t === 'P' && !L.erComplete()) out.noER = true; return any ? out : null; };
  const recDerive = (c, t) => {
    if (t === 'B') { const ab = c.PA - c.BB - c.HBP - c.SF, h = c['1B'] + c['2B'] + c['3B'] + c.HR, tb = c['1B'] + 2 * c['2B'] + 3 * c['3B'] + 4 * c.HR, od = ab + c.BB + c.HBP + c.SF, obp = od ? (h + c.BB + c.HBP) / od : null, slg = ab ? tb / ab : null, avg = ab ? h / ab : null;
      return { PA: c.PA, AB: ab, H: h, '2B': c['2B'], '3B': c['3B'], HR: c.HR, RBI: c.RBI, BB: c.BB, HBP: c.HBP, K: c.K, SB: c.SB, CS: c.CS, AVG: avg, OBP: obp, SLG: slg, OPS: obp === null || slg === null ? null : obp + slg, ISO: slg === null ? null : slg - avg, 'K%': c.PA ? c.K / c.PA : null, 'BB%': c.PA ? c.BB / c.PA : null }; }
    const ip = c.outs / 3, d = x => ip ? x / ip : null, dk = k => (c.noDec || c[k] === undefined || c[k] === null) ? null : c[k];
    return { G: dk('G'), W: dk('W'), L: dk('L'), SV: dk('SV'), HLD: dk('HLD'), IP: ip, BF: c.BF, H: c.H, HR: c.HR, BB: c.BB, HBP: c.HBP, K: c.K, R: c.R, ER: c.noER ? null : c.ER, ERA: c.noER ? null : d(c.ER * 9), RA9: d(c.R * 9), WHIP: d(c.H + c.BB), 'K/9': d(c.K * 9), 'BB/9': d(c.BB * 9), 'HR/9': d(c.HR * 9), 'K/BB': c.BB ? c.K / c.BB : ip ? c.K : null, 'K%': c.BF ? c.K / c.BF : null, 'BB%': c.BF ? c.BB / c.BF : null };
  };
  const recGames = () => Math.max(1, ...L.standings().map(x => x.w + x.l + x.d));
  function recRows(t, o) {   // o: { src:'main'|'farm'|'all', team, q, all(기록 없는 선수도) }
    const g = recGames(), minPA = o.q ? Math.ceil(3.1 * g) : 1, minOut = o.q ? 3 * g : 1, out = [];
    for (const p of Object.values(L.S.players)) {
      if (p.type !== t || (o.team && p.team !== o.team) || !(p.team in KO) && o.team) continue;
      const c = recCounters(p.id, t, o.src); if (!c && !o.all) continue; if (c && (t === 'B' ? c.PA < minPA : c.outs < minOut)) continue; if (!c && !o.team) continue;
      const sb = c && o.src !== 'all' ? (t === 'B' ? L.saberB(p, o.src === 'farm', c) : L.saberP(p, o.src === 'farm', c)) : null;   /* 세이버(현재 시즌·1군/2군 각각의 리그 평균 기준) */
      out.push(Object.assign({ p, has: !!c }, recDerive(c || Object.fromEntries(RZ[t].map(k => [k, 0])), t), t === 'B' ? { wOBA: sb ? sb.wOBA : null, 'wRC+': sb ? sb['wRC+'] : null, WAR: sb ? sb.WAR : null } : { FIP: sb ? sb.FIP : null, WAR: sb ? sb.WAR : null }));
    }
    return { rows: out, g };
  }
  function recRowsPast(t, year, o) {   // 지난 시즌 리그 기록(상위 타자·투수 70명씩 저장분)
    const LRr = (L.S.leagueRows || {})[year]; if (!LRr) return { rows: [], g: 144 }; const out = [], names = L.careerCols()[t === 'B' ? 'B' : 'P'], g = 144;
    for (const r of LRr[t === 'B' ? 'B' : 'P']) {
      const [id, ko, team, pos, age] = r, c = Object.fromEntries(RZ[t].map(k => [k, 0])); names.forEach((k, i) => { c[k] = r[5 + i] || 0; }); if (t !== 'B' && r.length < 5 + names.length) c.noDec = true; if (t !== 'B') { const ei = names.indexOf('ER'); if (r[5 + ei] === null || r[5 + ei] === undefined) c.noER = true; }
      if (o.team && team !== o.team) continue; if (o.q && (t === 'B' ? c.PA < Math.ceil(3.1 * g) : c.outs < 3 * g)) continue;
      out.push(Object.assign({ p: { id, ko, team, pos: t === 'B' ? pos : undefined, role: t === 'P' ? pos : undefined, age }, has: true, past: true }, recDerive(c, t)));
    }
    return { rows: out, g };
  }
  const REC_B = [['PA', '타석'], ['AB', '타수'], ['H', '안타'], ['2B', '2루타'], ['3B', '3루타'], ['HR', '홈런'], ['RBI', '타점'], ['BB', '볼넷'], ['HBP', '사구'], ['K', '삼진'], ['SB', '도루'], ['CS', '도실'], ['AVG', '타율'], ['OBP', '출루율'], ['SLG', '장타율'], ['OPS', 'OPS'], ['ISO', 'ISO'], ['K%', '삼진%'], ['BB%', '볼넷%'], ['wOBA', 'wOBA'], ['wRC+', 'wRC+'], ['WAR', 'WAR']];
  const REC_P = [['G', '경기'], ['W', '승'], ['L', '패'], ['SV', '세이브'], ['HLD', '홀드'], ['IP', '이닝'], ['BF', '상대타자'], ['H', '피안타'], ['HR', '피홈런'], ['BB', '볼넷'], ['HBP', '사구'], ['K', '탈삼진'], ['R', '실점'], ['ER', '자책'], ['ERA', 'ERA'], ['FIP', 'FIP'], ['WAR', 'WAR'], ['RA9', 'RA9'], ['WHIP', 'WHIP'], ['K/9', 'K/9'], ['BB/9', 'BB/9'], ['HR/9', 'HR/9'], ['K/BB', 'K/BB'], ['K%', '삼진%'], ['BB%', '볼넷%']];
  const REC_LOW = new Set(['ERA', 'FIP', 'RA9', 'WHIP', 'BB/9', 'HR/9', 'BB%', 'CS']);   // 낮을수록 좋은 지표(첫 정렬 방향)
  const recFmt = (k, v) => v === null || v === undefined ? '-' : ['AVG', 'OBP', 'SLG', 'OPS', 'ISO'].includes(k) ? pct3(v) : k === 'K%' || k === 'BB%' ? (v * 100).toFixed(1) + '%' : k === 'IP' ? Math.floor(v + 1e-9) + (Math.round((v % 1) * 3) ? '.' + Math.round((v % 1) * 3) : '') : ['ERA', 'FIP', 'RA9', 'WHIP', 'K/9', 'BB/9', 'HR/9', 'K/BB'].includes(k) ? v.toFixed(2) : k === 'wOBA' ? pct3(v) : k === 'wRC+' ? Math.round(v) : k === 'WAR' ? v.toFixed(1) : v;
  function recTable(t, rows, R, o) {   // o: { limit, my, total }
    const cols = t === 'B' ? REC_B : REC_P, st = R.s[t], k = st.k, d = st.d, me = U();
    rows.sort((a, b) => { const x = a[k], y = b[k]; if (x === null || x === undefined) return (y === null || y === undefined) ? 0 : 1; if (y === null || y === undefined) return -1; return d * (x - y) || (a.p.id < b.p.id ? -1 : 1); });
    const shown = o.limit ? rows.slice(0, o.limit) : rows;
    const th = `<thead><tr><th class="l n">#</th><th class="l">선수</th><th class="l">${o.my ? '구분' : '팀'}</th>${cols.map(([key, lab]) => `<th class="n ${key === k ? 'sorted' : ''}" data-act="recSort" data-a="${t}|${key}" title="${lab} 순 정렬" style="cursor:pointer">${lab}${key === k ? (d < 0 ? ' ▼' : ' ▲') : ''}</th>`).join('')}</tr></thead>`;
    const lvl = p => p.active ? '1군' : L.isInj(p) ? '부상' : '2군';
    const body = shown.map((x, i) => `<tr class="${L.S.players[x.p.id] ? 'click ' : ''}${x.p.team === me ? 'me' : ''} ${o.my && !x.has ? 'dim' : ''}" ${L.S.players[x.p.id] ? `data-act="player" data-a="${x.p.id}"` : ''}><td class="l n">${i + 1}</td><td class="l"><b>${esc(x.p.ko)}</b><span class="muted small"> ${t === 'B' ? posName[x.p.pos] || x.p.pos : x.p.role === 'SP' ? '선발' : '구원'}·${x.p.age}</span></td><td class="l">${o.my ? lvl(x.p) : x.p.team in KO ? esc(KO[x.p.team]) : '<span class="muted">' + esc(x.p.team) + '</span>'}</td>${cols.map(([key]) => `<td class="n ${key === k ? 'sorted' : ''}">${x.has || !o.my ? recFmt(key, x[key]) : '-'}</td>`).join('')}</tr>`).join('');
    let tot = ''; if (o.total) { const sum = Object.fromEntries(RZ[t].map(c => [c, 0])); let any = false; for (const x of rows) { const c = recCounters(x.p.id, t, o.src); if (c) { any = true; for (const c2 of RZ[t]) sum[c2] += c[c2]; if (c.noDec) sum.noDec = true; } } if (any) { const dv = recDerive(sum, t); tot = `<tr class="tot"><td></td><td class="l"><b>팀 합계</b></td><td></td>${cols.map(([key]) => `<td class="n"><b>${recFmt(key, dv[key])}</b></td>`).join('')}</tr>`; } }
    return `<div class="tablewrap" style="max-height:${o.my ? 62 : 70}vh;overflow:auto;margin-top:${o.flush ? 0 : 8}px"><table class="rec">${th}<tbody>${body || `<tr><td class="muted" colspan="${cols.length + 3}">조건에 맞는 기록이 아직 없습니다.</td></tr>`}${tot}</tbody></table></div>`;
  }
  function screenRecords() {
    const R = ui.rec = Object.assign({ v: 'lg', t: 'B', farm: false, team: '', q: true, n: 50, src: 'all', s: { B: { k: 'OPS', d: -1 }, P: { k: 'RA9', d: 1 } } }, ui.rec || {});
    const vSeg = tseg([['v|my', '내 선수'], ['v|lg', '리그 전체']].concat(L.atReady && L.atReady() ? [['v|at', '역대 통산']] : []).concat(L.classList ? [['v|cls', '드래프트 세대']] : []), 'recSet', 'v|' + R.v, 'aria-selected', '기록 보기');
    const tool = (h, info, row1, row2) => `<div class="card rtool"><div class="rtrow"><h2>${h}</h2>${info ? `<span class="muted small">${info}</span>` : ''}${vSeg}${row1 || ''}</div>${row2 ? `<div class="rtrow">${row2}</div>` : ''}</div>`;
    const tip = moreTip('열 머리를 누르면 그 지표로 정렬합니다(같은 열을 다시 누르면 방향 반전). 이 게임의 경기 엔진이 추적하는 항목만 보여 줍니다 — 자책점·승패·세이브·경기 수 같은 항목은 아직 집계하지 않습니다. 정규시즌 기록이며 포스트시즌은 포함되지 않습니다.');
    if (R.v === 'at' && L.atReady && L.atReady()) return tool('선수 기록', '', '') + alltimeHtml(R);
    if (R.v === 'cls' && L.classList) return tool('선수 기록', '', '') + classHtml();
    if (R.v === 'my') {
      const o = { src: R.src, team: U(), q: false, all: true }, B = recRows('B', o), P2 = recRows('P', o);
      const srcSeg = tseg([['src|all', '1군+2군'], ['src|main', '1군만'], ['src|farm', '2군만']], 'recSet', 'src|' + R.src, 'aria-pressed', '기록 범위');
      const part = (k, nm, rs, t) => { const op = foldOpen('rec_my_' + k, true); return `<div class="tgrp grp" data-act="rgFold" data-a="rec_my_${k}" data-open="${op ? 1 : 0}" aria-expanded="${op}"><span class="gar">${op ? '▾' : '▸'}</span> <b>${nm}</b> <span class="muted">${rs.rows.length}명 · 열 머리를 누르면 정렬</span></div>${op ? recTable(t, rs.rows, R, { my: true, total: true, src: R.src, flush: true }) : ''}`; };
      return `${tool(`${KO[U()]} 선수 기록`, `${L.S.year} · 타자 ${B.rows.length} · 투수 ${P2.rows.length}`, srcSeg + tip)}<div class="card tcard">${part('B', '타자', B, 'B')}${part('P', '투수', P2, 'P')}</div>`;
    }
    const years = Object.keys(L.S.leagueRows || {}).map(Number).sort((a, b) => b - a); if (R.year && !years.includes(R.year)) R.year = null;
    const src = R.farm ? 'farm' : 'main', { rows, g } = R.year ? recRowsPast(R.t, R.year, { team: R.team, q: R.q }) : recRows(R.t, { src, team: R.team, q: R.q && !R.farm });
    const r1 = tseg([['t|B', '타자'], ['t|P', '투수']], 'recSet', 't|' + R.t, 'aria-pressed', '타자·투수') + (R.year ? '' : tseg([['farm|0', '1군'], ['farm|1', '2군']], 'recSet', 'farm|' + (R.farm ? 1 : 0), 'aria-pressed', '1군·2군'))
      + (R.farm && !R.year ? '' : tseg([['q|' + (R.q ? 0 : 1), R.t === 'B' ? `규정타석(${Math.ceil(3.1 * g)})` : `규정이닝(${g})`, '누르면 규정 기준을 켜고 끕니다']], 'recSet', R.q ? 'q|0' : '', 'aria-pressed', '규정 기준'));
    const r2 = `${years.length ? `<label class="small muted">시즌 <select data-sel="recyear"><option value="">올해(${L.S.year})</option>${years.map(y => `<option value="${y}" ${R.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select></label>` : ''}<label class="small muted">구단 <select data-sel="recteam"><option value="">전체</option>${TEAMS.map(t => `<option value="${t}" ${R.team === t ? 'selected' : ''}>${KO[t]}</option>`).join('')}</select></label><span class="small muted">${R.year || L.S.year} ${R.year ? '1군 정규시즌(상위 70명 저장분)' : R.farm ? '2군(퓨처스)' : '1군 정규시즌'} · ${rows.length}명${rows.length > R.n ? ' 중 상위 ' + R.n + '명' : ''}</span>${tip}`;
    return `${tool('선수 기록', '', r1, r2)}<div class="card tcard">${recTable(R.t, rows, R, { limit: R.n, flush: true })}${rows.length > R.n ? `<div class="row" style="padding:6px 10px"><button class="sm" data-act="recMore">더 보기 (+50)</button></div>` : ''}</div>`;
  }

  /* 역대 통산(장기 A): KBO 공식 통산 순위(2026 종료, 검증된 기준선 이상 전원) + 게임 진행 기록 · 기록 도전 */
  function alltimeHtml(R) {
    const cats = L.atCats(), c = cats.some(x => x.c === R.atc) ? R.atc : 'HR', B = L.alltimeBoard(c), me = U(), nf = v => v.toLocaleString();
    const tabs = `<div class="row" style="gap:6px;flex-wrap:wrap">${cats.map(x => `<button class="sm" aria-pressed="${x.c === c}" data-act="recSet" data-a="atc|${x.c}">${x.lab}</button>`).join('')}</div>`;
    const st = x => x.active ? `<span class="ha">현역</span> ${x.team === 'MIL' ? '군 복무' : KO[x.team] ? esc(KO[x.team]) : x.team === 'FA' ? 'FA' : ''}` : x.ly ? `<span class="muted">은퇴 · ${x.ly} ${esc(KO[x.team] || x.team || '')}</span>` : '<span class="muted">은퇴</span>';
    const rows = B.list.map((x, i) => { const gap = i > 0 && x.active ? B.list.slice(0, i).filter(y => y.v > x.v).pop() : null;
      return `<tr class="${x.active && x.team === me ? 'me ' : ''}${x.active ? 'click' : ''}"${x.active ? ` data-act="player" data-a="${x.id}"` : ''}><td>${x.rank}</td><td class="l">${esc(x.name)}${x.real ? '' : ' <span class="small muted">(가상)</span>'}</td><td><b>${nf(x.v)}</b></td><td class="l small">${st(x)}</td><td class="small muted">${gap ? `${esc(gap.name)}까지 ${nf(gap.v - x.v + 1)}` : ''}</td></tr>`; }).join('');
    const ch = L.atChase({ mine: true }).slice(0, 8), chL = L.atChase().filter(x => x.team !== me).slice(0, 6);
    const chRow = x => `<tr class="click${x.team === me ? ' me' : ''}" data-act="player" data-a="${x.id}"><td class="l">${esc(x.name)} <span class="small muted">${esc(KO[x.team] || x.team)}</span></td><td class="l">${x.kind === 'ms' ? `통산 ${nf(x.goal)}${x.lab}${x.nth ? ` <span class="small muted">(역대 ${x.nth}번째)</span>` : ''}` : `${x.lab} 역대 ${x.trank}위 ${esc(x.target)} 추월`}</td><td>${nf(x.v)}</td><td><b>${nf(x.left)}</b></td></tr>`;
    const chT = (a, h) => a.length ? `<h3 style="margin:12px 0 4px">${h}</h3><div class="tablewrap"><table><thead><tr><th class="l">선수</th><th class="l">목표</th><th>현재</th><th>남음</th></tr></thead><tbody>${a.map(chRow).join('')}</tbody></table></div>` : '';
    return `<div class="card"><div class="row"><h2 style="margin:0">KBO 역대 통산 ${B.lab}</h2><span class="sp"></span><span class="small muted">${L.S.year} · ${nf(B.cut)} 이상 ${B.list.length}명</span></div>${tabs}
      <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>순위</th><th class="l">선수</th><th>통산</th><th class="l">상태</th><th>윗 순위까지</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${moreTip('출처: KBO 공식 기록실 선수 통산기록(정규시즌), 2026 시즌 종료 기준. 항목별 기준선(' + cats.map(x => x.lab + ' ' + nf((L.alltimeBoard(x.c) || {}).cut || 0)).join('·') + ') 이상은 KBO 주간 예상 달성 기록(2024~2026)의 ‘역대 N번째’와 대조해 빠진 선수가 없음을 확인한 전원입니다. 2027년부터는 게임 진행 기록(1군 정규시즌)이 더해집니다. ‘역대 N번째’ 소식은 기준선 이상 이정표에만 붙습니다. 득점은 경기 엔진이 선수별로 세지 않아 제외했습니다.')}</div>
      <div class="card"><h2>기록 도전</h2><p class="small muted">다음 통산 이정표 또는 바로 위 역대 순위까지 남은 수(비율이 작은 순).</p>${chT(ch, KO[me] + ' 선수') || '<p class="small muted">우리 팀에는 가까운 기록 도전이 없습니다.</p>'}${chT(chL, '다른 구단')}</div>`;
  }

  /* 드래프트 세대(장기 B): 게임 안 드래프트로 들어온 가상 선수들의 세대별 성과 */
  function classHtml() {
    const C = L.classList(), me = U(), log = (L.S.idLog || []).slice(-8).reverse();
    const who = x => `<button class="linkbtn" data-act="player" data-a="${x.id}">${esc(x.name)}</button><span class="small muted"> ${x.rd}R ${x.pick}순위 · ${esc(KO[x.team] || (x.team === 'MIL' ? '군 복무' : '은퇴'))} · ${x.v}</span>${x.nick ? ` <span class="ha">‘${esc(x.nick)}’</span>` : ''}`;
    const rows = C.map(c => `<div class="card" style="margin:8px 0"><div class="row"><b>${c.y + 1} 드래프트</b>${c.tag ? ` <span class="ha">${esc(c.tag)}</span>` : ''}<span class="sp"></span><span class="small muted">지명 ${c.drafted}명 · 현역 ${c.alive}명 · 누적 가치 ${c.tot}</span></div>
      ${c.top.length ? `<div class="small" style="margin-top:4px">대표 선수: ${c.top.map(who).join(' · ')}</div>` : ''}${c.mine.length ? `<div class="small" style="margin-top:4px">우리 지명(${KO[me]}): ${c.mine.slice(0, 6).map(who).join(' · ')}${c.mine.length > 6 ? ` 외 ${c.mine.length - 6}명` : ''}</div>` : ''}</div>`).join('');
    return `<div class="card"><div class="row"><h2 style="margin:0">드래프트 세대</h2><span class="sp"></span><span class="small muted">${C.length}개 세대</span></div>
      <p class="small muted">게임 안 드래프트로 들어온 가상 선수들의 세대별 기록입니다. 지명 3·5·8년차에 같은 연차의 다른 세대와 누적 가치를 비교해 ‘황금 세대’·‘흉작 세대’를 가립니다.</p>
      ${C.length ? rows : '<p class="small muted">아직 게임 안 드래프트가 열리지 않았습니다(첫 시즌이 끝난 뒤 오프시즌 드래프트부터 기록됩니다).</p>'}
      ${log.length ? `<h3 style="margin:12px 0 4px">최근 드래프트 이야기</h3>${log.map(x => `<div class="small">${x.y} · ${esc(x.t)}</div>`).join('')}` : ''}
      ${moreTip('대상은 게임이 만든 가상 선수뿐입니다(실제 KBO 선수와 실제 2027 지명 선수에게는 별명·세대 평가를 붙이지 않습니다). 누적 가치 = 시즌마다 쌓는 WAR 대용(영구결번 기준과 같은 값). 별명 기준(⚠ 게임 설정): 1년차 시즌 가치 2.4 이상 ‘괴물 신인’, 5라운드 이하 지명이 3.0 이상 ‘N라운드 신화’, 28세 이상 첫 3.0 이상 ‘늦깎이 신화’, 전체 1~3순위가 4년차까지 누적 3.0 미만이면 ‘무게’, 그 뒤 3.0 이상이면 ‘늦게 핀 1순위’. 세대 평가: 다른 세대 2개 이상과 비교해 최고이면서 중간값의 1.25배 이상 ‘황금 세대’, 최저이면서 0.7배 이하 ‘흉작 세대’.')}</div>`;
  }

  /* ---------------- 이적시장 ---------------- */
  function screenMarket() {
    const tabs = [['trade', '트레이드'], ['fa', 'FA 시장']];
    return `<div class="tabs" role="tablist">${tabs.map(t => `<button role="tab" aria-selected="${ui.market === t[0]}" data-act="mtab" data-a="${t[0]}">${t[1]}</button>`).join('')}</div>${ui.market === 'trade' ? screenTrade() : screenFA()}`;
  }
  function injAutoCard() {   // 부상 자동 관리(내 팀)
    const m = L.injAuto(), opt = [['off', '직접'], ['fill', '자동 대체'], ['full', '대체+복귀']], desc = { off: '부상자가 생기면 직접 콜업·교체합니다. 모든 복귀 선수를 결정 카드로 묻습니다.', fill: '부상으로 비는 1군 자리를 같은 유형(같은 포지션 우선)의 건강한 2군 선수로 자동 채웁니다. 복귀 선수가 1군 최저 선수보다 낫지 않으면 결정 카드 없이 소식으로만 알립니다.', full: '자동 대체에 더해, 복귀한 선수가 1군 최저 선수보다 낫다면 자동으로 1군에 올립니다(복귀 알림 없이).' }[m];
    return `<div class="card"><div class="row" style="flex-wrap:wrap;gap:6px"><b>부상 자동 관리</b><span class="sp"></span>${opt.map(([k, t]) => `<button class="sm ${m === k ? 'primary' : ''}" data-act="injAuto" data-a="${k}">${t}</button>`).join('')}</div><div class="small muted" style="margin-top:4px">${desc} 결과는 구단 소식에 남고, 라인업·로테이션은 자동 보정됩니다.</div></div>`;
  }
  const lockChip = p => L.faLocked && L.faLocked(p) ? ` <span class="chip" title="${esc('FA 이적 계약 후 1년 동안 다른 구단에 양도(트레이드)할 수 없습니다. ' + L.faLockStr(p) + '부터 가능' + (p.faLock.est ? ' (계약일 미상, 추정)' : ''))}">양도 불가</span>` : '';   /* 이적 FA 1년 양도 금지 */
  function playerRow(p, checked, act, extra) {
    return `<tr><td class="l"><label class="row" style="gap:6px"><input type="checkbox" data-act="${act}" data-a="${p.id}" ${checked ? 'checked' : ''}${L.faLocked && L.faLocked(p) && !checked ? ' disabled' : ''}>${esc(p.ko)}</label>${lockChip(p)}</td><td class="l">${pos(p)}</td><td class="n">${p.age}</td><td>${ovrChip(L.ovr(p))}</td><td class="n">${money(p.contract.salary)}</td><td class="n">${money(L.marketValue(p))}</td></tr>`;
  }
  /* 트레이드 협상 패널: 단장 대화 · 호감도/인내심 · 현금 · 행동 버튼 · 합의 후 실행 */
  function ttPanel(T, tt, give, get, dealSame) {
    if (!L.ttStart) return '';
    if (!tt || tt.state === 'closed') { const bl = L.ttBlock(T.team); return `<div class="row"><button class="primary" data-act="ttStart" ${bl ? 'disabled' : ''}>${esc(KO[T.team])} 단장과 협상 시작</button></div>${bl ? `<p class="small neg">${esc(bl)}</p>` : ''}`; }
    const chat = tt.log.map(x => x.who === 'sys' ? `<div class="nb sys ${x.k || ''}">${esc(x.text)}</div>` : x.who === 'me' ? `<div class="nb me"><span class="nw">감독</span>${esc(x.text)}</div>` : `<div class="nb them"><span class="nw">${esc(KO[tt.ai])} 단장</span>${esc(x.text)}</div>`).join('');
    const bar = (v, lab) => { const lv = v >= 60 ? 'good' : v >= 35 ? 'mid' : 'low'; return `<span class="gauge ${lv}"><span class="gbar"><i style="width:${Math.max(3, Math.min(100, v))}%"></i></span><span class="gtxt">${lab} ${Math.round(v)}</span></span>`; };
    const head = `<div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">${bar(tt.mood, '단장 호감도')}${bar(Math.max(0, tt.pat), '인내심')}<span class="small muted">${tt.state === 'open' ? `기회 ${Math.max(0, tt.max - tt.round)}번 남음` : tt.state === 'agreed' ? '합의' : '결렬'}</span></div>`;
    let act = '';
    if (tt.state === 'open') {
      const cm = L.ttCashMax(), u = tt.used || {};
      act = `<div class="row" style="gap:6px;align-items:center;flex-wrap:wrap"><label class="small">현금 얹기(억) <input class="num" type="number" step="0.5" min="0" max="${cm}" data-sel="ttcash" value="${+T.cash || 0}"></label><span class="small muted">최대 ${cm}억 · 상대 평가에는 현금 1억 = 가치 0.6</span></div>
        <div class="row" style="gap:6px;flex-wrap:wrap"><button class="primary" data-act="ttPropose" ${give.length && get.length ? '' : 'disabled'}>이 조건으로 제안</button>${tt.counter ? '<button class="primary" data-act="ttAccept">역제안 수락</button>' : ''}<button class="sm" data-act="ttDo" data-a="counter" ${get.length || tt.last ? '' : 'disabled'} title="상대가 원하는 조건을 직접 말하게 합니다(인내심 −6, 기회 1번)">역제안 요청</button><button class="sm" data-act="ttDo" data-a="needs" ${u.needs ? 'disabled' : ''} title="상대 구단의 급한 자리를 실제 전력으로 알려 줍니다">필요 포지션 묻기</button><button class="sm" data-act="ttDo" data-a="rapport" ${u.rapport ? 'disabled' : ''} title="호감도 +6(라이벌 +3). 호감도가 높을수록 요구 차액이 줄어듭니다">관계 다지기</button><button class="sm" data-act="ttDo" data-a="bluff" ${u.bluff ? 'disabled' : ''} title="상대 필요 포지션 선수가 내 제안에 있으면 요구 차액 −4%p, 없으면 역효과(호감도 −8·인내심 −15)">다른 구단 언급</button><button class="sm" data-act="ttLeave">협상 마치기</button></div>`;
    } else if (tt.state === 'agreed') act = `<div class="row" style="gap:6px"><button class="primary" data-act="doTrade" ${dealSame ? '' : 'disabled'}>합의한 조건으로 트레이드 실행</button><button class="sm" data-act="ttLeave">취소</button></div>${dealSame ? '' : '<p class="small neg">선택한 선수·현금이 합의한 조건과 다릅니다. 합의 조건으로 되돌리거나 다시 협상하세요.</p>'}`;
    else act = `<div class="row"><button class="sm" data-act="ttLeave">닫기</button></div>`;
    return `<div class="ttbox">${head}<div class="neg-chat tt-chat" aria-live="polite">${chat}</div>${act}</div>`;
  }
  function screenTrade() {
    const S = L.S, ais = TEAMS.filter(t => t !== U()); if (!ui.trade.team) ui.trade.team = ais[0];
    const T = ui.trade, mine = L.players(U()).sort((a, b) => L.marketValue(b) - L.marketValue(a)), theirs = L.players(T.team).sort((a, b) => L.marketValue(b) - L.marketValue(a));
    const okId = (id, t) => L.isPickTok && L.isPickTok(id) ? L.pickValid(id, t) : P(id) && P(id).team === t;
    const give = [...T.give].filter(id => okId(id, U())), get = [...T.get].filter(id => okId(id, T.team)), hasPk = L.isPickTok && [...give, ...get].some(L.isPickTok);
    const ev = give.length && get.length ? (hasPk ? L._ttEval(T.team, give, get, 0, null) : L.evaluateTrade(T.team, give, get)) : null;
    const th = '<thead><tr><th class="l">선수</th><th class="l">포지션</th><th>나이</th><th>OVR</th><th>연봉</th><th>가치</th></tr></thead>';
    const tt = L.ttDeal !== undefined && L.S.tt && L.S.tt.ai === T.team ? (L._ttLive(), L.S.tt) : null, deal = tt && tt.state === 'agreed' ? tt.deal : null, dealSame = deal && deal.give.length === give.length && deal.give.every(x => give.includes(x)) && deal.get.length === get.length && deal.get.every(x => get.includes(x)) && (+T.cash || 0) === deal.cash;
    const msg = !L.canTrade() ? '<p class="neg">지금은 트레이드할 수 없습니다(트레이드 마감 또는 포스트시즌).</p>' : ev ? (ev.vGive === undefined ? `<p class="neg">${esc(ev.why)}</p>` : `<p class="small muted">${hasPk ? '지명권 포함 참고(호감도 보통 기준)' : '시장 가치 기준 참고'}: 상대가 받는 가치 ${ev.vGive} / 기본 요구 ${ev.need}. 실제 수락 여부는 단장과의 협상(필요 포지션·운영 성향·호감도·현금)으로 정해집니다.</p>`) : '<p class="muted">내 선수와 상대 선수를 고른 뒤 단장과 협상하세요.</p>';
    const talk = ttPanel(T, tt, give, get, dealSame);
    const grpT = (list, side, set, act) => [['P', '투수'], ['B', '타자']].map(([ty, nm]) => { const r = list.filter(p => p.type === ty); if (!r.length) return ''; const k = 'tr_' + side + '_' + ty, op = foldOpen(k, true), on = r.filter(p => set.has(p.id)).length, av = r.reduce((a, p) => a + L.ovr(p), 0) / r.length;
      return grpHead(k, nm, `${r.length}명 · 평균 OVR ${av.toFixed(1)}${on ? ` · <b class="fg">${on}명 선택</b>` : ''}`, 6, op) + (op ? r.map(p => playerRow(p, set.has(p.id), act)).join('') : ''); }).join('');
    return `<div class="card rtool"><div class="rtrow"><h2>트레이드</h2><label class="small muted">상대 구단 <select data-sel="ttteam">${ais.map(t => `<option value="${t}" ${t === T.team ? 'selected' : ''}>${KO[t]}</option>`).join('')}</select></label><span class="muted small">내보냄 <b class="fg">${give.length}</b> · 영입 <b class="fg">${get.length}</b></span><button class="sm" data-act="clearTrade">선택 해제</button>${moreTip(`가치는 능력치·나이·잠재력을 반영한 시장 가치(억 원)입니다. 상대 단장은 자기 선수를 높게 평가해 보통 12% 안팎의 차액을 요구하고(호감도에 따라 4~20%), 팀 핵심 2명에는 훨씬 큰 대가를, 필요한 자리·성향에 맞는 선수에는 더 높은 값을 쳐 줍니다. 시즌 중에는 ${110}일차까지 가능합니다. 영입한 선수는 2군으로 들어오므로 1군에 등록해야 합니다.`)}</div></div>
      <div class="card ttmsg">${msg}${talk}</div>
      <div class="grid two"><div class="card tcard"><div class="tchead"><b>내 선수</b> <span class="muted small">내보냄 · 시장 가치순</span></div><div class="tablewrap tall"><table class="rost">${th}<tbody>${grpT(mine, 'mine', T.give, 'tgive')}</tbody></table></div></div>
      <div class="card tcard"><div class="tchead"><b>${KO[T.team]} 선수</b> <span class="muted small">영입 · 시장 가치순</span></div><div class="tablewrap tall"><table class="rost">${th}<tbody>${grpT(theirs, 'their', T.get, 'tget')}</tbody></table></div></div></div>
      ${pickCards(T)}`;
  }
  /* 신인 지명권: 다음 드래프트 지명권만, 예상 순번(현재 순위 역순)·추정 가치(실제 후보 풀 시장 가치 기준) */
  function pickCards(T) {
    if (!L.picksOf) return ''; const D = L.pickYear();
    if (!D) return '<div class="card"><h2>신인 지명권</h2><p class="small muted">드래프트가 진행 중이라 지명권을 거래할 수 없습니다. 드래프트가 끝나면 다음 해 지명권을 거래할 수 있습니다.</p></div>';
    const row = (x, act, set) => `<tr><td class="l"><label class="row" style="gap:6px"><input type="checkbox" data-act="${act}" data-a="${x.tok}" ${set.has(x.tok) ? 'checked' : ''}>${x.rd}라운드${x.orig !== x.owner ? ` <span class="small muted">(${esc(KO[x.orig])} 원소속)</span>` : ''}</label></td><td class="n">${x.slot === null ? '-' : (x.fixed ? '' : '약 ') + (x.slot + 1) + '순번'}</td><td class="n">${x.pool ? money(x.raw) : '-'}</td></tr>`;
    const th = '<thead><tr><th class="l">지명권</th><th>예상 순번</th><th>추정 가치</th></tr></thead>', mineP = L.picksOf(U()), theirP = L.picksOf(T.team);
    return `<div class="card"><h2>${D} 신인 지명권</h2><p class="small muted" style="margin:4px 0">KBO는 선수와 함께 다음 드래프트 지명권을 트레이드할 수 있습니다. 지명권끼리만은 맞바꿀 수 없고 한 구단이 한 번에 내주는 지명권은 2장까지입니다. 예상 순번은 ${L.S.phase === 'offseason' && D === L.S.off.year ? '확정된 지난 시즌 순위 역순' : '현재 순위 역순(시즌 결과에 따라 바뀜)'}, 추정 가치는 그 순번에 해당하는 실제 후보 풀의 시장 가치에 불확실성을 반영한 값입니다(⚠ 게임 설정). 리빌딩 구단은 지명권을 더 높게, 우승 도전 구단은 낮게 봅니다. 지명권 트레이드는 단장 협상에서 합의해야 실행됩니다.</p>
      <div class="grid two"><div><b class="small">내 지명권 (내보냄)</b><div class="tablewrap"><table>${th}<tbody>${mineP.map(x => row(x, 'tgive', T.give)).join('') || '<tr><td colspan="3" class="muted small">없음</td></tr>'}</tbody></table></div></div>
      <div><b class="small">${esc(KO[T.team])} 지명권 (영입)</b><div class="tablewrap"><table>${th}<tbody>${theirP.map(x => row(x, 'tget', T.get)).join('') || '<tr><td colspan="3" class="muted small">없음</td></tr>'}</tbody></table></div></div></div></div>`;
  }
  const f1 = x => (Math.round(x * 10) / 10).toFixed(1);
  const moreTip = full => `<details class="dmore"><summary aria-label="자세히 보기" title="자세히 보기">i</summary><div class="dfull small muted">${full}</div></details>`;   // 설명 원문(근거·가정)은 접어서 보존
  /* ---- 보직(30세 이상 투수) ---- */
  function roleBlock(p) {
    if (p.team !== U() || p.type !== 'P' || p.age < 30) return '';
    const cur = p.role === 'SP' ? 'SP' : 'RP', man = p.roleMan, low = p.stamina < 50;
    return `<div class="card" style="margin:8px 0"><b>보직</b> <span class="small muted">30세 이상은 육성 방향 대신 보직만 정할 수 있습니다.</span>
      <div class="row" style="gap:6px;margin:6px 0"><button class="sm ${cur === 'SP' ? 'primary' : ''}" data-act="rolePick" data-a="${p.id}|SP">선발${cur === 'SP' && man === 'SP' ? ' (지정)' : ''}</button><button class="sm ${cur === 'RP' ? 'primary' : ''}" data-act="rolePick" data-a="${p.id}|RP">구원${cur === 'RP' && man === 'RP' ? ' (지정)' : ''}</button></div>
      <div class="small muted">체력 ${p.stamina}${low ? ' — 50 미만이라 선발로 쓰면 이닝이 짧습니다' : ''}. 선발로 지정하면 1군·2군 선발 로테이션 후보에 우선 편성되고, 구원으로 지정하면 선발 후보에서 빠집니다. 표시 보직도 바로 바뀝니다.</div></div>`;
  }
  /* ---- 육성 방향 ---- */
  function devBlock(p) {
    if (p.team !== U() || p.age > 29 || !L.S.coach) return '';
    const plans = L.devPlans(p), cur = L.devPlan(p), auto = !(p.dev && !p.dev.auto), fc = L.devForecast(p, 3), isP = p.type === 'P';
    const sel = plans.map(pl => `<button class="sm ${pl === cur ? 'primary' : ''}" data-act="devPlan" data-a="${p.id}|${pl}">${L.planName(pl)}${pl === cur && auto ? ' (자동)' : ''}</button>`).join(' ');
    const row = pl => { const f = fc[pl]; return `<tr class="${pl === cur ? 'me' : ''}"><td class="l"><b>${L.planName(pl)}</b></td>${f.map((x, i) => `<td class="n">${i ? x.ovr.toFixed(1) : Math.round(x.ovr)}</td>`).join('')}<td class="n"><b>${f[3].fit.toFixed(1)}</b></td></tr>`; };
    return `<div class="card" style="margin:8px 0"><b>육성 방향</b> <span class="small muted">${isP ? '선발·승리조·추격조(롱릴리프)·마무리 중 성장 방향을 정합니다. 코치진 능력에 따라 성장 속도가 달라집니다.' : '강화할 능력을 정합니다.'}</span><div class="row" style="gap:6px;margin:6px 0">${sel}</div>
      <div class="tablewrap"><table><thead><tr><th class="l">방향</th><th>현재</th><th>+1년</th><th>+2년</th><th>+3년</th><th>3년 후 적합도</th></tr></thead><tbody>${plans.map(row).join('')}</tbody></table></div>
      <div class="small muted">3년 성장 경로 예측(OVR 평균, 같은 선수를 12번 시뮬레이션). 코치진 보정 포함: 투수 ${esc(L.coachGrade(L.coachRating(U(), 'stuff')))}·${esc(L.coachGrade(L.coachRating(U(), 'control')))}·${esc(L.coachGrade(L.coachRating(U(), 'stamina')))}(구위·제구·체력), 타격 ${esc(L.coachGrade(L.coachRating(U(), 'contact')))}. 선발 방향은 체력이 50 이상이 되면 선발 투수로 전환됩니다.</div></div>`;
  }
  /* ---- 코치진 ---- */
  function coachRow(c, act) {
    const sp = new Set(c.spec || []);
    return `<tr><td class="l"><b>${esc(c.name)}</b>${c.origin === 'real' ? ' <span class="chip in" title="' + esc(c.src) + '">실명(보도)</span>' : c.origin === 'market' ? ' <span class="chip">시장</span>' : ' <span class="chip" title="가상 인물">가상</span>'}${c.lv ? ` <span class="muted small">${esc(c.lv)}</span>` : ''}</td><td class="l">${esc(c.role)}</td>${['stuff', 'control', 'stamina', 'contact', 'power', 'eye', 'defense', 'speed', 'mgmt'].map(f => { const v = c[f]; return `<td class="n ${sp.has(f) ? 'pos' : 'muted'}" title="${L.coachFieldName(f)} ${v}">${sp.has(f) || v >= 55 ? '<b>' + L.coachGrade(v) + '</b>' : L.coachGrade(v)}<span class="muted small"> ${v}</span></td>`; }).join('')}<td class="n">${c.salary.toFixed(1)}억</td><td>${act}</td></tr>`;
  }
  function screenCoach() {
    const S = L.S; if (!S.coach) return '<div class="card"><p class="muted">코치 정보가 없습니다.</p></div>';
    const C = S.coach, t = U(), mine = L.coachesOf(t), mk = L.coachMarket().sort((a, b) => b.salary - a.salary), lim = L.coachLimit(), room = L.faRoom(t), head = '<th class="l">코치</th><th class="l">보직</th><th>구위</th><th>제구</th><th>체력</th><th>컨택</th><th>파워</th><th>선구</th><th>수비</th><th>주루</th><th>관리</th><th>연봉</th><th></th>';
    const lg = TEAMS.map(x => ({ x, n: L.coachesOf(x).length, m: C.mgr[x] })).sort((a, b) => (L.coachRating(b.x, 'stuff') + L.coachRating(b.x, 'control') + L.coachRating(b.x, 'stamina')) - (L.coachRating(a.x, 'stuff') + L.coachRating(a.x, 'control') + L.coachRating(a.x, 'stamina')));
    return `<div class="kpis"><div class="kpi"><div class="l">육성 코치 / 정원</div><div class="v">${mine.length} / ${lim}</div></div><div class="kpi"><div class="l">감독</div><div class="v" style="font-size:18px">${esc(C.mgr[t].name)}</div></div><div class="kpi"><div class="l">코치 변동 비용</div><div class="v">${L.coachPayDelta(t) >= 0 ? '+' : ''}${L.coachPayDelta(t).toFixed(1)}억</div></div><div class="kpi"><div class="l">FA 여유자금</div><div class="v ${room < 0 ? 'neg' : ''}">${room.toFixed(1)}억</div></div></div>
      <div class="card"><h2>우리 팀 육성 코치진</h2><div class="small muted">능력치 등급 S≥75 · A≥65 · B≥55 · C≥45 · D≥35 (숫자는 20~80). 굵은 등급이 전문 분야. 정원은 리그 평균(${lim}명)이며 정원을 넘어도 불이익은 없고 신규 영입만 정원 이내입니다. <b>능력치는 모두 가상 값</b>(자료 없음). 코치 명단은 사용자 제공 1군 감독·코치(2026-10)와 퓨처스 감독·코치 명단이고, 보직은 선수 시절 포지션(드래프트 자료)으로 추정했습니다. 2027 보도 변동(한화 감독·코치 개편, 롯데·SSG 퓨처스 감독, 신규 영입) 반영.</div>
        <div class="tablewrap"><table><thead><tr>${head}</tr></thead><tbody>${mine.map(c => coachRow(c, `<button class="sm" data-act="fireCoach" data-a="${c.id}">해임</button>`)).join('')}</tbody></table></div></div>
      <div class="card"><h2>코치 시장 (${mk.length}명)</h2><div class="small muted">영입 연봉은 팀 예산(FA 여유자금 ${room.toFixed(1)}억) 안에서만 가능하고 코치 변동 비용으로 재정에 반영됩니다. 시장 코치는 가상 인물이며 오프시즌마다 일부 교체됩니다. ${mine.length >= lim ? '<b>정원이 찼습니다. 해임 후 영입하세요.</b>' : ''}</div>
        <div class="tablewrap"><table><thead><tr>${head}</tr></thead><tbody>${mk.map(c => coachRow(c, `<button class="sm primary" data-act="hireCoach" data-a="${c.id}" ${mine.length >= lim || room < c.salary ? 'disabled' : ''}>영입</button>`)).join('')}</tbody></table></div></div>
      <div class="card"><h2>리그 코칭 수준 (투수 육성 순)</h2><div class="tablewrap"><table><thead><tr><th class="l">팀</th><th class="l">감독</th><th>코치 수</th><th>투수(구위·제구·체력)</th><th>타격(컨택·파워·선구)</th><th>수비·주루</th><th>육성관리</th></tr></thead><tbody>${lg.map(r => { const g = (...f) => f.map(k => L.coachGrade(L.coachRating(r.x, k))).join('·'); return `<tr class="${r.x === t ? 'me' : ''}"><td class="l">${teamTag(r.x)}</td><td class="l">${esc(r.m.name)}${r.m.virtual ? ' <span class="chip" title="' + esc(r.m.src || '가상') + '">가상</span>' : ''}</td><td class="n">${r.n}</td><td class="n">${g('stuff', 'control', 'stamina')}</td><td class="n">${g('contact', 'power', 'eye')}</td><td class="n">${g('defense', 'speed')}</td><td class="n">${g('mgmt')}</td></tr>`; }).join('')}</tbody></table></div></div>${lineageCard()}`;
  }
  function injBlock(p) {
    if (p.prev) var prev = `<div class="small muted">2026 시즌 기록이 없어(장기 부상) 2025·2024 기록으로 능력치를 산정했습니다.</div>`;
    if (!p.inj || p.inj.apply === false && !p.inj.generated) return (p.prev ? prev : '') + (p.inj && p.inj.apply === false ? `<div class="small muted">2026 부상: ${esc(p.inj.dx)} (${esc(p.inj.since)}) — 복귀 예정 ${esc(p.inj.ret)}</div>` : '');
    if (!L.isInj(p)) return (p.prev ? prev : '') + `<div class="small muted">부상 이력: ${esc(p.inj.dx)} (복귀 완료)</div>`;
    return `<div class="card" style="border-left:4px solid var(--warn,#d97706);margin:8px 0"><b>부상자 명단</b> · ${esc(p.inj.dx)}<div class="small">${esc(p.inj.since)} · 복귀 예정 <b>${L.injDateStr(p)}</b> (${L.injLeft(p)}일 남음)</div><div class="small muted">${esc(p.inj.basis || '')}${p.inj.generated ? '' : ' — 복귀 시점은 보도 기반 추정이며, 재활 경과에 따라 달라질 수 있습니다.'}</div></div>${p.prev ? prev : ''}`;
  }
  /* 선수 상태 한 줄: 컨디션 · 충성도 · 불만 · 성장(현재 OVR → 스카우트 추정 상한). 기존 값의 읽기 전용 시각화 */
  function statusStrip(p) {
    const mine = p.team === U(), out = [], meter = (lab, val, pct, cls, tip, center) => `<div class="smeter ${cls}" title="${esc(tip)}"><span class="sl">${lab}</span><span class="sb${center ? ' c' : ''}"><i style="${center ? (pct >= 50 ? `left:50%;width:${pct - 50}%` : `left:${pct}%;width:${50 - pct}%`) : `width:${pct}%`}"></i></span><b>${val}</b></div>`;
    if (mine) { const m = L.moodOf(p); out.push(meter('컨디션', (m > 0 ? '+' : '') + m, 50 + m * 12.5, m > 0 ? 'good' : m < 0 ? 'bad' : '', `컨디션 ${m > 0 ? '+' : ''}${m} (−4~+4): 경기 능력치 OVR 약 ${(m * 0.55).toFixed(1)} 보정`, true)); }
    const lo = mine && !p.foreign ? L.loyalty(p) : null; if (lo) out.push(meter('충성도', lo.v, lo.v, lo.v >= 70 ? 'good' : lo.v < 40 ? 'bad' : '', `구단 충성도 ${lo.v}/100: 재계약·FA 협상 할인에 반영`));
    const g = Math.round(p.grv || 0); if (mine && (g >= 20 || p.unrest)) out.push(meter('불만', p.unrest && L.unrestStageName ? L.unrestStageName(p.unrest.stage) : g, g, g >= 62 ? 'bad' : g >= 40 ? 'warn' : '', `불만 ${g}/100 — 50 면담 요구 · 62 이적 요청`));
    if (p.peak !== undefined && p.scout && p.age <= 27) { const o = L.ovr(p), c = Math.max(o, Math.round(p.scout.ceil)), dl = (p.devLog || []).filter(x => x.y >= L.S.year - 1).reduce((a, x) => a + x.v, 0);
      out.push(`<div class="smeter grow" title="${esc(`현재 OVR ${o} → 스카우트 추정 상한 ${c}(실제 정점은 다를 수 있음)${dl ? ` · 최근 상한 변화 ${dl > 0 ? '+' : ''}${Math.round(dl * 10) / 10}` : ''}`)}"><span class="sl">성장</span><span class="sb g"><i style="width:${Math.round(o / 85 * 100)}%"></i><u style="left:${Math.round(o / 85 * 100)}%;width:${Math.round((c - o) / 85 * 100)}%"></u></span><b>${o}→${c}${dl ? `<em class="${dl > 0 ? 'up' : 'dn'}">${dl > 0 ? '▲' : '▼'}</em>` : ''}</b></div>`); }
    { const rc = rumChip(p); if (rc) out.push(rc.trim()); }
    return out.length ? `<div class="sstrip">${out.join('')}</div>` : '';
  }
  function shpChip(p) {   /* 실전 감각(sharp.js): 모든 구단 같은 규칙이므로 상대 선수에게도 표시 */
    const s = L.shpTag && L.shpTag(p); if (!s) return '';
    return ` <span class="chip ${s.v > 0 ? 'in' : 'warn'}" title="${esc(`실전 감각 ${s.v > 0 ? '좋음' : '저하'} — ${s.why}: 경기 능력치가 컨디션 약 ${s.steps > 0 ? '+' : ''}${s.steps}단계만큼 보정되며, 1군 경기일 ${s.n}일에 걸쳐 사라집니다`)}">${s.v > 0 ? '감각↑' : '감각↓'}</span>`;
  }
  function moodChip(p) { return moodChip0(p) + shpChip(p); }
  function moodChip0(p) {
    if (p.team !== U()) return ''; const m = L.moodOf(p); if (!m) return '';
    const until = p.mood && L.S.day < p.mood.until ? p.mood.until : (L.S.teamMood && L.S.day < L.S.teamMood.until ? L.S.teamMood.until : null);
    return ` <span class="chip ${m > 0 ? 'in' : 'warn'}" title="컨디션 ${m > 0 ? '+' : ''}${m}: 경기 능력치가 OVR 약 ${m > 0 ? '+' : ''}${(m * 0.55).toFixed(1)} 보정됩니다${until ? ' (~' + L.dateStr(until) + ')' : ''}">${m > 0 ? '▲호조' : '▼부진'}${Math.abs(m)}</span>`;
  }
  function unrestChip(p) { const u = p.unrest; if (u) return ` <span class="chip ${['slack', 'awol', 'notice', 'restr'].includes(u.stage) ? 'warn' : 'in'}" title="불만 ${Math.round(p.grv || 0)}/100">${esc(L.unrestStageName(u.stage) + (u.kind ? '·' + u.kind : ''))}</span>`; return (p.grv || 0) >= 40 ? ` <span class="chip" title="불만 ${Math.round(p.grv)}/100">불만 ${Math.round(p.grv)}</span>` : ''; }
  function injChip(p) { if (!L.isInj(p)) return ''; if (p.inj.unrest) return unrestChip(p) || ' <span class="chip warn">이탈</span>'; const n = L.injLeft(p); return ` <span class="chip warn" title="${esc(p.inj.dx)} · ${esc(p.inj.basis || '')} · 복귀 예정 ${L.injDateStr(p)}">부상 ~${L.injDateStr(p).slice(2)} (${n}일)</span>`; }
  function bidCell(bi) {
    if (!bi) return '<span class="muted">-</span>';
    const pe = bi.pend ? `<div class="pos"><b>내 제시 보류 중</b> (연 ${f1((bi.pend.bonus + bi.pend.salary * bi.pend.years) / bi.pend.years)}억 × ${bi.pend.years}년 · ${bi.pendLeft}일 남음)</div>` : '';
    if (!bi.n) return `<span class="muted">입찰 없음</span>${pe}`;
    return `<b>${bi.n}개 구단 경쟁</b>${bi.bids.slice(0, 3).map(b => `<div>${KO[b.team]} 연 ${b.per.toFixed(2)}억 × ${b.y}년</div>`).join('')}${pe}`;
  }
  /* 보호선수 지정(FA 보상): 내 팀이 A·B등급 외부 FA를 영입할 때 원소속 구단이 지명할 수 없는 선수 */
  function protectCard() {
    const S = L.S, t = U(), n = L.faList().filter(p => !p.foreign && p.faInfo && p.faInfo.grade && p.faInfo.grade !== 'C' && p.faInfo.from !== t).length;
    const log = (S.compLog || []).filter(c => c.year === S.year && !c.pending).slice(-6).reverse();
    const logHtml = log.length ? `<details style="margin-top:6px"><summary class="small">FA 보상 내역 (${log.length})</summary><ul class="news">${log.map(c => `<li><span class="d">${c.grade}</span><span>${esc(P(c.id) ? P(c.id).ko : '')} ${KO[c.from] || ''}→${KO[c.to] || ''}: ${esc(c.text)}</span></li>`).join('')}</ul></details>` : '';
    if (!n) return logHtml ? `<div class="card">${logHtml}</div>` : '';
    const open = !!ui.protOpen, prot = new Set(S.protect || L.compProtected(t, 'B')), el = L._compEligible(t).sort((a, b) => L.marketValue(b) - L.marketValue(a));
    const aProt = new Set(L.compProtected(t, 'A')), cnt = el.filter(p => prot.has(p.id)).length;
    return `<div class="card"><div class="row"><b>보호선수 명단</b><span class="muted small">A등급 영입 시 ${aProt.size}명 · B등급 25명 보호 (지정 ${cnt}/25${S.protect ? '' : ', 자동'})</span><span class="sp"></span><button class="sm" data-act="protToggle">${open ? '닫기' : '편집'}</button></div>
      <div class="small muted" style="margin-top:4px">A·B등급 외부 FA를 영입하면 보호선수 외 1명이 보상선수로 지명될 수 있습니다. 원소속 구단이 후보 가치와 보상금을 비교해 선택합니다. 보상금은 영입 구단 보수에 즉시 계상됩니다.</div>
      ${open ? `<div class="row" style="margin:6px 0"><button class="sm" data-act="protAuto">자동(가치 상위 25명)</button><span class="small muted">체크한 선수가 보호됩니다. A등급은 체크한 선수 중 가치 상위 20명만 보호됩니다.</span></div><div class="tablewrap tall"><table><tbody>${el.map(p => `<tr><td data-stop="1"><input type="checkbox" data-act="protSet" data-a="${p.id}" ${prot.has(p.id) ? 'checked' : ''}></td><td class="l"><b>${esc(p.ko)}</b> <span class="muted small">${pos(p)} · ${p.age}세</span></td><td>${ovrChip(L.ovr(p))}</td><td class="n small">${f1(L.marketValue(p))}억</td><td class="small muted">${aProt.has(p.id) ? 'A·B 보호' : prot.has(p.id) ? 'B만 보호' : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}${logHtml}</div>`;
  }
  function persuadeCard() {
    const pr = ui.persuade; if (!pr) return ''; const p = P(pr.id); if (!p || p.team !== 'FA') { ui.persuade = null; return ''; }
    const o = L.boardOdds(pr.id, pr.offer); if (!o.ok || o.need <= 0) { ui.persuade = null; return ''; }
    const pe = (L.S.fin.teams[U()].pers || { n: 0 });
    return `<div class="card evcard"><h2>예산 초과 — 이사회 설득</h2><div class="small">${esc(p.ko)} 영입 연 비용 <b>${f1(o.cost)}억</b>이 FA 여유자금 <b>${f1(o.room)}억</b>을 <b>${f1(o.need)}억</b> 초과합니다. 이사회를 설득하면 올 시즌 예산을 늘려 영입할 수 있습니다.</div>
      <div class="kpis" style="margin-top:8px"><div class="kpi"><div class="l">성공 확률</div><div class="v">${Math.round(o.prob * 100)}%</div><div class="small muted">신뢰도·선수 가치·초과 비율 반영</div></div><div class="kpi"><div class="l">이사회 신뢰도</div><div class="v">${f1(L.S.fin.teams[U()].trust)}</div><div class="small muted">성공 −${f1(Math.min(8, 2 + o.need * 0.4))} · 실패 −3</div></div><div class="kpi"><div class="l">설득 횟수</div><div class="v">${pe.n}/${o.max}</div><div class="small muted">${o.left > 0 ? o.left + '일 뒤 재논의' : '지금 요청 가능'}</div></div></div>
      <div class="row" style="margin-top:8px"><button class="primary" data-act="persuade" data-a="${pr.id}" ${o.left > 0 || pe.n >= o.max ? 'disabled' : ''}>이사회 설득하기</button><button data-act="persuadeCancel">취소</button><span class="small muted">조건을 낮추면(연봉·계약금·기간) 필요한 초과분이 줄어 확률이 올라갑니다.</span></div></div>`;
  }
  function relCost(p) { const c = L.releaseCost(p.id); return `<div class="small neg" style="margin-top:6px">방출해도 계약은 남습니다: 위약금 <b>${f1(c.total)}억</b>(이번 시즌 ${f1(c.thisYear)}억${c.rec.length > 1 ? ' + 이후 ' + (c.rec.length - 1) + '시즌' : ''}), FA 예산·재정에 계속 잡힙니다.${c.trust < 0 ? ` 이사회 신뢰도 ${c.trust}.` : ''}${c.core ? ' 오랜 핵심 선수 방출은 팬·선수단 반응이 좋지 않습니다.' : ''}</div>`; }
  function faCalendar() {
    const S = L.S, m = S.faMkt; if (!m) return '';
    if (m.closed) return `<div class="card"><b>FA 협상 마감</b> <span class="muted small">— 개막 전 FA 계약이 모두 정리되었습니다. 남은 선수는 시장에서 계속 영입할 수 있습니다.</span></div>`;
    const left = L.faDaysLeft(), log = (S.faLog || []).filter(x => x.year === S.year).slice(0, 5).map(x => `<li><span class="d">${L.faDateStr(x.day)}</span><span>${esc(x.text)}</span></li>`).join('');
    return `<div class="card"><div class="row"><h2>FA 협상 기간</h2><b>${L.faDateStr(m.day)}</b><span class="muted small">(1월 1일 개시 · 개막 전 ${left}일 남음 · ${L.faDateStr(75)}까지)</span><span class="sp"></span>
      <button data-act="faDay" data-a="1" ${left <= 0 ? 'disabled' : ''}>+1일</button><button data-act="faDay" data-a="3" ${left <= 0 ? 'disabled' : ''}>+3일</button><button data-act="faDay" data-a="7" ${left <= 0 ? 'disabled' : ''}>+7일</button><button class="primary" data-act="faClose">FA 마감${S.phase === 'offseason' ? '' : ' · 개막'}</button></div>
      <details style="margin-top:6px"><summary class="small">협상 규칙 보기 (요구액 하락 현재 −${Math.round((1 - L._marketDecay()) * 100)}%)</summary><div class="small muted" style="margin-top:4px"><b>미계약 기간이 길어질수록 요구액이 내려갑니다(현재 개시가 대비 −${Math.round((1 - L._marketDecay()) * 100)}%, 마감까지 최대 −30%).</b> AI 구단은 관심 선수에게 입찰하고 매일 상한까지 금액을 올립니다. 선수는 <b>연 보수(계약금 비중 선호) · 선호 기간 · 원소속 구단(+2%)</b>을 종합해 점수가 가장 높은 제시를 수락합니다. 내 제시가 경쟁 입찰보다 낮으면 5일간 보류되어 매일 재평가되므로, 금액을 올려 다시 제시하거나 '경쟁 이기는 제시'를 사용하세요. FA 마감 시 입찰 중인 계약이 확정되고 AI가 로스터를 정리합니다.</div></details>${log ? `<ul class="news" style="margin-top:6px">${log}</ul>` : ''}</div>`;
  }
  /* 외국인·아시아쿼터 시장: FA 제도(등급·보상·계약금·다년)가 없고 1년 계약, 신규 상한·재계약 인상 한도, 보유 슬롯 규정이 적용된다 */
  const foreignOvr = p => { const e = L.fEst(p); return e.exact ? ovrChip(L.ovr(p)) : `${ovrChip(Math.max(20, Math.min(80, Math.round(e.o))))}<div class="small muted" title="스카우트 조사로 오차를 줄일 수 있습니다">±${e.sd}</div>`; };
  function foreignSub(p) {
    const e = L.fEst(p); if (e.exact) return subHtml(p); const rp = L.fReport(p), sc = L.scouts();
    const btns = sc.map(s => { const done = p.fsc && p.fsc.by[s.id] && p.fsc.by[s.id].n >= 1; return `<button class="sm" data-act="scoutFor" data-a="${p.id}:${s.id}" ${done ? 'disabled' : ''} title="${esc(s.name)} 해외 ${s.abroad === undefined ? 45 : s.abroad} · 조사비 ${L.scoutProbeCost()}억">${esc(s.name)}${done ? ' ✓' : ''}</button>`; }).join(' ');
    return `<div class="small muted">KBO 기록 없음 — 능력 불확실(조사 ${e.n}회 · 확신도 ${e.conf})</div>${rp ? `<span class="sub">${Object.entries(rp.sub).map(([k, v]) => `<span>${k} <b>${v}</b></span>`).join('')}</span><div class="small muted">세부 능력 ±${rp.sd}</div>` : ''}${sc.length ? `<div class="chips wrap" style="margin-top:4px">${btns}</div>` : '<div class="small muted">스카우트를 고용하면 조사할 수 있습니다(운영 ▸ 스카우팅).</div>'}`;
  }
  function subCard() {   // 부상 대체 외국인(정규시즌 · 일반 외국인·아시아쿼터 · 6주 이상 부상)
    const S = L.S, el = L.subEligible(), subs = L.subList(), sw = L.fSwapInfo(), dl = L.postDeadline();
    const head = `<div class="row"><h2 style="margin:0">부상 대체 외국인</h2><span class="sp"></span><span class="small muted">시즌 중 교체 ${sw.n}/${sw.max}회 · 포스트시즌 등록 마감 ${dl.str.slice(5).replace('-', '월 ')}일${dl.passed ? '(지남)' : ''}</span></div>`;
    const rule = `<div class="small muted" style="margin:4px 0">외국인 선수(일반·아시아쿼터)가 6주(42일) 이상 치료가 필요한 부상이면 재활 선수명단에 올리고 같은 유형의 대체 선수를 월 최대 10만 달러(1.4억, 아시아쿼터는 2만 달러 0.28억)에 계약할 수 있습니다. 교체 횟수는 차감되지 않으며 3명 한도 밖에 둡니다. 선수가 복귀하면 7일 안에 대체 선수를 해지하거나 정식 전환(교체 1회 차감, 기존 선수 웨이버)해야 합니다. 비용은 계약 시 올해 비용으로 확정되며, 계약이 끝나면 즉시 FA로 공시됩니다. 8월 15일 이후 계약한 선수는 포스트시즌에 나갈 수 없습니다. 아시아쿼터는 대상이 아닌 것으로 가정했습니다(⚠).</div>`;
    const rowEl = x => `<div class="slotrow"><div class="row" style="flex-wrap:nowrap"><div style="flex:1;min-width:0"><button class="linkbtn" data-act="player" data-a="${x.p.id}"><b>${esc(x.p.ko)}</b></button> <span class="muted small">${pos(x.p)} · ${esc(x.p.inj ? x.p.inj.dx : '부상')} · 총 ${x.days}일 · 복귀 ${esc(L.injDateStr(x.p))}</span></div><button class="sm primary" data-act="subOpen" data-a="${x.p.id}">대체 선수 영입</button></div></div>`;
    const rowSub = x => { const c = x.p, o = x.orig, bk = !!c.sub.back, left = bk ? Math.max(0, 7 - (S.day - c.sub.back)) : null;
      return `<div class="slotrow"><div class="row" style="flex-wrap:nowrap"><div style="flex:1;min-width:0"><b>${esc(c.ko)}</b> <span class="muted small">${pos(c)} · OVR ${L.ovr(c)} · ${c.sub.mo}개월(~${L.dateStr(c.sub.end)}) · ${c.sub.cost}억</span><div class="small">${o ? `대체 대상 ${esc(o.ko)} ${bk ? '<span class="chip in">복귀 — ' + left + '일 안에 결정</span>' : '<span class="chip warn">재활 중</span>'}` : ''}</div></div></div>
        <div class="chips">${bk ? '' : `<button class="sm" data-act="subExtendA" data-a="${c.id}">1개월 연장(+${L.subCost(1, c.aq)}억)</button>`}<button class="sm" data-act="subDecideA" data-a="${c.id}:release">계약 해지</button>${bk ? `<button class="sm primary" data-act="subDecideA" data-a="${c.id}:convert" ${sw.n >= sw.max ? 'disabled' : ''} title="기존 선수 웨이버 · 교체 1회 차감">정식 전환</button>` : ''}</div></div>`; };
    if (S.phase !== 'regular' && !subs.length) return `<div class="card">${head}${rule}<div class="small muted">정규시즌에만 이용할 수 있습니다.</div></div>`;
    return `<div class="card">${head}${rule}${subs.map(rowSub).join('')}${el.map(rowEl).join('')}${!subs.length && !el.length ? '<div class="small muted">지금 대체 대상이 없습니다(6주 이상 부상인 일반 외국인이 없음).</div>' : ''}</div>`;
  }
  function subSheet() {
    const id = ui.subFor; if (!id || !L) return ''; const o = P(id), el = L.subEligible().find(x => x.p.id === id); if (!o || !el) { ui.subFor = null; return ''; }
    const cands = L.subCands(o.aq).map(c => ({ c, e: L.fEst(c) })).sort((a, b) => b.e.o - a.e.o).slice(0, 40), mx = L.subMaxMonths(), mo = Math.min(mx, ui.subMo || Math.min(2, mx)), cur = ui.subCand && cands.some(x => x.c.id === ui.subCand) ? ui.subCand : (cands[0] ? cands[0].c.id : ''), dl = L.postDeadline();
    return `<div class="sheet-bg" data-act="subClose"><div class="sheet" data-stop="1" role="dialog" aria-label="부상 대체 외국인 영입"><div class="grabber"></div>
      <h2>${esc(o.ko)} 대체 선수 영입</h2><div class="small muted">${esc(o.inj ? o.inj.dx : '부상')} · 총 ${el.days}일 · 복귀 예정 ${esc(L.injDateStr(o))} · 재활 선수명단에 등재됩니다.</div>
      <div class="row" style="margin-top:8px"><select data-sel="subcand" style="flex:1;min-width:0">${cands.map(x => `<option value="${x.c.id}" ${x.c.id === cur ? 'selected' : ''}>${esc(x.c.ko)} · ${x.c.type === 'P' ? (x.c.role === 'SP' ? '선발' : '구원') : posName[x.c.pos]} · ${x.c.age}세 · 추정 ${Math.round(x.e.o)}${x.e.exact ? '' : '±' + x.e.sd}${x.c.team === 'DRAFT' ? ' · 해외 후보' : ' · FA'}</option>`).join('')}</select>
        <select data-sel="submo">${Array.from({ length: mx }, (_, i) => i + 1).map(v => `<option value="${v}" ${v === mo ? 'selected' : ''}>${v}개월</option>`).join('')}</select></div>
      <div class="small" style="margin-top:6px">비용 <b>${L.subCost(mo, o.aq)}억</b>(월 ${o.aq ? '0.28' : '1.4'}억 × ${mo}개월) · FA 여유자금 ${L.faRoom(U()).toFixed(1)}억${dl.passed ? ' · <span class="chip warn">8월 15일 이후라 포스트시즌 출전 불가</span>' : ''}</div>
      <div class="small muted" style="margin-top:4px">해외 후보는 스카우트 관찰로 능력 추정이 정교해집니다. 계약하면 올해 비용이 바로 확정됩니다.</div>
      <div class="row" style="margin-top:10px"><button class="sm primary" data-act="subSignA" data-a="${id}" ${cands.length ? '' : 'disabled'}>계약</button><button class="sm" data-act="subClose">닫기</button></div></div></div>`;
  }
  /* V327 입찰 결과: 가장 최근 시장(개막 전·오프시즌)의 외국인 결정 기록 — 누가 몇 구단의 제시를 받아 어디로 갔는지, 우리 제시의 확률과 결과 */
  function fbResultCard(aq) {
    const log = L.S.fbLog || []; if (!log.length) return ''; const t = U(), top = log[0], key = x => x.y + '|' + (x.mk || ''), cur = log.filter(x => key(x) === key(top));
    const mk = top.mk === 'off' ? `${top.y} 시즌 후 오프시즌` : top.mk === 'pre' ? `${top.y} 개막 전` : `${top.y}년`, list = cur.filter(x => x.aq === undefined || !!x.aq === !!aq);
    const nKBO = cur.filter(x => x.to !== 'OVS').length, nOvs = cur.length - nKBO, mineN = cur.filter(x => x.mine).length, wonN = cur.filter(x => x.mine && x.to === t).length;
    const nm = x => x === 'OVS' ? '해외 리그' : x === t ? '<b>우리</b>' : KO[x] || x, win = x => (x.offers || []).find(o => o.t === x.to);
    const rows = list.map(x => { const w = win(x); return `<tr class="${x.to === t ? 'me' : ''}"><td class="l small">${L.faDateStr(x.d)}</td><td class="l"><b>${esc(x.ko)}</b></td><td class="l">${nm(x.to)}${x.pct ? ` <span class="muted small">(${Math.round(x.pct)}%)</span>` : ''}</td><td class="n">${x.n}개 구단</td><td class="n">${w ? `${money(w.tot)}<div class="small muted">보장 ${w.g}%</div>` : '<span class="muted">-</span>'}</td><td class="n">${x.my ? `${money(x.my.tot)}<div class="small ${x.to === t ? 'pos' : 'muted'}">보장 ${x.my.g}% · 확률 ${Math.round(x.my.pct)}% · ${x.to === t ? '성사' : '밀림'}</div>` : x.mine ? '제시함' : '<span class="muted">-</span>'}</td></tr>`; }).join('');
    return `<div class="card"><div class="row"><h2 style="margin:0">입찰 결과 — ${mk}</h2><span class="sp"></span><span class="muted small">결정 ${cur.length}건 · KBO 구단 ${nKBO} · 해외 리그 ${nOvs}${mineN ? ` · 우리 제시 ${mineN}건 중 ${wonN}건 성사` : ''}</span></div>
      <div class="small muted" style="margin:4px 0">선수가 결정한 순서입니다. 괄호는 결정 때 그 선택의 확률, '계약 총액'은 고른 구단의 제시(해외 리그는 금액 비공개)입니다.</div>
      ${list.length ? `<details${list.some(x => x.mine) ? ' open' : ''}><summary class="small">${aq ? '아시아쿼터' : '일반 외국인'} ${list.length}건 보기</summary><div class="tablewrap"><table><thead><tr><th class="l">결정일</th><th class="l">선수</th><th class="l">선택</th><th>제시 받음</th><th>계약 총액</th><th>우리 제시</th></tr></thead><tbody>${rows}</tbody></table></div></details>` : `<div class="small muted">이 시장에서 ${aq ? '아시아쿼터' : '일반 외국인'} 결정은 아직 없습니다.</div>`}</div>`;
  }
  function screenFAForeign(aq, all) {
    const t = U(), mine = L.foreignOf(t), gen = mine.filter(x => !x.aq), aqs = mine.filter(x => x.aq), room = L.faRoom(t);
    const list0 = all.filter(p => p.foreign && !!p.aq === aq), overN = list0.filter(p => !L.foreignSignable(p, t)).length, showOver = !!ui.faOver;   // 연봉 상한을 넘어 영입할 수 없는 선수는 기본으로 숨긴다
    const list = list0.filter(p => showOver || L.foreignSignable(p, t)).sort((a, b) => ui.faSort === 'ovr' ? L.fEst(b).o - L.fEst(a).o : ui.faSort === 'age' ? a.age - b.age : L.fSortKey(b) - L.fSortKey(a));   // 가상 외국인은 추정만으로 정렬(진짜 값 비노출)
    const slot = aq ? `아시아쿼터 보유 ${aqs.length}/1명` : `일반 외국인 보유 ${gen.length}/3명 (투수 ${gen.filter(x => x.type === 'P').length} · 타자 ${gen.filter(x => x.type === 'B').length})`;
    const rule = aq ? '아시아쿼터는 구단당 1명, 신규 연봉 상한 2.8억(20만 달러), 재계약 시 직전 연봉 +1.4억까지, 1년 계약입니다.' : '일반 외국인은 구단당 3명(같은 포지션 3명 불가), 신규 계약 1명 14억(100만 달러) 상한, 원소속 재계약은 개인 상한 없이 합산 상한 안에서, 1년 계약입니다.';
    const fb = L.fbOn && L.fbOn(), fbFull = x => !L.fbMine(x.id) && mine.filter(y => !!y.aq === !!x.aq).length + L.fbPend(t, x.aq) >= (x.aq ? 1 : 3);   /* V327 외국인 입찰: 시장 기간에는 즉시 계약 대신 '제시' — 결정일에 선수가 고른다 */
    const fbCols = p => { const e = L.fbOffers(p.id), my = L.fbMine(p.id), riv = e ? e.offers.filter(o => o.t !== t) : [], best = riv.slice().sort((a, b) => (b.sal + b.opt) - (a.sal + a.opt))[0], dl = e ? Math.max(0, e.dl - L.S.faMkt.day) : null;
      return `<td class="n">${riv.length ? `<b>${riv.length}</b>개 구단` : '<span class="muted">-</span>'}</td><td class="n">${best ? `${money(best.sal + best.opt)}<div class="small muted">${KO[best.t] || best.t} · 보장 ${Math.round(best.sal / (best.sal + best.opt) * 100)}%</div>` : '<span class="muted">-</span>'}</td><td class="n">${dl === null ? '<span class="muted small">첫 제시 +5일</span>' : dl === 0 ? '<b class="neg">오늘</b>' : `${dl}일`}</td><td class="n">${my ? `<b>${money(my.sal + my.opt)}</b><div class="small muted">보장 ${f1(my.sal)} + 옵션 ${f1(my.opt)}</div>` : '<span class="muted">-</span>'}</td>`; };
    const fbBtn = p => { const my = L.fbMine(p.id); return L._rsvBlock(p, t) ? `<span class="muted small" title="원소속 구단의 2027 보류선수 — 원소속 구단만 계약할 수 있습니다">보류권(${KO[p.faInfo.from] || ''})</span>` : L._noReturn(p, t) ? '<span class="muted small" title="올해 우리가 보류 명단에서 제외한 선수">재영입 불가</span>' : fbFull(p) ? `<span class="muted small" title="계약·제시 중인 선수로 보유 한도가 찼습니다">자리 없음</span>` : `<button class="sm ${my ? '' : 'primary'}" data-act="fbOpen" data-a="${p.id}">${my ? '제시 수정' : '제시'}</button>`; };
    const myOffers = fb ? L.faList().filter(x => x.foreign && !!x.aq === aq && L.fbMine(x.id)) : [];
    const rows = list.map(p => { const ask = L.askSalary(p), over = !L.foreignSignable(p, t), ok = L.foreignOK(t, p), from = p.faInfo && p.faInfo.from;
      return `<tr${over ? ' class="dim"' : ''}><td class="l"><b>${esc(p.ko)}</b>${from === t ? ' <span class="chip in">원소속</span>' : ''}${L.faStar(p, t) ? ' <span class="chip warn" title="충성도가 높은 우리 출신 스타 — 이사회 특별 승인 대상">프랜차이즈 스타</span>' : ''}</td><td class="l">${pos(p)}</td><td class="n">${p.age}</td><td>${foreignOvr(p)}</td><td class="l small">${from ? KO[from] || '' : '-'}${p.faInfo && p.faInfo.prev ? ` · 직전 ${f1(p.faInfo.prev)}억` : ''}</td><td class="l">${foreignSub(p)}</td><td class="n">${money(ask)}<div class="small muted">상한 ${money(L.foreignCap(p, t))}${over ? ' · <b class="neg">상한 초과</b>' : ''}</div></td>${fb ? fbCols(p) : ''}<td>${over ? '<span class="muted small" title="요구 연봉이 상한을 넘어 영입할 수 없습니다">영입 불가</span>' : fb ? (ok ? fbBtn(p) : '<span class="muted small" title="시장 기간에는 보유 선수를 먼저 방출한 뒤 제시합니다">자리 없음(방출 후 제시)</span>') : ok ? `<button class="sm primary" data-act="negOpen" data-a="${p.id}|foreign" title="${room >= ask ? '에이전트와 협상합니다' : '팀 예산(FA 여유자금)을 넘는 연봉입니다 — 계약은 가능하지만 시즌 손익에 그대로 반영됩니다'}">협상</button>${room >= ask ? '' : '<div class="small" style="color:var(--warn)">예산 초과</div>'}` :   /* 외국인 계약을 막는 것은 규정(보유 한도·연봉 상한·합산 상한)뿐 — 엔진(signFA)도 예산으로 막지 않는다. 예전에는 버튼만 예산으로 비활성화돼 시작 시 빈 외국인 자리를 채울 수 없었다(2026-12-15) */ `<button class="sm" data-act="foreignSlot" data-a="${p.id}" title="보유 한도가 가득 차 기존 선수와 교체해야 합니다">교체 계약</button>`}</td></tr>`; }).join('');
    return `${aq ? '' : subCard()}<div class="card"><div class="row"><h2>${aq ? '아시아쿼터 선수' : '외국인 선수'} 시장</h2><span class="muted small">${slot} · FA 여유자금 ${room.toFixed(1)}억 · 현재 보유: ${mine.map(x => esc(x.ko) + (x.aq ? '(AQ)' : '')).join(', ') || '없음'}</span><span class="sp"></span><select data-sel="fasort"><option value="war" ${ui.faSort === 'war' ? 'selected' : ''}>가치순</option><option value="ovr" ${ui.faSort === 'ovr' ? 'selected' : ''}>능력치순</option><option value="age" ${ui.faSort === 'age' ? 'selected' : ''}>나이순</option></select></div>
      <div class="small muted" style="margin:6px 0">${rule} FA 등급·보상·계약금은 없습니다. ${fb ? '<b>시장 기간에는 입찰제</b>입니다: 대부분 상한을 요구하므로 금액만으로는 갈리지 않고, 첫 제시 뒤 5일째에 선수가 <b>총액·보장 비중·역할(빈 자리)·구단 매력(직전 순위·시장 규모)·스카우트 관계</b>를 보고 한 구단 또는 해외 리그를 고릅니다. 옵션은 성적(WAR 3 이상 전액)에 따라 지급되고 못 받은 몫은 보수에서 빠집니다. 시장 마감 때 남은 제시는 바로 결정됩니다.' : 'AI 구단은 오프시즌 시장이 열리면 바로(개막 전 FA는 마감 때) 리그 외국인 평균에 못 미치는 선수를 바꾸고 빈 자리를 채웁니다.'}${aq ? '' : ` ${(() => { const c = L.foreignCapInfo(t); return `일반 외국인 3명 연봉 합산 상한 <b>${c.total.toFixed(1)}억</b>(${c.season} 시즌: 400만 달러 ${c.base.toFixed(1)}억${c.bonus > 0 ? ` + 장수 외국인 증액 ${c.bonus.toFixed(1)}억 — ${c.list.filter(x => x.ten > 1).map(x => `${esc(x.name)} ${x.ten}년째 +${x.ten - 1}0만$`).join(', ')}` : ''}), 사용 ${c.pay.toFixed(1)}억 · 남은 여유 <b>${c.room.toFixed(1)}억</b>.`; })()} 시즌 중 교체 영입은 연 ${L.fSwapInfo().max}회까지입니다(사용 ${L.fSwapInfo().n}회).`}</div>
      ${myOffers.length ? `<div class="small" style="margin:4px 0">내 제시 ${myOffers.length}건: ${myOffers.map(x => { const e = L.fbOffers(x.id), o = L.fbMine(x.id), od = L.fbOdds(x).find(y => y.t === t); return `<b>${esc(x.ko)}</b> ${money(o.sal + o.opt)}(${Math.max(0, e.dl - L.S.faMkt.day)}일 뒤 · 선택 확률 ${od ? Math.round(od.pct) : 0}%)`; }).join(' · ')}</div>` : ''}
      ${overN ? `<div class="small muted" style="margin:4px 0">요구 연봉이 상한을 넘어 영입할 수 없는 선수 ${overN}명을 ${showOver ? '함께 표시 중' : '숨겼습니다'}. <button class="sm" data-act="faOverToggle">${showOver ? '숨기기' : '보기'}</button></div>` : ''}
      ${list.length ? `<div class="tablewrap"><table><thead><tr><th class="l">선수</th><th class="l">포지션</th><th>나이</th><th>OVR</th><th class="l">직전 구단</th><th class="l">세부 능력</th><th>요구 연봉</th>${fb ? '<th title="우리 말고 제시한 구단 수">관심</th><th>최고 제시</th><th title="첫 제시 후 5일째에 선수가 고릅니다">결정까지</th><th>내 제시</th>' : ''}<th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">시장에 나온 선수가 없습니다.</p>'}</div>${fbResultCard(aq)}`;
  }
  /* ---------------- 라이벌전 · 이 순간 · 경기 되짚기 ---------------- */
  function rivalBlock(opp) {
    const ri = L.rivalInfo(opp); if (!ri) return ''; const r = ri.rec;
    return `<div class="rivalbox"><div class="small">${esc(ri.desc)}</div><div class="small" style="margin-top:4px">올해 맞대결 <b>${r.w}승 ${r.l}패${r.d ? ' ' + r.d + '무' : ''}</b>${r.last.length ? ' · 최근 ' + r.last.map(x => `${x.my}:${x.op}${x.my > x.op ? '승' : x.my < x.op ? '패' : '무'}`).join(', ') : ''}${ri.hist.length ? '<br>지난 시즌 ' + ri.hist.map(h => `${h.y} ${h.w}승 ${h.l}패${h.d ? ' ' + h.d + '무' : ''}`).join(' · ') : ''}</div></div>`;
  }
  const MOM = {
    loaded: { bat: ['만루, 모든 것이 이 타석에 걸렸습니다.', '베이스가 가득 찼습니다. 한 번의 스윙이 경기를 바꿀 수 있습니다.', '만루의 압박 속에 {n}이(가) 타석에 섭니다.'], fld: ['만루 위기, 마운드의 {n}에게 시선이 쏠립니다.', '한 점도 내줄 수 없는 순간입니다. {n}의 승부구가 중요합니다.'] },
    tie9: { bat: ['9회 동점 — 한 점이 승부를 가릅니다.', '끝내기가 걸린 순간입니다.'], fld: ['9회 동점, 실점하면 경기가 끝납니다.', '한 점도 안 됩니다. {n}이(가) 마운드를 지킵니다.'] },
    twoout: { bat: ['2사 득점권 — 마지막 기회입니다.', '아웃카운트 하나 남았습니다. 한 방이 필요합니다.'], fld: ['2사 득점권, 이닝을 끝낼 마지막 한 개입니다.', '아웃카운트 하나만 더 잡으면 됩니다.'] },
    risp: { bat: ['득점권 — 한 방이 필요한 순간입니다.', '주자가 득점권에 있습니다. 타선의 집중력이 중요합니다.'], fld: ['득점권 위기, 실점을 막아야 합니다.', '주자를 홈에 보내지 않는 것이 관건입니다.'] },
    lead1: { bat: ['박빙의 승부가 이어집니다.', '한 점 차 승부, 작은 선택이 결과를 가를 수 있습니다.'], fld: ['한 점 승부, 한 구 한 구가 무겁습니다.', '박빙의 상황에서 마운드의 집중력이 필요합니다.'] },
    save: { bat: ['마지막 반격의 기회입니다.'], fld: ['승리를 지켜야 하는 9회입니다.', '세이브 상황입니다.'] }
  };
  function momentCard(g, us, myBat, myField) {
    const m = L.momentInfo(g, us); if (!m) return ''; const b = g.bases, bt = P(g.batter.id), pp = P(g.pitcher.id), side = myBat ? 'bat' : 'fld', subj = myBat ? bt : pp; if (!subj) return '';
    const pool = (MOM[m.kind] || MOM.lead1)[side], idx = (m.inn * 7 + m.outs * 3 + m.runners + (m.top ? 1 : 0)) % pool.length, line = pool[idx].replace('{n}', esc(subj.ko));
    const baseTxt = m.runners === 3 ? '만루' : m.runners === 0 ? '주자 없음' : [b[0] ? '1루' : '', b[1] ? '2루' : '', b[2] ? '3루' : ''].filter(Boolean).join('·') + ' 주자';
    const opp = us === 'home' ? 'away' : 'home', ls = L.liveScore(g), sc = `${ls[us]}:${ls[opp]}`, dtxt = m.diff === 0 ? '동점' : m.diff > 0 ? `${m.diff}점 리드` : `${-m.diff}점 열세`;
    let facts = ''; const fm = formOf(subj);
    if (myBat) { const pas = g.log.filter(x => x.k === 'PA' && x.b === g.batter), ab = pas.filter(x => !['BB', 'HBP', 'IBB', '번트'].includes(x.e)).length, h = pas.filter(x => ['1B', '2B', '3B', 'HR', '번트안타'].includes(x.e)).length;
      facts = `${esc(subj.ko)} ${ovrChip(L.ovr(subj))} · 올 시즌 ${batLine(subj.id)}${fm ? ' · 최근 ' + esc(fm.txt) : ''} · 오늘 ${ab}타수 ${h}안타`; }
    else { const tr = ui.live.ctx.E.tracking().pit[g.pitcher.id] || { outs: 0, R: 0, K: 0 }; facts = `${esc(subj.ko)} ${ovrChip(L.ovr(subj))} · 올 시즌 ${pitLine(subj.id)}${fm ? ' · 최근 ' + esc(fm.txt) : ''} · 오늘 ${Math.floor(tr.outs / 3)}이닝 ${tr.R}실점 ${tr.K}K`; }
    return `<div class="card momentcard"><div class="small muted">${m.inn}회${m.top ? '초' : '말'} ${m.outs}사 · ${baseTxt} · ${sc} (${dtxt})</div><div class="mline">${line}</div><div class="small">${facts}</div></div>`;
  }
  /* 경기 뒤: 오늘의 승부처(내가 직접 한 수 싸움)와 여파(duel.js 판단의 여파) */
  function duelSumHtml(list, dl) {
    const rows = (list || []).filter(x => x.good === true || x.good === false), pp = x => { const v = Math.round((x.wp1 - x.wp0) * 100); return `<b class="${v >= 0 ? 'pos' : 'neg'}">${v > 0 ? '+' : ''}${v}%p</b>`; }, nm = id => { const p = P(id); return p ? esc(p.ko) : ''; };
    return `<div class="card" style="margin-top:8px"><b>⚔ 오늘의 승부처</b> <span class="muted small">${dl.w}승 ${dl.n - dl.w}패</span>${rows.map(x => `<div class="rvrow ${x.good ? 'good' : 'bad'}"><span class="rvmark">${x.good ? '✔' : '✘'}</span><span>${esc(x.lbl || '')} ${nm(x.me)} vs ${nm(x.opp)} · 수 싸움 ${x.U > 0 ? '+' + x.U : x.U} · 승리 확률 ${pp(x)}</span></div>`).join('')}
      ${dl.msgs.length ? `<div class="small" style="margin-top:6px"><b>여파</b> ${dl.msgs.map(esc).join(' · ')}</div>` : ''}<div class="small muted" style="margin-top:4px">승리 확률은 화면의 참고 모델 값입니다. 여파는 승리 확률이 가장 크게 움직인 승부 하나에만 남습니다(⚠ 게임 설정).</div></div>`;
  }
  function duelCard() {   /* 시즌 승부처 기록 */
    const D = L.duelRec && L.duelRec(); if (!D || !D.n) return `<div class="card"><h2>승부처 기록</h2><div class="small muted">경기 화면에서 수 싸움을 하면 시즌 기록이 쌓입니다.</div></div>`;
    const ps = Object.keys(D.byP).map(id => Object.assign({ id }, D.byP[id])).filter(x => P(x.id)).sort((a, b) => b.wpa - a.wpa), f = v => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%p`;
    const line = x => `<div class="row small"><button class="sm" data-act="player" data-a="${x.id}">${esc(P(x.id).ko)}</button><span class="muted">&nbsp;${x.role === 'pit' ? '투수' : '타자'} ${x.w}/${x.n}</span><span class="sp"></span><b class="${x.wpa >= 0 ? 'pos' : 'neg'}">${f(x.wpa)}</b></div>`;
    return `<div class="card"><h2>승부처 기록 <span class="muted small">${D.y}</span></h2><div class="kpis"><div class="kpi"><div class="l">승부</div><div class="v">${D.n}</div></div><div class="kpi"><div class="l">이김</div><div class="v">${D.w} (${Math.round(D.w / D.n * 100)}%)</div></div><div class="kpi"><div class="l">승리 확률 합</div><div class="v">${f(D.wpa)}</div></div></div>
      ${ps.length ? `<div style="margin-top:6px"><div class="small muted">강했던 선수</div>${ps.slice(0, 3).filter(x => x.wpa > 0).map(line).join('') || '<div class="small muted">—</div>'}<div class="small muted" style="margin-top:4px">아쉬웠던 선수</div>${ps.slice().reverse().slice(0, 3).filter(x => x.wpa < 0).map(line).join('') || '<div class="small muted">—</div>'}</div>` : ''}
      <div class="small muted" style="margin-top:6px">내가 직접 한 수 싸움만 셉니다. 승리 확률 합 = 승부 전후 승리 확률(참고 모델) 변화의 합.</div></div>`;
  }
  function reviewHtml(rv) {
    if (!rv || !rv.length) return ''; const good = rv.filter(x => x.v === 'good').length, bad = rv.filter(x => x.v === 'bad').length;
    return `<div class="card" style="margin-top:8px"><b>내 결정 되짚기</b> <span class="muted small">잘 풀림 ${good} · 아쉬움 ${bad} · 보통 ${rv.length - good - bad}</span>${rv.map(x => `<div class="rvrow ${x.v}"><span class="rvmark">${x.v === 'good' ? '✔' : x.v === 'bad' ? '✘' : '–'}</span><span>${esc(x.text)}</span></div>`).join('')}<div class="small muted" style="margin-top:4px">결과는 한 경기의 우연이 크므로 결정의 옳고 그름을 단정하지는 않습니다.</div></div>`;
  }
  /* ---------------- 분위기 · 평판 ---------------- */
  function repCard() {
    const rp = L.reputation();
    return `<div class="card"><div class="row"><h2 style="margin:0">감독 평판</h2><span class="sp"></span><span class="chip ${rp.score >= 55 ? 'in' : rp.score < 40 ? 'bad' : ''}">${esc(rp.tag)}</span></div>
      <div class="gauge ${rp.score >= 60 ? 'good' : rp.score >= 40 ? 'mid' : 'low'}" style="margin:8px 0"><span class="gbar" style="width:160px"><i style="width:${rp.score}%"></i></span><span class="gtxt">${rp.score}</span></div>
      ${rp.items.length ? rp.items.map(x => `<div class="row small"><span>${esc(x[0])}</span><span class="sp"></span><b class="${x[1] >= 0 ? 'pos' : 'neg'}">${x[1] > 0 ? '+' : ''}${x[1]}</b></div>`).join('') : '<div class="small muted">아직 쌓인 기록이 없습니다. 약속을 지키고 면담·협상을 잘 마무리하면 오릅니다.</div>'}
      <div class="small muted" style="margin-top:6px">평판은 협상·면담 호감도의 시작값에 최대 ±5 영향을 줍니다(경제 수치에는 영향 없음).</div></div>`;
  }
  function screenCareer() {
    const tab = ui.carTab || 'sum', tabs = [['sum', '통산·평판'], ['goal', '장기 계획·업적'], ['annal', '감독 연대기']].map(([k, t]) => `<button role="tab" aria-selected="${tab === k}" data-act="carTab" data-a="${k}">${t}</button>`).join('');
    return `<div class="tabs" role="tablist" style="margin:0 0 8px">${tabs}</div>` + (tab === 'goal' ? chalPanel() : tab === 'annal' ? annalPanel() : careerCard() + repCard());
  }
  /* 감독 계약(mgrcontract.js) */
  function mgrKLine() {
    if (!L.mgrKStatus) return ''; const k = L.mgrKStatus(), c = k.c; if (!c) return '';
    const ev = L.S.events && L.S.events.list.find(e => e.status === 'open' && e.type === 'mgrk');
    if (ev) return `<div class="small" style="margin-top:6px"><span class="chip warn">재계약 제의 도착</span> ${ev.data.base.yrs}년 ${ev.data.base.bonus + ev.data.base.sal * ev.data.base.yrs}억 — 오프시즌 화면의 결정 카드에서 답하세요(답하지 않으면 새 시즌 전에 수락으로 처리).</div>`;
    const T = L.mgrKTerms(), out = k.tier === 'strong' ? `3년 제의 수준(${T.cutStrong} 이상)` : k.tier === 'ok' ? `2년 제의 수준(${T.cutOk}~${T.cutStrong - 1})` : `재계약 기준(${T.cutOk}) 미달`;
    return `<div class="small" style="margin-top:6px">감독 계약 ${c.start}~${c.end} · 연봉 ${c.sal}억${k.last ? ` · <b>마지막 해</b> — 시즌 뒤 재계약 평가, 지금 신뢰도 ${f1(k.trust)}는 ${out}` : ` · 남은 시즌 ${k.left}`}</div>`;
  }
  function mgrKCard() {
    if (!L.mgrKStatus) return ''; const k = L.mgrKStatus(), c = k.c, T = L.mgrKTerms(), S = L.S;
    const rows = k.hist.slice().reverse().map(x => `<tr><td class="l">${teamTag(x.t)}</td><td class="l">${x.start}~${x.end}</td><td class="n">${x.yrs}년 ${x.total}억</td><td class="n small">${x.bonus}억 + ${x.sal}억×${x.yrs}</td><td class="l small">${esc(x.how)}${x.endHow ? ' → ' + esc(x.endHow) + (x.sev ? ` (잔여 연봉 ${x.sev}억)` : '') : ' · 진행 중'}</td></tr>`).join('');
    const can = L.mgrResignCheck ? L.mgrResignCheck() : '';
    const rs = S.phase !== 'offseason' ? '' : can ? `<div class="small muted" style="margin-top:6px">${esc(can)}</div>` : ui.resignAsk ? `<div class="row" style="margin-top:8px"><span class="small">정말 사퇴할까요? 남은 계약은 포기하고 다른 구단을 고릅니다(새 구단은 첫 계약 조건, 신뢰도 55).</span><span class="sp"></span><button class="sm" data-act="mgrResignNo">취소</button><button class="sm primary" data-act="mgrResign">사퇴</button></div>` : `<div class="row" style="margin-top:8px"><span class="sp"></span><button class="sm" data-act="mgrResignAsk">자진 사퇴…</button></div>`;
    return `<div class="card"><h2>감독 계약</h2>${c ? `<div class="kpis small3"><div class="kpi"><div class="l">현재 계약</div><div class="v">${c.start}~${c.end}</div><div class="small muted">${esc(KO[c.t] || c.t)} · ${c.yrs}년 ${c.total}억</div></div><div class="kpi"><div class="l">연봉</div><div class="v">${c.sal}억</div><div class="small muted">계약금 ${c.bonus}억</div></div><div class="kpi"><div class="l">감독 수입 누계</div><div class="v">${k.earn}억</div><div class="small muted">계약금 + 지휘 시즌 연봉 + 잔여 연봉</div></div></div>` : ''}
      ${mgrKLine()}
      <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th class="l">구단</th><th class="l">기간</th><th>총액</th><th>구성</th><th class="l">경위</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="small muted" style="margin-top:6px">재계약 평가: 계약 마지막 해 시즌 목표 평가 직후 이사회 신뢰도 ${T.cutStrong} 이상 또는 우승이면 3년(우승 ${T.champ.bonus}억 + ${T.champ.sal}억×3, 그 밖 ${T.strong.bonus}억 + ${T.strong.sal}억×3), ${T.cutOk} 이상이면 2년(${T.ok.bonus}억 + ${T.ok.sal}억×2), 미만이면 계약 만료. 기준 사례: 이범호 신임 2년 9억·재계약 3년 26억, 염경엽 재계약 3년 30억(보도). 금액·기준은 게임 설정 ⚠, 감독 연봉은 구단 재정에서 따로 빼지 않습니다.</div>${rs}</div>`;
  }
  function careerCard() {
    if (!L.mgrCareer) return ''; const c = L.mgrCareer(); if (!c.n) return `<div class="card"><h2>감독 커리어</h2><div class="small muted">첫 시즌이 끝나면 통산 기록이 쌓입니다.</div></div>` + mgrKCard();
    const rows = c.seasons.slice().reverse().slice(0, 8).map(x => `<tr><td class="l">${x.y}</td><td class="l">${x.t ? teamTag(x.t) : '<span class="muted">기록 없음</span>'}</td><td class="n">${x.w}-${x.l}${x.d ? '-' + x.d : ''}</td><td class="n">${x.rank}위</td><td class="l">${x.champ ? '🏆 우승' : x.ru ? '준우승' : x.rank <= 5 ? '가을야구' : ''}</td></tr>`).join('');
    const of = c.offers.filter(x => x.res); return `<div class="card"><h2>감독 커리어</h2><div class="kpis small3"><div class="kpi"><div class="l">통산</div><div class="v">${c.w}승 ${c.l}패${c.d ? ' ' + c.d + '무' : ''}</div></div><div class="kpi"><div class="l">승률 · 시즌</div><div class="v">${pct3(c.pct)} · ${c.n}</div></div><div class="kpi"><div class="l">가을야구 · 우승</div><div class="v">${c.post} · ${c.titles}</div></div></div>
      <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th class="l">시즌</th><th class="l">구단</th><th>승-패</th><th>순위</th><th class="l"></th></tr></thead><tbody>${rows}</tbody></table></div>${of.length ? `<div class="small muted" style="margin-top:6px">받은 감독 제의: ${of.map(x => `${x.y} ${esc(KO[x.t])}(${x.res === 'accept' ? '수락' : x.res === 'leverage' ? '협상 카드' : '거절'})`).join(' · ')}</div>` : ''}</div>` + mgrKCard();
  }
  /* 라커룸 장면: 1군 선수 아바타(주장 C, 호조 ✨, 불만 ⛈, 부상 🩹), 친한 동료(같은 학교·입단 동기)는 붙어 앉는다. 눌러서 선수 상세 */
  /* 게임 전용 마스코트 '야구공 볼리'(실제 구단 마스코트가 아닌 창작 캐릭터): 첫 게임 안내·빈 화면에서 말을 건다 */
  /* 마스코트: 팀 상징(기본, 구단 이름의 일반적인 상징을 새로 디자인 — 공식 마스코트의 디자인·이름은 쓰지 않음) · 볼리(게임 창작) · 내 이미지(설정에서 고른 파일, 이 브라우저에만 저장) */
  const MASCOT_NM = { Bears: '곰 코치', Tigers: '호랑 코치', Eagles: '독수리 코치', Lions: '사자 코치', Dinos: '공룡 코치', Wiz: '마법 코치', Twins: '쌍둥이 코치', Heroes: '히어로 코치', Landers: '우주 코치', Giants: '거인 코치' };
  const mascotName = () => { const k = pref('mascot', 'team'); return k === 'bolly' ? '볼리' : k === 'custom' ? '마스코트' : (MASCOT_NM[U()] || '볼리'); };
  /* 엠블럼형 코치(50단계): 팀 색 원형 배지 + 흰색 단색 상징(구단 이름의 일반 상징을 새로 그림 — 공식 마스코트 디자인 아님) */
  function teamMascotSvg(team, size) {
    const tc = BADGE[team] ? BADGE[team].p : '#1D7A4E', tt = teamTones(tc), D = tt.deep, W = '#FFFFFF', G = '#F2C14E';
    const glyph = {
      Bears: `<circle cx="21" cy="22" r="6" fill="${W}"/><circle cx="43" cy="22" r="6" fill="${W}"/><circle cx="32" cy="35" r="15" fill="${W}"/><ellipse cx="32" cy="41" rx="7" ry="5.4" fill="${D}" opacity=".18"/><ellipse cx="32" cy="38.6" rx="2.6" ry="1.8" fill="${D}"/><circle cx="26" cy="32" r="1.7" fill="${D}"/><circle cx="38" cy="32" r="1.7" fill="${D}"/>`,
      Tigers: `<path d="M17 25 L19 13 L27 20Z M47 25 L45 13 L37 20Z" fill="${W}"/><path d="M16 31 Q16 19 32 19 Q48 19 48 31 Q48 47 32 50 Q16 47 16 31Z" fill="${W}"/><path d="M32 20 V26 M27 21 L28 26 M37 21 L36 26 M17 33 H23 M17 38 L23 37 M47 33 H41 M47 38 L41 37" stroke="${D}" stroke-width="2.2" stroke-linecap="round"/><circle cx="26.5" cy="32" r="1.7" fill="${D}"/><circle cx="37.5" cy="32" r="1.7" fill="${D}"/><path d="M29.5 40 L32 42.5 L34.5 40Z" fill="${D}"/>`,
      Eagles: `<path d="M15 50 L17 36 Q19 21 34 18 Q45 16 50 23 L47 31 Q44 39 36 43 Q27 47 22 50Z" fill="${W}"/><path d="M46 21 Q55 21 57 28 Q57 34 53 35 L52 31 Q49 29 46 31Z" fill="${G}"/><path d="M35 25 L45 23" stroke="${D}" stroke-width="2.4" stroke-linecap="round"/><circle cx="41" cy="27.5" r="1.9" fill="${D}"/><path d="M20 44 Q27 41 31 36 M23 47 Q30 45 34 40" stroke="${D}" stroke-width="1.4" fill="none" opacity=".25" stroke-linecap="round"/>`,
      Lions: `<g fill="${W}" opacity=".55">${Array.from({ length: 12 }, (_, k) => { const a = k / 12 * Math.PI * 2, x = 32 + Math.cos(a) * 19, y = 33 + Math.sin(a) * 19, x1 = 32 + Math.cos(a - 0.27) * 12, y1 = 33 + Math.sin(a - 0.27) * 12, x2 = 32 + Math.cos(a + 0.27) * 12, y2 = 33 + Math.sin(a + 0.27) * 12; return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x.toFixed(1)} ${y.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}Z"/>`; }).join('')}</g><circle cx="32" cy="33" r="12" fill="${W}"/><circle cx="27.5" cy="31" r="1.6" fill="${D}"/><circle cx="36.5" cy="31" r="1.6" fill="${D}"/><path d="M29.5 36 L32 38.5 L34.5 36Z" fill="${D}"/>`,
      Dinos: `<path d="M13 46 Q13 30 26 24 Q38 18 47 23 Q53 26 53 32 L53 37 Q52 40 48 39 L33 40 L30 46 Q24 49 13 46Z" fill="${W}"/><path d="M17 31 L18 24 L22 28 L24 20 L28 24 L31 17 L34 22" fill="${W}"/><path d="M35 37 l2 2 2-2 2 2 2-2 2 2 2-2" stroke="${D}" stroke-width="1.3" fill="none" stroke-linejoin="round"/><circle cx="44" cy="28.5" r="2" fill="${D}"/><path d="M41 25.5 L47 24.5" stroke="${D}" stroke-width="1.8" stroke-linecap="round"/><circle cx="51" cy="30" r=".9" fill="${D}"/>`,
      Wiz: `<path d="M18 44 L32 12 L46 44Z" fill="${W}"/><rect x="14" y="43" width="36" height="5" rx="2.5" fill="${W}"/><rect x="21" y="36" width="22" height="4" fill="${D}" opacity=".25"/><path d="M32 22 l1.6 3.4 3.7.4 -2.8 2.5 .8 3.6 -3.3-1.9 -3.3 1.9 .8-3.6 -2.8-2.5 3.7-.4Z" fill="${G}"/>`,
      Twins: `<circle cx="25" cy="34" r="11" fill="${W}"/><circle cx="39" cy="30" r="11" fill="${W}" stroke="${D}" stroke-width="1.4"/><path d="M18 28 Q22 34 18 40 M32 28 Q28 34 32 40" stroke="${D}" stroke-width="1.3" fill="none" stroke-dasharray="1.6 1.4" opacity=".7"/><path d="M33 24 Q37 30 33 36 M45 24 Q41 30 45 36" stroke="${D}" stroke-width="1.3" fill="none" stroke-dasharray="1.6 1.4"/>`,
      Heroes: `<path d="M12 30 Q16 22 26 25 Q32 27 38 25 Q48 22 52 30 Q50 40 40 40 Q34 40 32 35 Q30 40 24 40 Q14 40 12 30Z" fill="${W}"/><ellipse cx="23" cy="31.5" rx="4.5" ry="3" fill="${D}"/><ellipse cx="41" cy="31.5" rx="4.5" ry="3" fill="${D}"/><path d="M12 30 L7 27 M52 30 L57 27" stroke="${W}" stroke-width="2" stroke-linecap="round"/>`,
      Landers: `<path d="M32 12 Q42 20 42 36 L22 36 Q22 20 32 12Z" fill="${W}"/><circle cx="32" cy="26" r="3.6" fill="${D}"/><path d="M22 31 L16 40 L22 38Z M42 31 L48 40 L42 38Z" fill="${W}"/><path d="M26 37 Q32 52 38 37Z" fill="${G}"/>`,
      Giants: `<ellipse cx="33" cy="39" rx="9.5" ry="12" fill="${W}"/><circle cx="23" cy="23.5" r="3.6" fill="${W}"/><circle cx="29.5" cy="20" r="3" fill="${W}"/><circle cx="36" cy="19.5" r="2.7" fill="${W}"/><circle cx="41.5" cy="21.8" r="2.4" fill="${W}"/><circle cx="45" cy="26.5" r="2.1" fill="${W}"/>`
    }[team];
    if (!glyph) return '';
    return `<svg class="mascot" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="mg${team}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${tt.deep}"/><stop offset="1" stop-color="${hexMix(tt.deep, '#000000', 0.75)}"/></linearGradient></defs><circle cx="32" cy="32" r="31" fill="url(#mg${team})"/><circle cx="32" cy="32" r="28.5" fill="none" stroke="${tt.hi}" stroke-width="1" opacity=".55"/>${glyph}</svg>`;
  }
  function mascot(size, say) {
    const k = pref('mascot', 'team'), img = k === 'custom' ? pref('mascot_img', '') : '', tc = L && BADGE[U()] ? BADGE[U()].p : '#1D7A4E';
    let svg = '';
    if (img && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(img)) svg = `<img class="mascot mimg" src="${img}" width="${size}" height="${size}" alt="">`;   // 이 브라우저에만 저장된 내 이미지(형식 검사 후 사용)
    else if (k === 'team' && L) svg = teamMascotSvg(U(), size);
    if (!svg) svg = `<svg class="mascot" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="31" fill="#1F2630"/><circle cx="32" cy="32" r="19" fill="#FFFFFF"/><path d="M20 20 Q27 32 20 44 M44 20 Q37 32 44 44" stroke="#D64545" stroke-width="1.8" fill="none" stroke-dasharray="2.4 1.8"/></svg>`;
    return say ? `<div class="mascotbox">${svg}<div class="bubble"><b class="small">${esc(mascotName())}</b><br>${say}</div></div>` : svg;
  }

  function lockerRoom() {
    const S = L.S, t = U(), bd = L.clubhouseBoard ? L.clubhouseBoard() : { groups: [] }, cap = L.captain && L.captain(), act = L.players(t).filter(p => p.active), order = [];
    const seen = new Set(), add = p => { if (p && !seen.has(p.id) && act.includes(p)) { seen.add(p.id); order.push(p); } };
    if (cap) add(cap); for (const g of bd.groups || []) for (const id of g.members) add(P(id)); for (const p of act.slice().sort((a, b) => L.ovr(b) - L.ovr(a))) add(p);
    const badge = p => { const m = L.moodOf(p); return p.unrest || (p.grv || 0) >= 40 ? '⛈' : L.isInj(p) ? '🩹' : m >= 1 ? '✨' : ''; };
    const seat = p => `<button class="seat" data-act="player" data-a="${p.id}" title="${esc(p.ko)}">${cap && cap.id === p.id ? '<span class="capc">C</span>' : ''}${badge(p) ? `<span class="sbad">${badge(p)}</span>` : ''}${avatar(p, 46)}<span class="snm">${esc(p.ko)}</span></button>`;
    const c = L.chemistry ? L.chemistry() : null;
    return `<div class="card locker" style="--tc:${BADGE[t] ? BADGE[t].p : '#555'}"><div class="row"><h2 style="margin:0">라커룸</h2><span class="sp"></span>${c ? `<span class="chip ${c.v >= 58 ? 'in' : c.v <= 42 ? 'warn' : ''}">분위기 ${c.v} · ${c.tag}</span>` : ''}</div><div class="lroom"><div class="lockers"></div><div class="seats">${order.slice(0, 18).map(seat).join('')}</div></div><div class="small muted">1군 ${act.length}명 중 ${Math.min(18, order.length)}명 · 주장 C · ✨ 호조 · ⛈ 불만 · 🩹 부상 · 같은 학교·입단 동기는 붙어 앉습니다.</div></div>`;
  }
  /* 결정 효과 장부(43단계): 올해 내 결정이 만든 예상 승수 · 종류별 · 최근 결정과 결과 · 지금 걸린 효과 */
  function wearLine() { if (!L.wearInfo) return ''; const w = L.wearInfo(); return `<div class="small" style="margin-top:6px"><b>선수단 피로도</b> <span class="chip ${w.lv === '위험' ? 'bad' : w.lv === '높음' ? 'warn' : ''}">${w.v} · ${w.lv}</span> <span class="muted">${esc(w.txt)} — 총력전·계속 기용·조기 복귀·특타로 쌓이고, 휴식·시간이 지나면 풀립니다</span></div>`; }
  function decCard() {
    if (!L.decLedger || L.S.phase === 'offseason') return '';
    const D = L.decLedger(); if (!D.list.length && !D.active.length && L.S.phase !== 'regular') return ''; if (!D.list.length && !D.active.length) return `<div class="card"><h2>결정 효과</h2><div class="small muted">시즌 중 결정(총력전·전력분석·휴식·유망주 기회·분위기·복귀 시점)이 생기면 여기에 결과와 예상 승수가 쌓입니다. 같은 선택도 결과가 여러 갈래로 나뉩니다.</div></div>`;
    const sg = v => `<b style="color:${v > 0 ? 'var(--accent)' : v < 0 ? 'var(--bad, #c0392b)' : 'inherit'}">${v > 0 ? '+' : ''}${v}승</b>`;
    const by = Object.entries(D.by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span class="chip">${esc(k)} ${v > 0 ? '+' : ''}${v}</span>`).join(' ');
    const act = D.active.map(m => { const p = m.pid ? P(m.pid) : null; const who = m.who === 'pid' ? (p ? p.ko : '선수') : { all: '팀 전체', bat: '타선', pit: '투수진', bull: '불펜' }[m.who]; return m.v ? `<span class="chip ${m.v > 0 ? 'in' : 'warn'}">${esc(who)} ${m.v > 0 ? '▲' : '▼'} ~${L.dateStr(Math.min(m.d1, 143))}</span>` : (m.force ? `<span class="chip in">${esc(who)} 선발 고정 ~${L.dateStr(Math.min(m.d1, 143))}</span>` : ''); }).join(' ');
    return `<div class="card"><div class="row"><h2 style="margin:0">결정 효과</h2><span class="sp"></span><span class="small muted">올해 내 결정 예상</span>&nbsp;${sg(D.total)}</div>
      ${wearLine()}      ${by ? `<div class="small" style="margin-top:6px">${by}</div>` : ''}${act ? `<div class="small" style="margin-top:6px"><b>지금 걸린 효과</b> ${act}</div>` : ''}
      <div style="margin-top:6px">${D.list.slice(0, 6).map(x => `<div class="stl"><span class="d">${esc(L.dateStr(Math.min(x.d, 143)))}</span><span><b>${esc(x.label)}</b> <span class="small">${esc(x.out)}</span> ${x.w ? sg(x.w) : ''}</span></div>`).join('')}</div>
      <div class="small muted" style="margin-top:6px">예상 승수는 효과 크기·기간으로 계산한 추정치입니다(⚠ 환산 근사). 같은 선택도 확률에 따라 결과가 달라집니다.</div></div>`;
  }
  function chemCard() {
    if (!L.chemistry) return ''; const c = L.chemistry();
    return `<div class="card"><div class="row"><h2 style="margin:0">라커룸 분위기</h2><span class="sp"></span><span class="chip ${c.v >= 60 ? 'in' : c.v <= 40 ? 'warn' : ''}">${c.tag}</span></div><div class="gauge ${c.v >= 60 ? 'good' : c.v >= 40 ? 'mid' : 'low'}" style="margin:8px 0"><span class="gbar" style="width:160px"><i style="width:${c.v}%"></i></span><span class="gtxt">${c.v}</span></div>
      ${c.items.map(x => `<div class="row small"><span>${esc(x[0])}</span><span class="sp"></span><b class="${x[1] >= 0 ? 'pos' : 'neg'}">${x[1] > 0 ? '+' : ''}${x[1]}</b></div>`).join('')}
      <div class="small muted" style="margin-top:6px">기본 50에서 시작합니다. 62 이상이면 선수 전원 컨디션 +1, 35 이하면 −1이 경기에 반영됩니다(⚠ 가중치·임계값은 게임 설정). 연승·연패, 불만 선수, 주장, 기자회견 답변이 움직입니다.</div></div>`;
  }
  /* 선수단 위계(FM 피라미드) — hierarchy.js 값 그대로 */
  /* KBO 2차 드래프트(draft2.js) */
  function d2Card() {
    const S = L.S, D = S.d2; if (!L.d2Terms || !D || D.y !== S.year) return d2DutyCard(); const K = L.d2Terms(), U0 = U();
    const prow = (p, on, act, lab) => `<tr><td class="l"><button class="sm ${on ? 'primary' : ''}" data-act="${act}" data-a="${p.id}">${on ? lab[0] : lab[1]}</button></td><td class="l"><a data-act="player" data-a="${p.id}">${esc(p.ko)}</a> <span class="muted small">${p.age}세 · ${esc(p.type === 'P' ? (p.role === 'SP' ? '선발' : '구원') : p.pos)}</span></td><td class="n">${L.ovr(p)}</td><td class="n">${L.d2Value(p)}</td>`;
    const head = `<div class="row"><h2 style="margin:0">${D.y} KBO 2차 드래프트</h2><span class="sp"></span><span class="chip">${D.stage === 'prep' ? '준비 중 · 계약 마무리 때 실시' : '완료'}</span></div>`;
    const rule = `<div class="small muted" style="margin:4px 0 6px">격년 시행. 각 구단 보호선수 ${K.prot}명 밖 선수를 3라운드까지 지명(하위 3개 구단은 2명 추가), 양도금 1R 4억·2R 3억·3R 2억·그 뒤 1억(지명 구단이 원소속 구단에). 입단 1~3년차·4년차 군보류 이력·당해 FA·외국인은 자동 제외. 지명 선수는 다음 두 시즌 중 한 시즌에 1R 50일·2R 30일 이상 1군 등록해야 합니다(KBO 보도자료 2025.11.19). 지명 순서(성적 역순)·지명 포기·한 구단 최대 ${K.maxLoss}명 유출은 예고 기사 근거, 입단 연도는 KBO 선수 ID 기준 ⚠.</div>`;
    if (D.stage === 'prep') {
      const el = L.d2Eligible(U0).sort((a, b) => L.d2Value(b) - L.d2Value(a)), prot = new Set(L.d2Protected(U0)), all = L.players(U0), exN = all.length - el.length, wish = D.wish || [];
      const others = Object.keys(S.teams).filter(t => t !== U0).flatMap(t => L.d2Pool(t)).sort((a, b) => L.d2Value(b) - L.d2Value(a)).slice(0, 40);
      const ord = L.d2Order(), my = ord[0].teams.indexOf(U0) + 1, extra = ord.length > K.rounds && ord[K.rounds].teams.includes(U0);
      return `<div class="card">${head}${rule}<div class="kpis"><div class="kpi"><div class="l">보호선수</div><div class="v">${prot.size}/${K.prot}</div></div><div class="kpi"><div class="l">지명 대상(우리)</div><div class="v">${el.length}명</div><div class="small muted">자동 제외 ${exN}명</div></div><div class="kpi"><div class="l">우리 지명 순서</div><div class="v">${my}번째</div><div class="small muted">${extra ? '추가 2명 가능' : '3라운드까지'}</div></div><div class="kpi"><div class="l">지명 희망</div><div class="v">${wish.length}/${K.wishMax}</div></div></div>
        <div class="row" style="margin-top:8px"><b class="small">우리 보호선수 지정</b><span class="sp"></span><button class="sm" data-act="d2auto">평가 순 자동</button></div>
        <div class="small muted">처음에는 평가 순으로 35명이 자동 지정되고, 한 명이라도 고치면 표시된 선수만 보호합니다. 평가 = OVR + 26세 이하 성장 여지의 절반 − 34세 이상 나이 감점(⚠). 보호하지 않은 선수는 다른 구단이 데려갈 수 있습니다.</div>
        <div class="tablewrap" style="max-height:360px;overflow:auto"><table><thead><tr><th class="l">보호</th><th class="l">선수</th><th>OVR</th><th>평가</th></tr></thead><tbody>${el.map(p => prow(p, prot.has(p.id), 'd2prot', ['보호', '—'])).join('')}</tbody></table></div>
        <div class="row" style="margin-top:10px"><b class="small">다른 구단 보호선수 밖 선수(평가 상위 40) — 지명 희망 목록</b></div>
        <div class="small muted">우리 차례가 오면 희망 목록 순서대로 남은 첫 선수를 지명하고, 없으면 그 라운드는 지명하지 않습니다.${wish.length ? ' 현재 순서: ' + wish.map((id, i) => `${i + 1}. ${esc(P(id).ko)}`).join(' ') : ''}</div>
        <div class="tablewrap" style="max-height:360px;overflow:auto"><table><thead><tr><th class="l">희망</th><th class="l">선수</th><th>OVR</th><th>평가</th><th class="l">구단</th></tr></thead><tbody>${others.map(p => prow(p, wish.includes(p.id), 'd2wish', ['희망 ' + (wish.indexOf(p.id) + 1), '+']) + `<td class="l small">${esc(KO[p.team] || p.team)}</td></tr>`).join('')}</tbody></table></div></div>`;
    }
    const pk = (D.picks || []).filter(x => !x.pass);
    return `<div class="card">${head}${rule}<div class="small">총 ${pk.length}명 지명</div><div class="tablewrap"><table><thead><tr><th>R</th><th class="l">지명 구단</th><th class="l">선수</th><th class="l">원소속</th><th>양도금</th></tr></thead><tbody>${pk.map(x => `<tr><td class="n">${x.r}</td><td class="l">${esc(KO[x.t] || x.t)}${x.t === U0 ? ' <span class="chip in">영입</span>' : x.from === U0 ? ' <span class="chip bad">유출</span>' : ''}</td><td class="l"><a data-act="player" data-a="${x.id}">${esc(x.name)}</a> <span class="muted small">${x.age}세 · ${esc(x.pos || '')}</span></td><td class="l">${esc(KO[x.from] || x.from)}</td><td class="n">${x.fee}억</td></tr>`).join('')}</tbody></table></div></div>${d2DutyCard()}`;
  }
  function d2DutyCard() {
    if (!L.d2Duty) return ''; const du = L.d2Duty(); if (!du.length) return '';
    return `<div class="card"><h2>2차 드래프트 의무 등록</h2><div class="small muted">1라운드 50일·2라운드 30일 이상, 두 시즌 중 한 시즌에 1군 등록(부상자·재활 명단 30일 이상이면 예외). 일수는 1군 등록 중인 달력 일수로 셉니다(⚠).</div><div class="tablewrap"><table><thead><tr><th class="l">선수</th><th>R</th><th>필요</th><th>올해</th><th>최고</th><th class="l">상태</th></tr></thead><tbody>${du.map(x => `<tr><td class="l"><a data-act="player" data-a="${x.p.id}">${esc(x.p.ko)}</a></td><td class="n">${x.r}</td><td class="n">${x.need}일</td><td class="n">${x.cur}일</td><td class="n">${x.best}일</td><td class="l"><span class="chip ${x.done ? 'in' : /위반/.test(x.st) ? 'bad' : 'warn'}">${esc(x.st)}</span></td></tr>`).join('')}</tbody></table></div></div>`;
  }
  function hierCard() {
    if (!L.hierarchy) return ''; const h = L.hierarchy(); if (!h) return '';
    const col = v => v >= 60 ? 'pos' : v < 40 ? 'neg' : '', tip = r => [...r.inf.items.map(x => `${x[0]} ${x[1] > 0 ? '+' : ''}${x[1]}`), '— 지지도 50', ...r.sup.items.map(x => `${x[0]} ${x[1] > 0 ? '+' : ''}${x[1]}`)].join(' · ');
    const tier = k => { const rs = h.rows.filter(r => r.tier === k); if (!rs.length) return ''; const show = k === 'other' ? rs.filter(r => r.sup.v < 45 || r.sup.v >= 60) : rs;
      return `<div class="htier h-${k}"><div class="small"><b>${L.hierTierName(k)}</b> <span class="muted">${rs.length}명${k === 'other' ? ' · 지지도가 눈에 띄는 선수만' : ''}</span></div><div class="chips">${show.map(r => `<button class="sm" data-act="player" data-a="${r.p.id}" title="${esc(tip(r))}">${esc(r.p.ko)}${S0.captain === r.p.id ? ' ©' : ''} <span class="${col(r.sup.v)}">${r.sup.v}</span></button>`).join('') || '<span class="small muted">—</span>'}</div></div>`; };
    const S0 = L.S, T = L.hierTerms();
    return `<div class="card"><div class="row"><h2 style="margin:0">선수단 위계·감독 지지도</h2><span class="sp"></span><span class="chip ${col(h.lead)}">팀 리더 지지도 ${h.lead}</span><span class="chip ${col(h.all)}">선수단 ${h.all}</span></div>
      <div class="small muted" style="margin:4px 0 6px">영향력(근속·나이·연봉·구단 통산 가치·시즌 가치·주장·리더형·1군 등록)으로 4단으로 나눴습니다. 이름 옆 숫자는 감독 지지도(50 기준, 면담·출전·약속·컨디션·불만이 반영)입니다. 팀 리더 지지도가 라커룸 분위기에 ±${T.chemMax}까지 들어가고, 팀 리더·매우 영향력 선수를 내보내면 분위기가 흔들립니다(⚠ 게임 설정). PC에서는 이름에 마우스를 올리면 영향력·지지도 내역이 보입니다.</div>
      ${['lead', 'high', 'mid', 'other'].map(tier).join('')}${h.low.length ? `<div class="small neg" style="margin-top:6px">⚠ 지지도가 낮은 영향력 선수: ${h.low.map(r => esc(r.p.ko) + ' ' + r.sup.v + (r.sup.items.length ? `(${esc(r.sup.items.slice().sort((x, y) => x[1] - y[1])[0][0])})` : '')).join(', ')} — 면담이나 기용으로 풀어 주세요.</div>` : ''}</div>`;
  }
  function screenMood() {
    const rp = L.reputation(), bd = L.clubhouseBoard(), cap = L.captain(), fa = v => { v = Math.round((v || 0) * 10) / 10; return (v > 0 ? '+' : '') + v; }, chip = id => { const p = P(id); return `<button class="sm" data-act="player" data-a="${id}">${esc(p.ko)} <span class="muted">${fa(p.loyAdj)}</span></button>`; };
    return `${lockerRoom()}<div class="card"><div class="row"><h2 style="margin:0">감독 평판·커리어</h2><span class="sp"></span><span class="chip">평판 ${rp.score}</span><button class="copen" data-act="go" data-a="career">감독 커리어 →</button></div><div class="small muted">평판·통산 기록·장기 계획·업적·연대기는 '감독 커리어' 한 곳에 모았습니다.</div></div>
      ${duelCard()}
      <div class="card"><h2>선수단 분위기</h2><div class="kpis"><div class="kpi"><div class="l">평균 컨디션 보정</div><div class="v">${bd.club.mood >= 0 ? '+' : ''}${bd.club.mood}</div></div><div class="kpi"><div class="l">불만 선수</div><div class="v">${bd.unhappy.length}명</div></div><div class="kpi"><div class="l">주장</div><div class="v" style="font-size:15px">${cap ? esc(cap.ko) : '없음'}</div></div></div>
      ${bd.unhappy.length ? `<div style="margin-top:8px"><b class="small">마음이 불편한 선수</b><div class="chips">${bd.unhappy.map(chip).join('')}</div></div>` : ''}${bd.happy.length ? `<div style="margin-top:8px"><b class="small">구단에 만족하는 선수</b><div class="chips">${bd.happy.map(chip).join('')}</div></div>` : ''}</div>
      ${chemCard()}${hierCard()}
      ${(() => { const ui2 = L.unrestInfo ? L.unrestInfo() : [], lg = (L.S.unrestLog || []).filter(x => x.t === L.S.userTeam).slice(0, 6); if (!ui2.length && !lg.length) return ''; const nm = L.unrestStageName || (x => x); return `<div class="card"><h2>선수 불만 현황</h2><div class="small muted">불만이 쌓이면 면담 요구 → 이적 요청 → (거부 시) 태업 → 무단이탈로 번질 수 있습니다. 게이지는 출전 기회·연봉·성적·팀 성적에서 쌓입니다.</div>${ui2.map(x => `<div class="row small" style="margin-top:4px"><button class="linkbtn" data-act="player" data-a="${x.id}">${esc(x.ko)}</button><span class="sp"></span><span class="muted">${esc(x.cause || '')}</span> <span class="chip ${x.stage === 'awol' || x.stage === 'slack' ? 'bad' : x.stage ? 'in' : ''}">${esc(x.stage ? nm(x.stage) : '불만')}${x.kind ? ' · ' + esc(x.kind) : ''}</span> <b>${x.v}</b></div>`).join('')}${lg.length ? `<div style="margin-top:8px"><b class="small">최근 경과</b>${lg.map(x => `<div class="small muted">${L.dateStr(x.d)} · ${esc(x.text)}</div>`).join('')}</div>` : ''}</div>`; })()}
      <div class="card"><h2>동료 관계</h2><div class="small muted">친한 동료(선수당 최대 3명)는 한 선수의 일에 함께 영향을 받습니다. 같은 선수는 10일에 한 번만 받습니다.</div>
      <details class="small" style="margin-top:6px"><summary>관계 종류 · 발동 조건 · 효과 보기</summary><div style="margin-top:6px"><b>관계</b>: 같은 학교 동기, 같은 학교 선후배, 같은 해 같은 구단 지명 동기, 우리 구단이 같은 해 지명한 동기, 멘토-제자(경력 8년·31세 이상 베테랑 ↔ 24세 이하, 같은 포지션)<br><b>긍정 사건</b>: 면담 성공, 재계약·비FA 다년계약, 약속 이행, 1군 승격, 기록 달성, 시즌 활약, 부상 복귀<br><b>부정 사건</b>: 면담 실패, 약속 불이행, 방출(근속 3년 이상 또는 OVR 50 이상), 트레이드로 내보냄, 장기 부상(30일 이상)<br><b>효과</b>: 충성도 보정 ±1(주인공이 리더형이면 ×1.5, 받는 선수가 소심형이면 ×1.3, 자유분방형이 부정 영향을 받으면 ×1.3)과 컨디션 ±1(긍정 8일·부정 10일)<br><b>회복</b>: 충성도 보정은 30일마다 1, 새 시즌에 2씩 0 쪽으로 돌아옵니다.</div></details>
      ${L.bondPreview().length ? `<div style="margin-top:8px"><b class="small">이 선수에게 일이 생기면 영향받는 동료</b>${L.bondPreview().map(x => `<div class="small" style="margin-top:4px"><button class="linkbtn" data-act="player" data-a="${x.p.id}"><b>${esc(x.p.ko)}</b></button> → ${x.b.map(b => `${esc(P(b.id).ko)} <span class="muted">(${esc(b.why)})</span>`).join(' · ')}</div>`).join('')}</div>` : ''}
      ${bd.groups.length ? bd.groups.map(g => `<div style="margin-top:8px"><b>${esc(g.label)}</b> <span class="muted small">${g.members.length}명 · 분위기 ${g.mood >= 0 ? '+' : ''}${g.mood}</span><div class="chips">${g.members.map(chip).join('')}</div></div>`).join('') : '<div class="small muted" style="margin-top:6px">뚜렷한 학교·입단 동기 그룹이 없습니다.</div>'}
      ${bd.log.length ? `<div style="margin-top:10px"><b class="small">최근 영향</b>${bd.log.map(x => `<div class="small muted">${L.dateStr(x.d)} · ${esc(x.text)}</div>`).join('')}</div>` : ''}</div>`;
  }
  /* ---------------- FA 시장 속보 ---------------- */
  function faFeedCard() {
    const S = L.S, all = S.faFeed || [], fd = all.filter(x => (x.y === S.year || x.y === S.year - 1) && (x.kind === 'bid' || x.mine)).slice(0, 10); if (!fd.length) return S.faMkt && !S.faMkt.closed ? '<div class="card"><h2 style="margin:0">시장 속보</h2><div class="small muted" style="margin-top:6px">아직 다른 구단의 입찰 소식이 없습니다. 날짜를 넘기면 입찰 경쟁이 여기에 표시됩니다.</div></div>' : '';   // FA 기간에는 소식이 없어도 자리를 지킨다   // 계약 완료는 위쪽 FA 로그에 이미 나오므로 입찰 소식과 내 관심 선수 소식만 보여준다
    const seen = ui.faSeen === undefined ? 0 : ui.faSeen, fresh = Math.max(0, all.length - seen); ui.faSeen = all.length;
    return `<div class="card"><div class="row"><h2 style="margin:0">시장 속보</h2>${fresh ? `<span class="chip in">새 소식 ${Math.min(fresh, 10)}</span>` : ''}</div>${fd.map(x => `<div class="small feeditem ${x.kind}${x.mine ? ' mine' : ''}"><span class="muted">${S.faMkt ? L.faDateStr(x.d) : ''}</span> ${x.kind === 'sign' ? '✅' : '📣'} ${esc(x.text)}${x.mine ? ' <span class="chip in">관심</span>' : ''}</div>`).join('')}</div>`;
  }
  /* ---------------- 구단 역사 · 도전 과제 · 커리어 ---------------- */
  function clubIntroCard() {   // 구단 소개(1층: 확인된 개괄 정보) + 구단 이야기(2층: 역사에서 만든 문구)
    const P = L.clubProfile(U()); if (!P) return ''; const c = P.c, nar = L.clubNarrative(U());
    const lin = c.lineage.map(x => `${x[0]} ${esc(x[1])}`).join(' → '), real = c.titles.length, game = P.gameTitles.length;
    const ys = P.titles.length ? P.titles.map(y => P.gameTitles.includes(y) && !c.titles.includes(y) ? `<b>${y}</b>` : y).join('·') : '없음';
    return `<div class="card"><h2>${KO[U()]} 구단 소개</h2>
      <div class="kpis"><div class="kpi"><div class="l">창단(출범)</div><div class="v">${c.founded}</div></div><div class="kpi"><div class="l">연고</div><div class="v">${esc(c.city)}</div></div><div class="kpi"><div class="l">통산 우승</div><div class="v">${P.count}회</div></div></div>
      <div class="small" style="margin-top:8px">${lin}</div><div class="small muted" style="margin-top:4px">${esc(c.note)}</div>
      <div class="small" style="margin-top:8px"><b>한국시리즈 우승</b> ${ys}${game ? ' <span class="muted">(굵은 글씨: 이 게임에서 달성)</span>' : ''}</div>${c.retNote ? `<div class="small muted" style="margin-top:2px">${esc(c.retNote)}</div>` : ''}
      <div class="small" style="margin-top:6px"><b>영구결번</b> ${(() => { const gm = L.legendList ? L.legendList(U()) : [], a = c.ret.map(r => `${esc(r[1])} ${r[0]}번`).concat(gm.map(x => `<b>${esc(x.name)}${x.no ? ' ' + x.no + '번' : ''}</b>`)); return a.length ? a.join(' · ') : '아직 없음(확인된 범위)'; })()}</div>
      ${nar.length ? `<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--line)"><b class="small">구단 이야기</b>${nar.map(x => `<div class="small" style="margin-top:4px">${esc(x)}</div>`).join('')}</div>` : ''}
      <div class="small muted" style="margin-top:8px">출처: ${esc(c.src)}. ${c.yv ? '' : '우승 연도 일부는 우승 횟수와 대조한 값이라 확인이 필요합니다(⚠). '}준우승 기록은 확인된 것만 표시되며, 현대 유니콘스(2008 해체)의 우승은 키움이 아닌 별도 구단 기록입니다.</div></div>`;
  }
  /* 트로피 진열장(시안 A): 천장 우승 페넌트 · 1층 우승 트로피 · 2층 이 게임의 개인 수상 · 영구결번 벽. 실제 기록(club_history.js, 출처 표기)과 이 게임 기록(금색)을 구분한다. 표시만 — 게임 값에 영향 없음 */
  function trophyCard() {
    const P = L.clubProfile(U()); if (!P) return ''; const c = P.c, h = L.clubHistory(), gm = L.legendList ? L.legendList(U()) : [], gT = new Set(P.gameTitles.filter(y => !c.titles.includes(y)));
    const ys = P.titles.slice().sort((a, b) => b - a), aw = h.awards.slice().sort((a, b) => b.y - a.y), sel = ui.trophy || '';
    const icon = l => l === 'MVP' ? '🥇' : l === '신인왕' ? '⭐' : /^골든글러브/.test(l) ? '🧤' : '🏅';
    const pen = ys.map(y => `<button class="tpen${gT.has(y) ? ' game' : ''}${sel === 't:' + y ? ' on' : ''}" data-act="trophySel" data-a="t:${y}" aria-label="${y} 우승">${y}<small>${gT.has(y) ? '게임' : 'CHAMP'}</small></button>`).join('');
    const cups = ys.map(y => `<button class="tro${gT.has(y) ? ' game' : ''}${sel === 't:' + y ? ' on' : ''}" data-act="trophySel" data-a="t:${y}"><span class="cup">🏆</span><span class="y">${y}</span></button>`).join('');
    const awt = aw.map((a, i) => `<button class="tro game${sel === 'a:' + i ? ' on' : ''}" data-act="trophySel" data-a="a:${i}"><span class="cup">${icon(a.label)}</span><span class="y">${esc(a.label.replace('골든글러브 ', 'GG '))}</span><span class="muted">${a.y} ${esc(a.name)}</span></button>`).join('');
    const cnt = k => aw.filter(a => k === 'gg' ? /^골든글러브/.test(a.label) : k === 'ti' ? !['MVP', '신인왕'].includes(a.label) && !/^골든글러브/.test(a.label) : a.label === k).length;
    const jer = c.ret.map((r, i) => `<button class="tjer${sel === 'r:' + i ? ' on' : ''}" data-act="trophySel" data-a="r:${i}"><b>${r[0]}</b><span>${esc(r[1])}</span>${(() => { const x = L.retCareer(U(), r[0]); return x ? `<i>${x.kind === 'B' ? (+x.H >= 2000 ? Number(x.H).toLocaleString('ko-KR') + '안타' : x.HR + '홈런') : +x.SV >= 100 ? x.SV + '세이브' : x.W + '승'}</i>` : ''; })()}</button>`).concat(gm.map((x, i) => `<button class="tjer game${sel === 'g:' + i ? ' on' : ''}" data-act="trophySel" data-a="g:${i}"><b>${x.no || '—'}</b><span>${esc(x.name)}</span></button>`)).join('');
    let plaque = '<span class="muted">페넌트·트로피·유니폼을 누르면 기념 명판이 열립니다.</span>';
    { const [k, v] = sel.split(':');
      if (k === 't') { const y = +v, r = h.rows.find(x => x.year === y); plaque = gT.has(y) ? `<b>${y} 한국시리즈 우승</b> · 이 게임 기록${r ? ` — 정규시즌 ${r.rank}위 (${r.w}승 ${r.l}패${r.d ? ' ' + r.d + '무' : ''})` : ''}${L.titleStreak && L.titleStreak(U(), y) >= 2 ? ` · ${L.titleStreak(U(), y)}연패` : ''}` : `<b>${y} 우승</b> · 실제 기록(구단 역사 데이터). 출처: ${esc(c.src)}${c.yv ? '' : ' · 연도 일부는 우승 횟수와 대조한 값(⚠)'}`; }
      else if (k === 'a' && aw[+v]) { const a = aw[+v]; plaque = `<b>${a.y} ${esc(a.label)}</b> · ${esc(a.name)}${a.txt ? ` — ${esc(a.txt)}` : ''} <span class="muted">(이 게임 시상)</span>`; }
      else if (k === 'r' && c.ret[+v]) { const r = c.ret[+v]; const cl = L.retCareerLine(U(), r[0]); plaque = `<b>#${r[0]} ${esc(r[1])}</b> · ${r[2] ? r[2] + '년 영구결번' : '영구결번(지정 연도 미확인)'}${cl ? `<div style="margin-top:4px"><b>${cl.stat}</b></div><div class="muted">${cl.span} · KBO 정규시즌 통산(해외 기록 제외) · <a href="${esc(cl.url)}" target="_blank" rel="noopener">KBO 공식 기록</a></div>` : ''}<div class="muted">결번 출처: ${esc(c.src)}</div>`; }
      else if (k === 'g' && gm[+v]) { const x = gm[+v]; plaque = `<b>#${x.no || '번호 미상'} ${esc(x.name)}</b> · ${x.y}년 영구결번 — 이 게임 기록 · ${esc(x.pos)} · ${x.yrs}시즌 · 구단 WAR ${x.war.toFixed(1)}${x.by === 'user' ? ' · 내가 지정' : ''}`; } }
    return `<div class="card trophy"><h2>${KO[U()]} 트로피 진열장</h2><div class="small muted" style="margin:-4px 0 8px">우승 ${ys.length}회(실제 ${ys.length - gT.size}${gT.size ? ' + 게임 ' + gT.size : ''}) · 영구결번 ${c.ret.length + gm.length} · 게임 안 수상 ${aw.length}건 — <b class="tgold">금색</b> = 이 게임에서 달성</div>
      <h3>천장 우승 페넌트</h3>${pen ? `<div class="trafter">${pen}</div>` : '<div class="small muted">아직 우승이 없습니다. 첫 페넌트를 걸어 보세요.</div>'}
      ${cups ? `<h3>1층 · 우승 트로피</h3><div class="tshelf">${cups}</div>` : ''}
      <h3>2층 · 개인 수상 (이 게임)</h3><div class="small muted">MVP ${cnt('MVP')} · 신인왕 ${cnt('신인왕')} · 골든글러브 ${cnt('gg')} · 타이틀 ${cnt('ti')}</div>${awt ? `<div class="tshelf">${awt}</div>` : '<div class="small muted tshelf0">시즌이 끝나 우리 선수가 상을 받으면 여기에 진열됩니다.</div>'}
      <h3>영구결번 벽</h3>${jer ? `<div class="tjers">${jer}</div>` : '<div class="small muted">영구결번이 없습니다(확인된 범위).</div>'}
      <div class="tplaque small">${plaque}</div></div>`;
  }
  /* 은퇴·방출 근황(retirees.js): 새 시즌 시작 때 남긴 은퇴 기록 + 코치 출신은 지금 상태. 실존 선수는 '은퇴'만 */
  function retireeCard() {
    if (!L.retireeNews) return ''; const all = ui.retAll === true, list = L.retireeNews(!all), shown = list.slice(0, 40);
    const chip = x => x.now === '방출 후 미계약' ? 'bad' : x.kind === 'coach' ? 'ks' : ['tv', 'scout', 'amateur'].includes(x.kind) ? 'in' : '';
    const rows = shown.map(x => `<tr><td class="n">${x.y}</td><td class="l"><b>${esc(x.name)}</b> <span class="muted small">${x.age}세 · ${esc(x.pos || '')}${x.foreign ? ' · 외국인' : ''}</span>${x.hof ? ' <span class="chip ks">명예의 전당</span>' : ''}</td><td class="l small">${esc(KO[x.alma] || x.alma || '—')}${x.last && x.last !== x.alma ? ` <span class="muted">(마지막 ${esc(KO[x.last] || x.last)})</span>` : ''}</td><td class="n">${x.seasons}</td><td class="l"><span class="chip ${chip(x)}">${esc(x.now)}</span>${x.cut && x.now !== '방출 후 미계약' ? ' <span class="chip bad">방출 후 미계약</span>' : ''}${x.note ? `<div class="small muted">${esc(x.note)}</div>` : ''}</td></tr>`).join('');
    return `<div class="card"><div class="row"><h2 style="margin:0">은퇴·방출 근황</h2><span class="sp"></span><button class="sm ${all ? '' : 'primary'}" data-act="retAll" data-a="0">우리 구단 출신</button><button class="sm ${all ? 'primary' : ''}" data-act="retAll" data-a="1">리그 전체</button></div>
      <div class="small muted" style="margin:4px 0 6px">게임 안에서 은퇴하거나 KBO를 떠난 선수입니다(최근 순, ${list.length}명${list.length > 40 ? ' 중 40명' : ''}). 코치가 된 선수는 지금 소속을 보여줍니다. 실존 선수는 은퇴만 기록하고 이후 경력은 만들지 않습니다. 가상 선수의 해설위원·아마추어 지도자·스카우트 근황은 표시용 게임 설정(⚠)입니다.</div>
      ${rows ? `<div class="tablewrap"><table><thead><tr><th>연도</th><th class="l">선수</th><th class="l">친정</th><th>KBO 시즌</th><th class="l">근황</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="small muted">아직 기록이 없습니다. 시즌이 끝나고 새 시즌이 시작되면 그해 은퇴 선수가 기록됩니다.</div>'}</div>`;
  }
  function histPanel() {
    const h = L.clubHistory(); const rows = h.rows.slice(0, 20).map(r => `<tr><td class="l">${r.year}</td><td>${r.rank}위</td><td>${r.w}승 ${r.l}패${r.d ? ' ' + r.d + '무' : ''}</td><td class="l">${r.champ ? `<span class="chip ks">우승${(() => { const k = L.titleStreak ? L.titleStreak(U(), r.year) : 1; return k >= 2 ? ' · ' + k + '연패' : ''; })()}</span>` : r.runner ? '<span class="chip in">준우승</span>' : r.rank <= 5 ? '<span class="chip">가을야구</span>' : ''}</td></tr>`).join('');
    return trophyCard() + clubIntroCard() + legendCard() + retireeCard() + abroadCard(true) + `<div class="card"><h2>${KO[U()]} 구단 역사 (이 게임의 시즌)</h2><div class="kpis"><div class="kpi"><div class="l">우승</div><div class="v">${h.titles}회</div></div><div class="kpi"><div class="l">준우승</div><div class="v">${h.runners}회</div></div><div class="kpi"><div class="l">가을야구</div><div class="v">${h.post}회</div></div>${(() => { const best = h.rows.filter(r => r.champ).reduce((m, r) => Math.max(m, L.titleStreak ? L.titleStreak(U(), r.year) : 1), 0); return best >= 2 ? `<div class="kpi"><div class="l">최장 연속 우승</div><div class="v">${best}연패</div></div>` : ''; })()}</div>${rows ? `<div class="tablewrap"><table><thead><tr><th class="l">시즌</th><th>순위</th><th>성적</th><th class="l">비고</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="small muted" style="margin-top:6px">완료된 시즌이 아직 없습니다. 이 게임에서 치른 시즌이 쌓입니다.</div>'}</div>
      <div class="card"><h2>명예의 전당</h2>${h.hof.length ? h.hof.map(x => `<div class="stl"><span class="d">${x.y}</span><span><b>${esc(x.name)}</b> <span class="muted small">${esc(x.pos)} · 근속 ${x.tn}년${x.summary ? ' · ' + esc(x.summary) : ''}${x.awards.length ? ' · ' + esc(x.awards.join(', ')) : ''}</span></span></div>`).join('') : '<div class="small muted">우리 구단에서 6년 이상 뛰었거나 시상 경력이 있는 선수가 은퇴하면 헌액됩니다.</div>'}</div>
      <div class="card"><h2>구단 수상 기록</h2>${h.awards.length ? h.awards.slice(0, 30).map(x => `<div class="stl"><span class="d">${x.y}</span><span><b>${esc(x.label)}</b> ${esc(x.name)} <span class="muted small">${esc(x.txt || '')}</span></span></div>`).join('') : '<div class="small muted">아직 없습니다.</div>'}</div>`;
  }
  function legendCard() {   // 영구결번: 1층(실제) + 2층(이 게임에서 지정) + 현역 후보
    if (!L.legendList) return ''; const t = U(), P = L.clubProfile(t), real = P ? P.ret : [], mine = L.legendList(t), cands = L.legendCandidates(t), lg = L.legends().q.filter(x => x.team === t);
    const tierChip = x => x === 'sure' ? '<span class="chip ks">확실</span>' : x === 'gray' ? '<span class="chip in">회색</span>' : '<span class="chip">근접</span>';
    const realRows = real.map(r => { const cl = L.retCareerLine ? L.retCareerLine(t, r[0]) : null; return `<div class="stl"><span class="d">${r[0]}번</span><span><b>${esc(r[1])}</b> <span class="muted small">${r[2] ? r[2] + '년 지정' : ''}${cl ? `${r[2] ? ' · ' : ''}${cl.span}` : ''}</span>${cl ? `<div class="small">${cl.stat}</div>` : ''}</span></div>`; }).join('') + (real.some(r => L.retCareerLine && L.retCareerLine(t, r[0])) ? '<div class="small muted" style="margin-top:2px">통산은 KBO 공식 기록실 정규시즌 기록(해외 리그 제외).</div>' : '');
    const gameRows = mine.slice().reverse().map(x => `<div class="stl"><span class="d">${x.no ? x.no + '번' : '번호 미상'}</span><span><b>${esc(x.name)}</b> <span class="muted small">${x.y}년 지정 · ${esc(x.pos)} · ${x.yrs}시즌 · 구단 WAR ${x.war.toFixed(1)}${x.by === 'user' ? ' · 내가 지정' : ''}</span></span></div>`).join('');
    const candRows = cands.map(c => `<tr class="click" data-act="player" data-a="${c.id}"><td class="l"><b>${esc(c.name)}</b> <span class="muted small">${esc(c.pos)} · ${c.age}세 · ${c.yrs}시즌</span></td><td class="n">${c.war.toFixed(1)}</td><td>${tierChip(c.tier)}</td></tr>`).join('');
    return `<div class="card"><h2>영구결번</h2><div class="small muted" style="margin:-4px 0 6px">실제 영구결번과 이 게임에서 지정한 결번, 그리고 현역 후보입니다. 후보는 한 구단에서만 뛴 선수(이적 경력·외국인 제외)이며, 구단 WAR 50 이상(구원 30)은 확실, 40 이상(구원 24)은 회색으로 봅니다(⚠ 이 게임의 제안 기준).</div>
      ${realRows ? `<h3 style="margin:8px 0 2px">실제 영구결번</h3>${realRows}` : '<div class="small muted">실제 영구결번이 없는 구단입니다.</div>'}
      ${gameRows ? `<h3 style="margin:10px 0 2px">이 게임에서 지정</h3>${gameRows}` : ''}
      ${lg.length ? `<div class="small" style="margin-top:8px">심의 대기: ${lg.map(x => `<b>${esc(x.name)}</b>(${x.war.toFixed(1)}${x.holds ? ', 보류 ' + x.holds : ''})`).join(' · ')}</div>` : ''}
      <h3 style="margin:10px 0 2px">현역 후보 (구단 WAR 누적)</h3>${candRows ? `<div class="tablewrap"><table><thead><tr><th class="l">선수</th><th class="n">WAR</th><th>구분</th></tr></thead><tbody>${candRows}</tbody></table></div>` : '<div class="small muted">현재 후보가 없습니다.</div>'}</div>`;
  }
  /* 장기 계획·커리어 업적(career.js) */
  function careerGoals() {
    if (!L.missionProgress) return ''; const S = L.S, m = L.missionProgress(), hist = (S.misHist || []).slice().reverse(), ach = L.achvList(), got = ach.filter(a => a.done);
    const mis = m ? `<div class="chal"><b>${esc(m.label)}</b> <span class="small muted">${m.y0}~${m.until} · ${m.left > 0 ? `${m.left}시즌 남음` : '올해가 마지막'}</span><div class="small">진행 ${m.cur} / ${m.goal}${m.done ? ' — 달성! 시즌 끝에 확정' : ''} · 달성 시 이사회 신뢰도 +${m.ok}, 실패 시 ${m.ng}</div></div>` : `<div class="small muted">진행 중인 장기 계획이 없습니다. 시즌 초에 이사회가 다년 목표를 제안합니다.</div>`;
    const hh = hist.length ? `<div class="small" style="margin-top:6px">${hist.map(x => `<span class="chip ${x.res === 'ok' ? 'in' : x.res === 'fail' ? 'bad' : ''}">${x.y} ${esc(x.label || (L.missionDefs()[x.id] || {}).label || '')} ${x.res === 'ok' ? '달성' : x.res === 'fail' ? '실패' : '무효(구단 이동)'}</span>`).join(' ')}</div>` : '';
    return `<div class="card"><h2>장기 계획</h2>${mis}${hh}</div>
      <div class="card"><h2>커리어 업적 <span class="small muted">${got.length} / ${ach.length}</span></h2><div class="small muted" style="margin-bottom:6px">감독 경력 전체에 걸친 기록입니다. 업적 2개마다 감독 평판 +1(최대 +6).</div>${ach.map(a => `<div class="stl"><span class="d">${a.done ? a.y : ''}</span><span>${a.done ? '🏆' : '·'} <b${a.done ? '' : ' class="muted"'}>${esc(a.label)}</b> <span class="small muted">${esc(a.desc)}</span></span></div>`).join('')}</div>`;
  }
  function chalPanel() {
    const S = L.S, cs = L.challenges(), done = (S.chalDone || []).slice().reverse();
    return careerGoals() + `<div class="card"><h2>${S.year} 시즌 도전 과제</h2><div class="small muted">시즌 목표와 별개의 기록 과제입니다(보상은 업적 기록, 경제 수치 영향 없음). 시즌 종료 시 달성이 확정됩니다.</div>${cs.map(c => `<div class="chal ${c.done ? 'done' : ''}"><div class="row"><b>${c.done ? '🏅 ' : ''}${esc(c.label)}</b><span class="sp"></span><span class="small muted">${Math.min(c.cur, c.goal)}/${c.goal}</span></div><div class="small muted">${esc(c.desc)}</div><div class="gauge ${c.done ? 'good' : 'mid'}"><span class="gbar" style="width:100%"><i style="width:${Math.min(100, Math.round(c.cur / c.goal * 100))}%"></i></span></div></div>`).join('')}</div>
      <div class="card"><h2>달성 업적</h2>${done.length ? done.map(x => `<div class="stl"><span class="d">${x.y}</span><span>🏅 ${esc(x.label)}</span></div>`).join('') : '<div class="small muted">아직 달성한 업적이 없습니다.</div>'}</div>`;
  }
  /* 커리어 탭 성장 그래프: 해마다 기록한 OVR(p.ovrHist, 내 구단 선수) + 현재, 스카우트 추정 상한(점선), 성장 상한이 움직인 사건(p.devLog) 표시. 읽기 전용 */
  function growthChart(p) {
    const S = L.S, h = (p.ovrHist || []).map(x => ({ y: x.y, o: x.o })), cur = L.ovr(p); if (!h.length || h[h.length - 1].o !== cur || h[h.length - 1].y !== S.year) h.push({ y: S.year, o: cur, now: true });   // 기록된 시즌 시작 값은 그대로 두고 현재 값을 따로 찍는다
    if (h.length < 2) return p.team === U() ? '<div class="card" style="margin:8px 0"><b>성장 그래프</b><div class="small muted">시즌이 끝날 때마다 OVR이 기록됩니다. 첫 오프시즌이 지나면 그래프가 그려집니다.</div></div>' : '';
    const ceil = p.peak !== undefined && p.scout && p.age <= 27 ? Math.round(p.scout.ceil) : null, ev = (p.devLog || []).filter(x => x.y >= h[0].y - 1), vals = h.map(x => x.o).concat(ceil ? [ceil] : []);
    const W = 340, H = 150, pl = 28, pr = 10, pt = 12, pb = 24, lo = Math.floor((Math.min(...vals) - 3) / 5) * 5, hi = Math.ceil((Math.max(...vals) + 3) / 5) * 5, X = i => pl + i * (W - pl - pr) / (h.length - 1), Y = o => pt + (hi - o) / Math.max(1, hi - lo) * (H - pt - pb), xi = y => { const i = h.findIndex(x => x.y >= y); return i < 0 ? h.length - 1 : i; };
    const grid = [lo, Math.round((lo + hi) / 2), hi].map(v => `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" class="gg"/><text x="${pl - 4}" y="${Y(v) + 4}" class="gt" text-anchor="end">${v}</text>`).join('');
    const yrs = h.map((x, i) => `<text x="${X(i)}" y="${H - 6}" class="gt" text-anchor="middle">${x.now ? '현재' : String(x.y).slice(2) + '년'}</text>`).join('');
    const line = `<polyline class="gl" points="${h.map((x, i) => X(i) + ',' + Y(x.o)).join(' ')}"/>` + h.map((x, i) => `<circle class="gp${x.now ? ' now' : ''}" cx="${X(i)}" cy="${Y(x.o)}" r="3.5"><title>${x.now ? '현재' : x.y + ' 시즌 시작'} · OVR ${x.o}</title></circle>`).join('');
    const cl = ceil ? `<line class="gc" x1="${pl}" x2="${W - pr}" y1="${Y(ceil)}" y2="${Y(ceil)}"/><text x="${W - pr}" y="${Y(ceil) - 4}" class="gt" text-anchor="end">추정 상한 ${ceil}</text>` : '';
    const mk = ev.map((x, k) => { const i = xi(x.y), same = ev.filter(z => xi(z.y) === i), j = same.indexOf(x), cx = Math.min(W - pr - 4, X(i) + 7 + j * 9); return `<text x="${cx}" y="${pt + 2}" class="gm ${x.v > 0 ? 'up' : 'dn'}" text-anchor="middle">${x.v > 0 ? '▲' : '▼'}<title>${x.y} · ${esc(x.why)} ${x.v > 0 ? '+' : ''}${x.v}</title></text>`; }).join('');
    return `<div class="card" style="margin:8px 0"><b>성장 그래프</b> <span class="small muted">시즌 시작 OVR ${h.filter(x => !x.now).map(x => x.o).join(' → ')}${h.some(x => x.now) ? ` · 현재 ${cur}` : ''}${ceil ? ` · 스카우트 추정 상한 ${ceil}` : ''}</span><svg class="gchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="연도별 OVR 추이">${grid}${cl}${line}${mk}${yrs}</svg>${ev.length ? `<div class="small muted">▲▼ 성장 상한이 움직인 사건: ${ev.map(x => `${x.y} ${esc(x.why)} ${x.v > 0 ? '+' : ''}${x.v}`).join(' · ')}</div>` : ''}</div>`;
  }
  /* KBO 1군 정규시즌 실제 기록(~2026, KBO 공식 선수 상세 '통산기록') + 실제 통산 + 게임 시즌 합계 */
  /* 좌우 기록(KBO 2024~2026 정규시즌 합계)과 게임에 쓰는 상성 크기(리그 평균 = ×1.00, 실제 기록을 리그 평균 쪽으로 축소 추정) */
  function splitCard(p) {
    const s = p.spl; if (!s || !s.v) return ''; const f3 = v => v === null || v === undefined ? '-' : pct3(v), isB = p.type === 'B';
    const lv = s.pls === undefined ? null : s.pls >= 1.15 ? ['강함', 'warn'] : s.pls <= 0.85 ? ['약함', 'in'] : ['보통', ''];
    return `<div class="card"><div class="row"><h2 style="margin:0">좌우 기록</h2><span class="small muted">KBO 1군 ${s.y} 합계</span><span class="sp"></span>${lv ? `<span class="chip ${lv[1]}" title="좌우 상성 크기 ×${s.pls.toFixed(2)} (리그 평균 ×1.00)">상성 ${lv[0]} ×${s.pls.toFixed(2)}</span>` : ''}</div>
      <div class="tablewrap"><table><thead><tr><th class="l">${isB ? '상대 투수' : '상대 타자'}</th><th>타석</th><th>${isB ? '타율' : '피안타율'}</th><th>${isB ? '출루율' : '피출루율'}</th><th>${isB ? '장타율' : '피장타율'}</th></tr></thead><tbody>${s.v.map(r => `<tr><td class="l">${r[0]}</td><td class="n">${r[1] || '-'}</td><td class="n">${f3(r[2])}</td><td class="n">${f3(r[3])}</td><td class="n">${f3(r[4])}</td></tr>`).join('')}</tbody></table></div>
      ${moreTip(`상성 크기는 반대 손 상대와 같은 손 상대의 득점 생산 차이(wOBA 근사)를 리그 평균과 비교한 값입니다. 표본이 작을수록 리그 평균(×1.00) 쪽으로 강하게 끌어당겨 추정합니다(⚠ 끌어당김 강도는 MLB 연구값 기반 가정). 게임에서는 투타 조합에 따른 기본 상성에 타자·투수의 이 값을 곱해 씁니다.${isB ? '' : ' 투수 기록은 피안타율로 타수를 역산해 약간의 반올림 오차가 있습니다.'}`)}</div>`;
  }
  function realCard(p, gameRows) {
    const R = p.real; if (!R || !R.y || !R.y.length) return '';
    const isB = R.k === 'B', f3 = v => v === null || v === undefined ? '-' : pct3(v), ipS = o => Math.floor(o / 3) + (o % 3 ? ' ' + (o % 3) + '/3' : '');
    // B: [y, team, G,PA,AB,R,H,2B,3B,HR,RBI,SB,BB,HBP,SO, AVG,OBP,SLG] · P: [y, team, G,W,L,SV,HLD,outs,H,HR,BB,SO,R,ER, ERA]
    const bR = (a, lab, tm, cls) => `<tr${cls ? ` class="${cls}"` : ''}><td class="l">${lab}</td><td class="l">${esc(tm)}</td><td>${a[0]}</td><td>${a[1]}</td><td>${a[4]}</td><td>${a[5]}</td><td>${a[7]}</td><td>${a[8]}</td><td>${a[9]}</td><td>${a[10]}</td><td>${a[12]}</td><td>${f3(a[13])}</td><td>${f3(a[14])}</td><td>${f3(a[15])}</td><td>${a[14] !== null && a[15] !== null ? f3(a[14] + a[15]) : '-'}</td></tr>`;
    const pR = (a, lab, tm, cls) => `<tr${cls ? ` class="${cls}"` : ''}><td class="l">${lab}</td><td class="l">${esc(tm)}</td><td>${a[0]}</td><td>${a[1]}</td><td>${a[2]}</td><td>${a[3]}</td><td>${a[4]}</td><td>${ipS(a[5])}</td><td>${a[9]}</td><td>${a[8]}</td><td>${a[12] === null ? '-' : a[12].toFixed(2)}</td><td>${a[5] ? ((a[6] + a[8]) * 3 / a[5]).toFixed(2) : '-'}</td></tr>`;
    const rows = R.y.slice().reverse().map(y => (isB ? bR : pR)(y.slice(2), y[0], y[1])).join('') + (R.t ? (isB ? bR : pR)(R.t, '통산', `${new Set(R.y.map(y => y[0])).size}시즌`, 'tot') : '');
    const head = isB ? '<th>경기</th><th>타석</th><th>안타</th><th>2루타</th><th>홈런</th><th>타점</th><th>도루</th><th>볼넷</th><th>삼진</th><th>타율</th><th>출루</th><th>장타</th><th>OPS</th>' : '<th>경기</th><th>승</th><th>패</th><th>세이브</th><th>홀드</th><th>이닝</th><th>탈삼진</th><th>볼넷</th><th>평균자책</th><th>WHIP</th>';
    // 실제 통산 + 게임 시즌(1군): 게임 기록은 [PA,K,BB,HBP,HR,1B,2B,3B,SF,RBI,SB,CS] / [BF,K,BB,HBP,H,HR,outs,R]
    const g = (gameRows || []).filter(x => x.c), T = R.t || [];
    let comb = '';
    if (g.length && R.t) {
      if (isB) { const s = g.reduce((a, x) => { const c = x.c; a.H += c[5] + c[6] + c[7] + c[4]; a.HR += c[4]; a.RBI += c[9]; a.SB += c[10]; return a; }, { H: 0, HR: 0, RBI: 0, SB: 0 }); comb = `안타 <b>${T[4] + s.H}</b> · 홈런 <b>${T[7] + s.HR}</b> · 타점 <b>${T[8] + s.RBI}</b> · 도루 <b>${T[9] + s.SB}</b>`; }
      else { const s = g.reduce((a, x) => { a.K += x.c[1]; a.o += x.c[6]; return a; }, { K: 0, o: 0 }); comb = `이닝 <b>${ipS(T[5] + s.o)}</b> · 탈삼진 <b>${T[9] + s.K}</b>`; }
    }
    return `<div class="card" style="margin:8px 0"><b>KBO 1군 실제 기록 (~2026)</b> <span class="small muted">KBO 공식 기록실 정규시즌 · 비율 기록은 공식 값</span>
      <div class="tablewrap"><table class="car"><thead><tr><th class="l">시즌</th><th class="l">팀</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>
      ${comb ? `<div class="small" style="margin-top:6px">통산(실제 ~2026 + 게임 ${g.length}시즌): ${comb}</div>` : ''}</div>`;
  }
  function careerPanel(p) {
    const c = L.careerOf(p), o = c.origin, isB = p.type === 'B';
    const dB = a => { const [PA, K, BB, HBP, HR, b1, b2, b3, SF, RBI, SB, CS] = a, AB = PA - BB - HBP - SF, H = b1 + b2 + b3 + HR, TB = b1 + 2 * b2 + 3 * b3 + 4 * HR, od = AB + BB + HBP + SF, obp = od ? (H + BB + HBP) / od : 0, slg = AB ? TB / AB : 0; return { PA, AB, H, b2, b3, HR, RBI, BB, K, SB, CS, avg: AB ? H / AB : 0, obp, slg, ops: obp + slg }; };
    const dP = a => { const [BF, K, BB, HBP, H, HR, outs, R] = a, ip = outs / 3; return { BF, K, BB, H, HR, R, outs, ip, ra9: ip ? R * 9 / ip : 0, whip: ip ? (H + BB) / ip : 0, k9: ip ? K * 9 / ip : 0 }; };
    const ipS = outs => Math.floor(outs / 3) + (outs % 3 ? '.' + outs % 3 : ''), p3 = v => pct3(v), w1 = v => v === undefined || v === null ? '-' : v.toFixed(1);
    const sum = arrs => arrs.reduce((a, r) => a.map((v, i) => v + (r[i] || 0)), arrs[0].map(() => 0));
    const gameRows = c.seasons.filter(x => !x.farmOnly), full = gameRows.filter(x => x.c), farmRows = c.seasons.filter(x => x.f);
    const bRow = (lab, team, d, war) => `<tr${lab === '통산' ? ' class="tot"' : ''}><td class="l">${lab}</td><td class="l">${team}</td><td>${d.PA}</td><td>${d.H}</td><td>${d.b2}</td><td>${d.b3}</td><td>${d.HR}</td><td>${d.RBI}</td><td>${d.BB}</td><td>${d.K}</td><td>${d.SB}</td><td>${p3(d.avg)}</td><td>${p3(d.obp)}</td><td>${p3(d.slg)}</td><td>${p3(d.ops)}</td><td>${w1(war)}</td></tr>`;
    const pRow = (lab, team, d, war) => `<tr${lab === '통산' ? ' class="tot"' : ''}><td class="l">${lab}</td><td class="l">${team}</td><td>${ipS(d.outs)}</td><td>${d.H}</td><td>${d.HR}</td><td>${d.BB}</td><td>${d.K}</td><td>${d.R}</td><td>${d.ra9.toFixed(2)}</td><td>${d.whip.toFixed(2)}</td><td>${d.k9.toFixed(1)}</td><td>${w1(war)}</td></tr>`;
    const oldRow = x => x.k === 'B' ? `<tr><td class="l">${x.y}</td><td class="l">${KO[x.t] || x.t}</td><td>${x.PA}</td><td>-</td><td>-</td><td>-</td><td>${x.HR}</td><td>${x.RBI}</td><td>-</td><td>-</td><td>${x.SB === undefined ? '-' : x.SB}</td><td>${p3(x.avg)}</td><td>-</td><td>-</td><td>${p3(x.ops)}</td><td>${w1(c.war.y[x.y])}</td></tr>` : `<tr><td class="l">${x.y}</td><td class="l">${KO[x.t] || x.t}</td><td>${ipS(x.outs)}</td><td>-</td><td>${x.HR}</td><td>${x.BB}</td><td>${x.K}</td><td>-</td><td>${x.ra9.toFixed(2)}</td><td>-</td><td>-</td><td>${w1(c.war.y[x.y])}</td></tr>`;
    const rows = gameRows.slice().reverse().map(x => x.c ? (isB ? bRow(x.y, KO[x.t] || x.t, dB(x.c), c.war.y[x.y]) : pRow(x.y, KO[x.t] || x.t, dP(x.c), c.war.y[x.y])) : oldRow(x)).join('');
    const totRow = full.length ? (isB ? bRow('통산', `${full.length}시즌`, dB(sum(full.map(x => x.c))), full.reduce((a, x) => a + (c.war.y[x.y] || 0), 0)) : pRow('통산', `${full.length}시즌`, dP(sum(full.map(x => x.c))), full.reduce((a, x) => a + (c.war.y[x.y] || 0), 0))) : '';
    const head = isB ? '<th>타석</th><th>안타</th><th>2루타</th><th>3루타</th><th>홈런</th><th>타점</th><th>볼넷</th><th>삼진</th><th>도루</th><th>타율</th><th>출루</th><th>장타</th><th>OPS</th><th title="이 게임의 구단 WAR 대용치(⚠ 환산)">WAR</th>' : '<th>이닝</th><th>피안타</th><th>피홈런</th><th>볼넷</th><th>탈삼진</th><th>실점</th><th>RA9</th><th>WHIP</th><th>K/9</th><th title="이 게임의 구단 WAR 대용치(⚠ 환산)">WAR</th>';
    const farmHtml = farmRows.length ? `<div class="card" style="margin:8px 0"><b>2군(퓨처스) 기록</b><div class="tablewrap"><table class="car"><thead><tr><th class="l">시즌</th><th class="l">팀</th>${isB ? '<th>타석</th><th>홈런</th><th>타율</th><th>OPS</th>' : '<th>이닝</th><th>탈삼진</th><th>RA9</th>'}</tr></thead><tbody>${farmRows.slice().reverse().map(x => { if (isB) { const d = dB(x.f); return `<tr><td class="l">${x.y}</td><td class="l">${KO[x.t] || x.t}</td><td>${d.PA}</td><td>${d.HR}</td><td>${p3(d.avg)}</td><td>${p3(d.ops)}</td></tr>`; } const d = dP(x.f); return `<tr><td class="l">${x.y}</td><td class="l">${KO[x.t] || x.t}</td><td>${ipS(d.outs)}</td><td>${d.K}</td><td>${d.ra9.toFixed(2)}</td></tr>`; }).join('')}</tbody></table></div></div>` : '';
    const wt = [...new Set(Object.keys(c.war.lg).concat(Object.keys(c.war.lw)))], warHtml = wt.length ? `<div class="small" style="margin-top:6px">구단별 WAR: ${wt.map(t => `<b>${KO[t] || t}</b> ${((c.war.lg[t] || 0) + (c.war.lw[t] || 0)).toFixed(1)}${c.war.lg[t] ? ` <span class="muted">(2004~2026 실제 ${c.war.lg[t].toFixed(1)}${c.war.lw[t] ? ' + 게임 내 ' + c.war.lw[t].toFixed(1) : ''})</span>` : c.war.lw[t] ? ' <span class="muted">(게임 내)</span>' : ''}`).join(' · ')}</div>` : '';
    const dh = o || {}, preHtml = !p.real && (dh.g || dh.pa || dh.ip) ? `<div class="small muted" style="margin-top:4px">게임 시작 전(~2026) KBO 통산: ${dh.g ? dh.g + '경기' : ''}${isB ? (dh.pa ? ' · ' + dh.pa + '타석' : '') : (dh.ip ? ' · ' + dh.ip + '이닝' : '')} — 연도별 기록은 없고 합계만 있습니다.</div>` : '';
    const idn = L.identityOf ? L.identityOf(p) : null, idHtml = idn ? `<div class="card" style="margin:8px 0"><b>드래프트 이야기</b>
      <div class="small">${idn.dr.y + 1} 드래프트 ${idn.dr.rd}라운드 전체 ${idn.dr.pick}순위 — ${esc(KO[idn.dr.t] || idn.dr.t)} 지명 · ${esc(idn.dr.sch || '출신 미상')}${idn.dr.univ ? '(대졸)' : ''} · 당시 기대: <b>${esc(idn.dr.exp)}</b></div>
      ${idn.nick ? `<div class="small">게임 속 별명: <b>‘${esc(idn.nick)}’</b></div>` : ''}${idn.weight && !idn.nick ? `<div class="small muted">상위 지명의 무게 — 아직 기대에 못 미친 상태</div>` : ''}
      ${idn.cls ? `<div class="small">${idn.dr.y + 1} 드래프트 세대${idn.cls.tag ? ` <b>‘${esc(idn.cls.tag)}’</b>` : ''} · 동기 ${idn.cls.n}명 중 통산 가치 ${idn.cls.rank}위(${idn.career})</div>` : ''}
      ${idn.rival ? `<div class="small">1라운드 동기 라이벌: <button class="linkbtn" data-act="player" data-a="${idn.rival.id}">${esc(idn.rival.name)}</button> (${esc(idn.rival.sch || '-')} · ${esc(KO[idn.rival.team] || idn.rival.team)}) — 통산 가치 ${idn.career} vs ${idn.rival.career}</div>` : ''}
      <div class="small muted">통산 가치 = 시즌마다 쌓는 WAR 대용(영구결번 기준과 같은 값). 출신 학교·별명은 게임이 만든 가상 정보입니다.</div></div>` : '';
    return `${o ? `<div class="small">${o.y ? o.y + '년 ' : ''}${esc(o.school || '')} ${o.univ ? '(대졸)' : o.school ? '(고졸)' : ''} ${o.kind ? '· ' + esc(o.kind) : ''}${o.pick ? ' ' + o.pick + '순위' : ''}${o.deb ? ' · 1군 데뷔 ' + esc(o.deb) : ''}</div>` : ''}
      ${growthChart(p)}
      ${realCard(p, gameRows)}${splitCard(p)}
      ${idHtml}<div class="card" style="margin:8px 0"><b>시즌 기록 (1군)</b>${rows ? `<div class="tablewrap"><table class="car"><thead><tr><th class="l">시즌</th><th class="l">팀</th>${head}</tr></thead><tbody>${rows}${totRow}</tbody></table></div>${warHtml}${preHtml}` : '<div class="small muted">이 게임에서 완료된 시즌 기록이 아직 없습니다(시즌이 끝날 때마다 쌓입니다).</div>'}${c.ovrHist.length ? `<div class="small muted" style="margin-top:4px">종합 능력치 추이: ${c.ovrHist.map(x => `${x.y} ${x.o}`).join(' → ')}</div>` : ''}</div>
      ${farmHtml}
      ${c.asg.length ? `<div class="card" style="margin:8px 0"><b>올스타</b> <span class="small">${c.asg.length}회 — ${c.asg.join('·')}${c.asgMvp.length ? ` · 올스타전 MVP ${c.asgMvp.join('·')}` : ''}</span></div>` : ''}
      ${c.awards.length ? `<div class="card" style="margin:8px 0"><b>수상</b>${c.awards.map(x => `<div class="small">${x.y} · <b>${esc(x.label)}</b> ${esc(x.txt || '')}</div>`).join('')}</div>` : ''}
      <div class="card" style="margin:8px 0"><b>계약 이력</b>${c.contracts.length ? c.contracts.slice().reverse().map(x => `<div class="small">${x.y} · ${esc(x.kind)} · ${x.years}년 연봉 ${x.salary}억${x.bonus ? ' + 계약금 ' + x.bonus + '억' : ''} (총 ${x.total}억)${KO[x.team] ? ' · ' + KO[x.team] : ''}</div>`).join('') : '<div class="small muted">기록된 계약이 없습니다(현재 계약은 계약·정보 탭).</div>'}</div>
      <div class="card" style="margin:8px 0"><b>약속과 면담</b>${c.promise ? `<div class="small">진행 중인 약속: <b>${esc(c.promise.label)}</b> (${c.promise.y}년)</div>` : ''}<div class="small muted">지킨 약속 ${c.kept}건 · 깨진 약속 ${c.broken}건</div>${c.notes.length ? c.notes.slice().reverse().map(x => `<div class="small">${x.y} ${L.dateStr(x.d)} · ${esc(x.t)}</div>`).join('') : '<div class="small muted">남은 기록이 없습니다.</div>'}</div>
      ${c.bonds.length ? `<div class="card" style="margin:8px 0"><b>친한 동료</b><div class="chips">${c.bonds.map(b => `<button class="sm" data-act="player" data-a="${b.id}">${esc(P(b.id).ko)} <span class="muted">${esc(b.why)}</span></button>`).join('')}</div></div>` : ''}`;
  }
  /* ---------------- 협상 테이블 · 면담 ---------------- */
  const NEG_KIND = { fa: 'FA 계약', foreign: '외국인 영입', resign: '재계약', extend: '비FA 다년계약', meeting: '면담' };
  const negMoodBar = (v, d0) => { const lv = v >= 60 ? 'good' : v >= 35 ? 'mid' : 'low', dd = Math.round(v - d0); return `<span class="gauge ${lv}"><span class="gbar"><i style="width:${Math.max(3, v)}%"></i></span><span class="gtxt">호감도 ${Math.round(v)}${dd ? ` (${dd > 0 ? '+' : ''}${dd})` : ''}</span></span>`; };
  function negPanelOffer(n, p) {
    L._negRangeSync(n);   // 호감도가 바뀌면 선수 기대 연봉 범위도 함께 갱신
    const tm = L._negTerms(p, n.kind), inn = ui.negIn || L.negBest(n.id), y = inn.years, bon = inn.bonus || 0, tot = Math.round((bon + inn.salary * y) * 10) / 10, per = Math.round(tot / y * 100) / 100, bi = n.kind === 'fa' && L.S.faMkt ? L.faBidInfo(n.id) : null;
    const opts = Array.from({ length: tm.maxY - tm.minY + 1 }, (_, i) => tm.minY + i).map(v => `<option value="${v}" ${v === y ? 'selected' : ''}>${v}년</option>`).join('');
    const bo = n.budgetOffer ? L.boardOdds(n.id, n.budgetOffer) : null, board = bo && bo.ok && bo.need > 0 ? `<div class="neg-counter"><span>${bo.star ? '<span class="chip in">프랜차이즈 스타</span> 충성도 ' + bo.star.v + ' — 이사회 특별 승인 가능 · ' : ''}예산 ${bo.need.toFixed(1)}억 초과 — 이사회 설득 성공 확률 <b>${Math.round(bo.prob * 100)}%</b>${bo.star ? ' <span class="muted small">(신뢰도 하락 절반 · 시도 ' + bo.max + '회까지)</span>' : ''}</span><button class="sm primary" data-act="negBoard" ${bo.left > 0 ? 'disabled' : ''}>이사회 설득</button></div>` : '';
    const cnt = board + (n.counter ? `<div class="neg-counter"><b>선수 역제안</b> ${n.counter.years}년 · 연봉 ${n.counter.salary}억${n.counter.bonus ? ' + 계약금 ' + n.counter.bonus + '억' : ''}<button class="sm primary" data-act="negCounter">수락하고 체결</button></div>` : '');
    return `${cnt}<div class="neg-offer"><label>기간 <select data-sel="negyears" ${tm.maxY === tm.minY ? 'disabled' : ''}>${opts}</select></label>
      <label>연봉(억) <input class="num" type="number" step="0.1" min="${L.minSal()}" data-sel="negsal" value="${inn.salary}"></label>
      ${tm.bonusOK && y >= 2 ? `<label>계약금(억) <input class="num" type="number" step="0.1" min="0" data-sel="negbon" value="${bon}"></label>` : ''}</div>
      <div class="small muted">총 ${tot}억 · 연평균 <b>${per}</b>억${n.range && n.range[1] > 0 ? ` · 선수 기대 연 ${n.range[0].toFixed(1)}~${n.range[1].toFixed(1)}억(추정)` : ''}${tm.cap ? ` · 연봉 상한 ${tm.cap}억` : ''}${bi && bi.n ? ` · 경쟁 입찰 ${bi.n}곳(최고 연 ${bi.best ? bi.best.per.toFixed(1) : '-'}억)` : ''} · FA 여유자금 ${L.faRoom(U()).toFixed(1)}억</div>
      <div class="row"><button class="primary" data-act="negSend">이 조건으로 제안</button><button class="sm" data-act="negFill" title="호감도를 반영한 요구액을 막 넘는 조건을 채웁니다">요구 충족 조건 채우기</button></div>`;
  }
  function negPanelCards(n, p, meet) {
    const cs = meet ? L.meetCards() : L.negCards(), ro = L._roleOptions(p);
    return `<div class="neg-cards">${cs.map(c => `<div class="neg-card ${c.disabled ? 'off' : ''}"><div><b>${esc(c.label)}</b><div class="small muted">${esc(c.hint)}</div></div>${(c.k === 'role' || c.k === 'promise') && !c.disabled ? `<select data-sel="negrole">${ro.map(o => `<option value="${o[0]}" ${ui.negRole === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>` : ''}<button class="sm ${c.disabled ? '' : 'primary'}" data-act="${meet ? 'meetCard' : 'negCard'}" data-a="${c.k}" ${c.disabled ? 'disabled' : ''}>${c.disabled ? esc(c.disabled) : '사용'}</button></div>`).join('')}</div>`;
  }
  function negView() {
    const n = L && L.S.neg; if (!n || !ui.negOpen) return ''; const p = P(n.id); if (!p) return ''; const meet = n.kind === 'meeting', open = n.state === 'open';
    const chat = n.log.map(x => x.who === 'sys' ? `<div class="nb sys ${x.k || ''}">${esc(x.text)}</div>` : x.who === 'me' ? `<div class="nb me"><span class="nw">감독</span>${esc(x.text)}</div>` : `<div class="nb them"><span class="nw">${x.who === 'ag' ? '에이전트' : esc(p.ko)}</span>${esc(x.text)}</div>`).join('');
    const pr = !meet ? `<div class="small">선수 우선순위 ${n.prios.map(k => n.revealed.includes(k) ? `<span class="chip in">${esc(L.negPrioName(k))}</span>` : '<span class="chip">???</span>').join(' ')}</div>` : '';
    const fac = n.factors && n.factors.length ? `<details class="small"><summary>호감도 요인</summary>${n.factors.map(f => `<div class="row" style="gap:6px"><span>${esc(f[0])}</span><span class="sp"></span><b class="${f[1] >= 0 ? 'pos' : 'neg'}">${f[1] > 0 ? '+' : ''}${f[1]}</b></div>`).join('')}</details>` : '';
    const dots = `<span class="rdots" aria-label="라운드">${Array.from({ length: n.max }, (_, i) => `<i class="${i < n.round ? 'on' : ''}"></i>`).join('')}</span>`;
    let panel, negTabs = '';
    if (open) {
      const tab = ui.negTab || (meet ? 'cards' : 'offer');
      negTabs = meet ? '' : `<div class="tabs" role="tablist" style="margin:0"><button role="tab" aria-selected="${tab === 'offer'}" data-act="negTab" data-a="offer">조건 제안</button><button role="tab" aria-selected="${tab === 'cards'}" data-act="negTab" data-a="cards">대화 카드</button></div>`;
      if (n.fu) negTabs = '';
      panel = n.fu ? `<div class="neg-fu"><div class="small muted">${esc(n.speaker === 'ag' ? '에이전트' : p.ko)}의 질문에 답하세요</div><b>“${esc(n.fu.q)}”</b><div class="neg-fuo">${n.fu.o.map(o => `<button class="sm" data-act="negReply" data-a="${o.k}"><b>${esc(o.label)}</b><span class="small muted">${esc(o.say)}</span></button>`).join('')}</div></div>` : `
        ${tab === 'offer' && !meet ? negPanelOffer(n, p) : negPanelCards(n, p, meet)}
        <div class="row"><button class="sm" data-act="${meet ? 'meetEnd' : 'negLeave'}">${meet ? '면담 마무리' : '협상 종료(결렬)'}</button></div>`;
    } else {
      const sign = n.state === 'signed' || n.state === 'done';
      panel = `<div class="neg-result ${n.state === 'broke' ? 'bad' : 'good'}"><b>${n.state === 'signed' ? '계약 체결' : n.state === 'done' ? '면담 종료' : '협상 종료'}</b><div class="small">${meet ? esc(n.msg || '') : n.state === 'signed' ? `${n.final.years}년 · 연봉 ${n.final.salary}억${n.final.bonus ? ' + 계약금 ' + n.final.bonus + '억' : ''}` : '선수는 시장에 남아 있습니다. 며칠 뒤 다시 협상할 수 있습니다.'}${n.evMsg ? '<br>' + esc(n.evMsg) : ''}</div></div><div class="row"><button class="primary" data-act="negDone">닫기</button></div>`;
    }
    return `<div class="neg-bg"><div class="negwin" role="dialog" aria-label="협상 테이블" data-stop="1"><div class="neg-head"><div class="row" style="flex-wrap:nowrap"><button class="sm" data-act="negExit" aria-label="목록으로 돌아가기">← 돌아가기</button><b style="flex:1;text-align:center;min-width:0">${esc(p.ko)}</b><span class="chip in">${n.kind === 'foreign' && p.aq ? '아시아쿼터 영입' : NEG_KIND[n.kind]}</span>${legendChip(p)}</div>
      <div class="row" style="justify-content:center;gap:6px"><span class="chip">${pos(p)}</span><span class="chip">${p.age}세</span>${foreignOvr(p)}${L.hiddenForeign(p) ? '' : moodChip(p) + traitChip(p)}</div>
      <div class="row" style="justify-content:space-between">${negMoodBar(n.mood, n.mood0)}<span class="small muted">${meet ? TOPIC_KO[n.topic] || '면담' : `${open ? `라운드 ${Math.min(n.round + 1, n.max)}/${n.max}` : '종료'}`} ${dots}</span></div>${pr}${fac}</div>
      <div class="neg-chat" aria-live="polite">${chat}</div>${negTabs}<div class="neg-panel">${panel}</div></div></div>`;
  }
  /* V327 외국인 제시창: 총액·보장 비중을 정하고, 선수가 보는 요소를 최고 경쟁 제시와 비교, 지금 확률 → 이 제시로 바뀌는 확률 */
  function fbSheet() {
    const f = ui.fb; if (!f || !L) return ''; const p = P(f.id); if (!p || p.team !== 'FA' || !(L.fbOn && L.fbOn())) { ui.fb = null; return ''; }
    const t = U(), cap = L.foreignCap(p, t), min = L.fbMin(p, t), tot = Math.max(min, Math.min(cap, f.tot)), sal = Math.round(tot * f.g * 10) / 10, opt = Math.round((tot - sal) * 10) / 10, my = L.fbMine(p.id), e = L.fbOffers(p.id);
    const me = L.fbParts(p, t, sal, opt), riv = (e ? e.offers.filter(o => o.t !== t) : []).map(o => Object.assign({ t: o.t, o }, L.fbParts(p, o.t, o.sal, o.opt))).sort((a, b) => b.score - a.score)[0];
    const now = L.fbOdds(p), hyp = L.fbOdds(p, { t, sal, opt }), nm = x => x === 'OVS' ? '해외 리그' : x === t ? '우리' : KO[x] || x, pctOf = (a, x) => { const r = a.find(y => y.t === x); return r ? Math.round(r.pct) : 0; };
    const bar = (lab, a, b, fmt) => `<div class="row small" style="gap:6px;margin-top:4px"><span style="width:84px">${lab}</span><span style="flex:1"><span style="display:block;height:8px;border-radius:4px;background:var(--line)"><i style="display:block;height:8px;border-radius:4px;width:${Math.max(4, Math.min(100, (a - 0.85) / 0.3 * 100))}%;background:var(--accent)"></i></span></span><b style="width:44px;text-align:right">${fmt(a)}</b><span class="muted" style="width:44px;text-align:right">${b === null ? '-' : fmt(b)}</span></div>`, x2 = v => '×' + v.toFixed(2);
    const odds = arr => arr.length ? arr.map(x => `<span class="chip${x.t === t ? ' in' : ''}">${nm(x.t)} ${Math.round(x.pct)}%</span>`).join(' ') : '<span class="muted">조건이 맞지 않음</span>';
    return `<div class="sheet-bg" data-act="fbClose"><div class="sheet" data-stop="1" role="dialog" aria-label="외국인 제시"><div class="grabber"></div><h2>${esc(p.ko)} ${my ? '제시 수정' : '제시'}</h2><div class="small muted">${pos(p)} · ${p.age}세 · 요구 ${money(L.askSalary(p))} · 상한 ${money(cap)} · ${e ? `결정까지 ${Math.max(0, e.dl - L.S.faMkt.day)}일(첫 제시 기준, 수정해도 늘지 않음)` : '첫 제시이므로 5일 뒤 결정'}</div>
      <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><label class="small">총액(억) <input class="num" type="number" step="0.1" min="${min}" max="${cap}" style="width:72px" data-sel="fbtot" value="${tot.toFixed(1)}"></label><label class="small" style="flex:1;min-width:180px">보장 ${Math.round(f.g * 100)}% <input type="range" min="50" max="100" step="5" data-sel="fbg" value="${Math.round(f.g * 100)}" style="width:100%"></label></div>
      <div class="small" style="margin-top:4px">보장 <b>${money(sal)}</b> + 옵션 <b>${money(opt)}</b> <span class="muted">(옵션은 WAR 3 이상이면 전액, 0이면 0 — 못 받은 몫은 보수에서 빠짐)</span></div>
      <div class="small muted" style="margin-top:10px">선수가 보는 요소 — 우리 <span style="float:right">${riv ? '최고 경쟁: ' + nm(riv.t) + ' ' + money(riv.tot) : '경쟁 제시 없음'}</span></div>
      ${bar('보장 비중', me.g, riv ? riv.g : null, x2)}${bar('역할(빈 자리)', me.role, riv ? riv.role : null, x2)}${bar('구단 매력', me.app, riv ? riv.app : null, x2)}${bar('스카우트 관계', me.rel, riv ? riv.rel : null, x2)}${bar('원소속', me.own, riv ? riv.own : null, x2)}
      <div class="small" style="margin-top:6px">선수 평가 점수 <b>${me.score.toFixed(1)}</b>${riv ? ` · ${nm(riv.t)} ${riv.score.toFixed(1)}` : ''} · 해외 리그 ${L._fbOvs(p).toFixed(1)} <span class="muted">(점수 = 총액 × 요소 곱, 확률 ∝ 점수¹⁰)</span></div>
      ${L._fbValid(p, t, tot) ? '' : `<div class="small neg" style="margin-top:6px">이 제시는 지금 조건으로는 무효입니다(보유 한도·합산 상한·보류권 확인).</div>`}
      <div class="small" style="margin-top:8px">지금 선택 확률: ${odds(now)}</div><div class="small" style="margin-top:4px">이 제시면: ${odds(hyp)} <b>${pctOf(now, t)}% → ${pctOf(hyp, t)}%</b></div>
      <div class="row" style="gap:6px;margin-top:12px"><button class="primary" style="flex:1;min-height:44px" data-act="fbSubmit" data-a="${p.id}">${my ? '제시 수정' : '제시'}</button>${my ? `<button style="min-height:44px" data-act="fbWithdraw" data-a="${p.id}">철회</button>` : ''}<button style="min-height:44px" data-act="fbClose">닫기</button></div></div></div>`;
  }
  function fslotSheet() {
    const id = ui.fslot; if (!id || !L) return ''; const p = P(id); if (!p || p.team !== 'FA') { ui.fslot = null; return ''; }
    const mine = L.foreignOf(U()).filter(x => !!x.aq === !!p.aq);
    const rows = mine.map(x => { L._replacing = x.id; const okRep = L.foreignOK(U(), p); L._replacing = null; const rc = L.releaseCost(x.id); return `<button data-act="fslotPick" data-a="${p.id}|${x.id}" ${okRep ? '' : 'disabled'} style="width:100%;display:flex;gap:8px;align-items:center;text-align:left;min-height:52px;margin-top:6px"><span style="flex:1"><b>${esc(x.ko)}</b> <span class="muted small">${pos(x)} · ${x.age}세 · 연봉 ${money(x.contract.salary)}</span><div class="small muted">${okRep ? `방출 위약금 약 ${rc.total}억` : '이 선수를 내보내도 포지션 규정상 영입할 수 없습니다'}</div></span>${ovrChip(L.ovr(x))}</button>`; }).join('');
    return `<div class="sheet-bg" data-act="fslotClose"><div class="sheet" data-stop="1" role="dialog" aria-label="외국인 교체"><div class="grabber"></div><h2>${esc(p.ko)} 계약 — 어느 선수와 교체할까요?</h2><div class="small muted">${p.aq ? '아시아쿼터 선수는 1명까지입니다.' : '일반 외국인 선수는 3명까지이고 같은 포지션 3명은 안 됩니다.'} 합의되면 선택한 선수와의 계약을 해지(방출)하고 위약금을 지급합니다. 협상이 결렬되면 계약 해지는 없습니다.</div>${rows || '<p class="muted">교체할 수 있는 선수가 없습니다.</p>'}<button style="width:100%;min-height:44px;margin-top:8px" data-act="fslotClose">취소</button></div></div>`;
  }
  function negSync() { const n = L.S.neg; if (n && n.offer && (n.kind === 'fa') && P(n.id).team === 'FA') (ui.faIn = ui.faIn || {})[n.id] = Object.assign({}, n.offer); }   // 협상에서 마지막으로 제시한 조건을 제시 화면 입력칸에 이어 둔다
  function negBackTo() { const bk = ui.negBack; ui.negBack = null; if (bk) { ui.screen = bk.screen; ui.market = bk.market; ui.faTab = bk.faTab; if (bk.modal && P(bk.modal)) ui.modal = bk.modal; } render(); if (bk) window.scrollTo(0, bk.scroll); }
  const TOPIC_KO = { grievance: '출전 기회 불만', request: '이적 요청', slump: '부진 상담', checkin: '일반 면담' };
  const storyTopCard = () => { const S = L.S; if (S.phase !== 'offseason') return ''; const y = S.off ? S.off.year || S.year : S.year, top = L.storyTop(y, 5); if (!top.length) return ''; return `<div class="card"><div class="row"><h2 style="margin:0">${y} 올해의 이야기</h2><span class="sp"></span><button class="sm" data-act="go" data-a="story">전체 보기</button></div>${top.map(e => `<div class="stl"><span class="d">${e.ph === 'offseason' ? '오프시즌' : L.dateStr(e.d)}</span><span>${esc(e.text)}</span></div>`).join('')}</div>`; };
  const arcGauge = g => { const hi = g.good === 'high', cls = hi ? (g.v >= 60 ? '' : g.v <= 35 ? 'bad' : 'mid') : (g.v <= 35 ? '' : g.v >= 60 ? 'bad' : 'mid'); return `<div class="arcg ${cls}"><span class="gl">${esc(g.label)}</span><span class="ab"><i style="width:${Math.max(3, Math.min(100, g.v))}%"></i></span><span class="gv">${g.v}</span></div>`; };
  function arcPanel() {   // 이야기 전용 화면: 진행 중인 이야기(막·게이지·선택 기록)와 끝난 이야기(에필로그)
    if (!L.arcSummary) return ''; const all = L.arcSummary(), act = all.filter(a => a.status === 'active'), done = all.filter(a => a.status === 'done');
    const tone = { ok: '순조롭게 마무리', mixed: '엇갈린 결말', bad: '아쉬운 결말' };
    const hist = a => a.hist.length ? `<div class="small" style="margin-top:6px"><b>지금까지의 선택</b>${a.hist.map(h => `<div class="muted">${esc(h.n)} → <span style="color:var(--fg)">${esc(h.c)}</span></div>`).join('')}</div>` : '';
    const dots = a => Array.from({ length: a.steps }, (_, i) => `<span class="arcdot ${i < a.progress ? 'on' : i === a.progress && a.status === 'active' ? 'cur' : ''}"></span>`).join('');
    const one = a => { const last = a.log.slice(-3).reverse(); return `<div class="arc"><div class="row"><b>📖 ${esc(a.title)}</b> <span class="muted small">${esc(a.who)}</span><span class="sp"></span><span class="arcdots">${dots(a)}</span></div>
      ${a.chapter ? `<div class="small" style="margin-top:3px"><b>${a.act ? a.act + '막 · ' : ''}${esc(a.chapter)}</b> <span class="muted">${a.waiting === 'decide' ? '— 결정을 기다리는 중(수신함의 소식)' : a.days !== null ? `— 다음 막까지 약 ${a.days}일` : ''}</span></div>` : ''}
      ${a.gauges.length ? `<div style="margin-top:6px">${a.gauges.map(arcGauge).join('')}</div>` : ''}${hist(a)}
      ${last.length ? `<div class="small muted" style="margin-top:6px">${last.map(x => `${x.y} · ${esc(x.t)}`).join('<br>')}</div>` : ''}</div>`; };
    const epi = a => `<div class="arc"><div class="row"><b>📖 ${esc(a.title)}</b> <span class="muted small">${esc(a.who)} · ${a.y}</span><span class="sp"></span><span class="chip ${a.end && a.end.tone === 'ok' ? 'ks' : a.end && a.end.tone === 'bad' ? 'warn' : 'in'}">${esc((a.end && tone[a.end.tone]) || '')}</span></div>
      <div class="small" style="margin-top:4px">${a.end ? esc(a.end.text) : ''}</div>${a.gauges.length ? `<div style="margin-top:6px">${a.gauges.map(arcGauge).join('')}</div>` : ''}${hist(a)}</div>`;
    return `<div class="card"><h2>진행 중인 이야기</h2>${act.length ? act.map(one).join('') : '<div class="small muted">지금 진행 중인 이야기가 없습니다. 시즌 중 상황(연패·부상·성적 등)에 따라 새 이야기가 시작됩니다.</div>'}</div>
      <div class="card"><h2>지난 이야기 (에필로그)</h2>${done.length ? done.map(epi).join('') : '<div class="small muted">아직 끝난 이야기가 없습니다.</div>'}</div>`;
  }
  const arcCard = () => {
    if (!L.arcSummary) return ''; const all = L.arcSummary(), act = all.filter(a => a.status === 'active'), done = all.filter(a => a.status === 'done').slice(0, 4); if (!act.length && !done.length) return '';
    const dots = a => Array.from({ length: a.steps }, (_, i) => `<span class="arcdot ${i < a.progress ? 'on' : i === a.progress && a.status === 'active' ? 'cur' : ''}"></span>`).join('');
    const one = a => { const last = a.log[a.log.length - 1]; return `<div class="arc"><div class="row"><b>📖 ${esc(a.title)}</b> <span class="muted small">${esc(a.who)}</span><span class="sp"></span><span class="arcdots">${dots(a)}</span></div><div class="small" style="margin-top:3px">${a.chapter ? `<b>${a.act ? a.act + '막 · ' : ''}${esc(a.chapter)}</b> — ` : ''}${last ? esc(last.t) : ''}</div>${a.gauges && a.gauges.length ? `<div style="margin-top:4px">${a.gauges.map(arcGauge).join('')}</div>` : ''}<div class="muted small">${a.status === 'done' ? `결말: ${({ ok: '순조롭게 마무리', mixed: '엇갈린 결말', bad: '아쉬운 결말' })[a.end && a.end.tone] || ''}` : a.waiting === 'decide' ? '▶ 위 소식에서 결정을 기다리는 중' : `다음 이야기까지 약 ${a.days}일`}</div></div>`; };
    return `<div class="card"><h2 style="margin:0 0 6px">이야기 중</h2>${act.length ? act.map(one).join('') : '<div class="muted small">진행 중인 이야기가 없습니다.</div>'}${done.length ? `<details class="foldgroup"><summary class="muted small">지난 이야기 ${done.length}편</summary>${done.map(one).join('')}</details>` : ''}</div>`;
  };
  function allStarCard() {   // 올스타전 결과·명단(올스타 휴식기 이후 그 시즌 동안)
    const A = L.allStar && L.allStar(); if (!A) return ''; const U_ = U(), res = A.res, my = A.dream.concat(A.nanum).filter(k => k.team === U_);
    const list = (side, name) => `<div style="flex:1;min-width:150px"><b>${name}</b> <span class="muted small">${A[side].length}명</span>${A[side].map(k => `<div class="small ${k.team === U_ ? 'pos' : ''}">${k.team === U_ ? '★ ' : ''}${esc(k.ko)} <span class="muted">${esc(KO[k.team] || k.team)} · ${esc(k.pos)}</span></div>`).join('')}</div>`;
    return `<div class="card"><div class="row"><h2 style="margin:0">⭐ ${A.year} 올스타전</h2><span class="sp"></span><span class="small muted">${res ? '완료' : '결정 대기'}</span></div>
      ${res ? `<div style="margin-top:6px"><b>드림 ${res.dream} : ${res.nanum} 나눔${res.ext ? '(연장)' : ''}</b> — ${res.win === 'dream' ? '드림' : '나눔'} 승리 · MVP <b>${esc(res.mvp ? res.mvp.ko : '-')}</b>${res.mvp ? ` <span class="muted small">(${esc(KO[res.mvp.team] || '')} · ${esc(res.mvp.line)})</span>` : ''}</div>` : '<div class="small muted" style="margin-top:6px">올스타 휴식기 소식에서 참가 여부를 정하면 결과가 나옵니다.</div>'}
      <div class="small" style="margin-top:6px">우리 구단: ${my.length ? my.map(k => `<b>${esc(k.ko)}</b>(${esc(k.pos)})`).join(', ') : '선정된 선수가 없습니다'}</div>
      <details class="foldgroup" style="margin-top:6px"><summary class="muted small">전체 명단(드림·나눔)</summary><div class="row" style="gap:12px;align-items:flex-start;margin-top:6px">${list('dream', '드림')}${list('nanum', '나눔')}</div><div class="small muted" style="margin-top:6px">명단은 전반기 성적과 구단 인기로 정합니다. 드림·나눔 구단 편성과 올스타전 결과 계산은 게임 설정이며 실제와 다를 수 있습니다(⚠).</div></details></div>`;
  }
  const pressCard = () => { const pr = (L.S.press || []).slice(0, 3); if (!pr.length) return storyTopCard(); return `<div class="card"><div class="row"><h2 style="margin:0">언론·팬 반응</h2><span class="sp"></span><button class="sm" data-act="go" data-a="story">스토리</button></div>${pr.map(x => `<div class="press"><b>${esc(x.head)}</b>${x.fan ? `<div class="small muted">${esc(x.fan)}</div>` : ''}</div>`).join('')}</div>${storyTopCard()}`; };
  /* ---------------- 장기 몰입(L1·L3·L4·L6) ---------------- */
  /* 해외 선수 한 명: 계약 기간·복귀 예정·해외 기록·교류 */
  function abroadDetail(p) {
    const R = L.abroadReturnInfo ? L.abroadReturnInfo(p) : null; if (!R) return ''; const a = p.abroad, T = L.abroadTerms();
    const dest = R.via === 'posting' ? `원소속 구단(${esc(KO[R.from] || R.from)})으로 복귀(규정)` : R.rel >= T.relPri ? 'FA 신분 — 교류해 온 우리 구단과 먼저 협상' : 'FA 신분으로 복귀(모든 구단과 협상)';
    const lg = a.log.length ? a.log.map(r => `${r.y} <b>${r.res}</b>`).join(' · ') : '아직 해외 시즌 결과 없음';
    const dots = Array.from({ length: R.relMax }, (_, i) => i < R.rel ? '●' : '○').join('');
    const canTalk = R.via === 'fa' || R.from === U(), eff = R.via === 'posting' ? `복귀 요구 연봉 −${(R.rel * T.relDisc * 100).toFixed(1).replace(/\.0$/, '')}%` : R.rel >= T.relPri ? '복귀 때 우리와 먼저 협상' : `관계 ${T.relPri} 이상이면 복귀 때 우리와 먼저 협상`;
    const talk = canTalk ? `<div class="row small" style="gap:6px;margin-top:4px;flex-wrap:wrap"><span>교류 <span style="letter-spacing:1px">${dots}</span> ${R.rel}/${R.relMax}</span><span class="muted">${eff}</span><span class="sp"></span><button class="sm" data-act="abrCall" data-a="${p.id}" ${R.can ? `disabled title="${esc(R.can)}"` : ''}>안부 연락</button><button class="sm" data-act="abrVisit" data-a="${p.id}" ${R.can ? `disabled title="${esc(R.can)}"` : ''}>현지 방문·선물 ${T.visitCost}억</button></div>${R.can && R.rel < R.relMax ? `<div class="small muted">${esc(R.can)}</div>` : ''}` : '';
    return `<div class="small" style="margin-top:2px">계약 ${a.y0}~${R.end}시즌 · <b>복귀 예정: ${R.end}시즌 뒤 오프시즌 → ${R.back}시즌부터 국내</b> (남은 계약 ${R.left}시즌) · ${dest}</div>
      <div class="small muted">해외 성적: ${lg} · 계약 절반 이상 주전이면 해외 재계약(3년) 가능, 2년 연속 마이너면 조기 복귀 가능, 36세가 되면 복귀(⚠ 게임 설정)</div>${talk}`;
  }
  function abroadCard(hist) {   // 해외 진출(포스팅)·해외 선수·복귀
    if (!L.abroadInfo) return ''; const A = L.abroadInfo(), T = L.abroadTerms(); if (hist) { A.elig = []; if (!A.out.length) return ''; } if (!A.elig.length && !A.out.length && !A.log.length) return '';
    const el = A.elig.map(x => `<tr><td class="l"><b>${esc(x.name)}</b> <span class="small muted">${x.age}세 · OVR ${x.ovr} · KBO ${x.seasons}시즌</span></td><td class="l small">${x.pend ? '<span class="chip in">포스팅 중</span>' : x.err ? esc(x.err) : '포스팅 가능'}</td><td>${!x.err && !x.pend ? `<button class="sm" data-act="postReq" data-a="${x.id}">포스팅 공시</button>` : ''}</td></tr>`).join('');
    const out = A.out.map(x => `<div class="slotrow" style="margin-top:4px"><div class="small">✈ <b class="click" data-act="player" data-a="${x.id}">${esc(x.name)}</b>(${x.age}세, 전 ${esc(KO[x.from] || x.from)}) · ${x.via === 'posting' ? '포스팅' : '해외 FA'} ${x.yrs}년 ${L.usdText(x.guar)}${x.mine ? ' <span class="chip ks">우리 출신</span>' : ''}</div>${abroadDetail(L.S.players[x.id])}</div>`).join('');
    const lg = A.log.slice().reverse().map(x => `<div class="small muted">${x.y} · ${esc((L.S.players[x.id] || {}).ko || '')}(${esc(KO[x.t] || x.t)}) ${x.ok ? (x.fa ? '해외 FA 이적' : `포스팅 성사 — 이적료 ${L.usdText(x.fee)}(약 ${x.krw}억)`) : '포스팅 불발'}</div>`).join('');
    return `<div class="card"><h2>해외 진출</h2>${hist ? '' : el ? `<div class="tablewrap"><table><thead><tr><th class="l">후보</th><th class="l">상태</th><th></th></tr></thead><tbody>${el}</tbody></table></div>` : '<div class="small muted">포스팅할 수 있는 선수가 없습니다.</div>'}${hist ? '<div class="small muted">포스팅 공시는 오프시즌 화면에서 할 수 있습니다.</div>' : ''}
      ${out ? `<div style="margin-top:8px"><b class="small">해외에서 뛰는 선수</b>${out}</div>` : ''}${lg ? `<div style="margin-top:8px"><b class="small">최근 해외 이적</b>${lg}</div>` : ''}
      ${moreTip(`실제 규정(확인): KBO ${T.seasons}시즌 + 구단 허가로 포스팅, 메이저리그 이적료는 보장액 2,500만 달러까지 20% · 다음 2,500만 달러 17.5% · 초과분 15%(김하성 552.5만·이정후 1,882.5만 달러와 일치), 불발이면 이적료 없이 잔류, 포스팅으로 나간 선수는 원소속 구단으로 복귀, 해외 FA로 나간 선수는 복귀 때 FA. 게임 설정: 시즌 수는 데뷔 연도부터 셈(1군 145일 기준 미적용), 메이저리그 관심·계약 규모·해외 성적·복귀 시점은 OVR로 정한 게임 속 결과, 환율 1달러 = ${T.krw.toLocaleString()}원. 일본 경로는 이적료 구조를 확인하지 못해 넣지 않았습니다.`)}</div>`;
  }
  function lineageCard() {   // 지도자 계보(가상 선수만)
    if (!L.lineageInfo) return ''; const I = L.lineageInfo();
    const mg = I.mgrs.map(m => `<tr><td class="l">${esc(KO[m.t] || m.t)}</td><td class="l">${esc(m.name)}${m.user ? ' <span class="chip ks">나</span>' : ''}${m.disc ? ` <span class="chip in">${esc(m.disc)} 사단</span>` : ''}${m.alma === m.t ? ' <span class="chip">구단 출신</span>' : ''}</td><td class="n">${m.since || '—'}</td><td class="n">${m.vs ? `${m.vs[0]}승 ${m.vs[1]}패` : ''}</td></tr>`).join('');
    const dc = I.disc.length ? I.disc.map(c => `<div class="small" style="margin-top:3px">🎓 <b>${esc(c.name)}</b> · ${c.mgrOf ? `${esc(KO[c.mgrOf] || c.mgrOf)} 감독` : c.team ? `${esc(KO[c.team] || c.team)} ${esc(c.role)} 코치` : `코치 시장(${esc(c.role)})`}</div>`).join('') : '<div class="small muted">아직 지도자가 된 제자가 없습니다. 내 구단에서 3시즌 이상 뛴 가상 선수가 은퇴하면 코치로 돌아올 수 있습니다.</div>';
    const al = I.alumni.length ? `<div class="small" style="margin-top:6px">우리 구단 출신 코치: ${I.alumni.map(c => `${esc(c.name)}(${esc(c.role)}${c.market ? ', 시장' : c.team ? ', ' + esc(KO[c.team] || c.team) : ''})`).join(', ')}</div>` : '';
    const lg = I.log.length ? `<div style="margin-top:8px"><b class="small">최근 감독 교체(게임 속 결과)</b>${I.log.slice().reverse().map(x => `<div class="small muted">${x.y} · ${esc(KO[x.t] || x.t)} ${esc(x.old)} → ${esc(x.name)}${x.disc ? ` (${esc(x.disc)} 사단)` : ''}</div>`).join('')}</div>` : '';
    return `<div class="card"><h2>지도자 계보</h2><b class="small">${esc(I.me)} 감독의 제자</b>${dc}${al}
      <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th class="l">구단</th><th class="l">감독</th><th>부임</th><th>올해 맞대결</th></tr></thead><tbody>${mg}</tbody></table></div>${lg}
      ${moreTip('은퇴한 가상 선수(게임이 만든 선수)만 코치·감독이 됩니다 — 실존 인물의 미래 경력은 만들지 않습니다. 한 구단 5시즌 이상이거나 구단 WAR 대용 5 이상이면 50% 확률로 코치 시장에 나오고, 친정 구단에서 코치를 하면 그 분야 능력 +3으로 칩니다. AI 구단은 8위 이하 3시즌 연속(또는 3시즌 이상 맡은 감독이 8위 이하)이면 50% 확률로 감독을 바꾸며, 후임은 지도자 출신 가상 코치 중 육성관리·전문 분야가 가장 높은 사람(친정 우선)입니다. 모두 게임 설정입니다.')}</div>`;
  }
  function colorCard() {   // 구단 색깔
    if (!L.teamColor || !L.S.color) return ''; const c = L.teamColor(U()), D = L.colorDefs(), lg = L.colorRanking().filter(x => x.main);
    const bars = Object.keys(D).map(k => { const v = c.pts[k] || 0; return `<div class="row small" style="gap:6px;margin-top:3px"><span style="width:84px">${esc(D[k])}</span><span style="flex:1;height:8px;background:var(--surface2);border-radius:4px;overflow:hidden"><span style="display:block;height:100%;width:${Math.min(100, v / 8 * 100)}%;background:${v >= 4 ? 'var(--brand)' : 'var(--muted)'}"></span></span><span class="n" style="width:30px;text-align:right">${v.toFixed(1)}</span></div>`; }).join('');
    return `<div class="card"><h2>구단 색깔</h2><div>${c.main ? `<span class="chip ks">${esc(c.main.label)}</span>${c.list.slice(1).map(x => ` <span class="chip">${esc(x.label)}</span>`).join('')}` : '<span class="small muted">아직 굳어진 색깔이 없습니다(점수 4 이상).</span>'}</div>${bars}
      ${lg.length ? `<div class="small muted" style="margin-top:6px">리그: ${lg.map(x => `${esc(KO[x.t] || x.t)} ${esc(x.main.label)}`).join(' · ')}</div>` : ''}
      ${moreTip('해마다 10구단 시즌 기록으로 매깁니다 — 팀 홈런(거포 군단)·도루(기동력 야구)·이닝당 실점 적은 순(마운드 왕국)·구원 이닝 비중(벌떼 야구)·25세 이하 국내 선수 출전 비중(육성 명가). 1위 +2, 2위 +1, 기존 점수 ×0.8. 4점 이상이면 색깔이 되고, 대표 색깔에 맞는 FA 선수는 우리 제안을 조금 더 좋게 봅니다(×1.02, 연고 가산과 같은 크기). 색깔을 지키면 새 팬이 늘고, 잃으면 일반 팬이 조금 떠납니다. 기준은 게임 설정입니다.')}</div>`;
  }
  function mediaCard() {   // 전담 기자(가상)
    if (!L.mediaInfo) return ''; const M = L.mediaInfo(), ge = M.grantErr;
    const rows = M.reps.map(r => `<tr><td class="l"><b>${esc(r.name)}</b><div class="small muted">${esc(r.outlet)} · ${esc(r.type)}</div></td><td class="n ${r.rel > 2 ? 'pos' : r.rel < -2 ? 'neg' : ''}">${r.rel > 0 ? '+' : ''}${r.rel.toFixed(1)}</td><td><button class="sm" data-act="grantIv" data-a="${r.k}" ${ge ? 'disabled' : ''}>단독 인터뷰</button></td></tr>`).join('');
    return `<div class="card"><h2>전담 기자</h2><div class="kpis"><div class="kpi"><div class="l">최근 칼럼 논조</div><div class="v ${M.tone >= 0.5 ? 'pos' : M.tone <= -0.5 ? 'neg' : ''}">${M.tone > 0 ? '+' : ''}${M.tone.toFixed(1)}</div></div></div>
      <div class="tablewrap"><table><thead><tr><th class="l">기자</th><th>관계</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>${ge ? `<div class="small muted">${esc(ge)}</div>` : ''}
      ${M.cols.length ? `<div style="margin-top:8px">${M.cols.slice(0, 4).map(c => `<div class="small" style="margin-top:3px">📝 ${esc(c.who)} — ${esc(c.head)}</div>`).join('')}</div>` : ''}
      ${moreTip('기자와 매체는 모두 가상입니다(실존 기자·언론사 아님). 기자회견 답변마다 성향에 따라 관계가 변하고(호의형: 선수 감싸기·공 돌리기 좋아함, 비판형: 쓴소리 좋아하고 말 아끼기 싫어함, 데이터형: 말 아끼기 선호, 특종형: 말을 아끼면 서운해함), 30일에 한 번 단독 인터뷰로 한 기자와 가까워질 수 있습니다(+3, 나머지 −1). 14일마다 한 기자가 실제 기록으로 칼럼을 쓰고, 최근 6편 평균 논조가 +0.5 이상이면 시즌 결산 때 이사회 신뢰도 +1, −0.5 이하면 −1입니다. 해가 바뀌면 관계는 0 쪽으로 30% 돌아갑니다. 모두 게임 설정입니다.')}</div>`;
  }
  function annalPanel() {   // 감독 연대기(L5): 게임 안 기록으로 만든 시즌 연감 + 왕조·강호·암흑기 구간
    if (!L.annals) return ''; const A = L.annals().slice().reverse(), sm = L.annalSummary();
    if (!A.length) return '<div class="card"><h2>감독 연대기</h2><div class="small muted">첫 시즌을 마치면 연감이 쌓입니다(정규시즌 순위·가을야구·시상·1면·이적·재정·팬층).</div></div>';
    const tone = e => e.ps === '한국시리즈 우승' ? 'var(--gold)' : e.ps ? 'var(--pos)' : e.rank >= 8 ? 'var(--neg)' : 'var(--muted)';
    const strip = `<div style="display:flex;gap:3px;flex-wrap:wrap;margin-top:8px">${L.annals().map(e => `<span title="${e.y} ${esc(KO[e.team] || e.team)} ${e.rank}위${e.ps ? ' · ' + e.ps : ''}" style="display:inline-block;min-width:38px;text-align:center;padding:3px 0;border-radius:6px;font-size:12px;background:${tone(e)};color:var(--bg)">${String(e.y).slice(2)}<br>${e.ps === '한국시리즈 우승' ? '🏆' : e.rank + '위'}</span>`).join('')}</div>`;
    const eras = sm.eras.length ? `<div style="margin-top:8px">${sm.eras.map(x => `<span class="chip ${x.kind === 'dark' ? 'warn' : 'ks'}" style="margin:2px">${esc(x.label)}${x.titles ? ` · 우승 ${x.titles}` : ''}</span>`).join('')}</div>` : '<div class="small muted" style="margin-top:6px">아직 이름 붙은 시대가 없습니다(3시즌 연속 가을야구 = 강호 시대 · 5시즌 안 우승 2회 = 왕조 · 3시즌 연속 8위 이하 = 암흑기).</div>';
    const head = `<div class="card"><h2>감독 연대기</h2><div class="kpis"><div class="kpi"><div class="l">시즌</div><div class="v">${sm.seasons}</div></div><div class="kpi"><div class="l">통산</div><div class="v">${sm.w}승 ${sm.l}패</div></div><div class="kpi"><div class="l">가을야구</div><div class="v">${sm.ps}회</div></div><div class="kpi"><div class="l">우승</div><div class="v">${sm.titles}회</div></div></div>${strip}${eras}</div>`;
    const page = e => `<div class="card"><div class="row"><h2 style="margin:0">${e.y} ${esc(KO[e.team] || e.team)}</h2><span class="sp"></span><span class="chip ${e.ps ? 'ks' : e.rank >= 8 ? 'warn' : ''}">${e.rank}위 · ${e.w}승 ${e.l}패${e.d ? ' ' + e.d + '무' : ''}${e.ps ? ' · ' + esc(e.ps) : ''}</span></div>
      <div style="margin:6px 0"><b>${esc(e.verdict)}</b></div>
      <div class="small muted">시즌 전 전력 ${e.pre ? e.pre + '위' : '—'}${e.trust !== null ? ` · 이사회 신뢰도 ${e.trust}(${e.dTrust >= 0 ? '+' : ''}${e.dTrust})` : ''}${e.op !== null ? ` · 영업이익 ${e.op >= 0 ? '+' : ''}${e.op}억` : ''}${e.fan !== null ? ` · 팬층 ${e.fan}${e.dFan !== null ? `(${e.dFan >= 0 ? '+' : ''}${e.dFan})` : ''}` : ''}</div>
      ${e.aw.length ? `<div class="small" style="margin-top:4px">🏆 ${esc(e.aw.join(' · '))}</div>` : ''}
      ${e.front.length ? `<div class="small" style="margin-top:4px">📰 ${esc(e.front.join(' · '))}</div>` : ''}
      ${e.duel ? `<div class="small" style="margin-top:4px">⚔ 승부처 ${e.duel.w}/${e.duel.n} · 승리 확률 합 ${e.duel.wpa > 0 ? '+' : ''}${Math.round(e.duel.wpa * 100)}%p${e.duel.star ? ` · 해결사 ${esc(e.duel.star.name)}` : ''}</div>` : ''}
      ${e.ach.length ? `<div class="small" style="margin-top:4px">⭐ 커리어 업적: ${esc(e.ach.join(' · '))}</div>` : ''}
      ${e.win ? `<div class="small" style="margin-top:4px">❄ 겨울 — 들어옴: ${e.win.ins.length ? esc(e.win.ins.map(x => x.name + (x.how ? `(${x.how})` : '')).join(', ')) : '없음'} / 나감: ${e.win.outs.length ? esc(e.win.outs.map(x => `${x.name}(${x.how})`).join(', ')) : '없음'}</div>` : ''}</div>`;
    return head + A.map(page).join('') + `<div class="small muted" style="margin:4px 2px">연감은 게임 안 기록만으로 만듭니다. 한 줄 평은 순위·시즌 전 전력·가을야구 결과로 고르는 문장입니다. 구간 기준은 게임 설정입니다.</div>`;
  }
  function screenStory() {
    const S = L.S, years = [...new Set((S.story || []).map(e => e.y).concat([S.year]))].sort((x, y) => y - x), y = ui.storyY || S.year, tab = ['chal', 'annal'].includes(ui.storyTab) ? 'top' : ui.storyTab || 'top';   /* 도전 과제·연대기는 감독 커리어로 옮김 */
    const lab = e => e.ph === 'offseason' ? '오프시즌' : L.dateStr(e.d), star = i => '★'.repeat(Math.min(3, i));
    const tabs = [['top', '올해의 이야기'], ['arc', '이야기'], ['line', '타임라인'], ['press', '언론·팬 반응'], ['hist', '구단 역사']].map(([k, t]) => `<button role="tab" aria-selected="${tab === k}" data-act="storyTab" data-a="${k}">${t}</button>`).join('');
    let body;
    if (tab === 'top') { const top = L.storyTop(y, 8); body = top.length ? `<div class="card"><h2>${y} 시즌 하이라이트</h2>${top.map(e => `<div class="stl"><span class="d">${lab(e)}</span><span>${esc(e.text)}</span><span class="muted small">${star(e.imp)}</span></div>`).join('')}</div>` : '<div class="card muted">아직 기록된 이야기가 없습니다. 계약·트레이드·부상·연승 같은 사건이 쌓입니다.</div>'; }
    else if (tab === 'line') { const mi = ui.storyMin || 1, l = L.storyYear(y).filter(e => e.imp >= mi).reverse(); body = `<div class="chips">${[[1, '전체'], [2, '★2 이상'], [3, '★3']].map(([k, t]) => `<button class="sm" aria-pressed="${mi === k}" data-act="storyMin" data-a="${k}">${t}</button>`).join('')}</div>` + (l.length ? `<div class="card">${l.map(e => `<div class="stl"><span class="d">${lab(e)}</span><span>${esc(e.text)}</span><span class="muted small">${star(e.imp)}</span></div>`).join('')}</div>` : '<div class="card muted">기록이 없습니다.</div>'); }
    else if (tab === 'chal') body = chalPanel();
    else if (tab === 'hist') body = histPanel();
    else if (tab === 'annal') body = annalPanel();
    else if (tab === 'arc') body = arcPanel();
    else { const l = (S.press || []).filter(e => e.y === y); body = mediaCard() + (l.length ? `<div class="card">${l.map(e => `<div class="press"><b>${esc(e.head)}</b>${e.fan ? `<div class="small muted">${esc(e.fan)}</div>` : ''}<div class="small muted">${e.ph === 'offseason' ? '오프시즌' : L.dateStr(e.d)}</div></div>`).join('')}</div>` : '<div class="card muted">아직 기사가 없습니다.</div>'); }
    return `<div class="card"><div class="row"><h2 style="margin:0">시즌 스토리</h2><span class="sp"></span><select data-sel="storyy" aria-label="시즌">${years.map(v => `<option value="${v}" ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div class="tabs wrap" role="tablist" style="margin-top:8px">${tabs}</div></div>${body}`;
  }
  /* ---------------- 시즌 중 소식(이벤트) ---------------- */
  const evIcon = { mission: '🧭', feud: '🔥', gday: '🎪', camp: '⛺', grievance: '🗣', sponsor: '🤝', promo: '🎉', board: '🏛', arc: '📖', legend: '🏅', retcer: '🎖', awards: '🏆', unrest: '⚠', grow: '🌱', presscon: '🎤', mgroffer: '💼', military: '🎖️', fanloss: '📉', allstar: '⭐', halfsum: '📋' };
  const scopeChips = (e, c) => { const sc = L.choiceScope ? L.choiceScope(e, c) : []; return sc.length ? ` <span class="scp" title="영향 범위(선택지 설명에 적힌 효과를 분류)">${sc.map(x => `<i class="sc-${x.k}">${esc(x.lab)}</i>`).join('')}</span>` : ''; };   /* 선택지 영향 범위(decflow.js) */
  const hintOf = (e, c) => { const dv = e.type === 'dec' && L.wearDelta ? L.wearDelta(e.data && e.data.kind, c.k) : 0; return (c.hint || '') + (dv ? `${c.hint ? ' · ' : ''}선수단 피로도 ${dv > 0 ? '+' : ''}${dv}` : ''); };   // 선수단 피로도(wear.js)
  /* 결정 마감·필수 표시와 위임 버튼(decflow.js) */
  function decDueTxt(e) { const left = L.decLeft ? L.decLeft(e) : Math.max(0, e.exp - L.S.day); const stop = L.decMust && L.decPolicy && (L.decPolicy() === 'all' || (L.decPolicy() === 'must' && L.decMust(e))); return left <= 0 ? (stop ? '오늘 마감 · 처리 전에는 진행이 멈춥니다' : '오늘 마감 · 진행하면 기본 선택으로 처리') : `${left}일 내 결정${stop ? ' · 마감일에 진행이 멈춥니다' : ''}`; }
  function decChip(e, row) { if (!L.decLeft || e.type === 'comp') return ''; const left = L.decLeft(e), must = L.decMust(e); const a = left !== null && left <= 0 ? '<span class="chip bad">오늘 마감</span>' : left !== null && left <= 2 ? `<span class="chip warn">D-${left}</span>` : ''; const b = must ? '<span class="chip ks" title="선수단·이사회에 영향이 큰 결정">필수</span>' : ''; return (row ? ' · ' : ' ') + [a, b].filter(Boolean).join(' '); }
  function delegRow(e) { if (!L.decCanDeleg || !L.decCanDeleg(e) || e.type === 'comp') return ''; const ky = L.decKey(e), on = !!(L.S.evDeleg || {})[ky]; const c = (e.choices || []).find(x => x.k === (e.rec || e.def)); return `<div class="row small evdeleg" style="margin-top:6px;gap:6px"><button class="sm" data-act="evDeleg" data-a="${e.id}" title="추천(없으면 기본) 선택으로 스태프가 지금 처리합니다">🤝 스태프에 위임${c ? ` · ${esc(c.label.replace(/ \(.*\)$/, ''))}` : ''}</button><label class="muted"><input type="checkbox" data-act="evDelegType" data-a="${esc(ky)}" ${on ? 'checked' : ''}> 이 종류(${esc(EV_KIND[ky] || EV_KIND[e.type] || e.title.slice(0, 10))})는 앞으로 위임</label></div>`; }
  const EV_KIND = { grievance: '출전 불만', request: '트레이드 요청', streak: '연승·연패', sponsor: '스폰서 제안', promo: '팬 이벤트', board: '이사회 점검', conflict: '선수 갈등', slump: '부진', return: '부상 복귀', feud: '빈볼 시비', trade: 'AI 트레이드 제안', presscon: '기자회견', grow: '육성 보고', halfsum: '전반기 결산', dec: '코치진 건의', camp: '캠프 결정', arc: '이야기', lgs: '연재 경고', allstar: '올스타', awards: '시상', gday: '구단 행사', fanloss: '팬 이탈', legend: '영구결번', retcer: '은퇴식', posting: '포스팅', abroadret: '해외 복귀', military: '병역', 'dec:allin': '불펜 총력전', 'dec:blame': '재부상 책임 회견', 'dec:breakout': '급성장 선수 기용', 'dec:camp': '캠프 주제', 'dec:compete': '주전 경쟁', 'dec:deadline': '마감 승부수', 'dec:mood': '분위기 건의', 'dec:rest': '휴식 건의', 'dec:ret': '조기 복귀', 'dec:scout': '시리즈 전력분석', 'dec:vetpush': '고참 반발', 'dec:youth': '유망주 기회' };
  function eventCards(only) {
    const open = L.eventsOpen().filter(e => !only || e.id === only), warns = only ? [] : L.validateEntry(); if (!open.length && !warns.length) return '';
    const rows = open.map(e => { const rec = e.rec || e.def, pid = e.data && (e.data.pid || e.data.id), ep = pid && L.S.players[pid], av = ep ? avatar(ep, 34) : ''; return `<div class="ev" data-type="${esc(e.type)}"><div class="evh">${av}<b>${evIcon[e.type] || '📢'} ${esc(e.title)}</b> <span class="muted small">${L.dateStr(e.day)} · ${e.type === 'comp' ? '직접 고를 때까지 보상이 정산되지 않습니다' : e.exp > 1e8 ? '개막 전까지 결정 · 미결정 시 변화 없음' : decDueTxt(e)}</span>${decChip(e)}</div><div class="small" style="margin:4px 0 8px">${esc(e.text)}</div><div class="row evbtn">${e.type === 'comp' ? `<button class="sm primary" data-act="compPick" data-a="${e.id}">보상 선택 창 열기 (후보 ${e.choices.length - 1}명 · 보상금)</button>` : e.choices.map(c => c.req ? `<button class="sm" disabled title="${esc(c.req)}">🔒 ${esc(c.label)}</button>` : `<button class="sm ${c.k === rec ? 'primary' : ''}" data-act="evChoice" data-a="${e.id}|${c.k}" title="${esc(hintOf(e, c))}">${c.k === rec && open.length > 1 ? '★ ' : ''}${esc(c.label)}</button>`).join('')}</div><div class="small muted" style="margin-top:4px">${e.type === 'comp' ? '' : e.choices.map(c => esc(c.label.replace(/ \(.*\)$/, '')) + ': ' + (c.req ? '🔒 ' + esc(c.req) : esc(hintOf(e, c)) + scopeChips(e, c))).join(' / ')}</div>${delegRow(e)}</div>`; }).join('');
    if (only) return `<div class="evcard ibev">${rows}</div>`;
    return `<div class="card evcard"><div class="row"><h2 style="margin:0">할 일 <span class="chip warn">${open.length + (warns.length ? 1 : 0)}</span></h2><span class="sp"></span>${open.length ? '<button class="sm primary" data-act="inboxAll" title="★ 표시된 추천(없으면 기본) 선택으로 모두 처리">추천대로 모두 처리</button>' : ''}</div>${rows}${warns.length ? `<div class="ev"><b>⚠ 1군 엔트리 점검</b><div class="small neg" style="margin-top:4px">${warns.map(x => '• ' + esc(x)).join('<br>')}</div><div class="row" style="margin-top:6px"><button class="sm" data-act="go" data-a="roster">로스터에서 정리</button></div></div>` : ''}</div>`;
  }
  /* ---------------- 수신함(B안: 목록 + 본문) ----------------
   * 결정이 필요한 이벤트 + 1군 엔트리 점검 + 내 구단 소식(S.news)을 한 목록으로. 소식 분류는 문구로 나눈다(표시용). */
  const EV_FROM = { arc: '이야기', unrest: '라커룸', grievance: '라커룸', request: '라커룸', mood: '라커룸', streak: '라커룸', grow: '육성', mission: '이사회', board: '이사회', sponsor: '이사회', press: '언론', feud: '라이벌', gday: '구단 행사', promo: '구단 행사', comp: '이적시장', posting: '해외 진출', abroadret: '해외 진출', legend: '구단 역사', retcer: '구단 역사', awards: '시상', return: '의료센터', injury: '의료센터', camp: '코치진', dec: '코치진' };
  const IB_CAT = [['all', '전체'], ['dec', '결정'], ['todo', '할 일'], ['team', '선수·코치'], ['med', '의료'], ['mkt', '이적·계약'], ['board', '이사회·언론'], ['ops', '운영 기록']];
  const ibKind = t => /부상|복귀|재활|수술|토미존/.test(t) ? 'med' : /전 \d+:\d+ (승|패)|무승부/.test(t) ? 'game' : /트레이드|FA|계약|영입|방출|드래프트|포스팅|보상/.test(t) ? 'mkt' : /이사회|신뢰|평가|예산|재정|스폰서|기자|인터뷰|언론|기자회견|팬|관중/.test(t) ? 'board' : 'team';
  const IB_ICON = { ops: '🗂', dec: '📢', todo: '☑', game: '⚾', team: '👥', med: '✚', mkt: '⇄', board: '🏛' };
  function inboxItems() {
    const S = L.S, out = [], warns = L.validateEntry ? L.validateEntry() : [];
    for (const e of L.eventsOpen()) out.push({ id: 'e' + e.id, k: 'dec', icon: evIcon[e.type] || '📢', title: e.title, from: EV_FROM[e.type] || '구단', when: L.dateStr(e.day), dec: true, ev: e });
    if (warns.length) out.push({ id: 'w', k: 'dec', icon: '⚠', title: '1군 엔트리 점검', from: '코치진', when: '지금', dec: true, warns });
    if (L.deskInfo && S.phase !== 'offseason') L.deskInfo().todo.forEach((x, i) => { if (x.a === 'home' || x.a === 'lineup') return; out.push({ id: 't' + i + '_' + x.act + '_' + (x.a || ''), k: 'todo', icon: x.sev >= 3 ? '⏰' : '☑', title: x.text, from: '프런트', when: '지금', todo: x }); });   /* 감독실 '처리할 일'(결정 소식·엔트리 경고는 위 항목과 같아 제외) */
    L._newsNorm(); (S.news || []).slice(0, 80).forEach((n, i) => { const k = n.op ? 'ops' : ibKind(n.text); if (k === 'game') return;   /* 경기 결과는 뉴스의 '우리 경기 결과'로(D7) */ out.push({ id: 'n' + (S.news.length - i) + '_' + n.year + '_' + (n.day || 0), k, icon: IB_ICON[k], title: n.text, from: { ops: '운영 기록', game: '경기', team: '선수·코치', med: '의료센터', mkt: '이적시장', board: '이사회·언론' }[k], when: n.year === S.year && n.day !== undefined && S.phase !== 'offseason' ? L.dateStr(Math.min(n.day, 143)) : String(n.year), n }); });
    return out;
  }
  /* 편지 머리(보낸 이·받는 이·날짜)와 아래 행동 줄 */
  const ibHead = x => `<div class="ibmeta small"><span><i>보낸 이</i>${esc(x.from)}</span><span><i>받는 이</i>감독님</span><span><i>날짜</i>${esc(x.when)}</span></div>`;
  const ibFoot = (btns, nx) => `<div class="ibfoot">${btns}<span class="sp"></span>${nx ? `<button class="sm" data-act="ibSel" data-a="${esc(nx.id)}">다음 소식 ›</button>` : ''}</div>`;
  function inboxBody(x, nx) {
    if (!x) return '<div class="muted small">고를 항목이 없습니다.</div>';
    if (x.todo) { const t = x.todo; return `<button class="sm ibback" data-act="ibBack">‹ 수신함</button>${ibHead(x)}<h2 class="ibh">${esc(x.title)}</h2><p class="iblet">감독님, ${t.sev >= 3 ? '기한이 걸린 일이라 서둘러 처리해 주셔야 합니다.' : '확인해 두시면 좋을 일입니다.'} 아래 버튼으로 해당 화면에서 바로 처리할 수 있습니다.</p><p class="iblet muted">— 프런트</p>${ibFoot(`<button class="sm primary" data-act="${t.act}" ${t.a !== undefined ? `data-a="${esc(t.a)}"` : ''}>처리하러 가기</button>`, nx)}`; }
    const back = '<button class="sm ibback" data-act="ibBack">‹ 수신함</button>';
    if (x.ev) return `${back}<div class="small muted">${esc(x.from)} · ${esc(x.when)}</div>${eventCards(x.ev.id)}`;
    if (x.n && x.n.smtg && L.smtgGet && L.smtgGet(x.n.smtg)) { const m = L.smtgGet(x.n.smtg); return `${back}${ibHead(x)}<h2 class="ibh">🗂 ${m.y} ${esc(L.dateStr(m.d))} 주간 스태프 회의</h2>${smtgHtml(m, true)}${ibFoot('', nx)}`; }
    if (x.n && x.n.mrep && L.monthReport && L.monthReport(x.n.mrep)) { const r = L.monthReport(x.n.mrep); return `${back}${ibHead(x)}<h2 class="ibh">📋 ${r.y} ${esc(r.lab)} 감독 평가서</h2>${mrepHtml(r)}${ibFoot('', nx)}`; }
    if (x.warns) return `${back}<div class="small muted">${esc(x.from)}</div><h2 class="ibh">⚠ 1군 엔트리 점검</h2><div class="small neg">${x.warns.map(w => '• ' + esc(w)).join('<br>')}</div><div class="row" style="margin-top:10px"><button class="sm primary" data-act="go" data-a="roster">로스터에서 정리</button></div>`;
    const link = { game: ['schedule', '일정·결과'], team: ['mood', '라커룸'], med: ['medical', '의료센터'], mkt: ['market', '이적시장'], board: ['finance', '재정'] }[x.k];
    const sp = ibSplit(x.title);
    return `${back}${ibHead(x)}<h2 class="ibh">${esc(sp[0])}</h2>${sp[1] ? `<p class="iblet">${esc(sp[1])}</p>` : ''}<p class="iblet muted">— ${esc(x.from)}</p>${ibFoot(link ? `<button class="sm" data-act="go" data-a="${link[0]}">${link[1]} 열기</button>` : '', nx)}`;
  }
  /* 소식 한 줄을 제목·본문으로(첫 구분 기호에서 나눈다 — 없으면 전체가 제목) */
  function ibSplit(t) { const m = String(t).match(/^(.{6,40}?)(?: — |: |\. |! )(.+)$/); return m ? [m[1], m[2]] : [String(t), '']; }
  function ibGroup(x) { const S = L.S; if (x.dec || x.todo) return '처리 대기'; const n = x.n; if (!n) return x.when; if (n.year !== S.year || n.day === undefined || S.phase === 'offseason') return `${n.year}년`; const d = S.day - Math.min(n.day, 143); return d <= 0 ? '오늘' : d === 1 ? '어제' : d <= 7 ? '이번 주' : '이전'; }
  function screenInbox() {
    const all = inboxItems(), f = ui.ibf || 'all', list = all.filter(x => f === 'all' ? x.k !== 'ops' : x.k === f), n = k => all.filter(x => k === 'all' ? x.k !== 'ops' : x.k === k).length;
    if (ui.ibx && !all.some(x => x.id === ui.ibx)) ui.ibx = null;
    const sel = (ui.ibx && list.find(x => x.id === ui.ibx)) || (ui.ibx && all.find(x => x.id === ui.ibx)) || list[0];
    const chips = IB_CAT.map(([k, t]) => `<button class="sm" aria-pressed="${f === k}" data-act="ibF" data-a="${k}">${t} ${n(k)}</button>`).join('');
    let lastG = null; const rows = list.slice(0, 60).map(x => { const g = ibGroup(x), hd = g !== lastG ? `<div class="ibgrp">${esc(g)}</div>` : ''; lastG = g; const sp = x.dec || x.todo ? [x.title, ''] : ibSplit(x.title); return hd + `<button class="ibrow ${sel && sel.id === x.id ? 'on' : ''} ${x.dec ? 'dec' : ''}" data-act="ibSel" data-a="${esc(x.id)}"><span class="ibav">${x.icon}</span><span class="ibt"><b>${x.dec || x.todo ? '<i class="ibdot"></i>' : ''}${esc(sp[0])}</b>${sp[1] ? `<span class="ibpv small">${esc(sp[1])}</span>` : ''}<span class="small muted">${esc(x.from)} · ${esc(x.when)}${x.dec ? (x.ev ? decChip(x.ev, true) : '') + ' · <span class="chip bad">결정</span>' : x.todo ? ` · <span class="chip ${x.todo.sev >= 3 ? 'bad' : 'warn'}">할 일</span>` : ''}</span></span></button>`; }).join('') || '<div class="muted small" style="padding:10px">이 분류에 소식이 없습니다.</div>';
    const decN = all.filter(x => x.dec && x.ev).length;
    return `<div class="fmibx ${ui.ibx ? 'has-sel' : ''}"><div class="card iblist"><div class="row" style="gap:6px"><h2 style="margin:0">수신함</h2><span class="sp"></span>${decN ? '<button class="sm" data-act="inboxAll" title="★ 표시된 추천(없으면 기본) 선택으로 모두 처리">추천대로 모두 처리</button>' : ''}</div><div class="chips ibchips">${chips}</div><div class="ibrows">${rows}</div></div><div class="card ibdet">${inboxBody(sel, sel ? list[list.indexOf(sel) + 1] : null)}</div></div>`;
  }
  /* 오늘 불펜 가용(의료센터·투수진 공용) */
  function penCard(pen, link) {
    const noGo = pen.filter(x => x.r.days > 0), pw = L.penWarn ? L.penWarn() : null;
    return `<div class="card"><h2>오늘 불펜 가용 <span class="chip ${noGo.length ? 'warn' : ''}">등판 불가 ${noGo.length}명</span></h2>${pw && pw.on ? `<div class="pwarn"><b>⚠ 불펜 과부하</b> ${esc(pw.why)}. 구원 투수를 1명 더 1군에 올리는 것을 권합니다(지금 1군 구원 ${pw.n}명 · 다른 구단 평균 ${pw.aiAvg}명). <button class="sm" data-act="go" data-a="farm">퓨처스에서 고르기 ›</button></div>` : ''}<div class="small muted" style="margin-bottom:6px">최근 3일 잡은 아웃 수와 연속 등판일입니다. 등판 가능 여부는 연투 일수가 아니라 피로(35 미만이면 가능) 하나로 정합니다 — 3일 연속 1이닝씩 던지면 대개 피로가 35를 넘습니다. 기록은 이 버전부터 쌓입니다.</div><div class="tablewrap"><table class="otab oheat"><thead><tr><th class="l">구원</th><th class="l">역할</th><th>3일 전</th><th>2일 전</th><th>어제</th><th>연투</th><th>피로</th><th>오늘</th></tr></thead><tbody>${pen.map(x => `<tr><td class="l"><button class="linkbtn" data-act="player" data-a="${x.p.id}"><b>${esc(x.p.ko)}</b></button></td><td class="l small">${x.role}</td>${x.days3.map(o => `<td class="${o ? (o >= 4 ? 'c2' : 'c1') : 'c0'}">${o === null ? '-' : o + '아웃'}</td>`).join('')}<td>${x.streak ? x.streak + '일' : '-'}</td><td class="${x.fat >= 35 ? 'neg' : x.fat >= 25 ? 'warnc' : ''}">${x.fat}</td><td>${x.r.days === 0 ? '<span class="pos">가능</span>' : `<span class="neg">불가</span> <span class="small muted">${esc(x.r.label)}</span>`}</td></tr>`).join('') || '<tr><td class="l muted" colspan="8">1군 구원 투수가 없습니다.</td></tr>'}</tbody></table></div>${link ? `<div class="row" style="margin-top:6px"><span class="sp"></span><button class="sm" data-act="go" data-a="${link}">${SCR[link]} ›</button></div>` : ''}</div>`;
  }
  /* ---------------- 의료센터: 부상자 명단 + 복귀 대기 ---------------- */
  function screenMedical() {
    const t = U(), tab = ui.medTab || 'inj', ab = L.absentList(t), back = L.players(t).filter(p => !L.isInj(p) && p.inj && p.inj.retN !== undefined && L.S.day - p.inj.retN <= 14 && L.S.day >= p.inj.retN && !p.active);
    const pit = L.players(t).filter(p => p.type === 'P' && p.active && !L.isInj(p)).map(p => ({ p, r: L.restInfo(p) })).sort((a, b) => a.r.left - b.r.left || (a.p.id < b.p.id ? -1 : 1)), tired = pit.filter(x => x.r.level === 'low');
    const pen = L.myPenUse ? L.myPenUse() : [], noGo = pen.filter(x => x.r.days > 0);
    const tabs = `<div class="tabs" role="tablist" style="margin:0 0 8px">${[['inj', `부상·재활 ${ab.inj.length}`], ['fat', `체력·피로 ${tired.length}`], ['pen', `연투 제한 ${noGo.length}`]].map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" data-act="medTab" data-a="${k}">${l}</button>`).join('')}</div>`;
    const prow = (p, right) => `<div class="row small" style="padding:4px 0;border-bottom:1px solid var(--line)"><button class="sm" data-act="player" data-a="${p.id}">${esc(p.ko)}</button><span class="muted">${esc(posName[p.pos] || p.pos || '')}</span><span class="sp"></span>${right}</div>`;
    let body;
    if (tab === 'fat') body = `<div class="card"><h2>투수 체력 <span class="chip ${tired.length ? 'warn' : ''}">지침 ${tired.length}명</span></h2><div class="small muted" style="margin-bottom:6px">남은 체력 = 100 − 피로. 피로 35 이상(남은 체력 65 이하)이면 <b>지침</b>: 구원은 등판하지 않고, 지친 채 던지면 구위 저하·부상 위험이 커집니다. 하루 회복은 선발 20 · 구원 8입니다.</div><div class="tablewrap"><table><thead><tr><th class="l">투수</th><th class="l">역할</th><th class="l">남은 체력</th><th>상태</th></tr></thead><tbody>${pit.map(x => `<tr class="click" data-act="player" data-a="${x.p.id}"><td class="l"><b>${esc(x.p.ko)}</b></td><td class="l small">${x.r.inRot ? '선발 로테이션' : x.p.role === 'SP' ? '선발(로테이션 밖)' : '구원'}</td><td class="l">${gauge(x.p)}</td><td>${x.r.level === 'low' ? '<span class="chip bad">지침</span>' : x.r.level === 'mid' ? '<span class="chip warn">주의</span>' : '<span class="chip in">양호</span>'}</td></tr>`).join('')}</tbody></table></div></div>`;
    else if (tab === 'pen') body = penCard(pen, 'pitching');
    else body = (injCard() || '<div class="card"><h2>부상자 명단</h2><p class="muted small" style="margin:0">지금 부상자가 없습니다.</p></div>')
      + (ab.away.length ? `<div class="card"><h2>이탈·소집 (${ab.away.length}명) <span class="small muted">부상 수에는 넣지 않습니다</span></h2>${ab.away.map(p => prow(p, `<span class="muted">${esc(p.inj.natl ? '국가대표 소집' : p.inj.dx || '이탈')}</span>`)).join('')}</div>` : '')
      + (back.length ? `<div class="card"><h2>복귀 뒤 2군 대기 (${back.length}명)</h2>${back.map(p => prow(p, `<span class="muted">${esc(p.inj.dx || '')}</span>`)).join('')}</div>` : '');
    return tabs + body;
  }
  /* ---------------- 홈 개요(A안): 오늘의 경기 · 수신함 · 순위 · 선수단 상태 · 뉴스 ---------------- */
  /* 판돈(stakes.js) 한 줄씩: 순위가 걸린 경기는 강조 */
  const STK_ICON = { race: '🔥', top: '👑', magic: '🎯', series: '⚔', streak: '📈', ostreak: '📉', record: '🏅', rank: '📊' };
  const stakesHtml = list => list.length ? `<div class="stk">${list.map(x => `<div class="stkr ${x.imp >= 3 ? 'hot' : ''}"><i>${STK_ICON[x.k] || '•'}</i><span>${x.pid ? `<button class="lnk" data-act="player" data-a="${x.pid}">${esc(x.txt)}</button>` : esc(x.txt)}</span></div>`).join('')}</div>` : '';
  function homeOverview() {
    const S = L.S, t = U(), st = L.standings(), my = st.find(x => x.team === t), g = my.w + my.l + my.d;
    const ng = S.phase === 'offseason' ? [] : nextGames(1), nx = ng[0], opp = nx ? (nx.home === t ? nx.away : nx.home) : null, os = opp ? st.find(x => x.team === opp) : null;
    const orp = nx && L.oppReport ? L.oppReport() : null, g0 = orp && orp.series.games[0] && orp.series.games[0].d === nx.day ? orp.series.games[0] : null;   /* 다음 상대 정보의 원본 = 전력분석(D9) */
    const spOf = tm => { const id = L._rotProject ? L._rotProject(tm, [nx.day])[nx.day] : null; return id ? P(id) : null; }, sp = g0 ? (g0.mine ? P(g0.mine.id) : null) : nx ? spOf(t) : null, osp = g0 && g0.opp ? P(g0.opp.id) : null;   // 로테이션·휴식일 규칙으로 계산(상대도 같은 규칙)
    const hh = opp && L.h2hRemain ? L.h2hRemain(t)[opp] : null, h2h = hh ? [hh.w, hh.l, hh.d] : null;   /* 상대 전적 원본 = 순위 화면과 같은 함수 */
    const rec = x => x && (x.w + x.l + x.d) ? `${x.rank}위 ${x.w}-${x.l}${x.d ? '-' + x.d : ''}` : '';
    const match = `<div class="card fmp fmmatch"><h3>${nx ? (nx.day === S.day ? '오늘의 경기' : '다음 경기') : '경기'} <span class="muted">${nx ? `${L.dateStr(nx.day)} · ${nx.home === t ? '홈' : '원정'}` : ''}</span>${nx && S.phase !== 'offseason' ? '<button class="copen" data-act="go" data-a="opp">전력분석 →</button>' : ''}</h3>${nx ? `<div class="fmvs"><div>${logo(t, 40)}<b>${KO[t]}</b><span class="small muted">${rec(my)}</span></div><div class="small muted" style="text-align:center">올 시즌 상대 전적<br><b class="h2h">${h2h[0]} - ${h2h[1]}${h2h[2] ? ' - ' + h2h[2] : ''}</b></div><div>${logo(opp, 40)}<b>${KO[opp]}</b><span class="small muted">${rec(os)}</span></div></div>
      ${sp || osp ? `<div class="row small fmline"><span class="muted">예상 선발</span><span class="sp"></span><span>${sp ? `<button class="lnk" data-act="player" data-a="${sp.id}">${esc(sp.ko)}</button>` : '-'} <span class="muted">vs</span> ${osp ? `<button class="lnk" data-act="player" data-a="${osp.id}">${esc(osp.ko)}</button>` : '-'}</span></div>` : ''}` : `<div class="small muted">${S.phase === 'offseason' ? '오프시즌입니다. 사이드바 맨 위의 오프시즌 진행에서 일정을 이어 가세요.' : '남은 경기가 없습니다.'}</div>`}
      ${stakesHtml(nx ? L.stakes(t, opp).filter(x => x.imp >= 1).slice(0, 4) : [])}<div class="row" style="margin-top:8px;gap:6px"><button class="sm" data-act="go" data-a="lineup">라인업</button><button class="sm" data-act="go" data-a="pitching">투수진</button></div></div>`;
    const items = inboxItems().filter(x => x.k !== 'ops'), dn = items.filter(x => x.dec).length;
    const inbox = `<div class="card fmp fmib"><h3>수신함 <span class="muted">${dn ? `결정 ${dn} · ` : ''}<button class="copen" data-act="go" data-a="inbox">열기 →</button></span></h3>${items.slice(0, 7).map(x => `<button class="ibrow ${x.dec ? 'dec' : ''}" data-act="ibOpen" data-a="${esc(x.id)}"><span class="ibav">${x.icon}</span><span class="ibt"><b>${x.dec ? '<i class="ibdot"></i>' : ''}${esc(x.title)}</b><span class="small muted">${esc(x.from)} · ${esc(x.when)}${x.dec ? ' · <span class="chip bad">결정</span>' : ''}</span></span></button>`).join('') || '<div class="small muted">새 소식이 없습니다.</div>'}</div>`;
    const gb = (a, b) => ((a.w - b.w) - (a.l - b.l)) / 2;
    const stand = `<div class="card fmp"><h3>순위 <span class="muted">점선 = 가을야구 경계(5위)</span><button class="copen" data-act="go" data-a="standings">열기 →</button></h3><table class="fmst"><thead><tr><th>#</th><th class="l">팀</th><th>승-패</th><th>승차</th></tr></thead><tbody>${st.map((x, i) => `<tr class="${x.team === t ? 'me' : ''} ${i === 4 ? 'cut' : ''}"><td>${x.rank}</td><td class="l">${logo(x.team, 16)} ${KO[x.team]}</td><td>${x.w}-${x.l}${x.d ? '-' + x.d : ''}</td><td>${i === 0 ? '-' : gb(st[0], x).toFixed(1)}</td></tr>`).join('')}</tbody></table></div>`;
    const act = L.players(t).filter(p => p.active && !L.isInj(p)), form = act.map(p => ({ p, f: L._arcForm ? L._arcForm(p) : null })).filter(x => x.f !== null);
    const hot = form.filter(x => x.f >= 1).sort((a, b) => b.f - a.f).slice(0, 2), cold = form.filter(x => x.f <= -1.2).sort((a, b) => a.f - b.f).slice(0, 2);
    const ab = L.absentList(t), inj = ab.inj, un = L.unrestInfo ? L.unrestInfo().filter(x => x.stage && x.stage !== 'grumble').slice(0, 2) : [];
    const srow = (p, txt, cls) => `<button class="srow2" data-act="player" data-a="${p.id}"><b>${esc(p.ko)}</b> <span class="muted small">${esc(posName[p.pos] || p.pos || '')}</span><span class="sp"></span><span class="small ${cls}">${txt}</span></button>`;
    const sq = [...inj.slice(0, 3).map(p => srow(p, `부상 ${L.injLeft(p)}일`, 'neg')), ...ab.away.slice(0, 2).map(p => srow(p, p.inj.natl ? '대표팀 소집' : '이탈', 'warnc')), ...cold.map(x => srow(x.p, '최근 흐름 부진', 'warnc')), ...hot.map(x => srow(x.p, '최근 흐름 좋음', 'pos')), ...un.map(x => srow(P(x.id), `불만: ${L.unrestStageName ? L.unrestStageName(x.stage) : x.stage}`, 'neg'))].join('');
    const squad = `<div class="card fmp"><h3>선수단 상태 <span class="muted">${inj.length ? `부상 ${inj.length}명` : '부상 없음'}${ab.away.length ? ` · 이탈·소집 ${ab.away.length}명` : ''}</span><button class="copen" data-act="go" data-a="medical">열기 →</button></h3>${sq || '<div class="small muted">특별히 살펴볼 선수가 없습니다.</div>'}</div>`;
    const ln = L.lgNewsList ? L.lgNewsList().slice(0, 5) : [];
    const fu = L.frontUnseen ? L.frontUnseen() : null;
    const news = `<div class="card fmp"><h3>뉴스<button class="copen" data-act="go" data-a="news">열기 →</button></h3>${fu ? `<button class="fmfront" data-act="go" data-a="news"><span class="chip warn">새 1면</span> <b>${esc(fu.head)}</b></button>` : ''}${ln.map(x => `<div class="fmnews"><span class="chip">${esc(x.cat)}</span> ${esc(x.head)}</div>`).join('') || '<div class="small muted">아직 기사가 없습니다.</div>'}</div>`;
    return `<div class="fmdash"><div class="fc1">${match}${oppBrief()}${squad}</div><div class="fc2">${inbox}</div><div class="fc3">${stand}${news}</div></div><div class="fmcal">${calendarCard()}</div>`;
  }
  /* FA 보상 선택(원소속구단이 보상선수·보상금 중 선택): 고르기 전에는 경기를 진행하지 않고, 생기면 바로 선택 창을 띄운다 */
  /* 필수 결정 마감(decflow.js): 마감된 결정이 있으면 진행 대신 수신함의 그 결정으로 */
  function decGate() { const due = L.decDue ? L.decDue() : []; if (!due.length) return false; toast(`오늘 마감인 결정이 ${due.length}건 있습니다. 직접 고르거나 스태프에 위임하면 진행합니다.`); ui.screen = 'inbox'; ui.ibx = 'e' + due[0].id; render(); return true; }
  function decStop(r, before) { if (r.played > 0) openResultSheet(before); const due = L.decDue(); toast(`멈춤: 마감 결정 ${due.length}건 — 처리하거나 위임하면 이어서 진행합니다.`); ui.screen = 'inbox'; ui.ibx = due[0] ? 'e' + due[0].id : ui.ibx; autosave(); render(); }
  function compGate() { const e = L.compOpen()[0]; if (!e) return false; toast('FA 보상 선택이 남아 있습니다. 먼저 보상 방법을 고르세요.'); ui.comp = e.id; render(); return true; }
  function compSheet() {
    const e = ui.comp ? L.compOpen().find(x => x.id === ui.comp) : null; if (!e) { ui.comp = null; return ''; }
    const F = ui.compF || 'all', isP = c => { const q = P(c.k.slice(2)); return !!q && q.type === 'P'; }, all = e.choices.filter(c => c.k !== 'money'), nP = all.filter(isP).length, money = e.choices.filter(c => c.k === 'money'), pl = all.filter(c => F === 'all' || (F === 'P') === isP(c));
    const btn = c => `<button data-act="evChoice" data-a="${e.id}|${c.k}" style="width:100%;display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;min-height:52px;margin-top:6px"><b>${esc(c.label)}</b><span class="small muted">${esc(hintOf(e, c))}${scopeChips(e, c)}</span></button>`;
    const head = all.length ? `<div class="row stick" style="gap:6px;flex-wrap:wrap"><span class="small muted">보상선수 후보 ${all.length}명 (보상 가치 순)</span><span class="sp"></span>${[['all', '전체 ' + all.length], ['P', '투수 ' + nP], ['H', '타자 ' + (all.length - nP)]].map(([k, l]) => `<button class="sm ${F === k ? 'primary' : ''}" data-act="compF" data-a="${k}">${l}</button>`).join('')}</div>` : '';
    return `<div class="sheet-bg" data-act="compClose"><div class="sheet" data-stop="1" role="dialog" aria-label="FA 보상 선택"><div class="grabber"></div><h2>📢 ${esc(e.title)}</h2><div class="small" style="margin:4px 0 8px">${esc(e.text)}</div>
      ${money.map(btn).join('')}${head}<div>${pl.map(btn).join('')}</div>
      <div class="small muted" style="margin-top:8px">고를 때까지 자동으로 처리되지 않습니다. 수신함의 해당 소식에서도 열 수 있습니다.</div><button style="width:100%;min-height:44px;margin-top:6px" data-act="compClose">나중에</button></div></div>`;
  }
  function evHistory() {
    const done = ((L.S.events || {}).list || []).filter(e => e.status === 'done').slice(0, 6); if (!done.length) return '';
    return `<div class="card"><h2>최근 소식 처리</h2><ul class="news">${done.map(e => `<li><span class="d">${L.dateStr(e.day)}</span><span><b>${esc(e.title)}</b> — ${esc(e.result || '')}${e.auto ? ' (자동)' : ''}</span></li>`).join('')}</ul></div>`;
  }
  /* ---------------- 시즌 목표 · 가을야구 확률 · 해임 · 결산 리포트 ---------------- */
  /* 리빌딩 계약(장기 D): 오프시즌 체결·진행 상황·평가 기록 */
  function rbCard() {
    if (!L.rbCheck) return ''; const st = L.rbStatus(), K = L.rbTerms(), c = L.rbCheck(), S = L.S;
    const terms = `<ul class="small" style="margin:6px 0 0 18px;padding:0"><li>성적 평가 유예: 하위권 순위 감점(−3·−6) → −1, 시즌 목표의 순위 평가 없음</li><li>육성 평가(매 시즌): 25세 이하 국내 선수 ${K.playT}명 이상 1군 출전(100타석·150아웃) +${K.play} · 젊은 주전(25세 이하·시즌 가치 1.5 이상) ${K.regT}명 이상 +${K.reg}</li><li>조건: 시즌 종료 연봉 총액 리그 평균 이하(위반 ${K.payViol}, 두 번 위반하면 계약 파기 −5)</li><li>팬의 인내: 계약 기간 관중 −2%</li><li>최종 평가: 전력 순위 ${K.okRank}계단 이상 상승 또는 젊은 주전 ${K.okReg}명 이상 → 성공(신뢰도 +${K.ok}, 다음 시즌 보강 예산 +${K.bonus}억), 아니면 실패(${K.ng})</li></ul>`;
    const log = st && st.log && st.log.length ? `<div style="margin-top:6px">${st.log.slice(-5).map(x => `<div class="small">${x.y} · ${esc(x.t)}</div>`).join('')}</div>` : '';
    if (st && st.on) return `<div class="card"><div class="row"><h2 style="margin:0">리빌딩 계약</h2><span class="ha">${st.from}~${st.to} · ${st.yearN}/${st.y}년차</span><span class="sp"></span>${S.phase === 'offseason' ? `<button class="sm" data-act="rbEnd">${ui.rbEndAsk ? '정말 종료(신뢰도 −3)' : '중도 종료(신뢰도 −3)'}</button>` : ''}</div>
      ${st.live ? `<div class="small" style="margin-top:4px">올 시즌 현재: 25세 이하 1군 출전 ${st.live.play}명(목표 ${K.playT}) · 연봉 ${st.live.pay.toFixed(1)}억 / 리그 평균 ${st.live.avg.toFixed(1)}억${st.viol ? ` · 연봉 위반 ${st.viol}회` : ''}</div>` : ''}${terms}${log}</div>`;
    if (S.phase !== 'offseason') return st && st.log && st.log.length ? `<div class="card"><h2>리빌딩 계약 기록</h2>${log}</div>` : '';
    return `<div class="card"><div class="row"><h2 style="margin:0">리빌딩 계약</h2><span class="sp"></span><span class="small ${c.can && c.agree ? 'pos' : 'muted'}">${esc(c.why)}</span></div>
      <p class="small muted">이사회와 2~3년 재건 계약을 맺으면 그 기간에는 순위 대신 육성으로 평가받습니다.</p>${terms}
      ${c.can && c.agree ? `<div class="row" style="gap:6px;margin-top:8px"><button class="sm" data-act="rbSign" data-a="2">2년 계약</button><button class="sm" data-act="rbSign" data-a="3">3년 계약</button></div>` : ''}${log}
      ${moreTip('이사회 동의 조건: 전력 순위(1군 상위 26명 WAR 합) 6위 이하 또는 신뢰도 50 이하. 계약이 끝난 뒤 3년 동안은 다시 맺을 수 없습니다. 기준값은 모두 게임 설정입니다(ASSUMPTIONS ⚠). 단장에게 위임 중이면 성향을 ‘리빌딩’으로 두는 것이 계약 조건(연봉·젊은 선수 기용)과 잘 맞습니다.')}</div>`;
  }
  /* 주간 스태프 회의(staffmtg.js): 권고 근거는 업무 점검·퓨처스·투수·라인업·위계 화면과 같은 함수 */
  const SM_ST = { solved: ['in', '해소'], kept: ['warn', '그대로'] };
  function smtgHtml(m, withPrev) {
    const list = L.smtgList(), i = list.indexOf(m), prev = withPrev && i >= 0 ? list[i + 1] : null, cur = i === 0;
    const row = it => `<div class="stl"><span class="d"><b>${esc(it.coach.title)}</b>${it.coach.name ? `<br><span class="small muted">${esc(it.coach.name)}</span>` : ''}</span><span>${esc(it.text)}${it.st ? ` <span class="chip ${SM_ST[it.st][0]}">${SM_ST[it.st][1]}</span>` : cur && it.act ? ` <button class="sm" data-act="${it.act}" data-a="${it.a}">보러 가기</button>` : ''}</span></div>`;
    return `${m.items.length ? m.items.map(row).join('') : '<div class="small muted">이번 주 코치진 권고 없음 — 선수단 상태가 안정적입니다.</div>'}${prev && prev.items.length ? `<details style="margin-top:6px"><summary class="small">지난 회의(${esc(L.dateStr(prev.d))}) 권고 ${prev.items.length}건 — ${prev.items.filter(x => x.st === 'solved').length}건 해소</summary>${prev.items.map(row).join('')}</details>` : ''}
      <div class="small muted" style="margin-top:6px">다음 회의 때 조건이 풀렸으면 '해소'(감독 조치인지 자연 회복인지는 구분하지 않습니다). 권고는 정보일 뿐 경기에 직접 영향은 없습니다.</div>`;
  }
  function smtgCard() {
    if (!L.smtgList) return ''; const list = L.smtgList(); if (!list.length || list[0].y !== L.S.year) return ''; const m = list[0], st = L.smtgStats();
    return `<div class="card"><details data-fold="smtg"><summary><b>🗂 주간 스태프 회의</b> <span class="small muted">${esc(L.dateStr(m.d))} · 권고 ${m.items.length}건${st.n ? ` · 시즌 해소율 ${Math.round(st.solved / st.n * 100)}%` : ''}</span></summary>${smtgHtml(m, true)}</details></div>`;
  }
  /* 월간 감독 평가서(mreport.js): 값은 모두 기존 계산(이사회 신뢰도·라커룸 분위기·관중 모델·시즌 목표)을 그대로 보여 준다 */
  function mrepHtml(r) {
    if (!r) return '';
    const nf = x => Number.isInteger(x) ? String(x) : f1(x), sg = x => x === null || x === undefined ? '' : x === 0 ? '<span class="muted">±0</span>' : `<span class="${x > 0 ? 'pos' : 'neg'}">${x > 0 ? '+' : ''}${nf(x)}</span>`, dA = r.fans.att !== null && r.fans.att0 !== null ? r.fans.att - r.fans.att0 : null, pj = r.board.proj;
    const kp = (l, v, sub) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div>${sub ? `<div class="small">${sub}</div>` : ''}</div>`;
    const li = a => a.length ? `<ul class="mrl">${a.join('')}</ul>` : '<div class="small muted">특이 사항 없음</div>';
    return `<div class="mrep"><div class="kpis">${kp('성적', `${r.w}승 ${r.l}패${r.dr ? ' ' + r.dr + '무' : ''}`, `${r.rank || '—'}위 · 시즌 ${r.W}승 ${r.Lo}패`)}${kp('이사회 신뢰도', r.board.trust === null ? '—' : f1(r.board.trust), r.board.d ? sg(r.board.d) : '변화 없음')}${kp('라커룸 분위기', r.room.v === null ? '—' : r.room.v + ` <span class="small muted">${esc(r.room.tag || '')}</span>`, r.room.d ? sg(r.room.d) : '변화 없음')}${kp('경기당 홈 관중', r.fans.att === null ? '—' : r.fans.att.toLocaleString() + '명', dA === null ? '' : `<span class="${dA >= 0 ? 'pos' : 'neg'}">${dA >= 0 ? '+' : ''}${dA.toLocaleString()}</span>`)}</div>
      <h3 class="mrh">이번 달 핵심</h3>${li(r.key.map(k => `<li><span class="chip">${esc(k.ax)}</span> ${esc(k.txt)}</li>`))}
      <h3 class="mrh">🏛 이사회</h3>${li(r.board.items.slice(0, 6).map(x => `<li>${esc(x.t)} ${sg(x.d)}</li>`))}${pj ? `<div class="small" style="margin-top:4px">지금 순위로 시즌이 끝나면 목표 평가 ${sg(pj.d)} — 순위 ${pj.rank}위(목표 ${pj.goal}위)${pj.rb ? ' 리빌딩 계약으로 순위 평가 유예' : ` ${sg(pj.dr)}`}, 25세 이하 출전 ${pj.youth}/${pj.yGoal}명 ${sg(pj.dy)}${pj.rb ? ' · 리빌딩 계약 평가는 시즌 결산 때 따로' : ''}</div>` : ''}
      <h3 class="mrh">📣 팬</h3><div class="small">경기당 홈 관중 ${r.fans.att0 === null ? '—' : r.fans.att0.toLocaleString()} → ${r.fans.att === null ? '—' : r.fans.att.toLocaleString()}명(관중 모델 기준)${r.fans.size !== null ? ` · 팬층 지수 ${f1(r.fans.size)}(2026 = 100, 시즌 결산 때만 바뀜)` : ''}</div>${li(r.fans.voice.map(v => `<li>${esc(v)}</li>`))}
      <h3 class="mrh">👥 라커룸</h3>${li(r.room.items.map(x => `<li>${esc(x[0])} ${sg(x[1])}</li>`))}
      <h3 class="mrh">다음 달 주의점</h3>${li(r.watch.map(w => `<li>${esc(w.txt)}</li>`))}
      <div class="small muted" style="margin-top:6px">이사회 신뢰도 변화는 이번 달 처리한 결정별 실제 증감(합계 = 실제 변화)입니다. 시즌 목표 평가는 시즌 결산 때 한 번 반영됩니다.</div></div>`;
  }
  function mrepFold() {
    if (!L.monthReports) return ''; const list = L.monthReports().filter(r => r.y === L.S.year && r.team === U()); if (!list.length) return '';
    const cur = list.find(r => r.y + '-' + r.m === ui.mrep) || list[0];
    return `<details class="mrfold"${ui.mrepOpen ? ' open' : ''}><summary data-act="mrepToggle">📋 월간 감독 평가서 — ${esc(cur.lab)} <span class="muted small">${list.length}장</span></summary><div class="row wrap" style="margin:6px 0">${list.map(r => `<button class="sm ${r === cur ? 'primary' : ''}" data-act="mrepSel" data-a="${r.y}-${r.m}">${esc(r.lab)}</button>`).join('')}</div>${mrepHtml(cur)}</details>`;
  }
  function goalCard() {
    const S = L.S, gs = S.phase === 'offseason' ? null : L.goalStatus(); if (!gs) return '';
    const f = S.fin.teams[U()], reg = S.phase === 'regular' || S.phase === 'preseason', odds = reg && gs.played >= 10 ? L.playoffOdds(400) : null, o = odds ? odds[U()] : null;
    const row = (l, cur, ok, note) => `<tr><td class="l">${l}</td><td class="n"><b>${cur}</b></td><td>${ok === null ? '<span class="chip">시즌 전</span>' : ok ? '<span class="chip in">달성 중</span>' : '<span class="chip warn">미달</span>'}</td><td class="l small muted hm">${note}</td></tr>`;
    const risk = f.trust <= 25 ? `<div class="small neg" style="margin-top:6px">⚠ 이사회 신뢰도 ${f1(f.trust)} — 12 이하로 떨어지면 해임됩니다. 시즌 목표 달성과 약정 예산 안 운영으로 회복하세요.</div>` : '';
    return `<div class="card"><div class="row"><h2 style="margin:0">${S.year} 시즌 목표</h2><span class="muted small">이사회 신뢰도 ${f1(f.trust)}</span></div>
      <div class="tablewrap"><table><tbody>${row(`순위 ${gs.rank.goal}위 이내`, gs.played ? gs.rank.cur + '위' : '-', gs.rank.ok, `보수 ${gs.g.payRank}위 구단 기대`)}${row(`손익 ${f1(gs.profit.goal)}억 이상`, (gs.profit.cur >= 0 ? '+' : '') + f1(gs.profit.cur) + '억', gs.profit.ok, '예상 손익 기준(허용 적자 이내)')}${row(`25세 이하 ${gs.youth.goal}명 출전`, gs.youth.cur + '명', gs.youth.ok, '100타석 또는 50이닝 이상')}</tbody></table></div>
      ${o ? `<div class="kpis" style="margin-top:8px"><div class="kpi"><div class="l">가을야구(5위 이내) 확률</div><div class="v">${o.top5}%</div></div><div class="kpi"><div class="l">정규시즌 1위 확률</div><div class="v">${o.top1}%</div></div><div class="kpi"><div class="l">예상 최종 승수</div><div class="v">${o.exp}</div></div></div>` : ''}
      <div class="small" style="margin-top:6px">${esc(L.clubGoalNote(U()))}</div>
      ${mgrKLine()}<div class="small muted" style="margin-top:6px">달성 시 신뢰도: 순위 목표 +3(2계단 이상 초과 +5), 육성 +2 / 순위 3계단 이상 미달 −3. 시즌 말 재정 결산과 함께 반영됩니다.</div>${risk}${mrepFold()}</div>`;
  }
  function firedModal() {
    const S = L.S, fr = S.fired; if (!fr || fr.done) return '';
    const st = L.standings(), opts = st.filter(x => x.team !== U());
    return `<div class="modal-bg"><div class="modal" data-stop="1"><h2>${esc(fr.why || '감독 해임')}</h2><p>${fr.why === '계약 만료' ? `이사회 신뢰도 ${f1(fr.trust)} — ${KO[U()]} 구단이 재계약을 제의하지 않아 계약이 끝났습니다.` : fr.why === '재계약 거절' ? `${KO[U()]} 구단의 재계약 제의를 거절했습니다.` : fr.why === '자진 사퇴' ? `${KO[U()]} 감독직에서 스스로 물러났습니다.` : `이사회 신뢰도 ${f1(fr.trust)} — ${KO[U()]} 구단이 감독 계약을 해지했습니다.`} 다른 구단을 맡아 커리어를 이어가세요.</p>
      <div class="tablewrap tall"><table><thead><tr><th class="l">구단</th><th>올 시즌</th><th>선수단 보수</th><th></th></tr></thead><tbody>${opts.map(x => `<tr><td class="l">${teamTag(x.team)}</td><td class="n">${x.rank}위 ${x.w}-${x.l}</td><td class="n">${f1(L.finPay(x.team))}억</td><td><button class="sm primary" data-act="takeOver" data-a="${x.team}">부임</button></td></tr>`).join('')}</tbody></table></div>
      <div class="small muted" style="margin-top:6px">새 구단의 라인업·로테이션은 자동 편성되고 이사회 신뢰도는 55에서 시작합니다. 지금까지의 기록·소식은 유지됩니다.</div></div></div>`;
  }
  function reportCard() {
    const R = L.S.report; if (!R || R.year !== L.S.year) return '';
    const awRow = a => `<tr class="click" data-act="player" data-a="${a.id}"><td class="l"><b>${a.label.replace('골든글러브 ', '')}</b></td><td class="l">${esc(a.name)} ${teamTag(a.team in KO ? a.team : U())}</td><td class="l small">${esc(a.txt)}</td></tr>`, aw = R.awards.filter(a => !a.label.startsWith('골든글러브')).map(awRow).join(''), gg = R.awards.filter(a => a.label.startsWith('골든글러브')).map(awRow).join('');
    const mine = R.mine.map(m => `<tr class="click" data-act="player" data-a="${m.id}"><td class="l"><b>${esc(m.name)}</b></td><td class="l small">${esc(m.txt)}</td></tr>`).join('');
    const gl = R.goals.map(g => `<tr><td class="l">${esc(g.label)}</td><td class="n"><b>${esc(g.got)}</b> ${g.ok === null || g.ok === undefined ? '<span class="chip">유예·평가</span>' : g.ok ? '<span class="chip in">달성</span>' : '<span class="chip warn">미달</span>'}${g.d ? ` <span class="${g.d >= 0 ? 'pos' : 'neg'}">${g.d > 0 ? '+' : ''}${g.d}</span>` : ''}</td></tr>`).join('');
    return `<div class="card"><h2>${R.year} 시즌 리포트</h2><div class="small muted">${KO[U()]} ${R.rank}위 (${R.w}승 ${R.l}패 ${R.d}무)${R.champion ? ' · 우승 ' + (KO[R.champion] || '') : ''} · 이사회 신뢰도 ${f1(R.trust)} (${R.goalTrust >= 0 ? '+' : ''}${R.goalTrust})</div>
      <div class="grid"><div><h3 style="margin:8px 0 4px">시즌 목표 결과</h3><div class="tablewrap"><table><tbody>${gl}</tbody></table></div><h3 style="margin:10px 0 4px">우리 팀 활약</h3><div class="tablewrap"><table><tbody>${mine}</tbody></table></div></div>
      <div><h3 style="margin:8px 0 4px">시상</h3><div class="tablewrap"><table><tbody>${aw}</tbody></table></div>${gg ? `<details open style="margin-top:8px"><summary><b>골든글러브</b> (포지션별)</summary><div class="tablewrap"><table><tbody>${gg}</tbody></table></div></details>` : ''}</div></div></div>`;
  }
  /* ---------------- 훈련 방침 · 내가 키운 선수 ---------------- */
  /* ---------------- 스카우팅 ---------------- */
  const gradeRange = e => e.lo === e.hi ? e.lo : `${e.hi}~${e.lo}`, confCls = c => c === '높음' ? 'in' : c === '낮음' ? 'warn' : '';
  const UNSEEN = '<span class="chip" title="아직 우리 스카우트가 보지 않은 후보입니다. 공개된 정보는 언론 예상 순위뿐이라 능력 추정은 관찰해야 나옵니다(관심 목록에 올리면 매주 관찰).">🔍 미관찰</span>';
  const estChips = p => { const e = L.scoutEst(p); if (!e.seen) return UNSEEN; return `<span class="chip" title="현재 능력 추정 범위(관찰 ${e.n}회 · 추정 ${e.o} ± ${e.oSd}) — 3번 중 1번꼴로 실제 값이 범위 밖일 수 있음">현재 ${e.oLo}~${e.oHi}</span><span class="chip ${e.ceil >= 57 ? 'in' : ''}" title="성장 상한 추정 범위 ${e.cLo}~${e.cHi} — 실제 성장은 훈련·출장·부상으로 달라질 수 있음">상한 ${gradeRange(e)}</span><span class="chip ${confCls(e.conf)}" title="추정 오차 ±${e.ceilSd}">확신도 ${e.conf}</span>`; };
  /* 원석·거품 단서(공개 정보): 단서가 있다고 원석·거품이 확정은 아니다(일반 후보에도 붙는다). 관찰로 확인해야 한다 */
  const HINT = { late: ['야구 입문 늦음', '고교 때 야구를 시작해 경험이 짧습니다. 늦게 꽃피는 경우가 있습니다.'], conv: ['투수 전향 2년차', '야수에서 투수로 바꾼 지 얼마 안 됐습니다. 잠재력을 아직 다 보여 주지 못했을 수 있습니다.'], grow: ['체격 성장 중', '아직 키·체중이 자라는 중입니다. 힘이 붙으면 달라질 수 있습니다.'], done: ['완성형', '체격·기술이 이미 완성된 편입니다. 지금 모습이 거의 전부일 수 있습니다.'] };
  const styChip = s => { const st = L.scoutStyle(s); return `<span class="chip ${st.k === 'raw' ? 'in' : st.k === 'stat' ? 'warn' : ''}" title="${esc(st.desc)}">${esc(st.label)}</span>`; };
  /* 후보를 본 스카우트들의 의견(가상 스카우트의 말 · 각자 관찰값 기준) */
  function voicesHtml(p) {
    const v = L.scoutVoices(p); if (!v.length) return '';
    return `<div class="scv"><b>스카우트 의견</b>${v.map(x => `<div class="scvr ${x.stake ? 'stk' : ''}"><div class="row small" style="gap:6px"><b>${esc(x.name)}</b>${styChip({ sty: x.sty })}<span class="muted">관찰 ${x.n}회 · 자기 추정 상한 ${x.est}${x.rec ? ` · 확신 적중 ${x.rec.hit}/${x.rec.n}` : ''}</span></div><div class="scvq">${x.stake ? (x.stake === 'up' ? '🔥 ' : '🧊 ') : ''}“${esc(x.text)}”</div></div>`).join('')}<div class="small muted">스카우트는 게임 속 가상 인물입니다. 의견은 각자 관찰한 값만으로 말하며 성향(원석 감별형은 어린 후보를 후하게, 기록 중시형은 박하게)이 섞여 있습니다.</div></div>`;
  }
  const stakeChip = p => { const s0 = L.scoutStakes(p.id).filter(x => x.y === L.S.year); return s0.map(x => `<span class="chip ${x.kind === 'up' ? 'in' : 'bad'}" title="${esc(x.name)} 스카우트의 ${x.kind === 'up' ? '이름을 건 추천' : '거품 경고'}">${x.kind === 'up' ? '🔥 강력 추천' : '🧊 거품 경고'}</span>`).join(''); };
  const hintChip = p => p && p.hint && HINT[p.hint] ? `<span class="chip ${p.hint === 'done' ? 'warn' : 'in'}" title="${esc(HINT[p.hint][1] + ' (단서일 뿐 확실하지 않음 — 관찰로 확인)')}">${p.hint === 'done' ? '◆' : '◇'} ${HINT[p.hint][0]}</span>` : '';
  const progLabel = p => p.type === 'B' ? posName[p.pos] : (p.role === 'SP' ? '선발형' : '구원형');
  /* ---------------- 뎁스 차트: PC·태블릿 = 야구장 그림(시안 A) + '미래 전망' 탭(시안 B), 휴대폰 = 급한 순 카드(시안 C) ----------------
   * 모든 전망은 L.depthPlan()(지금 OVR + 화면에 보이는 스카우트 추정 상한, 계약·병역·은퇴 확률)으로 계산한 근사치(⚠). 후보는 스카우트 추정치만 쓴다. */
  const D_XY = { CF: [50, 2], LF: [17, 13], RF: [83, 13], SS: [33, 36], '2B': [67, 36], '3B': [15, 60], '1B': [85, 60], C: [50, 79], DH: [85, 86] };
  const dRisk = n => n >= 0.45 ? 'gap' : n >= 0.2 ? 'weak' : n > 0.05 ? 'avg' : 'good';
  const D_LV = { good: '여유', avg: '보통', weak: '약함', gap: '공백 위험' };
  /* 언론 예상 지명 순번(공개 기본 평가 기준) + 내 평가와 차이(저평가·고평가 주의). 드래프트 진행 중에는 표의 언론 순위(같은 공개 평가, 남은 후보 중)를 쓴다 */
  const mockChip = p => { const m = L.mockOf ? L.mockOf(p) : null; if (!m) return ''; const nx = p.pro && p.pro.cls === 2 ? '내년 ' : '';
    return `<span class="chip" title="${nx}언론 예상: 공개 기본 평가 ${m.rank}위 기준 — 구단들의 자체 평가는 다를 수 있음(⚠ 실제 지명과 다를 수 있음)">📰 ${nx}${m.label}</span>${m.val === 'under' ? `<span class="chip in" title="내 스카우트 평가 순위 ${m.my}위 vs 언론 ${m.rank}위 — 1.5라운드 이상 앞섬(⚠ 기준 설정)">💎 내 평가 ${m.myLabel} · 저평가</span>` : m.val === 'over' ? `<span class="chip warn" title="내 스카우트 평가 순위 ${m.my}위 vs 언론 ${m.rank}위 — 1.5라운드 이상 뒤짐">고평가 주의(내 평가 ${m.myLabel})</span>` : ''}`; };
  const depthChip = p => { if (!p || p.team !== 'DRAFT' || !L.depthFit || !L.scoutEst(p).seen) return ''; const f = L.depthFit(p); if (!f || !(f.kind === 'start' || f.hot)) return ''; return `<span class="chip ${f.hot ? 'in' : ''}" title="내 뎁스 차트 기준 — 스카우트 추정치로 계산한 전망(⚠ 실제 성장과 다를 수 있음)">🎯 ${esc(f.txt)}</span>`; };
  const dTags = (e, k) => { const p = e.p, t = []; if (k === 0 && p.team !== 'MIL' && !p.active) t.push('2군'); if (k === 0 && L.isInj(p)) t.push('부상'); if (e.tag) t.push(e.tag); return t; };
  const dTagHtml = t => t.map(x => `<span class="dtg ${/FA|입대|상무|복무|은퇴/.test(x) ? 'bad' : /재계약/.test(x) ? 'wn' : ''}">${esc(x)}</span>`).join('');
  function dLine(e, k, lab) {
    if (!e) return `<div class="dl"><span class="dk">${lab || ''}</span><span class="bad">비어 있음</span><span></span></div>`;
    return `<div class="dl"><span class="dk">${lab || ''}</span><span class="dnm">${esc(e.p.ko)} <small class="muted">${e.p.age + k}</small>${dTagHtml(dTags(e, k))}</span>${ovrChip(Math.round(e.o))}</div>`;
  }
  function dBox(s, plan) {
    const d = plan.years[0].d[s], rk = s === 'DH' ? 'avg' : dRisk(plan.risk[s].need), xy = D_XY[s];
    const flag = d.st && d.st.tag ? `<span class="bad small">⚠ ${esc(d.st.tag.replace(/\(.*$/, ''))}</span>` : s !== 'DH' && rk !== 'good' ? `<span class="small d-${rk}t">${D_LV[rk]}</span>` : '';
    return `<button class="dbox ${ui.dsel === s ? 'on' : ''}" style="left:${xy[0]}%;top:${xy[1]}%" ${s === 'DH' ? '' : `data-act="dSel" data-a="${s}"`} title="${posName[s]} — 누르면 오른쪽에 공백 분석·스카우트 추천"><div class="dbh"><b>${s} ${posName[s]}</b>${flag}</div>${dLine(d.st, 0)}${d.bk.slice(0, 1).map(e => dLine(e, 0)).join('')}${d.yg ? dLine(d.yg, 0, '유망') : ''}${s === 'DH' ? '' : `<i class="dbar d-${rk}" title="3년 공백 위험: ${D_LV[rk]}"></i>`}</button>`;
  }
  function dPitch(s, plan) {
    const y = plan.years[0], L0 = s === 'SP' ? y.d.SP.list : y.d.RP.list, rk = dRisk(plan.risk[s].need);
    const rows = (s === 'SP' ? [0, 1, 2, 3, 4] : L0.map((_, i) => i)).map(i => dLine(L0[i], 0, s === 'SP' ? String(i + 1) : '')).join('');
    return `<button class="card dpc ${ui.dsel === s ? 'on' : ''}" data-act="dSel" data-a="${s}"><div class="dbh"><b>${s === 'SP' ? '선발 로테이션' : '불펜'} <span class="muted small">능력순 · 평균 ${y.str[s]} (리그 ${plan.ref[s]})</span></b><span class="small d-${rk}t">${D_LV[rk]}</span></div>${rows}<i class="dbar d-${rk}"></i></button>`;
  }
  function dRecHtml(s, plan, n) {
    const recs = L.depthRecs(s, plan, n || 3);
    const list = recs.map(({ p, f, e, obs }) => { const w = L.scoutWatchList().find(x => x.id === p.id); return `<div class="drec click" data-act="scoutOpen" data-a="${p.id}"><div class="row" style="flex-wrap:nowrap"><b style="flex:1">${esc(p.ko)} <span class="muted small">${progLabel(p)} · ${p.age}세 · ${p.pro && p.pro.cls === 2 ? '내년 후보' : '올해 후보'}</span></b><span class="small">${obs ? `현재 ${e.oLo}~${e.oHi} → 상한 ${e.cLo}~${e.cHi}` : '🔍 미관찰'}</span></div><div class="small">🎯 ${esc(f.txt)} · ${obs ? `확신 ${e.conf}` : '<span class="wn">미관찰 — 언론 평가로 본 후보, 관찰 추천</span>'}${stakeChip(p)}${hintChip(p)}${w ? '' : ` <button class="sm" data-act="scoutWatchA" data-a="${p.id}" data-stop="1">관심 등록</button>`}</div></div>`; }).join('');
    return list || `<div class="small muted">이 자리에서 내 뎁스에 들어올 만한 후보가 아직 보이지 않습니다. FA·트레이드도 살펴보세요.</div>`;
  }
  function dPanel(s, plan, compact) {
    const r = plan.risk[s], rk = dRisk(r.need), fa = faOpen() || L.S.phase === 'offseason' ? L.depthFaFor(s) : [];
    return `<div class="dpanel"><h3 style="margin:0 0 4px">${s === 'SP' || s === 'RP' ? '' : s + ' '}${L.depthSlotKo(s)} — <span class="d-${rk}t">${D_LV[rk]}</span></h3><div class="small muted">${esc(L.depthWhy(s, plan) || '앞으로 3년 동안 리그 평균 이상 전력이 유지될 전망입니다.')}</div>
      <div class="dsub">스카우트 추천 · 드래프트 후보</div>${dRecHtml(s, plan, compact ? 1 : 3)}
      ${fa.length ? `<div class="dsub">FA 시장</div>${fa.map(p => `<div class="drec click" data-act="player" data-a="${p.id}"><div class="row"><b style="flex:1">${esc(p.ko)} <span class="muted small">${p.age}세</span></b>${ovrChip(L.ovr(p))}</div></div>`).join('')}` : ''}
      <div class="row" style="margin-top:8px;gap:6px"><button class="sm" data-act="go" data-a="scout">스카우트·드래프트</button><button class="sm" data-act="go" data-a="market">이적시장</button></div></div>`;
  }
  function dFuture(plan) {
    const cell = (y, s) => { const lv = y.lvl[s]; if (s === 'SP' || s === 'RP') { const l = s === 'SP' ? y.d.SP.list : y.d.RP.list; return `<td class="l dcell d-${lv}b"><b>평균 ${y.str[s]}</b><span class="dn2">${s === 'SP' ? `선발 ${l.length}명${l.length < 5 ? ' · <span class="bad">빈 자리</span>' : ''}` : `상위 ${Math.min(6, l.length)}명`}</span></td>`; }
      const st = y.d[s].st; return `<td class="l dcell d-${lv}b">${st ? `${esc(st.p.ko)} <small>${st.p.age + y.k}</small> ${ovrChip(Math.round(st.o))}${st.tag ? `<span class="dn2">${esc(st.tag)}</span>` : ''}` : '<b class="bad">공백</b>'}${(() => { const s0 = plan.years[0].d[s].st, l = s0 && y.k > 0 ? plan.lines.get(s0.p.id)[y.k] : null; return l && l.why ? `<span class="dn2">${esc(s0.p.ko)}: ${esc(l.why)}</span>` : ''; })()}</td>`; };
    const rows = plan.order.map((s, i) => { const r = plan.risk[s], rk = dRisk(r.need), recs = r.need > 0.05 ? L.depthRecs(s, plan, 2) : []; return `<tr><td class="n d-${rk}t"><b>${r.need > 0.05 ? i + 1 : '·'}</b></td><td class="l"><b>${s === 'SP' || s === 'RP' ? L.depthSlotKo(s) : s}</b></td>${plan.years.map(y => cell(y, s)).join('')}<td class="l small">${recs.map(x => `<button class="linkbtn" data-act="scoutOpen" data-a="${x.p.id}">${esc(x.p.ko)}</button> ${esc(x.f.txt)}`).join('<br>') || (r.need > 0.05 ? '<span class="muted">관찰한 후보 없음</span>' : '<span class="muted">여유</span>')}</td></tr>`; }).join('');
    return `<div class="card"><div class="tablewrap"><table class="dfut"><thead><tr><th>위험</th><th class="l">자리</th>${plan.years.map(y => `<th class="l">${y.Y}${y.k === 0 ? ' (올해)' : ''}</th>`).join('')}<th class="l">스카우트 추천</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="small muted" style="margin-top:6px">칸 색 = 그 해 자리 전력(리그 평균 대비: 초록 여유 · 회색 보통 · 노랑 약함 · 빨강 공백). FA 자격 예상·입대·은퇴 가능성으로 빠지는 선수는 그 해부터 뺍니다.</div></div>`;
  }
  function dCards(plan) {
    return plan.order.map(s => { const r = plan.risk[s], rk = dRisk(r.need), y = plan.years[0], rows = s === 'SP' ? y.d.SP.list.slice(0, 5).map((e, i) => dLine(e, 0, String(i + 1))).join('') : s === 'RP' ? y.d.RP.list.slice(0, 3).map(e => dLine(e, 0)).join('') : dLine(y.d[s].st, 0, '1') + y.d[s].bk.slice(0, 1).map(e => dLine(e, 0, '2')).join('') + (y.d[s].yg ? dLine(y.d[s].yg, 0, '유망') : '');
      return `<div class="dcard d-${rk}l"><div class="dbh"><b>${s === 'SP' || s === 'RP' ? L.depthSlotKo(s) : s + ' ' + L.depthSlotKo(s)}</b><span class="small d-${rk}t">${D_LV[rk]}</span></div>${rows}${r.need > 0.05 ? `<div class="dwhy small">${esc(L.depthWhy(s, plan))}</div><div class="dsub">스카우트 추천</div>${dRecHtml(s, plan, 1)}` : ''}</div>`; }).join('');
  }
  function screenDepth() {
    const plan = L.depthPlan(), tab = ui.dtab || 'now'; if (!ui.dsel || !plan.risk[ui.dsel]) ui.dsel = plan.order[0];
    const head = `<div class="card"><div class="row"><h2 style="margin:0">뎁스 차트</h2><span class="sp"></span><div class="tabs" role="tablist" aria-label="보기"><button role="tab" aria-selected="${tab === 'now'}" data-act="dTab" data-a="now">현재</button><button role="tab" aria-selected="${tab === 'fut'}" data-act="dTab" data-a="fut">미래 전망 (${plan.years[0].Y}~${plan.years[3].Y})</button></div></div>
      <div class="small muted" style="margin-top:6px">1군·2군 전체를 능력순으로 세운 자리별 순서입니다(실제 라인업과 다를 수 있음). 막대·색은 앞으로 3년 공백 위험. 미래 OVR은 나이별 평균 성장·노쇠와 스카우트 추정 상한으로 계산한 전망(⚠ 근사)이며, 후보 추천은 스카우트 추정치만 씁니다.</div></div>`;
    if (tab === 'fut') return head + dFuture(plan);
    const field = `<div class="dfield">${['CF', 'LF', 'RF', 'SS', '2B', '3B', '1B', 'C', 'DH'].map(s => dBox(s, plan)).join('')}</div><div class="dpit">${dPitch('SP', plan)}${dPitch('RP', plan)}</div>`;
    return head + `<div class="dwide"><div class="dgrid"><div>${field}</div><div class="card">${dPanel(ui.dsel, plan)}</div></div></div><div class="dnarrow">${dCards(plan)}</div>`;
  }
  function prospectRow(p, mode) {
    const e = L.scoutEst(p), w = L.scoutWatchList().find(x => x.id === p.id);
    return `<div class="pli" data-act="scoutOpen" data-a="${p.id}"><div class="pl-main"><div class="pl-top"><b>${esc(p.ko)}</b> <span class="muted small">${progLabel(p)} · ${p.age}세 · ${esc(p.pro ? p.pro.school : '')}</span></div><div class="small">${p.pro && p.pro.unl ? '<span class="chip ks" title="공개 명단에 없는 후보 — 우리 지역 스카우트가 찾음(언론 예상 없음)">명단 밖</span>' : ''}${mockChip(p)}${estChips(p)}${hintChip(p)}${stakeChip(p)}${depthChip(p)}</div><div class="small muted">${e.seen ? `관찰 ${e.n}회 · 현재 ${e.oLo}~${e.oHi} · 상한 ${e.cLo}~${e.cHi}` : '미관찰 — 언론 예상 순위만 공개'}</div></div><div class="pl-r" data-stop="1"><button class="sm ${w ? 'primary' : ''}" data-act="scoutWatchA" data-a="${p.id}">${w ? '관심 ✓' : '관심'}</button>${w ? `<button class="sm ${w.star ? 'primary' : ''}" data-act="scoutStarA" data-a="${p.id}" aria-label="우선 관찰">${w.star ? '★' : '☆'}</button>` : ''}</div></div>`;
  }
  /* 스카우트 전문 분야·평가 항목 능력(툴·성장·성격). 필드가 없는 기존 스카우트는 표시하지 않는다 */
  const skillLine = s => s.tool === undefined ? '' : `<div class="small" style="margin-top:2px">${s.spec && s.spec !== '-' ? `<span class="chip in">${s.spec === 'P' ? '투수' : '타자'} 전문</span> ` : '<span class="chip">균형형</span> '}툴 평가 <b>${s.tool}</b>(${L.coachGrade(s.tool)}) · 성장 평가 <b>${s.proj}</b>(${L.coachGrade(s.proj)}) · 성격 파악 <b>${s.char}</b>(${L.coachGrade(s.char)})</div>`;
  /* 스카우트 적중률(드래프트 종료 시 정산): 스카우트별 평균 오차·편향과 시즌별 내 추정 정확도 */
  function scoutHistCard() {
    const h = L.scoutHistory(); if (!h.list.length && !h.years.length) return `<div class="card"><h2>스카우트 적중률</h2><div class="small muted">드래프트가 끝나면 스카우트가 관찰한 후보의 추정이 실제 정점과 얼마나 가까웠는지 정산됩니다(평균 오차 ≤7 우수 · ≤10 보통 · 초과 미흡 ⚠ 기준 가정). 개별 후보의 실제 값은 공개하지 않습니다.</div></div>`;
    const cc = g => g === '우수' ? 'in' : g === '보통' ? '' : 'bad';
    return `<div class="card"><h2>스카우트 적중률</h2><div class="small muted">드래프트 종료 때 후보의 실제 성장 상한과 비교해 정산한 평균 오차(절댓값)입니다. 편향 +는 과대평가, −는 과소평가 경향이며, 같은 스카우트가 여러 번 봐도 편향은 줄지 않습니다.</div>
      ${h.list.length ? `<div class="tablewrap"><table><thead><tr><th class="l">스카우트</th><th>후보</th><th>평균 오차</th><th>편향</th><th>등급</th><th title="이름을 건 추천·거품 경고(3년 뒤 정산)">확신 적중</th><th class="l">최근</th></tr></thead><tbody>${h.list.map(x => `<tr><td class="l"><b>${esc(x.name)}</b> ${x.active ? '' : '<span class="muted small">(이전)</span>'}</td><td class="n">${x.n}명</td><td class="n">${x.err === null ? '-' : x.err}</td><td class="n">${x.bias === null ? '-' : (x.bias > 0 ? '+' : '') + x.bias}</td><td><span class="chip ${cc(x.grade)}">${x.grade}</span></td><td class="n">${x.stk ? `${x.stk.hit}/${x.stk.n}` : '-'}</td><td class="l small muted">${x.years.map(y => `${y.y} ${y.err}`).join(' · ')}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${h.years.length ? `<div class="small" style="margin-top:6px"><b>내 추정(관찰 반영) 정확도</b> ${h.years.map(y => `${y.y}: ${y.err === null ? '관찰 없음' : '오차 ' + y.err + ' · 후보 ' + y.n + '명'}`).join(' · ')}</div>` : ''}</div>`;
  }
  /* 접이식 묶음(고급 설정·분석 등): 열림 상태는 ui.fold와 이 기기에 저장 */
  const foldOpen = (k, def) => k in ui.fold ? ui.fold[k] : pref('fold_' + k, def ? '1' : '0') === '1';
  /* 밝은 촘촘형 공용 조각: 붙은 버튼 묶음(tseg)·접히는 묶음 머리줄(grpHead). items = [data-a, 글자, 설명?] */
  const tseg = (items, act, cur, attr, aria) => `<div class="tseg" role="${attr === 'aria-selected' ? 'tablist' : 'group'}" aria-label="${aria}">${items.map(x => `<button ${attr === 'aria-selected' ? 'role="tab" ' : ''}${attr}="${cur === x[0]}" data-act="${act}" data-a="${x[0]}"${x[2] ? ` title="${x[2]}"` : ''}>${x[1]}</button>`).join('')}</div>`;
  const grpHead = (k, nm, sum, cols, op) => `<tr class="grp" data-act="rgFold" data-a="${k}" data-open="${op ? 1 : 0}" aria-expanded="${op}"><td class="l" colspan="${cols}"><span class="gar">${op ? '▾' : '▸'}</span> <b>${nm}</b> <span class="muted">${sum}</span></td></tr>`;
  const foldGroup = (key, title, summary, inner, def) => inner ? `<details class="foldgroup" data-fold="${key}" ${foldOpen(key, def) ? 'open' : ''}><summary><b>${title}</b>${summary ? ` <span class="muted small">${summary}</span>` : ''}</summary><div class="foldbody">${inner}</div></details>` : '';
  /* ---------------- 정기 보고서 · 자동 스카우팅 ---------------- */
  const rptSelect = kind => `<select data-sel="rpt${kind}" aria-label="${kind === 'scout' ? '스카우트' : '훈련'} 보고 주기">${L.reportOptions().map(n => `<option value="${n}" ${L.reportCfg()[kind] === n ? 'selected' : ''}>${n ? n + '일마다' : '받지 않음'}</option>`).join('')}</select>`;
  function reportsCard() {
    const rs = L.reports(), un = L.reportsUnread(); if (!rs.length) return '';
    return `<div class="card"><div class="row"><h2 style="margin:0">보고서</h2>${un ? `<span class="chip warn">새 보고서 ${un}</span>` : ''}<span class="sp"></span>${un ? '<button class="sm" data-act="rptReadAll">모두 읽음</button>' : ''}</div>
      ${rs.slice(0, 4).map(r => `<details class="small" style="margin-top:6px" ${r.unread ? 'open' : ''}><summary data-act="rptRead" data-a="${r.id}"><b>${r.kind === 'scout' ? '스카우트' : '훈련'}</b> <span class="muted">${L.dateStr(r.d)}</span> — ${esc(r.title)} ${r.unread ? '<span class="chip in">NEW</span>' : ''}</summary>${r.lines.map(l => `<div style="margin:2px 0 0 12px">• ${esc(l)}</div>`).join('')}</details>`).join('')}
      <div class="small muted" style="margin-top:6px">보고 주기는 스카우팅·훈련 화면에서 정합니다. 지난 보고서는 최대 30건 보관되며 소식 화면에서 다시 볼 수 있습니다(새 보고서가 있으면 홈에도 표시).</div></div>`;
  }
  function scoutAutoCard() {
    const A = L.scoutAuto(), st = L.scoutAutoStatus(), cats = ['high', 'univ', 'foreign', 'aq'];
    const hint = !A.on && L.scouts().length ? '<div class="small" style="margin:4px 0"><span class="chip warn">추천</span> 스카우트가 있는데 자동 스카우팅이 꺼져 있습니다. 켜면 관심 목록을 일일이 관리하지 않아도 됩니다.</div>' : '';
    return `<div class="card"><div class="row"><h2 style="margin:0">자동 스카우팅</h2><span class="sp"></span><label class="row small" style="gap:6px"><input type="checkbox" data-act="scAutoOn" ${A.on ? 'checked' : ''}><b>${A.on ? '사용 중' : '사용 안 함'}</b></label></div>
      ${hint}<div class="small muted" style="margin:4px 0">켜면 관심 목록과 상관없이 아래 분류의 전체 후보를 매주 관찰합니다. 성장 상한이 높게 보이면서 아직 불확실한 후보부터 보고, 추정이 <b>목표 확신도</b>에 도달하면 완료로 보고 자동으로 다음 후보로 넘어갑니다(스카우트끼리 같은 후보를 겹쳐 보지 않게 분산, 담당이 있는 스카우트는 담당 범위만). 관심 목록·★ 후보는 우선순위가 높습니다. 정규시즌 중 매주 진행됩니다.</div>
      <div class="chips wrap">${cats.map(c => `<label class="row small" style="gap:4px;margin-right:8px"><input type="checkbox" data-act="scAutoCat" data-a="${c}" ${A.cats[c] ? 'checked' : ''}>${esc(L.scoutCatName(c))} <span class="muted">${st.cats[c].done}/${st.cats[c].n}</span></label>`).join('')}<label class="row small" style="gap:4px"><input type="checkbox" data-act="scAutoNext" ${A.next ? 'checked' : ''}>내년 드래프트 후보 포함</label></div>
      <div class="row small" style="gap:6px;margin-top:6px">목표 확신도 <button class="sm ${A.target === 'mid' ? 'primary' : ''}" data-act="scAutoTarget" data-a="mid" title="국내 상한 ±오차 < 9 · 해외 능력 ±오차 < 4.2 (스카우트 1~2회 관찰)">보통 이상</button><button class="sm ${A.target === 'high' ? 'primary' : ''}" data-act="scAutoTarget" data-a="high" title="국내 상한 ±오차 < 7 · 해외 능력 ±오차 < 3.4 (여러 번 또는 여러 스카우트)">높음</button><span class="muted">대상 ${st.total}명 중 완료 ${st.done}명</span></div>
      <div class="row small" style="gap:6px;margin-top:6px">보고서 ${rptSelect('scout')}<button class="sm" data-act="rptNow" data-a="scout">지금 받기</button></div></div>`;
  }
  /* 지역 스카우팅(지도형): 권역 타일(색 = 파악도) + 선택 권역 상세(담당·인맥·후보·배정·집중 방문). 못 찾은 명단 밖 후보는 수도 보여주지 않는다 */
  const stars = n => '★'.repeat(n) + '<span class="rg-off">' + '★'.repeat(4 - n) + '</span>';
  function regionMapCard() {
    const S = L.S, b = L.regionBoard(), scs = L.scouts(), d = L.dr(), dd = L.draftDayIdx ? L.draftDayIdx() : null;
    const def = (b.rows.find(r => r.scouts.length) || b.rows.find(r => r.home) || b.rows[0]).k, sel = ui.rgSel || def;
    const left = S.phase === 'regular' && dd !== null && !(d && d.y === S.year) ? Math.max(0, dd - S.day) : null;
    const tile = r => `<button class="rg-t ${r.scouts.length ? 'on' : ''} ${sel === r.k ? 'sel' : ''}" style="grid-area:${r.k};--f:${(r.scouts.length ? 0.25 + 0.75 * r.fam / 100 : 0).toFixed(2)}" data-act="rgSel" data-a="${r.k}"><span class="rg-n">${esc(r.n)}${r.home ? ' <i>연고</i>' : ''}</span><b class="rg-c">${r.pub}${r.found ? ` <em>+${r.found}</em>` : ''}</b><span class="rg-s">${r.scouts.length ? r.scouts.map(s => `👤 ${esc(s.name)} ${'★'.repeat(s.net)}`).join(' · ') + ` · 파악 ${r.fam}%` : `담당 없음${r.fam ? ` · 파악 ${r.fam}%` : ''}`}</span></button>`;
    const tUn = `<button class="rg-t gray ${sel === 'univ' ? 'sel' : ''}" style="grid-area:univ" data-act="rgSel" data-a="univ"><span class="rg-n">대학</span><b class="rg-c">${b.univ.n}</b><span class="rg-s">권역과 별도 · 전국 스카우트 ${b.univ.scouts.length}명</span></button>`;
    const tAb = `<button class="rg-t gray ${sel === 'abroad' ? 'sel' : ''}" style="grid-area:abroad" data-act="rgSel" data-a="abroad"><span class="rg-n">해외</span><b class="rg-c">${b.abroad.n}</b><span class="rg-s">${b.abroad.scouts.length ? '전국·해외 담당 ' + b.abroad.scouts.length + '명' : '담당 없음'}</span></button>`;
    let side;
    if (sel === 'univ' || sel === 'abroad') {
      const x = b[sel]; side = `<h3>${sel === 'univ' ? '대학' : '해외'}</h3><div class="small">${sel === 'univ' ? `대학 후보 ${x.n}명 — 권역을 맡지 않은 스카우트(전국·대학 담당)가 관찰합니다.` : `외국인·아시아쿼터 후보 ${x.n}명 — 권역을 맡지 않은 스카우트(전국·해외 담당)가 관찰합니다.`}</div><div class="small muted" style="margin-top:6px">관찰 중: ${x.scouts.length ? x.scouts.map(esc).join(', ') : '없음'}</div>${sel === 'abroad' ? `<div style="margin-top:10px"><button class="sm" data-act="foldOpenGo" data-a="sc_foreign">해외 후보군 보기</button></div>` : `<div style="margin-top:10px"><button class="sm" data-act="rgPool" data-a="univ">대학 후보 보기</button></div>`}`;
    } else {
      const r = b.rows.find(x => x.k === sel), cands = r.cands.slice().sort((a, c) => L.userScore(c) - L.userScore(a)).slice(0, 8);
      const rowsH = cands.map(p => { const br = L.scoutBrief(p), v = br && br.verdict; return `<tr class="click" data-act="scoutOpen" data-a="${p.id}"><td class="l"><b>${esc(p.ko)}</b>${p.pro.unl ? ' <span class="chip ks">명단 밖</span>' : ''}${p.pro.cls === 2 ? ' <span class="chip">내년</span>' : ''}</td><td class="l small">${esc(p.pro.school)}</td><td class="l small">${v ? esc(v.t) : '—'}</td></tr>`; }).join('');
      const assign = scs.map(s => { const on = s.reg === r.k; return `<button class="sm ${on ? 'primary' : ''}" data-act="rgAssign" data-a="${s.id}:${on ? '' : r.k}" title="이 권역 인맥 ${L.scoutNet(s, r.k)}/4${s.reg && !on ? ' · 현재 ' + L.regionName(s.reg) : ''}">${on ? '✓ ' : ''}${esc(s.name)} ${'★'.repeat(L.scoutNet(s, r.k))}</button>`; }).join('');
      const swErr = L.regionSweepOk(r.k);
      side = `<div class="row"><h3 style="margin:0">${esc(r.n)}</h3><span class="sp"></span><span class="small muted">${r.scouts.length ? r.scouts.map(s => `${esc(s.name)} 인맥 ${stars(s.net)}`).join(' · ') : '담당 없음'}</span></div>
        <div class="small" style="margin-top:4px">공개 명단 ${r.pub}명${r.found ? ` + <b>우리가 찾은 후보 ${r.found}명</b>` : ''} · 학교 ${r.schools.length}곳${r.home ? ' · 우리 연고 권역' : ''}</div>
        <div class="rg-bar"><i style="width:${r.fam}%"></i></div><div class="small muted">지역 파악도 ${r.fam}% — 높을수록 공개 명단 밖 후보를 먼저 찾고, 이 권역 후보의 관찰 오차가 줄어듭니다${r.wk ? ` · 올해 ${r.wk}주 담당` : ''}</div>
        ${rowsH ? `<div class="tablewrap" style="margin-top:6px"><table><thead><tr><th class="l">후보</th><th class="l">학교</th><th class="l">평가</th></tr></thead><tbody>${rowsH}</tbody></table></div>` : '<div class="small muted" style="margin-top:6px">표시할 후보가 없습니다.</div>'}
        <div class="small" style="margin-top:8px"><b>담당 맡기기</b> <span class="muted">(★ = 이 권역 인맥 · 권역을 맡으면 그 권역 고교 후보만 관찰)</span></div><div class="chips wrap" style="margin-top:4px">${assign || '<span class="small muted">고용한 스카우트가 없습니다.</span>'}</div>
        <div class="row" style="margin-top:8px;gap:6px"><button class="sm ${swErr ? '' : 'primary'}" data-act="rgSweep" data-a="${r.k}" ${swErr ? `disabled title="${esc(swErr)}"` : ''}>이번 주 집중 방문 (${L.regionSweepCost()}억)</button><button class="sm" data-act="rgPool" data-a="${r.k}">후보 전체 보기</button></div>${swErr && r.scouts.length ? `<div class="small muted">${esc(swErr)}</div>` : ''}`;
    }
    const nw = (S.news || []).find(x => /지역 스카우트 보고|집중 방문\(|드래프트 결산: 공개 명단/.test(x.text));
    return `<div class="card rgmap"><div class="rg-hd"><h2>지역 스카우팅</h2><div class="small">${S.year} 드래프트 후보 · 스카우트 ${scs.length}명${left !== null ? ` · 드래프트(${L.dateStr(dd)})까지 ${left}일` : d && d.y === S.year ? ' · 올해 드래프트 진행·종료' : ''}</div></div>
      <div class="small muted" style="margin:10px 16px">색이 진할수록 우리 구단이 잘 아는 권역(담당 스카우트 인맥 × 담당 기간). 숫자 = 공개 명단 후보 <em class="rg-em">+우리가 찾은 명단 밖 후보</em>. 명단 밖 후보는 그 권역을 맡은 스카우트만 찾을 수 있고, 다른 구단도 저마다 아는 후보만 지명합니다.${b.open ? '' : ' <b>발견·집중 방문은 드래프트 전 정규시즌에만 합니다.</b>'}</div>
      <div class="rg-body"><div class="rg-grid">${b.rows.map(tile).join('')}${tUn}${tAb}</div><div class="rg-side">${side}</div></div>
      ${nw ? `<div class="rg-news">📣 ${nw.year === S.year && nw.day ? L.dateStr(nw.day) + ' · ' : nw.year + ' · '}${esc(nw.text)}</div>` : ''}</div>`;
  }
  function screenScout() {
    const S = L.S, pr = L.ensureProspects(), scouts = L.scouts(), watch = L.scoutWatchList(), lim = L.scoutLimit();
    const cls = ui.scC || 1, all = cls === 2 ? L.prospectList2() : L.prospectList(), f = ui.scF || 'all', sk = ui.scS || 'score';
    const flt = { all: () => true, B: p => p.type === 'B', SP: p => p.type === 'P' && p.role === 'SP', RP: p => p.type === 'P' && p.role !== 'SP', univ: p => p.pro && p.pro.univ, rg: p => L.regionOf(p) === ui.scRg, unl: p => p.pro && p.pro.unl, hs: p => p.pro && !p.pro.univ, hint: p => !!p.hint, under: p => { const m = L.mockOf(p); return !!(m && m.val === 'under'); }, need: p => { const f = L.depthFit ? L.depthFit(p) : null; return !!(f && f.hot); }, watch: p => watch.some(w => w.id === p.id) };
    const rows = all.filter(flt[f] || flt.all).map(p => ({ p, e: L.scoutEst(p) })).sort((a, b) => sk === 'unc' ? b.e.ceilSd - a.e.ceilSd : sk === 'age' ? a.p.age - b.p.age : b.e.score - a.e.score).slice(0, 60);
    const weekly = scouts.reduce((a, s) => a + L.scoutCap(s), 0), season = S.phase === 'regular', mkt = S.scoutMkt || [];
    const scRow = s => `<div class="slotrow"><div class="row" style="flex-wrap:nowrap"><div style="flex:1;min-width:0"><b>${esc(s.name)}</b> <span class="muted small">${s.age}세</span> ${styChip(s)}</div><span class="small muted">연봉 ${s.salary}억</span><button class="sm" data-act="scoutFireA" data-a="${s.id}">해임</button></div><div class="small">고교 <b>${s.high}</b>(${L.coachGrade(s.high)}) · 대학 <b>${s.univ}</b>(${L.coachGrade(s.univ)}) · 해외 <b>${s.abroad === undefined ? 45 : s.abroad}</b> · 주 ${L.scoutCap(s)}건 관찰${s.ex ? ' · <span class="chip in">은퇴 선수 출신</span>' : ''}</div><details class="foldmini" data-fold="scrow_${s.id}" ${foldOpen('scrow_' + s.id, !L.scoutAuto().on) ? 'open' : ''}><summary class="small muted">담당 · 세부 능력 (${s.reg ? esc(L.regionName(s.reg)) + ' 권역' : esc(L.scoutFocusLabel(s.focus))})</summary>${skillLine(s)}<div class="chips wrap" style="margin-top:4px"><span class="small muted" style="align-self:center">담당</span>${L.scoutFocusKeys().map(k => `<button class="sm ${(s.focus || 'auto') === k ? 'primary' : ''}" data-act="scoutFocusA" data-a="${s.id}:${k}">${esc(L.scoutFocusLabel(k))}</button>`).join('')}</div></details></div>`;
    const mkRow = c => `<div class="slotrow"><div class="row" style="flex-wrap:nowrap"><div style="flex:1;min-width:0"><b>${esc(c.name)}</b> <span class="muted small">${c.age}세</span> ${styChip(c)}</div><span class="small muted">연봉 ${c.salary}억</span><button class="sm primary" data-act="scoutHireA" data-a="${c.id}" ${scouts.length >= lim ? 'disabled' : ''}>영입</button></div><div class="small">고교 <b>${c.high}</b>(${L.coachGrade(c.high)}) · 대학 <b>${c.univ}</b>(${L.coachGrade(c.univ)}) · 해외 <b>${c.abroad === undefined ? 45 : c.abroad}</b>${c.ex ? ` · <span class="chip in">우리 구단 은퇴 선수(근속 ${c.tn || '-'}년)</span>` : ''}</div>${skillLine(c)}</div>`;
    const chips = [['all', '전체'], ['B', '타자'], ['SP', '선발형'], ['RP', '구원형'], ['hs', '고교'], ['univ', '대학'], ['hint', '단서 있음'], ['unl', '명단 밖'], ['under', '💎 저평가'], ['need', '🎯 공백 자리'], ['watch', '관심']].map(([k, t]) => `<button class="sm" aria-pressed="${f === k}" data-act="scoutFilter" data-a="${k}">${t}</button>`).join('');
    const sorts = [['score', '스카우트 점수'], ['unc', '불확실한 순'], ['age', '어린 순']].map(([k, t]) => `<button class="sm ${sk === k ? 'primary' : ''}" data-act="scoutSort" data-a="${k}">${t}</button>`).join('');
    const log = (S.scoutLog || []).slice(0, 5);
    return `<div class="card"><div class="row"><h2 style="margin:0">스카우팅</h2><span class="sp"></span><span class="small muted">${cls === 2 ? S.year + 1 : S.year} 드래프트 후보 ${all.length}명(가상 선수)</span></div>
      <div class="kpis"><div class="kpi"><div class="l">스카우트</div><div class="v">${scouts.length}/${lim}</div></div><div class="kpi"><div class="l">주간 관찰</div><div class="v">${weekly}건</div></div><div class="kpi"><div class="l">관심 목록</div><div class="v">${watch.length}명</div></div></div>
      <div class="small muted" style="margin-top:6px">스카우트를 고용하고 관심 목록에 후보를 올리면 시즌 중 매주 관찰해 성장 상한 추정의 오차가 줄어듭니다. 스카우트마다 전문 분야(투수·타자)와 평가 항목 능력(툴·성장·성격)이 다르고, 담당(고교·대학·투수·타자·해외 전담)을 지정하면 그 후보만 맡아 관찰합니다(모두 '자동'이면 전체를 돌아가며 관찰). 같은 스카우트가 여러 번 봐도 오차에는 바닥이 있고, 스카우트가 여러 명일수록 더 정확해집니다. 진짜 능력은 바뀌지 않으며 추정만 정교해집니다. 후보는 이 게임이 만든 가상 선수입니다.${season ? '' : ' 관찰은 정규시즌 중에만 진행됩니다.'}</div></div>
      ${scoutAutoCard()}
      ${regionMapCard()}

      <div class="card"><div class="row"><h2 style="margin:0">스카우트 조직</h2><span class="sp"></span><span class="small muted">연봉은 팀 보수에 포함</span></div>${scouts.length ? scouts.map(scRow).join('') : '<div class="small muted">고용한 스카우트가 없습니다. 아래 후보에서 영입하세요.</div>'}
        <div class="small" style="margin-top:8px"><b>영입 후보</b></div>${mkt.length ? mkt.map(mkRow).join('') : '<div class="small muted">영입 가능한 후보가 없습니다.</div>'}</div>
      ${foldGroup('sc_pool', '관심 목록 · 후보 풀', `관심 ${watch.length}명 · 후보 ${all.length}명${L.scoutAuto().on ? ' · 자동 스카우팅이 전체를 돌려 봅니다' : ''}`, `      <div class="card"><div class="row"><h2 style="margin:0">관심 목록</h2><span class="sp"></span><button class="sm" data-act="scoutAuto">추천으로 채우기</button></div><div class="small muted">★ 표시한 후보는 두 배로 관찰합니다. 최대 24명.</div>
        ${watch.length ? `<div class="plist">${watch.map(w => prospectRow(P(w.id))).join('')}</div>` : '<div class="small muted" style="margin-top:6px">관심 후보가 없습니다. "추천으로 채우기"는 상한이 높게 보이면서 아직 불확실한 후보를 올립니다.</div>'}
        ${log.length ? `<div class="small muted" style="margin-top:8px">최근 관찰: ${log.map(x => `${L.dateStr(x.d)} ${x.n}건`).join(' · ')}</div>` : ''}</div>
      <div class="card"><div class="row"><h2 style="margin:0">후보 풀</h2><span class="sp"></span><span class="small muted">${rows.length}명 표시</span></div><div class="chips wrap"><button class="sm ${cls === 1 ? 'primary' : ''}" data-act="scoutCls" data-a="1">${S.year} 드래프트</button><button class="sm ${cls === 2 ? 'primary' : ''}" data-act="scoutCls" data-a="2">${S.year + 1} 드래프트(내년)</button></div>${cls === 2 ? '<div class="small muted">내년 후보는 더 어려서 관찰 잡음이 25% 큽니다. 나이는 지명 시점 기준입니다.</div>' : ''}<div class="chips wrap">${chips}</div><div class="row small" style="gap:6px">정렬 ${sorts}</div><div class="plist">${rows.map(x => prospectRow(x.p)).join('') || '<div class="small muted">해당하는 후보가 없습니다.</div>'}</div></div>
`, !L.scoutAuto().on)}
      ${foldGroup('sc_foreign', '해외 후보군(외국인·아시아쿼터)', `${L.foreignPoolList().length}명`, foreignCard(), false)}
      ${foldGroup('sc_ana', '적중률 · 구단별 스카우트 수준', `${L.scoutHistory().list.length ? '스카우트 ' + L.scoutHistory().list.length + '명 정산' : '정산 전'}`, `${scoutHistCard()}      <div class="card"><h2>구단별 스카우트 수준</h2><div class="small muted">재정이 큰 구단일수록 스카우트가 정확해 AI의 지명 추정이 진짜 값에 5~35% 가까워집니다(재정 순위 기반 추정). 내 구단은 위에서 고용한 스카우트와 관찰로 오차를 줄입니다.</div>${L.scoutRanking().map(x => `<div class="row small" style="margin-top:4px">${teamTag(x.t)}<span class="sp"></span>${x.q === null ? '<span class="chip in">내 구단</span>' : `<div class="gauge ${x.q >= 0.25 ? 'good' : x.q >= 0.15 ? 'mid' : 'low'}"><span class="gbar"><i style="width:${Math.round(x.q / 0.35 * 100)}%"></i></span><span class="gtxt">${x.q >= 0.25 ? '상' : x.q >= 0.15 ? '중' : '하'}</span></div>`}</div>`).join('')}</div>`, false)}`;
  }
  function foreignRow(p) {
    const e = L.fEst(p), w = L.foreignWatchList().find(x => x.id === p.id);
    return `<div class="pli" data-act="scoutOpen" data-a="${p.id}"><div class="pl-main"><div class="pl-top"><b>${esc(p.ko)}</b> <span class="muted small">${p.aq ? '아시아쿼터' : '일반 외국인'} · ${p.type === 'P' ? (p.role === 'SP' ? '선발형' : '구원형') : posName[p.pos]} · ${p.age}세</span></div><div class="small">${ovrChip(Math.max(20, Math.min(80, Math.round(e.o))))}<span class="chip">±${e.sd}</span><span class="chip ${confCls(e.conf)}">확신도 ${e.conf}</span></div><div class="small muted">관찰 ${e.n}회</div></div><div class="pl-r" data-stop="1"><button class="sm ${w ? 'primary' : ''}" data-act="foreignWatchA" data-a="${p.id}">${w ? '관심 ✓' : '관심'}</button>${w ? `<button class="sm ${w.star ? 'primary' : ''}" data-act="foreignStarA" data-a="${p.id}" aria-label="우선 관찰">${w.star ? '★' : '☆'}</button>` : ''}</div></div>`;
  }
  function foreignCard() {
    const S = L.S, all = L.foreignPoolList(), f = ui.fF || 'all', fw = L.foreignWatchList(), cap = L.scouts().reduce((x, s) => x + L.scoutFCap(s), 0);
    const flt = { all: () => true, G: p => !p.aq, A: p => p.aq, P: p => p.type === 'P', B: p => p.type === 'B', watch: p => fw.some(w => w.id === p.id) };
    const rows = all.filter(flt[f] || flt.all).map(p => ({ p, e: L.fEst(p) })).sort((a, b) => b.e.o - a.e.o), shown = rows.slice(0, 40), out = L.foreignOut();
    const chips = [['all', '전체'], ['G', '일반 외국인'], ['A', '아시아쿼터'], ['P', '투수'], ['B', '타자'], ['watch', '관심']].map(([k, t]) => `<button class="sm" aria-pressed="${f === k}" data-act="foreignFilter" data-a="${k}">${t}</button>`).join('');
    return `<div class="card"><div class="row"><h2 style="margin:0">해외 후보군</h2><span class="sp"></span><button class="sm" data-act="foreignAuto">추천으로 채우기</button></div>
      <div class="small muted" style="margin:4px 0">${S.year} 시즌이 끝나면 외국인 선수 시장(일반 외국인·아시아쿼터)에 나올 가상 후보입니다. 해외 능력이 높은 스카우트가 매주 관찰하면 능력 추정의 오차가 줄고(스카우트의 해외 능력에 따라 주 1~3건), 시장에서 협상할 때 진짜 가치를 미리 알 수 있습니다. 관심 목록은 8명까지, ★는 2배로 관찰합니다. 관심 ${fw.length}명 · 주간 관찰 ${cap}건</div>
      ${all.length ? `<div class="chips wrap">${chips}</div><div class="small muted" style="margin-top:4px">실질 영입 후보 ${all.length}명 중 ${shown.length}명 표시(추정 능력 순) · 관찰·협상 대상으로 올라오지 못한 1차 모수 ${out.rows.length}명 포함 총 ${out.total}명</div><div class="plist">${shown.map(x => foreignRow(x.p)).join('') || '<div class="small muted">해당하는 후보가 없습니다.</div>'}</div><details style="margin-top:8px"><summary class="small">시장에서 빠진 선수 ${out.rows.length}명 보기</summary><div class="small muted" style="margin:4px 0">관찰 대상이었지만 신규 상한(일반 100만$·아시아쿼터 20만$)이나 자격 때문에 협상 테이블에 올라오지 못한 선수입니다(가상 선수 · ⚠ 비율은 가정).</div>${Object.entries(out.by).map(([k, v]) => `<div class="small">${esc(k)} <b>${v}명</b></div>`).join('')}<div class="small muted" style="margin-top:4px">예: ${out.rows.slice(0, 6).map(x => `${esc(x.name)}(${esc(x.lg)})`).join(' · ')}</div></details>` : '<div class="small muted">후보군이 시장에 합류했습니다. 이적시장 ▸ FA ▸ 외국인·아시아쿼터에서 조사하고 협상하세요.</div>'}</div>`;
  }
  function foreignSheet(p) {
    const e = L.fEst(p), rp = L.fReport(p), w = L.foreignWatchList().find(x => x.id === p.id), sc = L.scouts();
    return `<div class="sheet-bg" data-act="scoutClose"><div class="sheet" data-stop="1" role="dialog" aria-label="해외 후보 리포트"><div class="grabber"></div>
      <h2>${esc(p.ko)} <span class="muted small">${p.aq ? '아시아쿼터' : '일반 외국인'} · ${p.type === 'P' ? (p.role === 'SP' ? '선발형' : '구원형') : posName[p.pos]} · ${p.age}세</span></h2><div class="small muted">KBO 기록이 없는 가상 후보 · 시즌이 끝나면 외국인 선수 시장에 합류</div>
      <div class="kpis" style="margin-top:8px"><div class="kpi"><div class="l">능력 추정</div><div class="v">${Math.round(e.o)}</div><div class="small muted">± ${e.sd}</div></div><div class="kpi"><div class="l">확신도</div><div class="v"><span class="chip ${confCls(e.conf)}">${e.conf}</span></div><div class="small muted">관찰 ${e.n}회</div></div></div>
      ${rp ? `<div style="margin-top:8px"><b class="small">세부 능력(추정)</b> <span class="sub">${Object.entries(rp.sub).map(([k, v]) => `<span>${k} <b>${v}</b></span>`).join('')}</span><div class="small muted">관찰이 쌓일수록 정확해집니다(±${rp.sd}).</div></div>` : '<div class="small muted" style="margin-top:8px">관찰이 1회 이상 쌓이면 세부 능력 추정이 공개됩니다.</div>'}
      <div class="chips wrap" style="margin-top:8px">${sc.length ? sc.map(s => { const done = p.fsc && p.fsc.by[s.id] && p.fsc.by[s.id].manual; return `<button class="sm" data-act="scoutFor" data-a="${p.id}:${s.id}" ${done ? 'disabled' : ''} title="집중 조사 ${L.scoutProbeCost()}억 · 해외 ${s.abroad === undefined ? 45 : s.abroad}">${esc(s.name)} 집중 조사${done ? ' ✓' : ` (${L.scoutProbeCost()}억)`}</button>`; }).join('') : '<span class="small muted">스카우트를 고용하면 집중 조사를 할 수 있습니다.</span>'}</div>
      <div class="row" style="margin-top:10px"><button class="sm ${w ? 'primary' : ''}" data-act="foreignWatchA" data-a="${p.id}">${w ? '관심 해제' : '관심 목록에 추가'}</button>${w ? `<button class="sm ${w.star ? 'primary' : ''}" data-act="foreignStarA" data-a="${p.id}">${w.star ? '★ 우선 관찰 중' : '☆ 우선 관찰'}</button>` : ''}<button class="sm" data-act="scoutClose">닫기</button></div></div></div>`;
  }
  /* 비교 평가: 관심 목록의 다른 후보와 '누가 더 나은가' 확률 비교 */
  function cmpHtml(id) {
    const others = L.scoutWatchList().filter(w => w.id !== id).map(w => P(w.id)).filter(Boolean); if (!others.length) return '<div class="small muted" style="margin-top:8px">관심 목록에 다른 후보가 있으면 비교 평가를 할 수 있습니다.</div>';
    const b = ui.scCmpB && others.some(x => x.id === ui.scCmpB) ? ui.scCmpB : others[0].id, r = L.scoutCompare(id, b), win = r && r.winner === id;
    return `<div style="margin-top:8px"><div class="small"><b>비교 평가</b></div><div class="row" style="gap:6px;margin-top:4px"><select data-sel="sccmp" style="flex:1;min-width:0">${others.map(x => `<option value="${x.id}" ${x.id === b ? 'selected' : ''}>${esc(x.ko)} (${progLabel(x)})</option>`).join('')}</select></div>
      ${r && !(r.a.e.seen && r.b.e.seen) ? `<div class="small muted" style="margin-top:4px">두 후보 모두 한 번 이상 관찰해야 비교할 수 있습니다(${[r.a, r.b].filter(x => !x.e.seen).map(x => esc(x.name)).join('·')} 미관찰).</div>` : r ? `<div class="small" style="margin-top:4px">성장 상한: <b>${esc(P(id).ko)}</b> ${r.a.e.ceil}±${r.a.e.ceilSd} vs <b>${esc(r.b.name)}</b> ${r.b.e.ceil}±${r.b.e.ceilSd} → ${win ? esc(P(id).ko) : esc(r.b.name)} 우세 확률 <b>${Math.round((win ? r.pCeil : 1 - r.pCeil) * 100)}%</b> <span class="chip ${confCls(r.conf)}">판단 ${r.conf}</span><br><span class="muted">현재 능력: ${esc(P(id).ko)}가 더 나을 확률 ${Math.round(r.pNow * 100)}%</span></div>` : ''}</div>`;
  }
  /* 스카우트 보고서(결론 먼저 + 세부 능력 범위 + 스카우트 회의). 값은 모두 L.scoutBrief(보이는 정보만) */
  function srTop(p, rp, by) {
    const br = L.scoutBrief(p), e = br.e, v = br.verdict, nx = rp.cls === 2 ? '내년' : '올해';
    const head = `<div class="srhd"><div class="srt"><h2>${esc(p.ko)} <span class="small">${progLabel(p)} · ${p.age}세 · ${rp.hand}</span></h2><div class="small">${esc(rp.school)}${rp.univ ? '(대졸 예정)' : '(고졸 예정)'} · ${nx} 드래프트 후보 · 가상 선수 · 관찰 ${e.n}회${by.length ? ` (${by.map(x => `${esc(x.name)} ${x.n}`).join(' · ')})` : ''}</div></div><div class="srv v-${v.k}" title="내 평가 순위로 본 예상 지명 라운드 기준(⚠ 구간 설정)"><span class="small">스카우트 결론</span><b>${v.t}</b><span class="small">${esc(v.s)}</span></div></div>`;
    const hint = p.hint && HINT[p.hint] ? `<div class="small" style="margin-top:8px">${hintChip(p)} <span class="muted">${esc(HINT[p.hint][1])} 단서일 뿐이라 일반 후보에게도 붙습니다 — 관찰로 확인하세요.</span></div>` : '';
    const grades = !e.seen ? `<div class="srg"><div class="srb" style="grid-column:1/-1"><div class="small muted">능력 추정</div><div class="srn" style="font-size:20px">🔍 미관찰</div><div class="small">아직 우리 스카우트가 보지 않았습니다. 공개된 정보는 학교·포지션·나이와 언론 예상 순위뿐입니다. 관심 목록에 올리거나 출장·영상 관찰을 맡기면 현재 능력·성장 상한이 넓은 범위로 나오고, 관찰할수록 범위가 좁아집니다.</div></div></div>` : `<div class="srg"><div class="srb"><div class="small muted">현재</div><div class="srn">${br.now}</div><div class="small muted">범위 ${e.oLo}–${e.oHi}</div></div><div class="srb"><div class="small muted">미래 가치</div><div class="srn">${br.fv}</div><div class="small muted">범위 ${br.fvLo}–${br.fvHi} · ${gradeRange(e)}급</div></div><div class="srb" title="상한 추정 오차가 처음(±16)보다 얼마나 줄었는지(⚠ 표시용)"><div class="small muted">파악도</div><div class="srn">${br.know}%</div><div class="srk"><i style="width:${br.know}%"></i></div><div class="small muted">확신 ${e.conf}</div></div></div><div class="small muted" style="margin-top:4px">등급은 야구 스카우팅식 20–80 척도(스카우트 추정치를 5단위로 반올림) · 관찰할수록 범위가 좁아집니다. 범위는 추정일 뿐이라 3번 중 1번꼴로 실제 값이 밖에 있고, 입단 뒤 성장도 훈련·출장·부상·각성/벽에 따라 달라집니다.</div>`;
    const adv = br.advice.length ? `<div class="small" style="margin-top:8px">${br.advice.map(x => `▸ ${esc(x)}`).join('<br>')}</div>` : '';
    const pc = (t, l, cls) => l.length ? `<div class="srs">${t}</div><ul class="srl ${cls}">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
    const prc = pc('장점', br.pros, 'pro') + pc('약점', br.cons, 'con') + (rp.detail ? '' : '<div class="small muted" style="margin-top:6px">관찰이 2회 이상 쌓이면 세부 강점·약점이 공개됩니다.</div>');
    const fit = `<div class="srg2"><div class="srb"><div class="small muted">팀 내 쓰임새</div><b>${br.role ? esc(br.role.t) : '—'}</b><div class="small">${br.role ? esc(br.role.s) : ''}</div>${br.slot ? `<button class="sm" style="margin-top:6px" data-act="depthGo" data-a="${br.slot}">🧩 뎁스 차트에서 보기</button>` : ''}</div><div class="srb"><div class="small muted">시장 평가</div>${br.mock ? `<b>📰 언론 ${esc(br.mock.label)}${e.seen ? ` · 내 평가 ${esc(br.mock.myLabel)}` : ''}</b><div class="small">${mockChip(p).replace(/^<span class="chip"[^>]*>[^<]*<\/span>/, '')}${stakeChip(p)}<span class="muted"> 언론 예상은 공개 평가 기준(실제 지명과 다를 수 있음)</span></div>` : `<div class="small">${L.dr() && !L.dr().done ? '드래프트 진행 중 — 지명 표의 언론 순위를 참고하세요.' : '—'}</div>`}</div></div>`;
    const rng = br.ranges.length ? `<div class="srax small muted"><span></span><span><span>20</span><span>50</span><span>80</span></span><span></span></div>${br.ranges.map(x => `<div class="srr"><span>${esc(x.k)}</span><div class="srbar"><span class="mid"></span><i style="left:${(x.lo - 20) / 60 * 100}%;width:${Math.max(2, (x.hi - x.lo) / 60 * 100)}%"></i></div><b>${x.lo}–${x.hi}</b></div>`).join('')}<div class="small muted" style="margin-top:6px">스카우트가 본 값 ± 관찰 오차(±${br.sd}). 대략 3번 중 1번은 실제 값이 범위 밖일 수 있고, 관찰할수록 좁아집니다.</div>` : '<div class="small muted">관찰 1회 이상부터 세부 능력 범위가 공개됩니다.</div>';
    const vk = k => k === 'up' ? '<span class="chip in">추천</span>' : k === 'down' ? '<span class="chip bad">반대</span>' : k === 'mid' ? '<span class="chip">보통</span>' : '';
    const vChip = x => { const st = L.scoutStakes(p.id).find(y => y.sid === x.sid && y.y === L.S.year); return st ? `<span class="chip ${st.kind === 'up' ? 'in' : 'bad'}">${st.kind === 'up' ? '🔥 이름 건 추천' : '🧊 거품 경고'}</span>` : vk(x.k); };
    const obsN = br.scouts.filter(x => x.n >= 1).length, w = L.scoutWatchList().find(x => x.id === p.id);
    const rows = br.scouts.map(x => `<tr><td class="l"><b>${esc(x.name)}</b><br><span class="chip">${esc(x.sty)}</span></td><td class="n">${x.n}회</td><td class="n">${x.est !== null ? `<b>${Math.round(x.est)}</b>` : '—'}</td><td class="l">${x.n >= 2 ? vChip(x) : x.n === 1 ? '<span class="muted small">의견 보류(1회)</span>' : '<span class="muted small">미관찰</span>'}</td><td class="l small">${x.text ? `“${esc(x.text)}”` : x.n === 0 ? (w ? '<span class="muted">관심 목록 — 다음 관찰 때 배정</span>' : `<button class="sm" data-act="scoutWatchA" data-a="${p.id}">관심 등록</button>`) : ''}</td></tr>`).join('') + `<tr><td class="l"><b>공개 기본 평가</b><br><span class="small muted">언론·리그 시각</span></td><td class="n">—</td><td class="n">—</td><td class="l">${br.pub.label ? '📰 ' + esc(br.pub.label) : '—'}</td><td class="l small muted">언론 예상 순위만 공개(능력 수치는 공개되지 않음)</td></tr>`;
    const P5 = br.path, W = 440, H = 140, X = i => 40 + i * (W - 70) / 4, vals = P5.flatMap(q => [q.lo, q.hi, q.bar].filter(x => x !== null)), y0 = Math.max(20, Math.floor(Math.min(...vals) / 5) * 5 - 5), y1 = Math.min(80, Math.ceil(Math.max(...vals) / 5) * 5 + 5), Yv = v => H - 16 - (Math.max(y0, Math.min(y1, v)) - y0) / (y1 - y0) * (H - 34);
    const band = P5.map((q, i) => `${X(i)},${Yv(q.hi)}`).join(' ') + ' ' + P5.slice().reverse().map((q, i) => `${X(4 - i)},${Yv(q.lo)}`).join(' ');
    const bars = P5.map((q, i) => q.bar === null ? null : [X(i), Yv(q.bar), q.bar]).filter(Boolean);
    const svg = `<svg class="srpath" viewBox="0 0 ${W} ${H}" role="img" aria-label="성장 경로 전망"><text x="4" y="${Yv(y1) + 4}" font-size="11" fill="currentColor" opacity=".55">${y1}</text><text x="4" y="${Yv(y0) + 4}" font-size="11" fill="currentColor" opacity=".55">${y0}</text><line x1="36" x2="${W - 20}" y1="${Yv(y0)}" y2="${Yv(y0)}" stroke="currentColor" opacity=".15"/><polygon points="${band}" fill="#1D7A4E" opacity=".18"/><polyline points="${P5.map((q, i) => `${X(i)},${Yv(q.o)}`).join(' ')}" fill="none" stroke="#1D7A4E" stroke-width="2.5"/>${bars.length > 1 ? `<polyline points="${bars.map(b => `${b[0]},${b[1]}`).join(' ')}" fill="none" stroke="#C0392B" stroke-width="2" stroke-dasharray="6 4"/>` : ''}${P5.map((q, i) => `<text x="${X(i)}" y="${H - 1}" font-size="12.5" text-anchor="middle" fill="currentColor" opacity=".7">${q.Y}</text><text x="${X(i)}" y="${Yv(q.o) - 6}" font-size="12.5" text-anchor="middle" fill="#1D7A4E">${Math.round(q.o)}</text>`).join('')}${bars.length ? `<text x="${bars[bars.length - 1][0] + 6}" y="${bars[bars.length - 1][1] + (bars[bars.length - 1][1] > Yv(P5[bars.length - 1].o) ? 14 : -6)}" font-size="12.5" fill="#C0392B">${esc(br.slotKo)} ${br.slot === 'SP' ? '5선발' : br.slot === 'RP' ? '6번째 불펜' : '주전'} 수준 ${Math.round(bars[bars.length - 1][2])}(${P5[bars.length - 1].Y})</text>` : ''}</svg><div class="small muted">초록 = 이 후보의 예상 OVR(띠는 상한 추정 ± 오차) · 빨강 점선 = 내 팀 그 자리 기준선(뎁스 전망이 있는 해까지)</div>`;
    const meet = `<div class="tablewrap"><table class="srtab"><thead><tr><th class="l">스카우트</th><th>관찰</th><th title="그 스카우트가 본 성장 상한 평균">상한</th><th class="l">판정</th><th class="l">소견</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${e.seen ? `<div class="small" style="margin-top:6px">종합: 성장 상한 <b>${e.cLo}~${e.cHi}</b>(${gradeRange(e)}급, 확신 ${e.conf})${L.scouts().length >= 2 && obsN < 2 ? ' — 의견이 한 명뿐이라 두 번째 스카우트 관찰을 권합니다.' : ''}</div>
      <div class="srs">성장 경로 전망 <span class="muted small">(입단 후 5년 · ⚠ 평균 성장 곡선, 띠 = 상한 추정 ± 오차 — 실제 성장은 달라질 수 있음)</span></div>${svg}` : '<div class="small muted" style="margin-top:6px">관찰 기록이 생기면 종합 추정과 성장 경로 전망이 나옵니다.</div>'}`;
    return head + `<div class="srbody">${hint}${grades}${adv}${prc}${voicesHtml(p)}${fit}${foldGroup('sr_rng', '세부 능력 범위', e.seen ? `관찰 ${e.n}회 · ±${br.sd}` : '미관찰', rng, false)}${foldGroup('sr_meet', '스카우트 회의', `${obsN}명 관찰 · 성장 경로`, meet, br.multi || br.hot)}</div>`;
  }
  function scoutSheet() {
    const id = ui.scoutId; if (!id || !L) return ''; const p = P(id); if (!p || p.team !== 'DRAFT') { ui.scoutId = null; return ''; }
    if (p.fpool) return foreignSheet(p);
    const rp = L.scoutReport(p), e = rp.est, w = L.scoutWatchList().find(x => x.id === id), by = rp.by;
    return `<div class="sheet-bg" data-act="scoutClose"><div class="sheet" data-stop="1" role="dialog" aria-label="스카우팅 리포트"><div class="grabber"></div>
      ${srTop(p, rp, by)}
      <div style="margin-top:8px"><div class="small"><b>성격</b> ${rp.trait.known ? `<span class="chip ${rp.trait.split ? 'warn' : 'in'}">${esc(rp.trait.label)}</span> <span class="chip ${confCls(rp.trait.conf === '엇갈림' ? '낮음' : rp.trait.conf)}">신뢰 ${rp.trait.conf}</span>` : '<span class="chip">미확인</span>'}</div>${rp.trait.known ? `<div class="small muted">${rp.trait.opinions.map(o => `${esc(o.name)}: ${esc(o.label)}(정확도 ${Math.round(o.acc * 100)}%)`).join(' · ')}</div>` : '<div class="small muted">성격은 인성 조사로만 알 수 있습니다. 조사 결과는 틀릴 수 있고, 지명하면 실제 성격이 드러납니다.</div>'}
        ${L.scouts().length ? `<div class="chips wrap" style="margin-top:4px">${L.scouts().map(s => { const done = p.sc && p.sc.tr && p.sc.tr[s.id]; return `<button class="sm" data-act="scoutProbeA" data-a="${id}:${s.id}" ${done ? 'disabled' : ''} title="조사비 ${L.scoutProbeCost()}억">${esc(s.name)} 인성 조사${done ? ' ✓' : ` (${L.scoutProbeCost()}억)`}</button>`; }).join('')}</div>` : '<div class="small muted">스카우트를 고용하면 인성 조사를 할 수 있습니다.</div>'}</div>
      <div style="margin-top:8px"><div class="small"><b>추가 관찰</b> <span class="muted">(조사비는 새 시즌 행사 비용에 계상 · 같은 스카우트가 여러 번 봐도 편향은 줄지 않아 오차에 바닥이 있음)</span></div>
        ${L.scouts().length ? L.scouts().map(sc => { const vis = p.sc && p.sc.vis && p.sc.vis[sc.id], vid = (p.sc && p.sc.vid && p.sc.vid[sc.id]) || 0, left = L.scoutVisitLeft(sc.id); return `<div class="chips wrap" style="margin-top:4px"><span class="small muted" style="align-self:center;min-width:64px">${esc(sc.name)}</span><button class="sm" data-act="scoutVisitA" data-a="${id}:${sc.id}" ${vis || left <= 0 ? 'disabled' : ''} title="직접 출장 관찰: 3회 관찰 분량(잡음 ×0.75) · 시즌당 2회">출장 관찰${vis ? ' ✓' : ` (${L.scoutVisitCost()}억 · 남은 ${left}회)`}</button><button class="sm" data-act="scoutVideoA" data-a="${id}:${sc.id}" ${vid >= 3 ? 'disabled' : ''} title="영상 분석: 1회 관찰(잡음 ×1.3)">영상 분석 (${L.scoutVideoCost()}억${vid ? ' · ' + vid + '/3' : ''})</button></div>`; }).join('') : '<div class="small muted">스카우트를 고용하면 추가 관찰을 할 수 있습니다.</div>'}</div>
      ${cmpHtml(id)}
      <div class="row" style="margin-top:10px"><button class="sm ${w ? 'primary' : ''}" data-act="scoutWatchA" data-a="${id}">${w ? '관심 해제' : '관심 목록에 추가'}</button>${w ? `<button class="sm ${w.star ? 'primary' : ''}" data-act="scoutStarA" data-a="${id}">${w.star ? '★ 우선 관찰 중' : '☆ 우선 관찰'}</button>` : ''}<button class="sm" data-act="scoutClose">닫기</button></div></div></div>`;
  }
  /* ---------------- 훈련 센터 ---------------- */
  function trainCard() {   // 2군 화면용 요약(설정은 선수단 ▸ 훈련 탭)
    const c = L.trainCfg(), fB = L.trainFocusInfo('B')[c.B.focus].n, fP = L.trainFocusInfo('P')[c.P.focus].n;
    return `<div class="card"><div class="row"><h2 style="margin:0">훈련</h2><span class="sp"></span><button class="sm primary" data-act="go" data-a="train">훈련 센터 열기</button></div><div class="small muted" style="margin-top:4px">타자 ${esc(fB)}(${L.trainIntenName(c.B.inten)}) · 투수 ${esc(fP)}(${L.trainIntenName(c.P.inten)}) · 코치 개인 지도 ${L.trainSlots().length}명${L.coachBoard().over ? ' (용량 초과 ' + L.coachBoard().over + ')' : ''}</div></div>`;
  }
  const riskChip = r => `<span class="chip ${r.level === 'high' ? 'bad' : r.level === 'mid' ? 'warn' : r.level === 'low' ? 'in' : ''}" title="${esc(r.why.join(' · ') || '기본')}">부상 위험 ${r.pct > 0 ? '+' : ''}${r.pct}%${r.level === 'high' ? ' ⚠' : ''}</span>`;
  function trainSideCard(side) {
    const cfg = L.trainCfg()[side], info = L.trainFocusInfo(side), keys = L.trainFocusKeys(side), pv = ui.trainPv || (ui.trainPv = L.trainPreview()), coach = L.trainCoach(side, cfg.focus), isB = side === 'B';
    const chips = keys.map(k => `<button class="sm ${cfg.focus === k ? 'primary' : ''}" data-act="trainSide" data-a="${side}:focus:${k}" title="${esc(info[k].tip)}">${info[k].n}</button>`).join('');
    const ints = ['light', 'normal', 'heavy'].map(v => `<button class="sm ${cfg.inten === v ? 'primary' : ''}" data-act="trainSide" data-a="${side}:inten:${v}" title="${v === 'heavy' ? '효과 ×1.5 · 부상 위험 +15%' : v === 'light' ? '효과 ×0.5 · 부상 위험 −8%' : '기본'}">${L.trainIntenName(v)}</button>`).join('');
    const p = pv[side], fields = p.fields.slice(0, 3).map(f => `${esc(L.trainFieldName(f[0]))} +${f[1]}%`).join(' · ');
    const inj = Math.round(((({ light: 0.92, normal: 1, heavy: 1.15 })[cfg.inten]) * (cfg.focus === 'cond' ? 0.88 : L.trainInjMulFor(side, cfg.focus)) - 1) * 100);
    return `<div class="card"><div class="row"><h2 style="margin:0">${isB ? '타자 훈련' : '투수 훈련'}</h2><span class="sp"></span><span class="small muted">${p.n}명(30세 이하)</span></div>
      <div class="small muted" style="margin:4px 0">${esc(info[cfg.focus].tip)}</div>
      <div class="small">집중 분야</div><div class="chips wrap">${chips}</div>
      <div class="small" style="margin-top:6px">훈련 강도</div><div class="chips wrap">${ints}</div>
      ${info[cfg.focus].coach ? `<div class="small" style="margin-top:8px">담당 코치 <b>${esc(coach.who)}</b> · 능력 ${coach.rating}(${coach.grade}) · 효과 ×${coach.cf.toFixed(2)}</div>` : ''}
      <div class="small muted" style="margin-top:4px">부상 위험 ${inj > 0 ? '+' : ''}${inj}% · 연말 예상 보정(시즌 끝까지 유지 시) <b class="${p.bonus > 0 ? 'pos' : ''}">+${p.bonus}%</b>${fields ? ' · 집중 능력: ' + fields : ''}</div></div>`;
  }
  /* 코치 개인 지도 보드(C안) + 계획 편집 시트(A안): 코치 기둥에 선수를 배정, 선수를 누르면 주/보조 분야·비율·강도·목표·담당 코치를 정한다 */
  function planDraftOf(id) {
    const p = P(id); if (!p) return null; if (ui.planDraft && ui.planDraft.id === id) return ui.planDraft;
    const cur = L.planFor(id); let d;
    if (cur) d = { id, coach: cur.coachObj ? cur.coachObj.id : null, focus: cur.focus, f2: cur.f2 || null, r: cur.r, inten: cur.inten, goal: cur.goal || (cur.weak ? 'weak' : 'grow'), isNew: false };
    else { const pk = L.planAutoPick(p), cid = ui.planCoach && L._myCoach(ui.planCoach) && L.coachCanTeach(L._myCoach(ui.planCoach), p) ? ui.planCoach : null, best = cid ? null : L.planBestCoach(p, pk.focus); d = { id, coach: cid || (best && best.free > 0 ? best.c.id : null), focus: pk.focus, f2: pk.f2 || null, r: pk.f2 ? pk.r : 1, inten: pk.inten, goal: pk.goal, isNew: true }; }
    return (ui.planDraft = d);
  }
  function planSheet() {
    const id = ui.planSel, p = id && P(id); if (!p || p.team !== U()) return '';
    const d = planDraftOf(id), side = p.type === 'P' ? 'P' : 'B', info = L.trainFocusInfo(side), keys = L.trainFocusKeys(side).filter(k => k !== 'none'), b = L.coachBoard();
    const coaches = b.cols.filter(c => c.coach && L.coachCanTeach(c.coach, p)), mine = b.status[id], pv = L.planPreview(id, { coach: d.coach, focus: d.focus, f2: d.f2, r: d.r, inten: d.inten }), weak = L.trainWeakness(p).filter(w => w.gap >= 2).slice(0, 3);
    const cfOf = c => L.planCoachCf(c, side, d.focus), dc = d.coach ? L._myCoach(d.coach) : null, col = dc ? b.cols.find(c => c.coach === dc) : b.cols.find(c => !c.coach);
    const willOver = col ? (mine && (mine.coach || null) === (dc || null) ? mine.over : col.n >= col.cap) : false;
    const risk = (() => { const m = { light: 0.92, normal: 1, heavy: 1.15 }[d.inten] * (d.f2 && d.r < 1 ? d.r * L.trainInjMulFor(side, d.focus, p.age) + (1 - d.r) * L.trainInjMulFor(side, d.f2, p.age) : L.trainInjMulFor(side, d.focus, p.age)); return Math.round((m - 1) * 100); })();
    const ch = (k, v, on, label, extra) => `<button class="sm ${on ? 'primary' : ''}" data-act="planDraftA" data-a="${k}:${v}" ${extra || ''}>${label}</button>`;
    return `<div class="card plansheet" id="planSheet"><div class="row" style="flex-wrap:nowrap"><div style="flex:1;min-width:0"><b>${esc(p.ko)}</b> <span class="muted small">${pos(p)} · ${p.age}세 · ${p.active ? '1군' : '2군'}</span> ${ovrChip(L.ovr(p))}</div><button class="sm" data-act="planClose" aria-label="닫기">닫기</button></div>
      <div class="small muted" style="margin:2px 0 6px">${weak.length ? '약점: ' + weak.map(w => `${esc(w.stat)} ${w.val}(평균 ${w.avg})`).join(' · ') : '두드러진 약점 없음'}${d.isNew ? ' · <b>새 계획</b>' : ''}</div>
      <div class="small">목표</div><div class="chips wrap">${Object.entries(L.planGoals()).map(([k, n]) => ch('goal', k, d.goal === k, esc(n))).join('')}<button class="sm" data-act="planRecommend" title="나이·약점으로 추천 계획을 채웁니다">추천 계획</button></div>
      <div class="small" style="margin-top:6px">주 집중</div><div class="chips wrap">${keys.map(k => ch('focus', k, d.focus === k, esc(info[k].n), `title="${esc(info[k].tip)}"`)).join('')}</div>
      <div class="small" style="margin-top:6px">보조 분야</div><div class="chips wrap">${ch('f2', '', !d.f2, '없음')}${keys.filter(k => k !== d.focus).map(k => ch('f2', k, d.f2 === k, esc(info[k].n))).join('')}</div>
      ${d.f2 ? `<div class="small" style="margin-top:6px">비율(주 : 보조)</div><div class="chips wrap">${L.planRatios().filter(r => r < 1).map(r => ch('r', r, Math.abs(d.r - r) < 1e-9, `${Math.round(r * 100)}:${Math.round((1 - r) * 100)}`)).join('')}</div><div class="planratio" aria-hidden="true"><i style="width:${Math.round(d.r * 100)}%"></i></div>` : ''}
      <div class="small" style="margin-top:6px">강도</div><div class="chips wrap">${['light', 'normal', 'heavy'].map(v => ch('inten', v, d.inten === v, L.trainIntenName(v))).join('')}</div>
      <div class="small" style="margin-top:6px">담당 코치</div><select data-sel="plancoach" aria-label="담당 코치" style="width:100%">${coaches.map(c => `<option value="${c.coach.id}" ${d.coach === c.coach.id ? 'selected' : ''}>${esc(c.coach.name)} · ${esc(c.role)} ${c.grade} · ${c.n}/${c.cap}명 · 이 분야 ×${cfOf(c.coach).toFixed(2)}</option>`).join('')}<option value="" ${!d.coach ? 'selected' : ''}>코치 없음(육성관리 ${b.cols[b.cols.length - 1].n}/${b.cols[b.cols.length - 1].cap}명 · 팀 코치 보정)</option></select>
      <div class="small" style="margin-top:6px">${willOver ? `<span class="chip warn">용량 초과 — 이 기간 효과 ×${L.planOverMul()}</span> ` : ''}${dc ? `<span class="chip in">${esc(dc.name)} 개인 지도 ×${cfOf(dc).toFixed(2)}</span> ` : ''}<span class="chip ${risk > 0 ? 'bad' : risk < 0 ? 'in' : ''}">부상 위험 ${risk > 0 ? '+' : ''}${risk}%</span></div>
      <div class="small muted" style="margin-top:4px">시즌 끝까지 유지하면 연말 훈련 보정(추정) <b class="${pv && pv.bonus > 0 ? 'pos' : ''}">+${pv ? pv.bonus : 0}%</b>${pv && pv.fields.length ? ' · ' + pv.fields.slice(0, 3).map(f => `${esc(L.trainFieldName(f[0]))} +${f[1]}%`).join(' · ') : ''} · 남은 ${pv ? pv.days : 0}일</div>
      <div class="row" style="margin-top:8px;gap:6px">${d.isNew ? '' : `<button class="sm" data-act="planEnd" data-a="${id}">개인 지도 끝내기(그룹 설정으로)</button>`}<span class="sp"></span><button class="sm primary" data-act="planApply">${d.isNew ? '시작' : '적용'}</button></div></div>`;
  }
  function coachBoardCard() {
    const b = L.coachBoard(), roles = ['전체', '타격', '투수', '수비·주루', '총괄', '육성관리'], rf = ui.cbRole || '전체', cols = b.cols.filter(c => rf === '전체' || c.role === rf);
    const fname = (p, sl) => { const side = p.type === 'P' ? 'P' : 'B'; return `${esc(L.trainFocusName(side, sl.focus))}${sl.f2 && sl.r < 1 ? `·${esc(L.trainFocusName(side, sl.f2))} ${Math.round(sl.r * 10)}:${Math.round((1 - sl.r) * 10)}` : ''}`; };
    const chip = id => { const p = P(id), sl = L.planFor(id), st = b.status[id]; return `<button class="cbpl${st.over ? ' over' : ''}${ui.planSel === id ? ' sel' : ''}" data-act="planSel" data-a="${id}"><b>${esc(p.ko)}</b> <span class="muted">${fname(p, sl)}${sl.inten === 'heavy' ? ' · 강' : sl.inten === 'light' ? ' · 약' : ''}</span>${sl.weak ? ` <span class="chip in">약점 보완: ${esc(sl.weak)}</span>` : ''}${st.over ? `<span class="chip warn">초과 ×${L.planOverMul()}</span>` : ''}</button>`; };
    const col = c => `<div class="cbcol"><div class="cbh"><b>${c.coach ? esc(c.coach.name) : '코치 없음'}</b> <span class="muted small">${c.coach ? c.grade : ''}</span><span class="sp"></span><span class="chip ${c.n > c.cap ? 'warn' : c.n === c.cap ? '' : 'in'}">${c.n}/${c.cap}</span></div>
      <div class="small muted cbsub">${c.coach ? `${esc(c.role)} · ${esc((c.coach.spec || []).map(f => L.coachFieldName(f)).join('·'))} ${c.rating}` : '육성관리 한도 · 팀 코치 보정'}</div>
      ${c.ids.map(chip).join('')}${c.n < c.cap ? Array.from({ length: Math.min(c.cap - c.n, 5) }, () => `<button class="cbslot" data-act="planSlot" data-a="${c.coach ? c.coach.id : ''}">+ 빈 자리</button>`).join('') : ''}</div>`;
    const busy = new Set(Object.keys(b.status)), cand = [];
    for (const x of L.trainWeakList(8)) if (!busy.has(x.p.id)) cand.push({ p: x.p, why: `약점 ${x.w.stat}` });
    for (const x of L.slotCandidates()) if (!busy.has(x.p.id) && !cand.some(c => c.p.id === x.p.id)) cand.push({ p: x.p, why: x.why });
    const all = L.players(U()).filter(p => !busy.has(p.id)).sort((a, b) => a.age - b.age);
    const pick = ui.planCoach !== undefined ? b.cols.find(c => (c.coach ? c.coach.id : '') === ui.planCoach) : null;
    return `<div class="card"><div class="row"><h2 style="margin:0">코치 개인 지도</h2><span class="sp"></span><span class="small muted">지도 중 ${b.n}명${b.over ? ` · <span class="neg">용량 초과 ${b.over}</span>` : ''}</span><button class="sm primary" data-act="planAutoA" title="남은 자리만 추천 계획으로 채웁니다(이미 정한 계획은 그대로)">코치에게 맡기기</button></div>
      <div class="small muted" style="margin:4px 0">코치마다 지도 용량(등급 S 5 · A 4 · B 3 · C 2 · D 이하 1명)이 있습니다. 코치가 붙은 선수는 그 코치의 해당 분야 능력으로 보정받고(개인 지도 +0.10), 용량을 넘긴 선수는 그 기간 효과가 ×${L.planOverMul()}입니다. 개인 지도가 없는 선수는 지금처럼 그룹·팀 설정을 따릅니다. 투수 코치는 투수, 타격·수비·주루 코치는 타자, 총괄 코치는 모두 지도합니다(⚠ 용량·가산·감쇠는 게임 가정).</div>
      <div class="chips wrap" role="tablist">${roles.map(r => `<button class="sm ${rf === r ? 'primary' : ''}" data-act="cbRole" data-a="${r}" role="tab" aria-selected="${rf === r}">${r}</button>`).join('')}</div>
      <div class="cboard">${cols.map(col).join('') || '<div class="small muted">이 보직의 코치가 없습니다.</div>'}</div>
      ${planSheet()}
      <div class="cbpool"><div class="small"><b>코치 없는 선수</b> <span class="muted">— 그룹·팀 설정 따름${pick ? ` · <b>${pick.coach ? esc(pick.coach.name) : '코치 없음'}</b> 빈 자리에 넣을 선수를 고르세요` : ' · 누르면 계획 시트가 열립니다'}</span></div>
        <div class="chips wrap" style="margin-top:4px">${cand.slice(0, 8).map(c => `<button class="sm" data-act="planSel" data-a="${c.p.id}" title="${esc(c.why)}">${esc(c.p.ko)} <span class="muted">${pos(c.p)} ${c.p.age}세 · ${esc(c.why)}</span></button>`).join('')}</div>
        <div class="row" style="margin-top:6px"><select data-sel="planpick" aria-label="선수 선택" style="flex:1;min-width:0"><option value="">다른 선수 선택…</option>${all.map(p => `<option value="${p.id}">${esc(p.ko)} · ${pos(p)} · ${p.age}세 · ${L.ovr(p)}${p.active ? '' : ' · 2군'}</option>`).join('')}</select></div></div></div>`;
  }
  /* 역할·포지션 그룹별 훈련 방침: 팀 설정(타자/투수)보다 우선, '팀 설정 따름'으로 되돌림 */
  function trainGroupCard() {
    const gi = L.trainGroupInfo(), cfg = L.trainCfg(), own = gi.filter(g => g.ownFocus || g.ownInten).length;
    const optF = g => `<option value="inherit" ${g.ownFocus ? '' : 'selected'}>팀 설정 따름(${esc(L.trainFocusInfo(g.side)[cfg[g.side].focus].n)})</option>${L.trainFocusKeys(g.side).map(k => `<option value="${k}" ${g.ownFocus && g.focus === k ? 'selected' : ''}>${esc(L.trainFocusInfo(g.side)[k].n)}</option>`).join('')}`;
    const optI = g => `<option value="inherit" ${g.ownInten ? '' : 'selected'}>팀 설정 따름(${L.trainIntenName(cfg[g.side].inten)})</option>${['light', 'normal', 'heavy'].map(v => `<option value="${v}" ${g.ownInten && g.inten === v ? 'selected' : ''}>${L.trainIntenName(v)}</option>`).join('')}`;
    const row = g => `<div class="slotrow"><div class="row" style="flex-wrap:nowrap;gap:6px"><b style="min-width:64px">${esc(g.name)}</b><span class="muted small">${g.n}명</span><span class="sp"></span>${g.ownFocus || g.ownInten ? '<span class="chip in">따로 지정</span>' : ''}</div><div class="row" style="gap:6px;margin-top:4px"><select data-sel="tgf" data-a="${g.key}" aria-label="${esc(g.name)} 집중 분야" style="flex:1;min-width:0">${optF(g)}</select><select data-sel="tgi" data-a="${g.key}" aria-label="${esc(g.name)} 강도" style="flex:1;min-width:0">${optI(g)}</select></div></div>`;
    return `<div class="card"><div class="row"><h2 style="margin:0">역할·포지션별 훈련</h2><span class="sp"></span><span class="small muted">${own ? own + '개 그룹 따로 지정' : '모두 팀 설정 따름'}</span></div>
      <div class="small muted" style="margin:4px 0">포수·내야수·외야수·지명타자, 선발·구원·마무리마다 집중 분야와 강도를 따로 정합니다. 우선순위는 개별 훈련 → 그룹 → 팀 설정입니다. 예) 마무리는 구위, 포수는 수비 집중. 마무리·선발 구분은 현재 불펜·로테이션 편성 기준입니다.</div>${gi.map(row).join('')}</div>`;
  }
  /* 기술 습득 프로젝트(타격폼·구종): 80일, 성공/부분/실패, 연말 성장 때 보너스 */
  function skillCard() {
    const act = L.skillProjects(), lim = L.skillLimit(), t = U(), busy = new Set(act.map(x => x.id)), log = (L.S.skillLog || []).slice(0, 5);
    const cands = L.players(t).filter(p => !p.foreign && p.age < 36 && !busy.has(p.id) && !L.isInj(p)).sort((a, b) => a.age - b.age).slice(0, 70), sel = cands.find(p => p.id === ui.skPl) || cands[0];
    const kinds = sel ? L.skillKinds(sel.type === 'P' ? 'P' : 'B') : [];
    const pr = x => { const p = P(x.id), info = L.skillKinds(p.type === 'P' ? 'P' : 'B').find(k => k.k === x.kind) || { n: x.kind }, pc = Math.min(100, Math.round(x.prog / L.skillDays() * 100)); return `<div class="slotrow"><div class="row" style="flex-wrap:nowrap"><div style="flex:1;min-width:0"><b>${esc(p.ko)}</b> <span class="muted small">${pos(p)} · ${p.age}세</span> <span class="chip in">${esc(info.n)}</span></div><span class="small muted">성공 ${Math.round(x.chance * 100)}%</span><button class="sm" data-act="skillCancelA" data-a="${x.id}">중단</button></div><div class="dprog" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pc}%"></i></div><div class="small muted">${pc}% (${x.prog}/${L.skillDays()}일 · 부상 중에는 진행 안 됨)</div></div>`; };
    return `<div class="card"><div class="row"><h2 style="margin:0">기술 습득 프로젝트</h2><span class="sp"></span><span class="small muted">${act.length}/${lim}개 · 시작 ${L.skillCost()}억</span></div>
      <div class="small muted" style="margin:4px 0">선수 한 명이 ${L.skillDays()}일간 타격폼·구종을 다듬습니다. 성공하면 연말 성장 때 해당 능력에 일회성 보너스(영구)가 붙고, 부분 성공은 절반, 실패는 20일간 컨디션이 떨어집니다. 성공 확률은 담당 코치 능력·나이·성장 여력에 달려 있고 동시에 여러 개를 하면 낮아집니다(⚠ 확률·크기는 가정값). 경기 엔진·평소 능력치에는 영향이 없습니다.</div>
      ${act.length ? act.map(pr).join('') : '<div class="small muted">진행 중인 프로젝트가 없습니다.</div>'}
      ${act.length < lim && sel ? `<div class="row" style="gap:6px;margin-top:8px"><select data-sel="skpl" style="flex:1;min-width:0">${cands.map(p => `<option value="${p.id}" ${p.id === sel.id ? 'selected' : ''}>${esc(p.ko)} · ${pos(p)} · ${p.age}세 · OVR ${L.ovr(p)}</option>`).join('')}</select></div><div class="chips wrap" style="margin-top:4px">${kinds.map(k => `<button class="sm" data-act="skillStartA" data-a="${sel.id}:${k.k}" title="${esc(k.fields)} 보너스">${esc(k.n)} <span class="muted">${Math.round(L.skillChance(sel, k.k) * 100)}%</span></button>`).join('')}</div>` : (act.length >= lim ? '<div class="small muted" style="margin-top:6px">동시 진행 한도에 도달했습니다.</div>' : '')}
      ${log.length ? `<div class="small" style="margin-top:8px"><b>최근 결과</b> ${log.map(x => `${esc(x.name)} ${esc(x.n)} <span class="${x.res === 'success' ? 'pos' : x.res === 'fail' ? 'neg' : 'muted'}">${x.res === 'success' ? '성공' : x.res === 'partial' ? '부분' : '실패'}</span>`).join(' · ')}</div>` : ''}</div>`;
  }
  /* 훈련 효과 분석: 지난 연말 성장에서 훈련이 만든 몫(추정)과 투입(캠프 비용)·부상 */
  function trainReportCard() {
    const r = L.trainReport(); if (!r) return `<div class="card"><h2>훈련 효과 분석</h2><div class="small muted">첫 연말 성장(시즌 종료) 뒤에 훈련으로 늘어난 몫(추정)·그룹별 효과·개별 훈련 성과·캠프 비용 대비 효율이 표시됩니다.</div></div>`;
    const gname = g => esc(L.trainGroupName(g.key)), eff = r.eff === null ? '-' : r.eff + ' OVR/억';
    return `<div class="card"><div class="row"><h2 style="margin:0">훈련 효과 분석</h2><span class="sp"></span><span class="small muted">${r.y} 시즌 연말 성장 기준 · ${r.n}명</span></div>
      <div class="kpis" style="margin-top:6px"><div class="kpi"><div class="l">훈련이 만든 성장(추정)</div><div class="v">+${r.total}</div><div class="small muted">OVR 합계</div></div><div class="kpi"><div class="l">캠프 비용</div><div class="v">${r.camp.cost}억</div><div class="small muted">${r.camp.days ? r.camp.days + '일' : '없음'} · 효율 ${eff}</div></div><div class="kpi"><div class="l">그해 부상</div><div class="v">${r.inj}건</div><div class="small muted">내 선수 전체</div></div></div>
      <div class="tablewrap" style="margin-top:6px"><table><thead><tr><th class="l">그룹</th><th>인원</th><th class="l">주 훈련</th><th>평균 보정</th><th>실제 변화</th><th>훈련 기여</th></tr></thead><tbody>${r.groups.sort((a, b) => b.attr - a.attr).map(g => `<tr><td class="l">${gname(g)}</td><td class="n">${g.n}</td><td class="l small">${esc(L.trainFocusName(g.side, g.focus))}</td><td class="n">+${g.bonus}%</td><td class="n">${g.d >= 0 ? '+' : ''}${g.d}</td><td class="n pos">+${g.attr}</td></tr>`).join('')}</tbody></table></div>
      ${r.slots.length ? `<div class="small" style="margin-top:6px"><b>개별 훈련 성과</b> ${r.slots.slice(0, 6).map(x => `${esc(x.name)}(${esc(L.trainFocusName(x.side, x.focus))}${x.weak ? ' · 약점 ' + esc(x.weak) : ''}) +${x.attr}`).join(' · ')}</div>` : ''}
      ${r.top.length ? `<div class="small muted" style="margin-top:4px">훈련 기여 상위: ${r.top.map(x => `${esc(x.name)} +${x.attr}`).join(' · ')}</div>` : ''}
      ${r.hist.length > 1 ? `<div class="small muted" style="margin-top:4px">연도별: ${r.hist.map(h => `${h.y} +${h.total}(캠프 ${h.camp}억 · 부상 ${h.inj})`).join(' · ')}</div>` : ''}
      <div class="small muted" style="margin-top:6px">⚠ '훈련 기여'는 양의 성장분에 곱해진 훈련 배율로 역산한 추정치(변화량 × (1 − 1/배율))이며, 같은 선수를 훈련하지 않았을 때와 직접 비교한 값이 아닙니다. 훈련 비용은 캠프 비용만 별도로 들고, 일상 훈련은 부상 위험(강도·분야)으로 대가를 치릅니다.</div></div>`;
  }
  /* 약점 보완: 세부 능력이 리그 평균보다 크게 낮은 선수와 그 약점을 키우는 개별 훈련 추천 */
  function weakCard() {
    const lim = L.slotLimit(), used = L.planGeneralCount(), list = L.trainWeakList(6), info = f => L.trainFocusInfo('B')[f] || L.trainFocusInfo('P')[f];
    return `<div class="card"><div class="row"><h2 style="margin:0">약점 보완 훈련</h2><span class="sp"></span><span class="small muted">코치 없는 개별 훈련 ${used}/${lim}명</span></div>
      <div class="small muted" style="margin:4px 0">세부 능력을 같은 유형 리그 평균과 비교해 가장 뒤처진 항목을 찾고, 그 능력치를 키우는 개별 훈련을 시작합니다(효과는 개별 훈련 규칙과 같음). 30세 이하일수록 효과가 큽니다. 약점이 곧 단점은 아닙니다 — 컨택형 타자의 장타처럼 역할에 맞지 않는 항목은 건너뛰세요.</div>
      ${list.length ? list.map(x => { const ws = L.trainWeakness(x.p).filter(w => w.gap >= 4).slice(0, 3); return `<div class="slotrow"><div class="row" style="flex-wrap:nowrap"><div style="flex:1;min-width:0"><button class="linkbtn" data-act="player" data-a="${x.p.id}"><b>${esc(x.p.ko)}</b></button> <span class="muted small">${pos(x.p)} · ${x.p.age}세</span> ${ovrChip(L.ovr(x.p))}</div></div><div class="chips wrap">${ws.map(w => `<button class="sm ${w === x.w ? 'primary' : ''}" data-act="slotAddWeakDo" data-a="${x.p.id}:${w.focus}" ${used >= lim ? 'disabled' : ''} title="${esc(w.stat)} ${w.val} (평균 ${w.avg}) → ${esc(info(w.focus).n)} 훈련">${esc(w.stat)} ${w.val}<span class="muted"> /${w.avg}</span> 보완</button>`).join('')}</div></div>`; }).join('') : '<div class="small muted">뚜렷한 약점이 있는 선수가 없거나 개별 훈련 중입니다.</div>'}</div>`;
  }
  function posTrainCard() {
    const I = L.posTrainInfo(), list = L.posTrainList(), mp = L.multiPosList(), bar = (v, m) => `<div class="bar" style="flex:1;min-width:60px"><i style="width:${Math.min(100, v / m * 100)}%"></i></div>`;
    const rows = list.map(x => { const p = P(x.id), st = L.posTrainState(p, x.to); return `<div class="row small" style="flex-wrap:nowrap;gap:6px;padding:4px 0;border-bottom:1px solid var(--line)"><button class="linkbtn" data-act="player" data-a="${p.id}"><b>${esc(p.ko)}</b></button><span class="muted" style="white-space:nowrap">${posName[p.pos]}→${posName[x.to]}</span>${bar(st.exp, I.FAM)}<span style="white-space:nowrap">${st.exp}/${I.FAM}${st.lv >= 1 ? ' <span class="pos">가능</span>' : st.fitDays !== null ? ' · ' + st.fitDays + '일' : ''}</span><button class="sm" data-act="posTrainStopA" data-a="${p.id}">중단</button></div>`; }).join('');
    const mrows = mp.map(x => `<span class="chip" style="cursor:pointer" data-act="player" data-a="${x.p.id}">${esc(x.p.ko)} ${posName[x.p.pos]} ● ${x.alt.map(q => posName[q]).join('·')} ○</span>`).join(' ');
    return `<div class="card"><div class="row"><h2 style="margin:0">포지션 변경 훈련</h2><span class="sp"></span><span class="small muted">${list.length}/${L.posTrainLimit()}명 · 수비 코치 ${esc(L.trainCoach('B', 'def').who)}</span></div>
      <div class="small muted" style="margin-top:4px">선수 상세 화면에서 새 수비 위치를 골라 훈련을 시작합니다. 훈련 경험이 실전 경험과 합쳐 ${I.FAM} 이상이 되면 그 위치를 소화할 수 있습니다(훈련으로는 위치당 ${I.PX_CAP}까지). 경험 ${I.MAIN} 이상 + 실전 선발 ${I.MAIN_GS}경기 이상이면 주 포지션을 바꿀 수 있습니다. 쉬운 위치(1루·코너 외야)일수록, 젊을수록, 수비 코치가 좋을수록 빠르고 2군 선수는 1.25배 빠릅니다. 새 시즌 캠프 때 30일치가 더해지고 부상 중에는 멈춥니다. 포수 전환은 대상이 아닙니다.</div>
      ${rows || '<div class="small muted" style="margin-top:6px">훈련 중인 선수가 없습니다.</div>'}
      <div class="small" style="margin-top:8px"><b>멀티 포지션 선수</b> <span class="muted">${mp.length}명 · ● 주포지션 ○ 소화 가능</span></div><div class="chips wrap" style="margin-top:4px">${mrows || '<span class="small muted">주 포지션 외에 소화 가능한 위치가 있는 선수가 없습니다.</span>'}</div></div>`;
  }
  function sharpCard() {   /* 스프링캠프 청백전·연습경기 결과 + 실전 감각 보정 중인 내 선수(sharp.js) */
    if (!L.shpTag) return ''; const c = L.campGames(), mine = L.players(U()).map(p => ({ p, s: L.shpTag(p) })).filter(x => x.s).sort((a, b) => a.s.v - b.s.v), SC = { star: '주전 위주', young: '유망주 시험', skip: '고르게' };
    if (!c && !mine.length) return ''; const nm = id => (L.S.players[id] ? esc(L.S.players[id].ko) : '-');
    const games = c && c.games.length ? c.games.map(g => `<div class="small">연습경기 vs ${esc(KO[g.opp] || g.opp)} <b>${g.rs}:${g.ra}</b> <span class="chip ${g.res === 'W' ? 'in' : g.res === 'L' ? 'warn' : ''}">${g.res === 'W' ? '승' : g.res === 'L' ? '패' : '무'}</span> <span class="muted">수훈 ${nm(g.mvpB)}·${nm(g.mvpP)}</span></div>`).join('') : '';
    const lim = a => a.length > 12 ? a.slice(0, 12).concat([null]) : a, rows = lim(mine.filter(x => x.s.v < 0)).concat(lim(mine.filter(x => x.s.v > 0).reverse())).map(x => !x ? '<span class="small muted">…</span>' : `<span class="chip ${x.s.v > 0 ? 'in' : 'warn'}" title="${esc(x.s.why)} · 컨디션 약 ${x.s.steps > 0 ? '+' : ''}${x.s.steps}단계">${esc(x.p.ko)} ${x.s.v > 0 ? '↑' : '↓'}${x.s.n}</span>`).join(' ');
    return `<div class="card"><div class="row"><h2 style="margin:0">실전 감각</h2><span class="sp"></span><span class="small muted">${c ? `청백전 ${c.scrim ? SC[c.scrim] : '미정'} · 연습경기 ${c.games.length}회` : `보정 중 ${mine.length}명`}</span></div>
      <div class="small muted" style="margin-top:4px">15일 이상 결장 뒤 복귀하면 감각이 떨어졌다가 1군 경기일마다 회복됩니다(모든 구단 같은 규칙). 스프링캠프 청백전 운영과 연습경기 수훈은 개막 직후 몇 경기일 동안만 반영되고, 연습경기는 시즌 기록·순위에 들어가지 않습니다.</div>
      ${games ? `<div style="margin-top:6px">${games}</div>` : ''}${rows ? `<div class="chips wrap" style="margin-top:6px">${rows}</div><div class="small muted" style="margin-top:4px">↓ 감각 저하 · ↑ 감각 좋음 · 숫자 = 남은 1군 경기일</div>` : ''}</div>`;
  }
  function screenTrain() {
    const S = L.S; ui.trainPv = L.trainPreview();
    const pr = L.trainPresets(), presets = pr.map(x => `<span class="presetchip"><button class="sm" data-act="trainPreset" data-a="${x.id}" title="${esc(x.tip || '내가 저장한 설정')}">${esc(x.name)}</button>${x.builtin ? '' : `<button class="sm" data-act="trainPresetDel" data-a="${x.id}" aria-label="삭제">✕</button>`}</span>`).join('');
    const slots = L.trainSlots();
    const F = L.trainForecast(), pv = ui.trainPv, risk = L.trainRiskList(), camp = L.camp(), ci = L.campInfo(), canCamp = !L.campCanSet(), log = (S.trainLog || []).slice(0, 8);
    const campSide = side => { const c = camp[side], info = L.trainFocusInfo(side), keys = L.trainFocusKeys(side).filter(k => k !== 'none'); return `<div class="small" style="margin-top:6px"><b>${side === 'B' ? '타자 캠프' : '투수 캠프'}</b></div><div class="chips wrap">${keys.map(k => `<button class="sm ${c.focus === k ? 'primary' : ''}" data-act="campSet" data-a="${side}:${k}:${c.level}" ${canCamp ? '' : 'disabled'}>${info[k].n}</button>`).join('')}</div><div class="chips wrap">${[0, 1, 2, 3].map(v => `<button class="sm ${c.level === v ? 'primary' : ''}" data-act="campSet" data-a="${side}:${c.focus}:${v}" ${canCamp ? '' : 'disabled'}>${ci.names[v]}${v ? ` · ${ci.cost[v]}억` : ''}</button>`).join('')}</div>`; };
    const coachTable = ['B', 'P'].map(side => { const info = L.trainFocusInfo(side); return L.trainFocusKeys(side).filter(k => info[k].coach).map(k => { const c = L.trainCoach(side, k); return `<tr><td class="l">${side === 'B' ? '타자' : '투수'} ${info[k].n}</td><td class="l">${esc(c.who)}</td><td>${c.rating} (${c.grade})</td><td>×${c.cf.toFixed(2)}</td></tr>`; }).join(''); }).join('');
    return `${prospectCard()}${pipelineCard()}${sharpCard()}<div class="card"><div class="row"><h2 style="margin:0">훈련 센터</h2><span class="sp"></span><span class="small muted">올 시즌 누적 ${F.days}일 · 30세 이하 평균 보정 <b class="${F.avgBonus > 0 ? 'pos' : ''}">+${F.avgBonus}%</b></span></div>
      <div class="small muted" style="margin-top:4px">훈련은 시즌 중 매일 누적되어 연말 성장(양의 성장분)에 곱해집니다. 집중한 능력치는 더 빨리 크고, 담당 코치의 능력에 따라 효과가 달라집니다. 설정은 언제든 바꿀 수 있으며 되돌리기가 됩니다.</div>
      <div class="small" style="margin-top:8px">프리셋</div><div class="chips wrap">${presets}</div>
      <div class="row" style="margin-top:6px"><input id="presetName" type="text" maxlength="12" placeholder="현재 설정을 저장할 이름" style="flex:1;min-width:0"><button class="sm" data-act="trainPresetSave">저장</button></div></div>
      ${trainSideCard('B')}${trainSideCard('P')}
      ${coachBoardCard()}
      ${posTrainCard()}
      ${foldGroup('tr_adv', '고급 설정', `역할별 ${Object.keys(L.trainCfg().groups || {}).length}개 따로 · 개인 지도 ${slots.length}명 · 기술 프로젝트 ${L.skillProjects().length}/${L.skillLimit()}개`, `      ${trainGroupCard()}
      ${weakCard()}
      ${skillCard()}
`, false)}
      ${foldGroup('tr_ana', '분석 · 보고', `${L.trainReport() ? '훈련 기여 +' + L.trainReport().total + ' · ' : ''}부상 위험 ${risk.length}명 · 보고 ${L.reportCfg().train ? L.reportCfg().train + '일마다' : '받지 않음'}`, `      <div class="card"><div class="row"><h2 style="margin:0">훈련 보고</h2><span class="sp"></span>${rptSelect('train')}<button class="sm" data-act="rptNow" data-a="train">지금 받기</button></div><div class="small muted" style="margin-top:4px">정해 둔 주기마다 방침·개별 훈련·기술 프로젝트·기간 내 부상·부상 위험·연말 예상을 요약해 대시보드 보고서로 알려 줍니다.</div></div>
      ${trainReportCard()}
      <div class="card"><h2>부상 위험 경고</h2>${risk.length ? risk.map(x => `<div class="row small"><button class="linkbtn" data-act="player" data-a="${x.p.id}"><b>${esc(x.p.ko)}</b></button> <span class="muted">${x.p.age}세</span> ${riskChip(x.r)}<span class="muted">${esc(x.r.why.join(' · '))}</span></div>`).join('') : '<div class="small muted">특별히 위험한 선수가 없습니다. 33세 이상 선수에게 강한 훈련을 하면 이곳에 표시됩니다.</div>'}</div>
      <div class="card"><h2>훈련 이력</h2>${log.length ? log.map(x => `<div class="small"><span class="muted">${x.ph === 'offseason' ? '오프시즌' : L.dateStr(x.d)}</span> ${esc(x.text)}</div>`).join('') : '<div class="small muted">변경 이력이 없습니다.</div>'}</div>`, false)}
      ${foldGroup('tr_camp', '비시즌 캠프 · 코치 담당표', `캠프 예약 ${L.campTotalCost()}억`, `      <div class="card"><div class="row"><h2 style="margin:0">비시즌 캠프</h2><span class="sp"></span><span class="small muted">${canCamp ? '지금 설정 가능' : '오프시즌에만 설정'}</span></div>
        <div class="small muted" style="margin:4px 0">새 시즌 훈련 누적에 일수(소 8·중 16·대 24일)를 더합니다. 비용은 새 시즌 행사 비용으로 계상됩니다(⚠ 비용·효과 크기는 가정값).</div>${campSide('B')}${campSide('P')}
        <div class="small" style="margin-top:8px">예약 비용 <b>${L.campTotalCost()}억</b>${canCamp ? '' : ' · 시즌이 끝나면 설정할 수 있습니다.'}</div></div>
      <div class="card"><h2>코치 담당표</h2><div class="tablewrap"><table><thead><tr><th class="l">훈련</th><th class="l">담당 코치</th><th>능력</th><th>효과</th></tr></thead><tbody>${coachTable}</tbody></table></div><div class="small muted">효과 = 1 + 0.006 × (코치 능력 − 60), 0.8~1.25배. 코치는 운영 ▸ 코치진에서 영입·해임합니다.</div></div>
`, false)}`;
  }
  const myChip = p => p.myFrom ? ` <span class="chip in" title="${esc(p.myFrom.y + ' · ' + L.fromLabel(p))}">${esc(L.fromLabel(p))}</span>` : '';   // 입단 경로 칩(예: 2라운드 지명 · FA 영입 · 외국인 영입)
  function ovrTrend(p) {
    const h = (p.ovrHist || []).slice(); if (!h.length) return ''; const cur = L.ovr(p), pts = h.map(x => ({ y: x.y, o: x.o })); if (!pts.length || pts[pts.length - 1].o !== cur || pts[pts.length - 1].y !== L.S.year) pts.push({ y: L.S.year, o: cur });
    if (pts.length < 2) return ''; const w = 220, ht = 44, lo = Math.min(...pts.map(x => x.o)) - 2, hi = Math.max(...pts.map(x => x.o)) + 2, X = i => 6 + i * (w - 12) / (pts.length - 1), Y = o => ht - 6 - (o - lo) / Math.max(1, hi - lo) * (ht - 12);
    return `<div class="small muted" style="margin:6px 0">OVR 추이 ${pts.map(x => x.o).join(' → ')} <svg width="${w}" height="${ht}" viewBox="0 0 ${w} ${ht}" style="vertical-align:middle"><polyline fill="none" stroke="currentColor" stroke-width="2" points="${pts.map((x, i) => X(i) + ',' + Y(x.o)).join(' ')}"/>${pts.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x.o)}" r="3" fill="currentColor"/>`).join('')}</svg></div>`;
  }
  function risersCard() {
    const off = L.S.off; if (!off || !off.rep) return ''; const r = off.rep.prog.filter(x => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 3); if (!r.length) return '';
    return `<div class="card"><h2>성장 하이라이트</h2><div class="small muted">올해 가장 크게 성장한 우리 팀 선수</div><div class="tablewrap"><table><tbody>${r.map(x => { const p = P(x.id); return `<tr class="click" data-act="player" data-a="${x.id}"><td class="l"><b>${esc(p.ko)}</b>${myChip(p)}</td><td class="n small">${p.age}세 · ${pos(p)}</td><td>${ovrChip(L.ovr(p))}</td><td class="n pos">▲${x.d}</td></tr>`; }).join('')}</tbody></table></div></div>`;
  }
  /* 경기 프리뷰: 다음 경기의 상대·구장·맞대결 전적·선발 매치업·관전 포인트 */
  function previewCard(g) {
    const v = L.gamePreview(g), home = g.home === U(), pf = v.pf || {}, pfTxt = pf.hr >= 1.08 ? '타자 친화' : pf.hr <= 0.85 ? '투수 친화' : '중립', race = L.raceGame ? L.raceGame(U(), v.opp) : null;
    return `<div class="card ${v.rival ? 'rivalcard' : ''}${race ? ' racecard' : ''}"><div class="row"><h2 style="margin:0">경기 프리뷰</h2><span class="muted small">${L.dateStr(g.day)} · ${home ? '홈' : '원정'}</span>${race ? `<span class="chip bad" title="시즌 막바지 5위 선 근처 팀 간 맞대결">순위 싸움 맞대결 · ${race.ra}위 vs ${race.rb}위 · ${race.gb.toFixed(1)}경기 차</span>` : ''}${v.rival ? `<span class="chip warn">${esc(L.rivalName(U(), v.opp))}</span>` : ''}</div>${rivalBlock(v.opp)}
      <div style="margin:6px 0"><b>${teamTag(v.opp)}</b> <span class="muted small">${v.rank}위 · ${v.rec} · 최근 ${v.recent.join('') || '-'}</span></div>${(() => { const ms = L.mgrStyle ? L.mgrStyle(v.opp) : null, mg = L.S.coach && L.S.coach.mgr && L.S.coach.mgr[v.opp]; return ms ? `<div class="small" style="margin:-2px 0 6px">상대 감독${mg && mg.name ? ' ' + esc(mg.name) : ''} · <b>${ms.n}</b> <span class="muted">— ${esc(ms.tip)}. 우리와의 경기에서 상대 기본 작전으로 쓰입니다.</span></div>` : ''; })()}
      <div class="kpis"><div class="kpi"><div class="l">맞대결 전적</div><div class="v">${v.h2h[0]}승 ${v.h2h[1]}패${v.h2h[2] ? ' ' + v.h2h[2] + '무' : ''}</div></div><div class="kpi"><div class="l">구장</div><div class="v" style="font-size:15px">${esc(park(g.home))}</div><div class="small muted">${pfTxt} (홈런 ${pf.hr ? pf.hr.toFixed(2) : '-'})</div></div></div>
      <div class="small" style="margin-top:6px">${v.lines.map(x => '• ' + esc(x)).join('<br>')}</div>
      ${v.bats.length ? `<div class="small muted" style="margin-top:4px">상대 핵심 타자: ${v.bats.map(b => `<a data-act="player" data-a="${b.id}">${esc(b.ko)}(${b.ovr})</a>`).join(' · ')}${v.sps.length ? ' · 선발 후보: ' + v.sps.map(b => `<a data-act="player" data-a="${b.id}">${esc(b.ko)}(${b.ovr})</a>`).join(' · ') : ''}</div>` : ''}</div>`;
  }
  /* 선수 성격·주장·클럽하우스 */
  const traitChip = p => { if (p.team !== U() || p.foreign) return ''; const k = L.traitOf(p), isC = L.S.captain === p.id; return `${isC ? ' <span class="chip in" title="주장">C</span>' : ''} <span class="chip" title="성격: ${esc(L.traitName(k))}">${esc(L.traitName(k))}</span>`; };
  function clubCard() {
    const c = L.clubhouse(), cap = c.captain, cnt = c.counts;
    return `<div class="card"><div class="row"><h2 style="margin:0">클럽하우스</h2><span class="muted small">팀 컨디션 ${c.mood >= 0 ? '+' : ''}${c.mood} · 불만 선수 ${c.unhappy}명</span></div>
      <div class="small" style="margin-top:6px">주장: ${cap ? `<b>${esc(cap.ko)}</b> (${esc(L.traitName(L.traitOf(cap)))}) — 팀 컨디션 +${L.capBonus().toFixed(1)}` : '<span class="muted">없음 — 선수 상세에서 임명하세요</span>'}</div>
      <div class="small muted" style="margin-top:4px">성격 분포: ${['clutch', 'model', 'free', 'leader', 'shy'].map(k => `${esc(L.traitName(k))} ${cnt[k] || 0}`).join(' · ')}</div>
      <div class="small muted" style="margin-top:4px">승부사: 포스트시즌 컨디션 +1 · 모범생: 불만 드묾 · 자유분방/소심형: 부진에 취약 · 리더형: 면담·주장 효과 ↑. 선수 요청 트레이드·갈등 이벤트가 성격에 따라 발생합니다.</div></div>`;
  }
  function quickSheet() {
    if (!ui.quick || !L) return ''; const p = P(ui.quick); if (!p) return ''; const mine = p.team === U();
    const btn = (k, lab, cls) => `<button class="${cls || ''}" style="width:100%;min-height:48px;margin-top:8px" data-act="quickAct" data-a="${p.id}|${k}">${lab}</button>`;
    return `<div class="sheet-bg" data-act="quickClose"><div class="sheet" data-stop="1" role="dialog" aria-label="빠른 메뉴"><div class="grabber"></div><h2>${esc(p.ko)} <span class="muted small">${pos(p)} · ${p.age}세 · OVR ${L.ovr(p)}</span></h2>
      ${mine ? btn('toggle', p.active ? '2군으로 내림' : L.isInj(p) ? '부상자 명단(등록 불가)' : '1군 등록', p.active ? '' : 'primary') + (p.foreign ? '' : btn('captain', L.S.captain === p.id ? '주장 해임' : '주장 임명')) : ''}${btn('detail', '상세 보기')}<button style="width:100%;min-height:44px;margin-top:8px" data-act="quickClose">닫기</button></div></div>`;
  }
  function presetCard() {
    const pr = L.S.presets || {}, nm = pl => pl && pl.length ? pl.map(x => (P(x.id) || { ko: '?' }).ko).slice(0, 4).join('·') + '…' : '저장 없음';
    return `<div class="card"><div class="row"><h2 style="margin:0">라인업 프리셋</h2><span class="sp"></span><label class="row small" style="gap:4px"><input type="checkbox" data-act="presetOn" ${pr.on ? 'checked' : ''}>상대 선발에 따라 자동 적용</label></div>
      <div class="small muted" style="margin:4px 0 8px">현재 라인업을 상대 선발의 투구 손에 맞춰 저장해 두면, 경기 시작 때 상대 선발이 정해진 뒤 자동으로 바꿔 끼웁니다(선수가 부상·2군이면 적용 안 함).</div>
      ${[['L', '좌투 상대'], ['R', '우투 상대']].map(([h, lab]) => `<div class="row small" style="gap:6px;margin-bottom:6px"><b style="min-width:64px">${lab}</b><span class="muted" style="flex:1">${esc(nm(pr[h]))}</span><button class="sm" data-act="presetSave" data-a="${h}">현재 라인업 저장</button>${pr[h] ? `<button class="sm" data-act="presetClear" data-a="${h}">삭제</button>` : ''}</div>`).join('')}</div>`;
  }
  /* ---------------- 체력 게이지 · 교체형 콜업 · 변경 요약 · 할 일 함 ---------------- */
  const gauge = p => { if (!p || p.type !== 'P') return ''; const r = L.restInfo(p); return `<span class="gauge ${r.level}" title="남은 체력 ${r.left} · ${r.label}"><span class="gbar"><i style="width:${r.left}%"></i></span><span class="gtxt"><span class="gl">체력 </span>${r.left}<span class="gl"> · ${r.label}</span></span></span>`; };
  function openSwap(upId, ev) { const p = P(upId); if (!p) return; if (L.isInj(p)) { toast(`${p.ko}은(는) 부상자 명단입니다.`); return; } const lk = L.lockLeft(p); if (lk > 0) { toast(`${p.ko}은(는) 2군 말소 후 10경기일이 지나야 1군에 등록할 수 있습니다. (${lk}일 남음)`); return; } ui.swap = { up: upId, ev: ev || null }; render(); }
  function swapSheet() {
    const sw = ui.swap; if (!sw || !L) return ''; const up = P(sw.up); if (!up || up.active) { ui.swap = null; return ''; }
    const open = L.players(U()).filter(p => p.active).length < L.activeMax(), f = formOf(up), cands = L.downCandidates(up.id);
    const rows = cands.map(c => { const q = c.p, fm = formOf(q); return `<button data-act="swapPick" data-a="${q.id}" ${c.block ? 'disabled' : ''} style="width:100%;display:flex;gap:8px;align-items:center;text-align:left;min-height:52px;margin-top:6px"><span style="flex:1;min-width:0"><b>${esc(q.ko)}</b> <span class="muted small">${pos(q)} · ${q.age}세</span>${c.role ? ` <span class="chip warn">${c.role}</span>` : ''}${c.block ? ` <span class="chip bad">${c.block}</span>` : ''}<div class="small muted">${fm ? '최근 ' + esc(fm.txt) : '최근 기록 없음'}${q.type === 'P' ? ' · ' + gauge(q) : ''}</div></span>${ovrChip(L.ovr(q))}</button>`; }).join('');
    return `<div class="sheet-bg" data-act="swapClose"><div class="sheet" data-stop="1" role="dialog" aria-label="1군 콜업"><div class="grabber"></div>
      <h2>${esc(up.ko)} 1군 올리기 <span class="muted small">${pos(up)} · OVR ${L.ovr(up)}</span></h2><div class="small muted">${f ? '2군 최근 ' + esc(f.txt) + ' · ' : ''}누구와 교체할까요? (약한 선수·부진한 선수부터 추천)</div>
      ${open ? `<button class="primary" data-act="swapPick" data-a="none" style="width:100%;min-height:48px;margin-top:8px">교체 없이 등록 (엔트리 ${L.players(U()).filter(p => p.active).length}/${L.activeMax()})</button>` : ''}
      <div style="margin-top:4px">${rows || '<p class="muted">교체할 수 있는 1군 선수가 없습니다.</p>'}</div><button style="width:100%;min-height:44px;margin-top:8px" data-act="swapClose">취소</button></div></div>`;
  }
  function screenFA() {
    const S = L.S, mk = !!(S.faMkt && !S.faMkt.closed), tab = ui.faTab || 'dom';
    const all = L.faList(), cnt = { dom: all.filter(p => !p.foreign).length, for: all.filter(p => p.foreign && !p.aq).length, aq: all.filter(p => p.foreign && p.aq).length };
    const tabSeg = tseg([['dom', '국내 FA'], ['for', '외국인'], ['aq', '아시아쿼터']].map(t => [t[0], `${t[1]} ${cnt[t[0]]}`]), 'fatab', tab, 'aria-selected', 'FA 구분'), tabBar = `<div class="rtrow" style="margin:0 0 8px">${tabSeg}</div>`;
    if (tab !== 'dom') return faCalendar() + faFeedCard() + tabBar + screenFAForeign(tab === 'aq', all);
    const list = all.filter(p => !p.foreign).sort((a, b) => ui.faSort === 'ovr' ? L.ovr(b) - L.ovr(a) : ui.faSort === 'age' ? a.age - b.age : L.war(b) - L.war(a)).slice(0, 80);
    const rowsA = list.map(p => {
      const tm = L.faTerms(p, U()), fr = p.foreign, o = fr ? null : Object.assign(L.faDefaultOffer(p, U()), (ui.faIn || {})[p.id] || {}), per = o ? (o.bonus + o.salary * o.years) / o.years : 0, bi = fr || !tm.graded ? null : L.faBidInfo(p.id);
      const req = fr ? `<td class="n">${money(Math.min(L.askSalary(p), L.foreignCap(p, U())))}</td><td class="small muted">외국인 1년</td>` : tm.graded ? `<td class="n">${f1(tm.req(tm.pref))}<div class="small muted">시장가 ${f1(tm.mv)}${tm.ext ? ' · 이적 +4%' : ''}${tm.disc > 0 ? ' · <b class="pos">충성 할인 −' + Math.round(tm.disc * 1000) / 10 + '%</b>' : ''}${tm.comp > 1 ? ' · 경쟁 +' + Math.round((tm.comp - 1) * 1000) / 10 + '%' : ''}</div></td><td class="small muted">${tm.pref}년 선호 · 총 ${f1(tm.req(tm.pref) * tm.pref)}억</td>` : `<td class="n">${f1(tm.req(1))}</td><td class="small muted">1년 계약만 가능(FA 자격 없음)</td>`;
      const offer = fr ? (L.fbOn && L.fbOn() ? `<button class="sm ${L.fbMine(p.id) ? '' : 'primary'}" data-act="fbOpen" data-a="${p.id}">${L.fbMine(p.id) ? '제시 수정' : '제시'}</button>` : `<button class="sm primary" data-act="negOpen" data-a="${p.id}|foreign">협상</button>`) : `<select data-sel="fayears" data-a="${p.id}" ${tm.graded ? '' : 'disabled'}>${Array.from({ length: tm.maxYears }, (_, i) => i + 1).map(y => `<option value="${y}" ${y === o.years ? 'selected' : ''}>${y}년</option>`).join('')}</select> 연봉 <input class="num" type="number" step="0.1" min="0.3" style="width:64px" data-sel="fasal" data-a="${p.id}" value="${o.salary}"> ${tm.graded ? `계약금 <input class="num" type="number" step="0.1" min="0" style="width:64px" data-sel="fabonus" data-a="${p.id}" value="${o.bonus}">` : ''} <button class="sm primary" data-act="signFA" data-a="${p.id}">제시</button> <button class="sm" data-act="negOpen" data-a="${p.id}|fa" title="선수와 마주 앉아 협상합니다">협상</button>`;
      return `<tr><td class="l"><b>${esc(p.ko)}</b>${legendChip(p)}</td><td class="l">${pos(p)}</td><td class="n">${p.age}</td><td>${ovrChip(L.ovr(p))}</td><td class="l">${faChip(p)}${p.faInfo && p.faInfo.from ? ` <span class="muted small">${KO[p.faInfo.from] || ''}</span>` : ''}</td><td class="l">${subHtml(p)}</td>${req}${mk ? `<td class="l small">${bidCell(bi)}</td>` : ''}<td>${offer}${bi && bi.best ? ` <button class="sm" data-act="faBeat" data-a="${p.id}" title="경쟁 입찰을 넘는 최소 제시를 입력칸에 채웁니다">경쟁 이기는 제시</button>` : ''}</td></tr>`;
    });
    const nC = 9 + (mk ? 1 : 0), gOf = p => { const g = p.faInfo && p.faInfo.grade; return !g ? '-' : ['A', 'B', 'C'].includes(g) ? g : 'X'; };   /* 모르는 등급도 빠지지 않게 'X' 묶음 */
    const body = [['A', 'A등급 FA'], ['B', 'B등급 FA'], ['C', 'C등급 FA'], ['X', '기타 등급 FA'], ['-', 'FA 자격 없음(1년 계약)']].map(([g, nm]) => { const idx = list.map((p, i) => gOf(p) === g ? i : -1).filter(i => i >= 0); if (!idx.length) return ''; const k = 'fa_g_' + g, op = foldOpen(k, true), av = idx.reduce((a, i) => a + L.ovr(list[i]), 0) / idx.length;
      return grpHead(k, nm, `${idx.length}명 · 평균 OVR ${av.toFixed(1)}`, nC, op) + (op ? idx.map(i => rowsA[i]).join('') : ''); }).join('');
    return `${faCalendar()}${faFeedCard()}${persuadeCard()}${protectCard()}<div class="card rtool"><div class="rtrow"><h2>국내 FA 시장</h2><span class="muted small">${list.length}명</span>${tabSeg}<select data-sel="fasort" title="정렬"><option value="war" ${ui.faSort === 'war' ? 'selected' : ''}>가치순</option><option value="ovr" ${ui.faSort === 'ovr' ? 'selected' : ''}>능력치순</option><option value="age" ${ui.faSort === 'age' ? 'selected' : ''}>나이순</option></select></div><div class="rtrow"><span class="muted small">${cbtText(U())} · FA 여유자금 <b class="fg">${L.faRoom(U()).toFixed(1)}억</b> · 보유 ${S.teams[U()].ids.length}명 · 외부 FA ${L._faCount(U())}/3 · 외국인 일반 ${L.foreignOf(U()).filter(x => !x.aq).length}/3 + AQ ${L.foreignOf(U()).filter(x => x.aq).length}/1</span></div></div>
      <div class="card tcard">${list.length ? `<div class="tablewrap"><table class="rost"><thead><tr><th class="l">선수</th><th class="l">포지션</th><th>나이</th><th>OVR</th><th class="l">FA 등급·원소속</th><th class="l">세부 능력</th><th>요구 연 보수(억)</th><th class="l">요구 조건</th>${mk ? '<th class="l">경쟁 현황</th>' : ''}<th class="l">제시 (연 보수 = 연봉 + 계약금 ÷ 기간)</th></tr></thead><tbody>${body}</tbody></table></div>` : '<p class="muted" style="padding:10px 12px">시장에 나온 FA가 없습니다. 오프시즌에 계약이 끝난 선수가 시장에 나옵니다.</p>'}</div>`;
  }

  function draftMain(ctx) {   // 드래프트 진행 화면(시즌 중 드래프트 · 구 저장 파일의 오프시즌 드래프트 공용)
      const S = L.S, d = L.dr(), onClock = L.draftOnClock(), mine = onClock === U(), pool = d.pool.map(id => P(id)).filter(p => L.scKnown(p)).sort((a, b) => L.draftBoardScore(b) - L.draftBoardScore(a)), ex = L.draftExpect(), needs = L.draftNeeds();
      const pr = pool.slice(0, 60).map(p => `<tr><td class="l"><b>${esc(p.ko)}</b>${p.pro && p.pro.unl ? ' <span class="chip ks">명단 밖</span>' : ''}</td><td class="l">${p.type === 'B' ? posName[p.pos] : (p.role === 'SP' ? '선발형' : '구원형')}</td><td class="n">${p.age}</td><td>${L.scoutEst(p).seen ? `<span class="chip" title="현재 능력 추정 범위">${L.scoutEst(p).oLo}~${L.scoutEst(p).oHi}</span>` : '<span class="chip" title="우리 스카우트가 보지 않은 후보">미관찰</span>'}</td><td class="l small">${L.draftTags(p).map(t => `<span class="chip ${t.cls}">${esc(t.label)}</span>`).join(' ')} ${hintChip(p)}${stakeChip(p)}${depthChip(p)}</td><td class="n small" title="언론 예상 순위(공개 평가 기준, 남은 후보 중) — 실제 AI 구단 지명과 다를 수 있음">${ex[p.id] ? ex[p.id].rank + '위' + ({ now: '', likely: ' <span class="pos">남을듯</span>', maybe: ' <span class="muted">불확실</span>', gone: ' <span class="neg">먼저 지명</span>' }[ex[p.id].avail] || '') : ''}</td><td class="l">${L.scoutEst(p).seen ? `<span class="chip ${L.scoutEst(p).ceil >= 57 ? 'in' : ''}" title="스카우트 추정 범위 ${L.scoutEst(p).cLo}~${L.scoutEst(p).cHi} — 실제 정점은 달라질 수 있습니다">${gradeRange(L.scoutEst(p))}급 ${L.tierLabel(L.scoutEst(p).ceil)}</span> <span class="chip ${confCls(L.scoutEst(p).conf)}">${L.scoutEst(p).conf}</span>` : '<span class="muted small">—</span>'}</td><td>${mine ? `<button class="sm primary" data-act="draftPick" data-a="${p.id}">지명</button>` : ''}</td></tr>`).join('');
      const picks = d.picks.slice(-14).reverse().map(x => `<tr><td class="l n">${x.pick}</td><td class="l">${teamTag(x.team)}</td><td class="l">${esc(P(x.id).ko)}</td></tr>`).join('');
      const myp = d.picks.filter(x => x.team === U()).map(x => esc(P(x.id).ko)).join(', ');
      const lastPk = d.picks[d.picks.length - 1], stage = lastPk ? `<div class="draftstage"><div class="small muted">${Math.ceil(lastPk.pick / 10)}라운드 ${((lastPk.pick - 1) % 10) + 1}순위 · ${KO[lastPk.team]}</div><div class="dname">${esc(P(lastPk.id).ko)}${lastPk.team === U() ? ' <span class="chip in">우리 구단 지명</span>' : ''}</div><div class="small">${esc(L.draftIntro(lastPk.id))}</div>${L.draftDay().lastRx ? `<div class="small" style="margin-top:4px">${rxChip(L.draftDay().lastRx)} ${esc(L.draftDay().lastRx.text)}</div>` : ''}</div>` : '';
      const topPk = mine ? `<div class="card"><h2>스카우트 추천</h2><div class="small muted">내 스카우트 추정 기준 상위 3명입니다. 확신도가 낮으면 실제와 크게 다를 수 있습니다(스카우팅 탭에서 관찰해 오차를 줄일 수 있습니다).</div>${pool.slice(0, 3).map(p => `<div class="row small" style="margin-top:6px"><b>${esc(p.ko)}</b> <span class="muted">${progLabel(p)} · ${p.age}세</span> ${estChips(p)}<span class="sp"></span><button class="sm primary" data-act="draftPick" data-a="${p.id}">지명</button></div>`).join('')}</div>` : '';
      return `${draftDayCard()}${stage}${topPk}<div class="card"><div class="row"><h2>신인 드래프트</h2><span class="muted small">${d.pick}/${d.order.length}번째 지명 · ${onClock ? (mine ? '<b class="pos">내 차례</b>' : KO[onClock] + ' 차례') : '종료'}</span><span class="sp"></span>${onClock && !mine ? (ui.draftT ? '<button data-act="draftSkip">건너뛰기</button>' : '<button data-act="draftSim">발표 보기</button><button data-act="draftSkip">내 차례까지 바로</button>') : ''}${onClock ? '<button data-act="draftAuto">나머지 자동 지명</button>' : ctx === 'off' ? '<button class="primary" data-act="toFA">FA 시장으로</button>' : d.done ? '<button data-act="go" data-a="home">홈으로</button>' : '<button class="primary" data-act="draftEnd">드래프트 마감 · 시즌 계속</button>'}</div>
        <p class="small muted" style="margin:6px 0">스카우트 평가(능력치·성장 상한 등급)는 오차가 있어 지명 순번이 높아도 크게 못 클 수 있고, 하위 지명에서 대성하기도 합니다. 지명 순서는 ${ctx === 'off' ? '정규시즌 성적 역순' : '전년도 정규시즌 성적 역순(실제 KBO와 같음)'}이고 11라운드까지 진행합니다(규약 제110조). 구단은 대졸 예정 선수를 1명 이상 지명해야 하므로, 아직 없다면 마지막 지명은 대졸 예정자만 고를 수 있습니다. ${ctx === 'off' ? '신인은 2군으로 들어옵니다.' : '지명 선수는 정규시즌이 끝난 뒤 오프시즌에 입단해 2군으로 들어옵니다.'} 내 지명: ${myp || '없음'}</p></div>
        <div class="grid"><div class="card"><h2>지명 가능 선수</h2><div class="small muted">우리 스카우트가 찾지 못한 공개 명단 밖 후보는 이 표에 없습니다 — 그 후보를 아는 다른 구단은 지명할 수 있습니다.</div><div class="small muted" style="margin:2px 0">포지션 보유 현황: ${Object.values(needs).map(n => `<span class="${n.level === 'high' ? 'neg' : n.level === 'mid' ? 'warn' : ''}">${esc(n.name)} ${n.have}/${n.target}</span>`).join(' · ')}</div><label class="row small" style="gap:6px;margin:4px 0"><input type="checkbox" data-act="draftNeed" ${L.S.draftNeedOn ? 'checked' : ''}>필요 포지션 가중(보드 점수 최대 +4) <span class="muted">· 끄면 스카우트 추정 순위 그대로</span></label><div class="tablewrap tall"><table><thead><tr><th class="l">선수</th><th class="l">유형</th><th>나이</th><th>OVR(추정)</th><th class="l">태그</th><th title="언론 예상 순위(공개 평가 기준). 내 지명 순번까지 남아 있을 가능성 — AI 구단은 자체 스카우팅으로 지명하므로 다를 수 있음">언론 순위</th><th class="l">성장 상한·확신도</th><th></th></tr></thead><tbody>${pr}</tbody></table></div></div>
        <div class="card"><h2>최근 지명</h2><div class="tablewrap"><table><tbody>${picks || '<tr><td class="muted">아직 없습니다.</td></tr>'}</tbody></table></div></div></div>${draftBoardCard()}${draftReportCard()}`;
    }
  function draftJoinCard() {   // 오프시즌: 9월에 지명한 신인 입단
    const d = L.S.off.draft, mine = d.picks.filter(x => x.team === U()), per = Math.round(d.order.length / d.rounds);
    return `<div class="card"><div class="row"><h2>신인 입단</h2><span class="sp"></span><button class="primary" data-act="toFA">FA 시장으로</button></div><p class="small muted" style="margin:4px 0">${L.S.year}년 9월 드래프트에서 지명한 선수들이 입단해 2군으로 들어왔습니다. 보유 선수 ${L.S.teams[U()].ids.length}명.</p>${L.rosterOver() ? `<p class="small neg" style="margin:4px 0">보유 한도 ${L.S.teams[U()].ids.length - L.rosterOver()}명을 ${L.rosterOver()}명 넘었습니다. 새 시즌 개막 전까지 방출·트레이드로 정리하지 않으면 시장 가치가 낮은 선수부터 자동 방출됩니다.</p>` : ''}
      <div class="tablewrap"><table><thead><tr><th class="l">순번</th><th class="l">선수</th><th class="l">유형</th><th>나이</th></tr></thead><tbody>${mine.map(x => { const p = P(x.id); return `<tr class="click" data-act="player" data-a="${x.id}"><td class="l n">${Math.floor((x.pick - 1) / per) + 1}R · ${x.pick}</td><td class="l"><b>${esc(p.ko)}</b></td><td class="l">${p.type === 'B' ? posName[p.pos] : (p.role === 'SP' ? '선발형' : '구원형')}</td><td class="n">${p.age}</td></tr>`; }).join('') || '<tr><td class="muted">지명 선수가 없습니다.</td></tr>'}</tbody></table></div></div>${draftReportCard()}${draftBoardCard()}`;
  }
  function draftTeaser() {   // 스카우트 화면 위: 다가오는 드래프트 · 진행 중 · 결과
    const S = L.S; if (S.phase !== 'regular' && S.phase !== 'preseason' && S.phase !== 'regular_done') return ''; const d = L.dr();
    if (d && d.live && !d.done) return `<div class="card hl"><div class="row"><b>📣 신인 드래프트 진행 중</b><span class="sp"></span><button class="primary sm" data-act="go" data-a="draft">드래프트로</button></div></div>`;
    if (d && d.done) return `<div class="card"><div class="row"><span class="small">${S.year + 1} 신인 드래프트 종료 — 우리 구단 ${d.picks.filter(x => x.team === U()).length}명 지명(시즌 뒤 입단)</span><span class="sp"></span><button class="sm" data-act="go" data-a="draft">결과 보기</button></div></div>`;
    const di = L.draftDayIdx(), left = di - S.day, b = L._draftBase(S.year + 1), my = b.st1.indexOf(U()) + 1;
    return `<div class="card"><div class="row"><span class="small">📅 <b>${S.year + 1} 신인 드래프트</b> ${L.dateStr(di)}${left > 0 ? ` · ${left}일 뒤` : ''} · 우리 1라운드 <b>${my}순번</b> <span class="muted">(${S.year - 1} 정규시즌 성적 역순)</span></span><span class="sp"></span><button class="sm" data-act="go" data-a="draft">지명 순서</button></div></div>`;
  }
  function screenDraft() {   // 시즌 중 드래프트 화면
    const S = L.S; if (S.phase === 'offseason') { ui.screen = 'offseason'; return screenOffseason(); }
    const d = L.dr(); if (d) return draftMain('season');
    const D = S.year + 1, b = L._draftBase(D), di = L.draftDayIdx(), mine = [];
    for (let r = 0; r < 11; r++) { const row = r === 0 ? b.st1 : b.st; mine.push(r * row.length + row.indexOf(U()) + 1); }
    return `<div class="card"><h2>${D} KBO 신인 드래프트</h2><p class="small muted" style="margin:4px 0">실제 KBO처럼 정규시즌 막바지인 <b>${L.dateStr(di)}</b>(그날 경기 전)에 열립니다${di > S.day ? ` — ${di - S.day}일 뒤` : ''}. 지명 순서는 <b>${S.year - 1} 정규시즌 성적 역순</b>이고 11라운드까지, 2라운드부터도 같은 순서입니다(경쟁균형세 하락·지명권 양도 반영 전). 지명 선수는 시즌이 끝난 뒤 입단합니다.</p>
      <div class="tablewrap"><table><thead><tr><th>순번</th><th class="l">구단</th><th class="l">${S.year - 1} 순위</th></tr></thead><tbody>${b.st1.map((t, i) => `<tr${t === U() ? ' class="hl"' : ''}><td class="n">${i + 1}</td><td class="l">${teamTag(t)}</td><td class="l small">${b.st.length - b.st.indexOf(t)}위</td></tr>`).join('')}</tbody></table></div>
      <p class="small" style="margin:6px 0 0">우리 지명 순번: ${mine.join(', ')}</p><div class="row" style="margin-top:6px"><button class="sm" data-act="go" data-a="scout">후보 관찰하기</button></div></div>`;
  }
  /* ---------------- 오프시즌 ---------------- */
  function screenOffseason() {
    const S = L.S, off = S.off; if (!off) return '<div class="card"><p class="muted">지금은 오프시즌이 아닙니다.</p></div>';
    const steps = [['review', '시즌 결산·재계약'], ['draft', '신인 드래프트'], ['fa', 'FA 시장']], cur = off.step;
    const bar = `<div class="tabs">${steps.map(s => `<button role="tab" aria-selected="${cur === s[0]}">${s[1]}</button>`).join('')}</div>`;
    if (cur === 'review') {
      const h = S.history[S.history.length - 1], prog = off.rep.prog.slice().sort((a, b) => b.d - a.d);
      const pr = prog.map(x => `<tr class="click" data-act="player" data-a="${x.id}"><td class="l">${esc(P(x.id).ko)}</td><td class="n">${P(x.id).age}</td><td>${ovrChip(L.ovr(P(x.id)))}</td><td class="n ${x.d > 0 ? 'pos' : x.d < 0 ? 'neg' : ''}">${x.d > 0 ? '▲' : x.d < 0 ? '▼' : ''}${Math.abs(x.d)}</td></tr>`).join('');
      const pctTxt = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(Math.round(x * 100)) + '%';
      const ex = off.rep.expiring.map(id => { const p = P(id), ask = L.resignAsk(p), rv = L.salaryReview(p), arbOk = L.arbEligible(p), pend = off.arbPending && off.arbPending[id]; return `<tr><td class="l"><b>${esc(p.ko)}</b><div class="small muted">${pos(p)} · ${p.age}세</div></td><td>${ovrChip(L.ovr(p))}</td><td class="l">${faStatus(p) || (L.tOptDue && L.tOptDue(p) ? `<span class="small">외국인 · <b>구단 옵션</b> ${money(L.tOptDue(p).sal)}</span><div class="small muted">포기 시 바이아웃 ${money(L.tOptDue(p).buy)}</div>` : '<span class="muted small">외국인(1년 계약)</span>')}</td><td class="n">${money(rv.prev)}</td><td class="n">${money(ask)} <span class="chip ${rv.pct > 0.05 ? 'warn' : rv.pct < -0.05 ? 'in' : ''}" title="전년 연봉 대비">${pctTxt(rv.pct)}</span>${L.loyDiscount(p, p.team) > 0 ? `<div class="small pos">충성 할인 −${Math.round(L.loyDiscount(p, p.team) * 500) / 10}%</div>` : ''}<div class="small muted">${rv.reasons.map(esc).join(' · ')}</div></td><td><button class="sm primary" data-act="negOpen" data-a="${id}|resign">협상</button> <button class="sm" data-act="resign" data-a="${id}" title="요구액 그대로 1년 재계약${L.tOptDue && L.tOptDue(p) ? ' (구단 옵션은 포기, 바이아웃 지급)' : ''}">1년 바로 계약</button>${p.foreign && L.tOptDue ? (L.tOptDue(p) ? ` <button class="sm primary" data-act="tOptUse" data-a="${id}" title="2년 차 연봉 ${L.tOptDue(p).sal}억으로 1년 계약(선수는 거절할 수 없음)">옵션 행사</button>` : (q => ` <button class="sm" data-act="resign1p1" data-a="${id}" title="1년 차 ${q.s1}억 + 2년 차 ${q.s2}억 구단 옵션(내년 시즌 뒤 구단이 결정, 포기 시 바이아웃 ${q.buy}억). KBO는 입단 2년 차부터 재계약 시 다년 계약을 허용합니다.">1+1 재계약</button>`)(L.tOptQuote(p, ask))) : ''}${arbOk ? ` <button class="sm" data-act="arbOpen" data-a="${id}" title="연봉에 합의하지 못하면 연봉조정(중재)을 신청합니다">${pend ? '조정 결과' : '연봉조정'}</button>` : ''}</td></tr>`; }).join('');
      return `${bar}${growthBanner()}${abroadCard()}<div class="card"><h2>${S.year} 시즌 결산</h2><p style="margin:0">${S.year}년 최종 ${h.userRank}위 (${h.userRec.w}승 ${h.userRec.l}패 ${h.userRec.d}무) · 우승 ${h.champion ? teamTag(h.champion) : '-'}</p>${off.rep.retired.length ? `<p class="small muted">은퇴: ${off.rep.retired.map(id => esc(P(id).ko)).join(', ')}</p>` : ''}</div>
        <div class="card"><h2>계약 만료 선수</h2>${off.rep.auto ? `<p class="small muted" style="margin:0 0 6px">연봉 2억 미만·35세 미만의 FA 자격 없는 선수 ${off.rep.auto}명은 시장 요구액으로 자동 재계약되었습니다.</p>` : ''}${ex ? '<div class="row" style="margin-bottom:6px"><button class="sm" data-act="resignAll">외국인 제외 전원 재계약(1년)</button></div>' : ''}${ex ? `<div class="tablewrap"><table><thead><tr><th class="l">선수</th><th>OVR</th><th class="l">FA</th><th title="올해 연봉">전년 연봉</th><th title="선수 요구 1년 연봉(전년 대비)">요구 연봉</th><th></th></tr></thead><tbody>${ex}</tbody></table></div>` : '<p class="muted">계약이 만료된 선수가 없습니다.</p>'}<p class="small muted">재계약은 모두 1년(연봉 계약)입니다. 외국인은 1+1(2년 차 구단 옵션: 2년 차 연봉 = 1년 차의 1.1배, 포기 시 2년 차 연봉의 6% 바이아웃)도 맺을 수 있습니다. 요구 연봉은 올해 성적(WAR)에 비례하고, 팀이 가을야구에 실패했으면 우수 선수가 아닌 경우 삭감 방향으로 보정됩니다(삭감 한도 −30%). 여러 해 계약은 FA 시장에서 계약금을 포함해 협상합니다. FA 자격이 있는 선수를 재계약하지 않으면 FA 시장으로 나가며(등급에 따라 보상 발생), FA 자격이 없는 선수와 합의하지 못하면 <b>연봉조정</b>(활동 3년 이상, 규약 제75~80조)을 거칩니다. 3년 미만은 구단 제시액으로 계약합니다.</p></div>${(off.rep.arb || []).length ? `<div class="card"><h2>연봉조정 결과</h2>${off.rep.arb.map(a => `<div class="small"><b>${esc(a.ko)}</b> 전년 ${money(a.prev)} · 선수 ${money(a.playerAsk)} vs 구단 ${money(a.clubFig)} → <b>${a.win === 'player' ? '선수안' : '구단안'} ${money(a.final)}</b></div>`).join('')}</div>` : ''}
        ${foldGroup('off_growth', '연말 성장·노화 리포트', `내 선수 ${off.rep.prog.length}명 · 결산 리포트·성장 하이라이트 포함`, `${reportCard()}${risersCard()}        <div class="card"><h2>선수 성장·노화 (내 팀)</h2><div class="tablewrap tall"><table><thead><tr><th class="l">선수</th><th>나이</th><th>OVR</th><th>변화</th></tr></thead><tbody>${pr}</tbody></table></div></div>
`, false)}
        <div class="row"><button class="primary big" data-act="toDraft">계약 확정 · 드래프트로</button></div>`;
    }
    if (cur === 'draft') return bar + (off.draft && off.draft.joined ? draftJoinCard() : draftMain('off'));
    return `${bar}${screenFA()}<div class="row"><button class="primary big" data-act="toSeason">FA 종료 · 새 시즌 시작</button></div>`;
  }

  /* ---------------- 저장·설정 ---------------- */
  const pref = (k, d) => { try { const v = localStorage.getItem('kbo_' + k); return v === null ? d : v; } catch (e) { return d; } };
  const setPref = (k, v) => { try { localStorage.setItem('kbo_' + k, v); } catch (e) { /* 저장소 사용 불가 */ } };
  const applyFont = () => { document.documentElement.style.fontSize = ({ s: '15px', m: '', l: '17px', xl: '19px' })[pref('fs', 'm')] || ''; };
  /* 축하·효과음(화면 연출, 게임 결과와 무관): 꽃가루(동작 줄이기 설정이면 생략), 브라우저 합성 효과음(기본 꺼짐 — 실제 응원가·구단 음원 사용 안 함), 진동(기존 '진동' 설정) */
  const FX = {
    ac: null,
    audio() { if (pref('sfx', '0') !== '1') return null; try { this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)(); if (this.ac.state === 'suspended') this.ac.resume(); return this.ac; } catch (e) { return null; } },
    noise(ac, dur, f0, f1, gain, t0) { const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1); const src = ac.createBufferSource(); src.buffer = buf; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(f0, t0); bp.frequency.linearRampToValueAtTime(f1, t0 + dur); const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.02, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); src.connect(bp).connect(g).connect(ac.destination); src.start(t0); src.stop(t0 + dur); },
    tone(ac, f, t0, dur, gain) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.setValueAtTime(f, t0); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.02); },
    play(kind) { const ac = this.audio(); if (!ac) return; const t = ac.currentTime + 0.01;
      if (kind === 'crack') this.noise(ac, 0.07, 2600, 1800, 0.5, t);
      if (kind === 'roar') this.noise(ac, 1.4, 700, 1100, 0.18, t + 0.05);
      if (kind === 'fanfare') [523, 659, 784, 1047].forEach((f, i) => this.tone(ac, f, t + 0.15 + i * 0.13, i === 3 ? 0.4 : 0.12, 0.07));   // 게임 전용 짧은 오르간풍 아르페지오(창작)
      if (kind === 'k') this.noise(ac, 0.12, 300, 160, 0.25, t); },
    vib(pattern) { if (pref('vib', '1') === '1' && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) { /* 미지원 */ } } },
    confetti(n) { try { if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) { /* 무시 */ } const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true'); const cols = ['#ffd23f', '#ff6b6b', '#4dabf7', '#51cf66', getComputedStyle(document.documentElement).getPropertyValue('--tp') || '#c3262b', '#fff'];
      for (let i = 0; i < (n || 90); i++) { const c = document.createElement('i'); c.style.left = (Math.random() * 100) + 'vw'; c.style.background = cols[i % cols.length]; c.style.animationDelay = (Math.random() * 0.5) + 's'; c.style.animationDuration = (1.8 + Math.random() * 1.4) + 's'; c.style.transform = `rotate(${Math.random() * 360}deg)`; box.appendChild(c); }
      document.body.appendChild(box); setTimeout(() => box.remove(), 3800); },
    once(key, fn) { const k = 'cel_' + key; if (pref(k, '') === '1') return; setPref(k, '1'); fn(); }
  };
  const buzz = () => { if (pref('vib', '1') === '1' && navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* 미지원 */ } } };
  const favs = () => (L.S.favs = L.S.favs || []);
  /* 단장 위임: 분야별 켜기·성향·지금 맡기기·단장 보고서(결정과 이유) */
  function gmCard(compact) {
    if (!L.gm) return ''; const g = L.gm(), A = L.gmAreas(), ST = L.gmStyles(), on = Object.keys(A).filter(k => g.on && g.on[k]), rep = L.gmReport();
    const chips = Object.entries(A).map(([k, n]) => `<button class="sm" aria-pressed="${!!(g.on && g.on[k])}" data-act="gmToggle" data-a="${k}">${n}</button>`).join('');
    const byArea = rep ? Object.keys(A).map(k => [k, rep.items.filter(x => x.area === k)]).filter(x => x[1].length) : [];
    return `<div class="card gmcard"><div class="row"><h2 style="margin:0">단장 위임</h2><span class="sp"></span>${on.length ? `<span class="chip in">${on.length}개 분야 위임 중</span>` : '<span class="chip">직접 운영</span>'}</div>
      <div class="small muted" style="margin:4px 0 8px">맡긴 분야는 단장이 감독이 보는 정보(OVR·WAR·스카우트 추정)로 판단해 기존 절차대로 처리합니다. 예산·상한 규칙은 똑같이 적용됩니다.</div>
      <div class="chips wrap">${chips}</div>
      <div class="row small" style="gap:8px;margin-top:8px;flex-wrap:wrap"><b>성향</b><select data-sel="gmstyle">${Object.entries(ST).map(([k, n]) => `<option value="${k}" ${g.style === k ? 'selected' : ''}>${n}</option>`).join('')}</select>${on.length ? '<button class="sm primary" data-act="gmRun">지금 맡기기</button>' : ''}</div>
      ${moreTip('재계약: 우리 국내 선수 상위 26번째 OVR을 기준선으로(윈나우 −2, 36세 이상 +3, 리빌딩은 31세 이상 +4·26세 이하 −4), 경쟁균형세 상한 안에서. 외국인: 다른 구단 외국인 평균 OVR −2(윈나우 −3) 이상이면 유지, 아니면 시장에서 스카우트 추정치가 높은 후보로 교체·아시아쿼터 채움. FA: 예산 안에서 윈나우 5명·균형 3명·리빌딩 2명(29세 이하)까지 기본 제시안으로 경쟁 입찰(개장 때, 마감 때 한 번 더) — 연봉 총액이 리그 평균의 1.25배(윈나우)·1.1배(균형)·0.95배(리빌딩)를 넘으면 보류, 연봉이 경쟁균형세 하한에 못 미치면 하한까지 보강. 드래프트: 빅보드 순 자동 지명. 로스터: 최소 인원 보강, FA 마감 뒤 보유 인원을 118명(한도 130 − 드래프트·외국인 교체 자리 12)으로 맞추며 위약금이 적고 시장 가치가 낮은 선수부터 방출(24세 이하 유망주 제외). 1군 엔트리: 개막 때 AI 구단과 같은 기준(최적 라인업·포수 2·벤치·선발 5·구원)으로 1군 재편 — 영입 선수는 2군으로 들어오므로 켜 두지 않으면 직접 올려야 합니다. 시즌 중에도 9월 확대 엔트리·한도 복귀·전역 때 재편하고, 부상 처리는 ‘대체+복귀’로 동작합니다. 처리 시점: 오프시즌 시작·드래프트·FA 개장·FA 마감·개막(1군 엔트리는 시즌 중에도). ⚠ 기준값은 게임 설정입니다.')}
      ${byArea.length ? `<details class="dmore gmrep" ${compact ? '' : 'open'}><summary>단장 보고서 · ${rep.y} 시즌 준비 (${rep.items.length}건)</summary><div class="dfull">${byArea.map(([k, it]) => `<div class="small" style="margin:4px 0"><b>${A[k]}</b>${it.map(x => `<div>· ${esc(x.text)}</div>`).join('')}</div>`).join('')}</div></details>` : ''}</div>`;
  }
  function oddsCard() {   /* 결정 카드 확률 표시(story.js): 범위(총괄 코치 수준에 따라 폭) 또는 정확한 숫자 */
    const ex = !!L.S.oddsExact, w = L.oddsWidth ? L.oddsWidth() : 15;
    return `<div class="card"><h2>결정 카드 확률 표시</h2><div class="row small">${[['range', '범위로 보기(기본)'], ['exact', '정확한 숫자']].map(([k, t]) => `<button class="sm ${(ex ? 'exact' : 'range') === k ? 'primary' : ''}" data-act="oddsSet" data-a="${k}">${t}</button>`).join('')}</div><div class="small muted">범위로 보면 성공·재발 확률이 '55~70%'처럼 나옵니다. 실제 확률은 항상 범위 안에 있고, 범위 폭은 총괄 코치 수준에 따라 달라집니다(지금 ${w}%p). 새로 열리는 결정부터 적용됩니다.</div></div>`;
  }
  function watchCard() {   /* 경기 관전 기본값(이 기기 저장): 자동 재생 범위·속도, 자동 진행 멈춤 조건 */
    const tg = (k, t) => `<button class="sm ${pref(k, '0') === '1' ? 'primary' : ''}" data-act="watchSet" data-a="stop:${k}=${pref(k, '0') === '1' ? 0 : 1}">${t} ${pref(k, '0') === '1' ? 'ON' : 'OFF'}</button>`;
    return `<div class="card"><h2>경기 관전</h2><div class="small"><b>자동 재생 범위·속도</b></div>${watchSeg('watchSet', '')}<div class="small" style="margin-top:8px"><b>자동 진행 멈춤</b> <span class="muted">(직접 지휘 중 '이닝/경기 끝까지'·자동 재생)</span></div><div class="row small" style="gap:6px">${[[0, '체력 알림 끔'], [30, '남은 체력 30%'], [15, '남은 체력 15%']].map(([v, t]) => `<button class="sm ${+pref('stopFat', '0') === v ? 'primary' : ''}" data-act="watchSet" data-a="stop:stopFat=${v}">${t}</button>`).join('')}</div><div class="row small" style="gap:6px">${tg('stopRisp', '내 수비 중 득점권')}${tg('stopClose', '7회 이후 2점 차 이내')}${tg('stopLead', '역전·동점 허용')}</div><div class="small muted">경기 전 브리핑의 '즉시 결과'는 자동 진행과 같은 방식(코치진 지휘)으로 결과를 냅니다.</div></div>`;
  }
  function decPolCard() {   /* 결정 마감 멈춤·위임(decflow.js) */
    if (!L.decPolicy) return ''; const pol = L.decPolicy(), dt = L.decDelegTypes();
    return `<div class="card"><h2>결정 마감·위임</h2><div class="row small">마감일에 진행 멈춤 ${[['must', '필수 결정만(기본)'], ['all', '모든 결정'], ['off', '멈추지 않음']].map(([k, t]) => `<button class="sm ${pol === k ? 'primary' : ''}" data-act="decPol" data-a="${k}">${t}</button>`).join('')}</div><div class="small muted">결정 소식은 마감일까지 고르지 않으면 기본 선택으로 처리됩니다. '필수'(트레이드 요청·출전 불만·이사회 점검·선수 갈등·빈볼 시비·영구결번 심의 등)는 마감일에 진행 버튼이 '결정 필요'로 바뀌고, 직접 고르거나 위임해야 넘어갑니다.</div><div class="small" style="margin-top:8px"><b>앞으로 위임하는 종류</b> ${dt.length ? dt.map(k => `<span class="chip">${esc(EV_KIND[k] || k)} <button class="linkbtn" data-act="evDelegOff" data-a="${esc(k)}" aria-label="위임 해제">✕</button></span>`).join(' ') : '<span class="muted">없음 — 결정 카드의 \'이 종류는 앞으로 위임\'으로 추가합니다.</span>'}</div></div>`;
  }
  function prefCard() {
    const fs = pref('fs', 'm'), fv = favs().map(P).filter(Boolean);
    return `<div class="card"><h2>화면 설정</h2><div class="row small">화면 테마 ${[['light', '라이트(기본)'], ['dark', '다크'], ['auto', '기기 설정 따름']].map(([k, t]) => `<button class="sm ${pref('theme', 'light') === k ? 'primary' : ''}" data-act="themeSet" data-a="${k}">${t}</button>`).join('')}</div><div class="row small">화면 밀도 ${[['dense', '촘촘(기본)'], ['comfy', '여유']].map(([k, t]) => `<button class="sm ${pref('density', 'dense') === k ? 'primary' : ''}" data-act="densSet" data-a="${k}">${t}</button>`).join('')}</div><div class="row small">글자 크기 ${[['s', '작게'], ['m', '보통'], ['l', '크게'], ['xl', '더 크게']].map(([k, t]) => `<button class="sm ${fs === k ? 'primary' : ''}" data-act="fontSz" data-a="${k}">${t}</button>`).join('')}</div>
      <div class="row small"><label><input type="checkbox" data-act="vibTog" ${pref('vib', '1') === '1' ? 'checked' : ''}> 조작 시 진동 효과(지원 기기)</label></div>
      <div class="row small" style="align-items:center;gap:6px">마스코트 ${[['team', '팀 상징'], ['bolly', '볼리'], ['custom', '내 이미지']].map(([k, t]) => `<button class="sm ${pref('mascot', 'team') === k ? 'primary' : ''}" data-act="mascotSet" data-a="${k}">${t}</button>`).join('')} ${mascot(34)}</div>
      ${pref('mascot', 'team') === 'custom' ? `<div class="row small" style="align-items:center;gap:6px"><button class="sm primary" data-act="mascotPick">이미지 고르기</button><input id="mascotFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none" tabindex="-1" aria-hidden="true">${pref('mascot_img', '') ? '<button class="sm" data-act="mascotClear">지우기</button>' : ''}<span class="muted">이 브라우저에만 저장됩니다(게임 파일·공유 페이지에는 들어가지 않음). 128px로 줄여 보관합니다.</span></div><div class="mascotdrop small muted" data-drop="mascot">고르기 창이 안 열리면: 이미지를 복사한 뒤 이 화면에서 <b>붙여넣기(Ctrl/⌘+V)</b> 하거나, 이 칸으로 파일을 <b>끌어다 놓으세요</b>.</div><details class="small" style="margin-top:6px"><summary>앱 안에서 고르기가 안 열릴 때: 마스코트 코드로 옮기기</summary><div class="muted" style="margin:4px 0">① 이 링크를 휴대폰 브라우저(사파리·크롬)나 PC에서 열고 이미지를 고른 뒤 <b>코드 복사</b> ② 앱으로 돌아와 아래 칸에 붙여넣고 <b>코드 적용</b>.</div>${pref('mascot_img', '') ? `<div class="row" style="gap:6px;margin-bottom:4px"><button class="sm" data-act="mascotCodeCopy">코드 복사</button></div><textarea id="mascotCodeOut" readonly rows="2" style="width:100%">${esc(pref('mascot_img', ''))}</textarea>` : ''}<textarea id="mascotCodeIn" rows="2" style="width:100%" placeholder="data:image/png;base64,… 코드를 붙여넣기"></textarea><button class="sm primary" data-act="mascotCodeApply">코드 적용</button></details>` : ''}
      <div class="small muted">팀 상징 마스코트는 구단 이름의 일반적인 상징을 새로 그린 캐릭터로, 각 구단의 공식 마스코트가 아닙니다.</div>
      <div class="row small"><label><input type="checkbox" data-act="sfxTog" ${pref('sfx', '0') === '1' ? 'checked' : ''}> 효과음(타격음·관중 함성·득점 팡파르 — 브라우저에서 합성, 기본 꺼짐)</label></div>
      <div class="small muted" style="margin-top:6px">관심 선수 ${fv.length}명 — 선수 상세의 ☆ 버튼으로 추가합니다.${fv.length ? '<br>' + fv.map(p => `<button class="sm" data-act="player" data-a="${p.id}">${esc(p.ko)} ${L.ovr(p)}</button>`).join(' ') : ''}</div></div>`;
  }
  function integrityCard() {
    const r = ui.integ; return `<div class="card"><div class="row"><h2 style="margin:0">데이터 점검</h2><span class="sp"></span><button class="sm primary" data-act="integrityRun">지금 점검</button></div><div class="small muted" style="margin-top:4px">같은 선수가 두 번 들어 있는지(개명·동명이인), 한 선수가 두 팀에 있는지, 계약·외국인 슬롯·엔트리에 이상이 없는지 검사합니다.</div>${r ? (r.errors.length || r.warns.length ? `<div style="margin-top:8px">${r.errors.map(e => `<div class="small neg">⚠ ${esc(e.text)}</div>`).join('')}${r.warns.map(e => `<div class="small muted">· ${esc(e.text)}</div>`).join('')}</div>` : '') + `<div class="small ${r.errors.length ? 'neg' : 'pos'}" style="margin-top:6px">${r.errors.length ? `오류 ${r.errors.length}건` : '이상 없음'} · 점검한 선수 ${r.checked}명${r.warns.length ? ` · 확인 필요 ${r.warns.length}건` : ''}</div>` : ''}</div>`;
  }
  function screenSave() {
    return prefCard() + watchCard() + oddsCard() + decPolCard() + gmCard(true) + integrityCard() + `<div class="card"><h2>저장·불러오기</h2><p class="small muted">진행 상황은 자동 저장됩니다(이 브라우저에만 보관). 아래 텍스트로 백업하거나 다른 곳에서 불러올 수 있습니다.</p>
      <div class="row"><button class="primary" data-act="saveNow">지금 저장</button><button data-act="exportSave">백업 텍스트 만들기</button><button class="warn" data-act="newGameMenu">새 게임(팀 다시 선택)</button></div>
      <textarea id="saveText" placeholder="여기에 백업 텍스트를 붙여넣고 [불러오기]를 누르세요">${esc(ui.saveText)}</textarea><div class="row"><button data-act="importSave">불러오기</button></div></div>`;
  }

  /* ---------------- 결과 시트 ---------------- */
  const snapshot = () => { const st = L.standings().find(x => x.team === U()); return { day: L.S.day, rank: st.rank, w: st.w, l: st.l, d: st.d }; };
  function resRow(g) {
    const me = U(), home = g.home === me, opp = home ? g.away : g.home, my = home ? g.rh : g.ra, th = home ? g.ra : g.rh, w = my > th, t = my === th;
    return `<div class="gline"><span class="small muted">${L.dateStr(g.day)}</span><span><span class="ha">${home ? '홈' : '원정'}</span>${teamTag(opp)}</span><span class="res ${t ? '' : w ? 'w' : 'l'}">${t ? '무' : w ? '승' : '패'} ${my}:${th}</span></div>`;
  }
  function goDraft(before) {   // 진행 중 드래프트 날에 멈춤 → 드래프트 화면
    ui.lastStop = '신인 드래프트'; ui.screen = 'draft'; toast(`오늘은 ${L.S.year + 1} 신인 드래프트 날입니다. 지명을 마치면 경기가 이어집니다.`); if (before) openResultSheet(before); autosave(); render(); A.draftRun();
  }
  League.prototype.draftUI = true;   // 화면 진행: 드래프트 날에 멈춘다(테스트·일괄 시뮬레이션은 자동 지명)
  function resultCardHtml() {
    const S = L.S, t = U(), mine = S.results.filter(r => r.home === t || r.away === t), g = mine[mine.length - 1]; if (!g) return '';
    const opp = g.home === t ? g.away : g.home, us = r => r.home === t ? r.rh : r.ra, th = r => r.home === t ? r.ra : r.rh;
    let k = mine.length - 1; while (k > 0) { const p = mine[k - 1], o = p.home === t ? p.away : p.home; if (o !== opp || mine[k].day - p.day > 2) break; k--; }
    const ser = mine.slice(k), sw = ser.filter(r => us(r) > th(r)).length, sl = ser.filter(r => us(r) < th(r)).length, sd = ser.length - sw - sl;
    let left = 0; for (let j = g.day + 1; j < (S.schedule || []).length && j <= g.day + 3; j++) { const x = (S.schedule[j] || []).find(z => z[0] === t || z[1] === t); if (!x) continue; if ((x[0] === t ? x[1] : x[0]) !== opp) break; left++; }
    const a = L.lgNewsList ? L.lgNewsList({ cat: '경기' }).find(x => x.y === S.year && x.d === g.day && x.sc && x.sc[0] === g.away && x.sc[2] === g.home) : null, fx = a && a.fx;
    const pl = (lab, o) => o && P(o.id) ? `<div class="row small"><span class="muted" style="min-width:56px">${lab}</span><button class="lnk" data-act="player" data-a="${o.id}">${esc(P(o.id).ko)}</button> <span class="muted">${teamTag(P(o.id).team)}</span><span class="sp"></span><span>${o.ln ? esc(o.ln) : ''}</span></div>` : '';
    const nx = L._myNext ? L._myNext(1)[0] : null, nsp = nx && L._rotProject ? L._rotProject(t, [nx.d])[nx.d] : null;
    const res = us(g) > th(g) ? '<span class="pos">승</span>' : us(g) < th(g) ? '<span class="neg">패</span>' : '무';
    return `<div class="rescard"><div class="row" style="gap:8px">${logo(g.away, 28)}<b class="rsc">${g.ra} : ${g.rh}</b>${logo(g.home, 28)}<span class="small muted">${KO[g.away]} @ ${KO[g.home]}</span><span class="sp"></span><b>${res}</b></div>
      <div class="small" style="margin:6px 0">${KO[opp]}와 ${ser.length + left}연전 중 ${ser.length}차전 · <b>${sw}승 ${sl}패${sd ? ' ' + sd + '무' : ''}</b>${left ? ` · 남은 ${left}경기` : ' · 시리즈 종료'}</div>
      ${fx ? pl('수훈', fx.hero) + pl('승리 투수', fx.wp) + pl('패전 투수', fx.lp) + pl('세이브', fx.sv) : ''}
      ${nx ? `<div class="row small" style="margin-top:6px;border-top:1px solid var(--line);padding-top:6px"><span class="muted">다음 경기</span><b>${L.dateStr(nx.d)} ${nx.home === t ? 'vs' : '@'} ${KO[nx.opp]}</b>${nsp ? ` <span class="muted">· 예상 선발 ${esc(P(nsp).ko)}</span>` : ''}<span class="sp"></span><button class="sm" data-act="go" data-a="opp">전력분석 ›</button></div>` : ''}</div>`;
  }
  function pbpHtml(r, open) {   /* 저장된 중계 기록(시간 순) */
    const li = r.lines.map(([w, t, f]) => { const x = L.pbpFlags(f); return `<li class="${x.cm ? 'sys cm' : x.sys ? 'sys' : x.run ? 'hl' : ''}${x.hot ? ' hot' : ''}"><span class="w">${esc(w)}</span><span>${esc(t)}</span></li>`; }).join('');
    return `<div class="pbpw${open ? ' open' : ''}"><div class="small muted" style="margin:4px 0">${esc(r.lbl || '')} · ${esc(KO[r.away] || r.away)} ${r.ra} : ${r.rh} ${esc(KO[r.home] || r.home)} · 오래된 것부터 · 최근 ${L.PBP_N}경기 보관</div><ul class="feed pbp">${li || '<li class="muted">기록 없음</li>'}</ul></div>`;
  }
  function openResultSheet(before) {
    const S = L.S, st = L.standings().find(x => x.team === U()), games = S.results.filter(r => r.day >= before.day && (r.home === U() || r.away === U()));
    if (!games.length) return;
    const W = games.filter(g => (g.home === U() ? g.rh > g.ra : g.ra > g.rh)).length, D = games.filter(g => g.rh === g.ra).length, Ls = games.length - W - D;
    const title = games.length === 1 ? `${L.dateStr(games[0].day)} 경기 결과` : `${L.dateStr(games[0].day)} ~ ${L.dateStr(games[games.length - 1].day)} (${games.length}경기)`;
    const arrow = st.rank < before.rank ? 'pos' : st.rank > before.rank ? 'neg' : '';
    ui.sheet = { title, html: `<div class="kpis"><div class="kpi"><div class="l">이 기간 성적</div><div class="v">${W}승 ${Ls}패${D ? ' ' + D + '무' : ''}</div></div><div class="kpi"><div class="l">순위</div><div class="v ${arrow}">${before.rank}위 → ${st.rank}위</div></div><div class="kpi"><div class="l">시즌 성적</div><div class="v">${st.w}승 ${st.l}패</div></div></div>${games.length >= 1 && S.phase === 'regular' ? resultCardHtml() : ''}${ui.lastStop ? `<div class="small" style="margin:6px 0"><b>멈춘 이유</b> · ${esc(ui.lastStop)}</div>` : ''}${(S.recap || []).slice(0, 3).map(r => `<div class="small" style="margin:4px 0">📰 ${esc(r.text)}</div>`).join('')}<details ${games.length <= 3 ? 'open' : ''}><summary class="small">경기 결과 ${games.length}경기 (최근 8경기)</summary><div>${games.slice(-8).reverse().map(resRow).join('')}</div>${games.length > 8 ? '<p class="small muted" style="margin:0">전체는 [일정·결과]에서 볼 수 있습니다.</p>' : ''}</details>${reelHtml(before.day, S.day)}` };
  }
  /* 하루(기간) 하이라이트 릴: 그 기간의 경기 기사·기록 기사 중 중요도 순 최대 5개를 옆으로 넘겨 본다(스크롤 스냅) */
  function reelHtml(d0, d1) {
    if (!L.lgNewsList) return ''; const y = L.S.year, items = L.lgNewsList().filter(x => x.y === y && x.d >= d0 && x.d < d1 && (x.cat === '경기' || x.cat === '기록' || x.cat === '연승·연패' || x.cat === '순위'));
    const pick = items.slice().sort((a, b) => b.imp - a.imp || (b.teams.includes(U()) ? 1 : 0) - (a.teams.includes(U()) ? 1 : 0) || b.id - a.id).slice(0, 5); if (!pick.length) return '';
    const card = (x, i) => { const p = x.pid ? P(x.pid) : null, t = (x.teams || []).find(z => z in KO), tc = t && BADGE[t] ? BADGE[t].p : 'var(--accent)';
      return `<div class="reelc" style="--rc:${tc}"><div class="row small" style="gap:6px"><span class="chip ncat">${esc(x.cat)}</span><span class="muted">${i + 1}/${pick.length}</span><span class="sp"></span>${newsLogos(x)}</div>
        ${p ? `<div class="reelav">${avatar(p, 64)}</div>` : ''}<div class="reelh">${esc(x.head)}</div>${scoreLine(x)}<div class="small nbody">${esc((x.body || '').split(/(?<=다\.)\s/).slice(0, 2).join(' '))}</div>${quoteHtml(x, 1)}</div>`; };
    return `<div class="reel"><div class="row"><b>오늘의 하이라이트</b><span class="sp"></span><button class="sm" data-act="reelGo" data-a="-1" aria-label="이전">◀</button><button class="sm" data-act="reelGo" data-a="1" aria-label="다음">▶</button></div><div class="reelw" tabindex="0">${pick.map(card).join('')}</div><div class="small muted">게임 기록으로 쓴 가상 기사 · 전체는 리그 뉴스에서</div></div>`;
  }
  /* FA 영입 직후 요약 시트: 계약 내용과 원소속 구단이 가져간 보상(보상선수·보상금) */
  function openSignSheet(id) {
    const sm = L.signSummary(id); if (!sm) return; const p = P(id), fr = p.foreign;
    const comp = sm.comp ? `<div class="card" style="margin:8px 0"><b>FA 보상 — ${esc(KO[sm.comp.from])}</b><div class="small" style="margin-top:4px">${sm.comp.player ? `보상선수 <b>${esc(sm.comp.player.name)}</b>(OVR ${sm.comp.player.ovr} · ${sm.comp.player.age}세)가 ${esc(KO[sm.comp.from])}로 이적했고, ` : ''}${esc(sm.comp.text.replace(/^보상선수 [^+]*\+ ?/, ''))}</div><div class="small muted">보상금은 올 시즌 우리 구단 보수(예산)에 반영되었습니다.</div></div>` : (p.fa && !fr ? '<div class="small muted" style="margin:8px 0">FA 보상이 없는 계약입니다(원소속 구단 재계약 또는 무등급).</div>' : '');
    ui.sheet = { title: `${p.ko} ${fr ? '계약' : '영입'} 완료`, html: `<div class="small">${sm.lines.map(esc).join('<br>')}</div>${comp}<div class="small muted">${p.active ? '1군 엔트리에 등록되었습니다.' : '2군에 등록되었습니다. 1군 등록은 선수단에서 직접 하세요.'}</div>` };
  }
  function openPostSheet(list) {
    const rows = list.map(r => `<div class="gline"><span class="small muted">${esc(r.round)}</span><span>${teamTag(r.away)} <b>${r.ra}</b> : <b>${r.rh}</b> ${teamTag(r.home)}</span><span class="res ${r.ended ? 'w' : ''}">${r.ended ? '시리즈 종료' : ''}</span></div>`).join('');
    const last = list[list.length - 1], P2 = L.S.post;
    ui.sheet = { title: list.length === 1 ? '포스트시즌 경기 결과' : `포스트시즌 ${list.length}경기 진행`, html: `${rows}${P2 && P2.done ? `<div class="champ"><div><div class="small muted">한국시리즈 우승</div><div class="t">${teamTag(P2.champion)}</div></div></div>` : ''}` };
  }
  const sheetHtml = () => (ui.sheet ? `<div class="sheet-bg" data-act="sheetClose"><div class="sheet" data-stop="1" role="dialog" aria-label="${esc(ui.sheet.title)}"><div class="grabber"></div><h2>${esc(ui.sheet.title)}</h2>${ui.sheet.html}<button class="primary big" data-act="sheetClose">확인</button></div></div>` : '');

  /* ---------------- 좌우 매치업 ---------------- */
  const platoonOf = (bp, pp) => { const u0 = bp && pp ? E0.platoonUnit(bp.bats, pp.throws) : null, u = u0 === null ? null : u0 * (bp.pls || 1) * (pp.pls || 1); /* 엔진과 같은 선수별 상성 배수 */ return u === null ? null : { u, tag: u >= 0.25 ? '유리' : u <= -0.4 ? '불리' : '보통' }; };
  const platChip = (bp, pp) => { const m = platoonOf(bp, pp); return m ? `<span class="chip ${m.tag === '유리' ? 'in' : m.tag === '불리' ? 'bad' : ''}">${L.handLabel(bp)} vs ${L.handLabel(pp)} · ${m.tag}</span>` : ''; };

  /* ---------------- 경기 화면 ---------------- */
  const BAT_LBL = { normal: '기본', contact: '컨택', power: '장타', patient: '신중' }, PIT_LBL = { normal: '기본', attack: '공격적 승부', careful: '신중한 승부', strikeout: '삼진 유도' };
  const BAT_HELP = { normal: '', contact: '삼진이 크게 줄지만 타구가 약해져 홈런·안타도 줄어듭니다. 3루 주자가 있고 2사 전이면 땅볼·뜬공으로 득점하기 쉬워 이득입니다. 계속 켜 두면 손해.', power: '홈런과 삼진이 늘고 볼넷·타구 질은 조금 나빠집니다. 점수 차를 한 번에 좁혀야 할 때.', patient: '볼넷이 늘지만 투스트라이크에 몰려 삼진도 늘고 홈런이 줄어듭니다. 지친 투수·제구 나쁜 투수를 상대로 출루가 필요할 때. 계속 켜 두면 손해.' };
  const PIT_HELP = { normal: '', attack: '스트라이크존 안으로 던져 볼넷이 크게 줄지만 맞혀지는 공이 늘어 삼진은 줄고 홈런·피안타가 늘어납니다. 만루·풀카운트처럼 볼넷이 치명적일 때. 계속 켜 두면 손해.', careful: '홈런이 줄지만 볼넷이 늘어납니다. 장타자를 피할 때.', strikeout: '삼진이 늘지만 볼넷과 홈런도 늘어납니다. 3루 주자를 땅볼·뜬공으로 들여보내기 싫을 때.' };
  function nm(b) { const p = P(b.id); return p ? p.ko : b.name; }
  function evText(e) {
    switch (e.k) {
      case 'PA': {
        const b = nm(e.b), r = e.runs ? ` (${e.runs}점)` : '';
        const t = { K: '삼진', BB: '볼넷', HBP: '몸에 맞는 공', HR: '홈런!', '1B': '안타', '2B': '2루타', '3B': '3루타', ROE: '실책 출루', IBB: '고의사구', '번트': '희생번트', '번트실패': '번트 실패', '번트(선택)': '번트, 야수선택', '번트안타': '번트 안타' }[e.e];
        const pn = e.p ? ` · 투수 ${nm(e.p)}` : '';   // 엔진은 범타를 'OUT' 하나로만 기록한다(땅볼·뜬공·수비수 정보 없음) → 지어낸 타구 설명을 쓰지 않는다
        if (t) return { t: `${b} ${t}${r}${pn}`, run: e.runs > 0 };
        if (e.dout >= 2) return { t: `${b} 병살타${pn}`, run: false };
        return { t: `${b} ${e.runs ? '희생타로 ' + e.runs + '점' : '범타 아웃'}${pn}`, run: e.runs > 0 };
      }
      case 'SB': return { t: `${nm(e.b)} 도루 성공` }; case 'CS': return { t: `${nm(e.b)} 도루 실패` }; case 'WP': return { t: '폭투로 주자 진루' }; case 'PB': return { t: '포일로 주자 진루' }; case 'BK': return { t: '보크로 주자 진루' }; case 'EA': return { t: '실책으로 주자 진루' };
      case 'PC': return { t: `${e.auto ? '[자동] ' : ''}투수 교체: ${nm(e.p)}`, sys: true };
      case 'PH': return { t: `대타: ${nm(e.out)} → ${nm(e.in)}`, sys: true };
      case 'MV': return { t: `마운드 방문 (${e.n}/3): ${nm(e.p)} 안정을 찾습니다`, sys: true };
      case 'HAR': return { t: `히트앤드런! ${nm(e.b)} 스타트`, sys: true };
      case 'PO': return { t: e.balk ? '보크! 견제를 너무 많이 던져 주자가 진루합니다' : e.out ? `${nm(e.b)} 견제사!` : e.err ? `견제 악송구! ${nm(e.b)} 진루` : `견제구 — ${nm(e.b)} 귀루`, run: !!e.out, sys: !e.out };
      case 'DS': return { t: `${e.auto ? '[자동] ' : ''}수비 교체: ${nm(e.out)} → ${nm(e.in)} (${posName[e.pos] || '지명'})${e.auto ? ' — 대타·대주자 이후 수비 위치 정리' : ''}`, sys: true };
      case 'DW': return { t: `⚠ ${nm(e.b)}가 낯선 ${posName[e.pos]} 수비를 봅니다 — 벤치에 맞는 선수가 없어 그대로 진행(수비 약화)`, sys: true };
      case 'PR': return { t: `대주자: ${nm(e.out)} → ${nm(e.in)}`, sys: true };
      case 'SW': return { t: `${e.auto ? '[자동] ' : ''}수비 위치 변경: ${nm(e.a)} ${posName[e.pa] || '지명'} · ${nm(e.b)} ${posName[e.pb] || '지명'}`, sys: true };
      default: return null;
    }
  }
  /* 상황 해설(기록으로 확인되는 사실만): 역전·동점·끝내기, 만루 홈런, 2사 후 적시타, 밀어내기, 멀티히트, 투수 탈삼진 수. 표현은 로그 위치로 고정 선택 */
  function colorPA(e, g, sc0, side0, li) {
    if (e.k !== 'PA') return null; const v = (arr) => arr[(li * 7 + (e.runs || 0)) % arr.length], b = nm(e.b), out = []; let hot = false;
    let main = null;
    if (e.e === 'HR') main = e.runs >= 4 ? v([`${b}, 만루 홈런!! 경기장이 뒤집어집니다`, `그랜드슬램! ${b}의 방망이가 4점을 쓸어 담습니다`]) : v([`${b}, 담장을 넘깁니다! ${e.runs}점 홈런`, `${b}의 방망이가 폭발합니다 — ${e.runs}점 홈런!`, `큼지막한 한 방! ${b} ${e.runs}점 홈런`]);
    else if (e.e === 'BB' && e.runs > 0) main = `${b} 밀어내기 볼넷 — ${e.runs}점`;
    const ob = (e.outs || 0) - (e.dout || 0); if (e.runs > 0 && ob === 2 && e.e !== 'HR' && ['1B', '2B', '3B'].includes(e.e)) { out.push(v(['2사 후 적시타!', '2아웃에서 터진 귀중한 안타'])); hot = true; }
    if (sc0 && e.runs > 0) { const other = side0 === 'home' ? 'away' : 'home', ls = L.liveScore(g), l0 = sc0[side0] - sc0[other], l1 = ls[side0] - ls[other];
      if (g.finished && side0 === 'home' && l1 > 0 && l0 <= 0) { out.push('끝내기!!'); hot = true; } else if (l0 <= 0 && l1 > 0) { out.push(l0 < 0 ? v(['역전!', '경기를 뒤집습니다!']) : '앞서 나갑니다!'); hot = true; } else if (l0 < 0 && l1 === 0) { out.push(v(['동점!', '균형을 맞춥니다!'])); hot = true; } }
    if (['1B', '2B', '3B', 'HR'].includes(e.e)) { const hn = g.log.filter(x => x.k === 'PA' && x.b === e.b && ['1B', '2B', '3B', 'HR', '번트안타'].includes(x.e)).length; if (hn >= 2) out.push(hn === 2 ? '멀티히트' : `오늘 ${hn}안타째`); }
    if (e.e === 'K' && e.p) { const kn = g.log.filter(x => x.k === 'PA' && x.p === e.p && x.e === 'K').length; if (e.outs >= 3) { out.push(v(['삼진으로 이닝을 끝냅니다', '삼진! 이닝 종료'])); hot = true; } if (kn >= 5) out.push(`${nm(e.p)} 오늘 ${kn}번째 탈삼진`); }
    return { main, extra: out.join(' · '), hot: hot || !!main };
  }
  function pushLive(l0, side0, sc0) {
    const lv = ui.live, g = lv.ctx.live;
    const ev = g.log.slice(l0); let last = -1; ev.forEach((e, i) => { if (e.k === 'PA') last = i; });
    ev.forEach((e, i) => { const o = evText(e); if (!o) return; const c = colorPA(e, g, sc0, side0, l0 + i); if (c) { if (c.main) o.t = c.main + (e.p ? ` · 투수 ${nm(e.p)}` : ''); if (c.extra) o.t += ` — ${c.extra}`; if (c.hot) o.hot = true; } if (i === last) o.t += stateText(e, g); lv.feed.unshift({ w: lv.lbl || '', ...o }); });
    for (const t of L.liveNotes(g, ev, side0 || g.batSide, lv.ns || (lv.ns = {}), lv.ctx.userSide)) lv.feed.unshift({ w: lv.lbl || '', t: '▶ ' + t, sys: true, cm: true });   // 해설: 엔진 기록으로 확인되는 사실만
    syncHalf(lv, g);
  }
  function syncHalf(lv, g) {   // 초↔말 전환(타석·도루 실패·번트 등 어떤 경로든)을 감지해 이닝 요약과 공격 팀 안내를 남긴다
    const key = g.inning + (g.top ? 't' : 'b'); if (lv.halfKey === undefined) { lv.halfKey = key; lv.halfL = 0; return; } if (lv.halfKey === key) return;
    const oi = parseInt(lv.halfKey), ot = /t$/.test(lv.halfKey);
    lv.feed.unshift({ w: '', t: halfSummary(lv.halfL, oi, ot), sys: true });
    { const nh = L.liveNoHit(g, lv.ns || (lv.ns = {})); if (nh) lv.feed.unshift({ w: '', t: '▶ ' + nh, sys: true, cm: true }); }
    if (!g.finished) lv.feed.unshift({ w: '', t: `— ${g.inning}회${g.top ? '초' : '말'} ${g.top ? KO[g.away] : KO[g.home]} 공격 (${g.score.away}:${g.score.home}) —`, sys: true });
    lv.halfKey = key; lv.halfL = g.log.length;
  }
  function stateText(e, g) {   // 타석 직후 상황(아웃·주자·점수): 엔진이 기록한 값만 사용
    const ls = L.liveScore(g), sc = ` · ${KO[g.away]} ${ls.away}:${ls.home} ${KO[g.home]}`;
    if (e.outs >= 3) return ` — 3아웃 공수 교대${e.runs > 0 ? sc : ''}`;
    const occ = g.bases.map((b, i) => (b ? i + 1 : 0)).filter(Boolean);
    return ` — ${e.outs}아웃 ${occ.length ? occ.join('·') + '루' : '주자 없음'}${e.runs > 0 ? sc : ''}`;
  }
  function halfSummary(l0, inn, top) {   // 한 이닝(초/말) 요약: 로그에 기록된 값만 집계
    const g = ui.live.ctx.live, ev = g.log.slice(l0).filter(e => e.k === 'PA'), H = ev.filter(e => ['1B', '2B', '3B', 'HR', '번트안타'].includes(e.e)).length, R = ev.reduce((a, e) => a + (e.runs || 0), 0), BB = ev.filter(e => ['BB', 'HBP', 'IBB'].includes(e.e)).length, K = ev.filter(e => e.e === 'K').length;
    return `${inn}회${top ? '초' : '말'} 종료 — ${H}안타 ${R}점 ${BB}사사구 ${K}삼진`;
  }
  /* ---------------- 승부처 수 싸움(duel.js) ----------------
   * 평범한 타석은 '승부처까지'로 흘려보내고, 승부처(안타·아웃에 따라 승리 확률이 크게 갈리는 타석)에서 멈춰 3번 주고받는 수 싸움을 한다.
   * 결과는 엔진이 같은 방식으로 계산하고, 수 싸움 우세도만 그 타석 확률을 조금 움직인다(duel.js 설명). */
  const usWp = g => { const ph = L.wpHome(g); return ui.live.ctx.userSide === 'home' ? ph : 1 - ph; };
  function openDuel(lv, g, auto) {
    const us = lv.ctx.userSide, role = g.fldSide === us ? 'pit' : 'bat'; lv.duelH = lv.duelH || { pit: [], bat: [] };
    lv.duel = L.duelStart(g, role, lv.duelH[role], lv.ctx.E); lv.duel.auto = !!auto; lv.duelRes = null; lv.sheet = null; lv.pick = null; lv.pop = null; flowStop(lv);
    lv.feed.unshift({ w: `${g.inning}${g.top ? '초' : '말'}`, t: `⚔ ${auto ? '승부처!' : '직접 승부'} ${P(g.batter.id) ? P(g.batter.id).ko : ''} vs ${P(g.pitcher.id) ? P(g.pitcher.id).ko : ''}`, sys: true, cm: true });
    if (auto) FX.vib([30, 40, 30]);
  }
  function duelOffer(lv, g) {
    if (lv.duel || lv.duelOff || g.finished || lv.duelSkip === g.log.length) return false;
    if (!L.isDuelSpot(g, lv.duelN || 0)) return false; openDuel(lv, g, true); return true;
  }
  const flowStop = lv => { if (lv && lv.flowT) { clearTimeout(lv.flowT); lv.flowT = null; } };
  const WATCH = [['all', '모든 타석'], ['key', '주요 장면'], ['runs', '득점 장면']], FLOWS = [[1100, '느리게'], [700, '기본'], [400, '빠르게'], [200, '매우 빠르게']];
  const watchSeg = (act, pre) => `<div class="seg">${WATCH.map(([k, t]) => `<button data-act="${act}" data-a="${pre}watch:${k}" aria-pressed="${pref('watch', 'all') === k}">${t}</button>`).join('')}</div><div class="seg">${FLOWS.map(([v, t]) => `<button data-act="${act}" data-a="${pre}flow:${v}" aria-pressed="${+pref('flowMs', '700') === v}">${t}</button>`).join('')}</div><div class="small muted">주요 장면 = 안타·득점·역전/동점·끝내기 등만 연출하고 나머지 타석은 빠르게 넘깁니다. 경기 결과는 관전 범위와 무관합니다.</div>`;
  function flowTick() {
    const lv = ui.live; if (!lv) return; lv.flowT = null; const g = lv.ctx.live; if (g.finished || lv.duel) { render(); return; }
    if (busyScrolling()) { lv.flowT = setTimeout(flowTick, 300); return; }   /* 손가락으로 화면을 쓸어 올리는 중에는 다음 타석으로 넘기지 않는다(다시 그리기가 스크롤을 끊음) */
    lv.halt = false; liveRun('flow', true); if (ui.live !== lv) return; if (g.finished || lv.duel || lv.halt) { render(); return; }
    let skip = false; { const w = pref('watch', 'all'), an = lv.anim; if (w !== 'all' && an) { const big = an.runs > 0 || !!an.flag, hit = ['1B', '2B', '3B', 'HR', 'ROE'].includes(an.e); if (!(big || (w === 'key' && hit))) { lv.anim = null; skip = true; } } }   /* 관전 범위: 주요 장면(안타·득점·승부 흐름)만 / 득점 장면만 연출, 나머지 타석은 기록만 남기고 빠르게 넘긴다(결과는 같음) */
    if (skip) { lv.flowT = setTimeout(flowTick, 60); render(); return; }
    render(); const a = lv.anim, base = +pref('flowMs', '700'); lv.flowT = setTimeout(flowTick, Math.max(base, a && a.end ? Math.round((a.end + 0.35) * 1000) : 0));   /* 연출이 끝날 때까지 기다린다 */
  }
  const lhb = (b, p) => { const x = b && P(b.id), y = p && P(p.id); return !!(x && (x.bats === 'L' || (x.bats === 'S' && !(y && y.throws === 'L')))); };   /* 좌타석(스위치는 우투 상대 좌타석) */
  function duelGo() {
    const lv = ui.live, d = lv.duel, g = lv.ctx.live; if (!d || !d.done) return;
    const wp0 = usWp(g), l0 = g.log.length, sc0 = L.liveScore(g), f0 = lv.feed.length, bat0 = g.batter, pit0 = g.pitcher, inn0 = `${g.inning}회${g.top ? '초' : '말'}`; lv.duelH[d.role] = d.hist.slice(); lv.duelSkip = g.log.length;
    g.duelMod = L.duelMod(d); lv.duelPend = d; liveRun('pa'); g.duelMod = null; lv.duelPend = null; if (lv.anim) lv.anim.noPre = true;   /* 삼진·볼넷은 수 싸움에서 확정, 인플레이 타구는 엔진이 계산 */
    const pa = g.log.slice(l0).filter(e => e.k === 'PA' && e.b === bat0).pop(), nw = lv.feed.slice(0, Math.max(0, lv.feed.length - f0)), txt = pa ? ((nw.find(x => !x.sys) || {}).t || '') : (nw.filter(x => x.sys).map(x => x.t).reverse()[0] || '타석이 끝나기 전에 상황이 바뀌었습니다'),  U = d.role === 'pit' ? d.edge : -d.edge, ls = L.liveScore(g), us = lv.ctx.userSide, op = us === 'home' ? 'away' : 'home';
    if (pa) { lv.duelN = (lv.duelN || 0) + 1; if (!pa.dseq) { pa.dseq = L.duelSeq(d, pa.e); lv.seqC = null; } }   /* 투구 기록 = 수 싸움에서 실제로 주고받은 공 */   /* 타석이 안 끝났으면(견제사 등) 경기당 횟수에 넣지 않는다 */
    const good = pa ? (d.role === 'pit' ? !['1B', '2B', '3B', 'HR', 'BB', 'HBP', 'ROE', 'IBB'].includes(pa.e) && !(pa.runs > 0) : ['1B', '2B', '3B', 'HR', 'BB', 'HBP', 'ROE'].includes(pa.e) || pa.runs > 0) : null;
    lv.duelRes = { role: d.role, U, rows: d.log, txt, e: pa ? pa.e : '', good, seed: d.key * 10 + 9, lefty: lhb(bat0, pit0), bcol: (BADGE[bat0.team === g.home ? g.home : g.away] || {}).p || '#555', pcol: (BADGE[bat0.team === g.home ? g.away : g.home] || {}).p || '#555', pL: !!(P(pit0.id) && P(pit0.id).throws === 'L'), pid: pit0.id, kind: d.log.length ? d.log[d.log.length - 1].pi : 0, obpA: d.odds0.obp, obpB: d.log.length ? d.log[d.log.length - 1].obp0 : d.odds0.obp, wp0, wp1: g.finished ? (ls[us] > ls[op] ? 1 : ls[us] === ls[op] ? 0.5 : 0) : usWp(g), b: d.b, s: d.s };
    (lv.duels = lv.duels || []).push({ inn: d.key, lbl: inn0, role: d.role, U, e: lv.duelRes.e, good, wp0, wp1: lv.duelRes.wp1, me: d.role === 'pit' ? pit0.id : bat0.id, opp: d.role === 'pit' ? bat0.id : pit0.id });
    lv.feed.unshift({ w: lv.lbl || '', t: `⚔ 수 싸움 ${U > 0 ? '우세 +' + U : U < 0 ? '열세 ' + U : '팽팽'} → ${good === null ? '타석이 끝나기 전에 상황이 바뀌었다' : good ? '승부에서 이겼다' : '승부에서 졌다'}`, sys: true, cm: true });
    lv.duel = null; render();
  }
  /* 수 싸움 투구 장면(포수 시점). kind: 0 빠른 공·1 변화구·2 유인구(수 싸움에서 실제로 고른 공), 'final' = 결정구(구종 정보 없음 → 곧은 궤적).
   * res: 'look'(지켜봄)·'whiff'(헛스윙)·'foul'·'ball'·'hit'·'hr'·'weak'·'hbp' — 화면 연출일 뿐 기록에는 남지 않는다 */
  /* 포수 시점 투구 장면: 마운드의 투수가 와인드업 → 공이 실제 원근(거리에 반비례)으로 커지며 들어오고, 구종에 따라 끝에서 휜다.
   *  빠른 공: 거의 곧게(140km/h대, 약 0.43초) · 변화구: 마지막 1/3에서 크게 떨어지거나 휨 · 유인구: 존처럼 오다 끝에서 존 밖으로. 시간은 화면용으로 늘림(⚠ 연출) */
  /* 실제 등번호(선수 데이터 no). 없으면 그리지 않는다 */
  const backNo = id => { const p = id && P(id); return p && p.no !== undefined && p.no !== null && p.no !== '' ? String(p.no) : null; };
  function pitchSvg(kind, res, label, seed, anim, bcol, lefty, pcol, pL, pid) {
    /* 중계 화면(cast.js): 중견수 쪽 카메라로 투수 와인드업 → 공(구종별 막판 휨) → 타자 스윙·포수 미트. 글자만 SVG 층 */
    const ps = KBOCast.pitch({ kind, res, seed, anim: !!anim, lefty: !!lefty, bcol, pcol: pcol || '#555', pL: !!pL, day: isDayGame(), pno: backNo(pid) });
    return `<div class="pwrap"><canvas class="kcast" data-cast="${ps.key}" aria-hidden="true"></canvas><svg class="pitchsvg pover" viewBox="0 0 160 150" aria-hidden="true">${label ? `<text class="pcall${anim ? ' pop' : ''}" x="80" y="142" text-anchor="middle" style="animation-delay:${(ps.contact + 0.05).toFixed(2)}s">${esc(label)}</text>` : ''}</svg></div>`;
  }
  const finalRes = e => ({ K: ['whiff', '삼진!'], BB: ['ball', '볼넷'], IBB: ['ball', '고의4구'], HBP: ['hbp', '몸에 맞는 공'], '1B': ['hit', '안타!'], '2B': ['hit', '2루타!'], '3B': ['hit', '3루타!'], HR: ['hr', '홈런!!'], ROE: ['weak', '실책 출루'], OUT: ['weak', '범타'] }[e] || ['weak', '']);
  const lamps = (b, s2) => `<div class="lamps" aria-label="볼 ${b} 스트라이크 ${s2}"><span>B</span>${[0, 1, 2].map(i => `<i class="lb ${i < b ? 'on' : ''}"></i>`).join('')}<span>S</span>${[0, 1].map(i => `<i class="ls ${i < s2 ? 'on' : ''}"></i>`).join('')}</div>`;
  function duelIntro(g, d) {
    if (!d.auto || d.introDone || d.r > 0) return ''; d.introDone = true; const us = ui.live.ctx.userSide, op = us === 'home' ? 'away' : 'home', me = d.role === 'pit' ? P(g.pitcher.id) : P(g.batter.id), them = d.role === 'pit' ? P(g.batter.id) : P(g.pitcher.id);
    const c1 = (BADGE[g[us]] || {}).p || '#0a5bc4', c2 = (BADGE[g[op]] || {}).p || '#c3262b';
    return `<div class="duelintro" aria-hidden="true"><div class="di l" style="background:${c1}"><span>${esc(me ? me.ko : '')}</span></div><div class="di r" style="background:${c2}"><span>${esc(them ? them.ko : '')}</span></div><div class="dvs2">⚔ 승부처</div></div>`;
  }
  const DUEL_HELP = { pit: ['빠른 공을 노리는 타자에게 읽히면 강한 타구·볼 위험', '변화구를 노리는 타자에게 읽히면 강한 타구·볼 위험', '기다리는 타자에게 읽히면 볼이 된다'], bat: ['빠른 공이 오면 유리 — 다른 공엔 스트라이크', '변화구가 오면 유리 — 다른 공엔 스트라이크', '유인구를 골라내면 유리 — 승부구엔 스트라이크'] };
  const pctS = v => Math.round(v * 100) + '%';
  function duelMeter(U) { const w = Math.min(100, Math.abs(U) / 6 * 50); return `<div class="dmeter" role="meter" aria-valuemin="-6" aria-valuemax="6" aria-valuenow="${U}" aria-label="수 싸움 우세도"><span class="small muted">열세</span><span class="dbar"><i class="${U >= 0 ? 'pos' : 'neg'}" style="${U >= 0 ? 'left:50%' : 'right:50%'};width:${w}%"></i><b></b></span><span class="small muted">우세</span><b class="${U > 0 ? 'pos' : U < 0 ? 'neg' : ''}" style="min-width:2.4em;text-align:right">${U > 0 ? '+' : ''}${U}</b></div>`; }
  function duelHtml() {
    const lv = ui.live; if (!lv) return ''; const g = lv.ctx.live, us = lv.ctx.userSide;
    if (lv.duelRes) { const r = lv.duelRes, d0 = Math.round((r.wp1 - r.wp0) * 100), fresh = !r.anim; r.anim = true;
      return `<div class="sheet-bg duelbg"><div class="sheet duel ${r.good === null ? '' : r.good ? 'win' : 'lose'}${fresh && r.good === false ? ' shake' : ''}${fresh && r.good ? ' glow' : ''}" role="dialog" aria-label="수 싸움 결과"><div class="dhead${fresh ? ' rv' : ''}">${r.good === null ? '⚔ 승부가 나기 전에 상황이 끝났다' : r.good ? '⚔ 승부에서 이겼다' : '⚔ 승부에서 졌다'}</div>
        <div class="dmid${r.good === null ? ' noscene' : ''}">${r.good === null ? '' : `<div class="dsc">${pitchSvg(r.kind === undefined ? 'final' : r.kind, finalRes(r.e)[0], finalRes(r.e)[1], r.seed || 1, fresh, r.bcol || '#555', r.lefty, r.pcol, r.pL, r.pid)}</div>`}<div class="dside${fresh ? ' rv' : ''}">${r.good === null ? '' : `<div class="dcnt">${lamps(r.b, r.s)}</div>`}<div class="dres">${esc(r.txt)}</div><div class="dwp"><span class="small">우리 승리 확률</span><span><b>${pctS(r.wp0)}</b> → <b class="${d0 >= 0 ? 'pos' : 'neg'}">${pctS(r.wp1)}</b> <span class="small ${d0 >= 0 ? 'pos' : 'neg'}">(${d0 >= 0 ? '+' : ''}${d0}%p)</span></span></div>
        <ol class="dlog">${r.rows.map(x => `<li><span class="muted">${x.r}구</span> <b>${esc(r.role === 'pit' ? x.pitLbl : x.batLbl)}</b> vs <b>${esc(r.role === 'pit' ? x.batLbl : x.pitLbl)}</b> · ${esc(x.call)}</li>`).join('')}</ol></div></div>${fresh ? `<div class="fxflash ${r.good === null ? '' : r.good ? 'win' : 'lose'}" aria-hidden="true"></div>` : ''}
        <div class="${fresh ? 'rv' : ''}">${duelMeter(r.U)}</div>${r.obpA !== undefined ? `<div class="small dobp">수 싸움 동안 ${r.role === 'pit' ? '상대' : '우리'} 출루 확률 <b>${pctS(r.obpA)}</b> → <b>${pctS(r.obpB)}</b> <span class="muted">(마지막 공 직전)</span></div>` : ''}<details class="dhelp"><summary>ⓘ 수 싸움 규칙</summary><p class="help">공마다 수 싸움 결과로 스트라이크·볼·타구 확률이 달라지고, 삼진·볼넷은 수 싸움에서 바로 정해집니다. 인플레이 타구의 결과는 선수 능력과 누적 우세로 엔진이 계산합니다.</p></details>
        <div class="r drow">${g.finished ? '<button class="primary" data-act="duelClose">확인</button>' : '<button class="primary" data-act="duelNext">▶ 다음 승부처까지</button><button data-act="duelClose">여기서 멈춤</button>'}</div></div></div>`; }
    const d = lv.duel; if (!d) return '';
    const bt = P(g.batter.id), pp = P(g.pitcher.id), b = g.bases, opp = us === 'home' ? 'away' : 'home', ls = L.liveScore(g), diff = ls[us] - ls[opp], f = g.pitchFatigue(g.fldSide);
    const occ = b[0] && b[1] && b[2] ? '만루' : b.some(Boolean) ? [b[0] ? '1' : '', b[1] ? '2' : '', b[2] ? '3' : ''].filter(Boolean).join('·') + '루' : '주자 없음';
    const sw = d.swing;
    const U = d.role === 'pit' ? d.edge : -d.edge, labels = L.duelLabels(d.role), H = d.hist, cnt = [0, 1, 2].map(i => H.filter(x => x === i).length);
    const me = d.role === 'pit' ? pp : bt, them = d.role === 'pit' ? bt : pp;
    const card = (p, who) => p ? `<div class="dpl"><div class="small muted">${who}</div><div class="nm">${esc(p.ko)} ${ovrChip(L.ovr(p))}</div>${L.handLabel(p) ? `<div class="small muted">${L.handLabel(p)}</div>` : ''}</div>` : '';
    const last = d.log[d.log.length - 1], od = L.duelOdds(d), dec = !d.done && (d.s === 2 || d.b === 3), mine = x => (d.role === 'pit') === (x > 0);
    const dObp = x => x.obp1 === null || x.obp1 === undefined ? '' : (() => { const v = Math.round((x.obp1 - x.obp0) * 1000) / 10, good = d.role === 'pit' ? v <= 0 : v >= 0; return ` · ${d.role === 'pit' ? '상대' : '우리'} 출루 확률 <b class="${good ? 'pos' : 'neg'}">${v > 0 ? '+' : ''}${v}%p</b>`; })();
    return `${duelIntro(g, d)}<div class="sheet-bg duelbg"><div class="sheet duel" role="dialog" aria-label="승부처 수 싸움"><div class="dhead">⚔ ${d.auto ? '승부처' : '직접 승부'} · ${g.inning}회${g.top ? '초' : '말'} ${g.outs}아웃 ${occ} · ${diff === 0 ? '동점' : diff > 0 ? diff + '점 리드' : -diff + '점 열세'}</div>
      <div class="small dstake">이 타석 우리 승리 확률 · 안타 <b>${pctS(d.role === 'bat' ? sw.hit : 1 - sw.hit)}</b> / 아웃 <b>${pctS(d.role === 'bat' ? sw.out : 1 - sw.out)}</b> <span class="muted">(지금 ${pctS(d.role === 'bat' ? sw.now : 1 - sw.now)})</span></div>
      <div class="dvs">${card(me, d.role === 'pit' ? `우리 투수${f ? ` · 체력 ${Math.max(0, 100 - Math.round(f.pct * 100))}%` : ''}` : '우리 타자')}<div class="vs">VS</div>${card(them, d.role === 'pit' ? '상대 타자' : '상대 투수')}</div>
      <div class="dmid"><div class="dsc">${pitchSvg(last ? last.pi : 0, last ? (last.res === 'inplay' ? 'weak' : last.res) : null, last ? last.call.replace(/!$/, '') + (last.call === '볼' ? '' : '!') : '', d.key * 10 + (last ? last.r : 0), !!(last && !last.anim), (BADGE[g.batSide === 'home' ? g.home : g.away] || {}).p || '#555', lhb(g.batter, g.pitcher), (BADGE[g.fldSide === 'home' ? g.home : g.away] || {}).p || '#555', !!(P(g.pitcher.id) && P(g.pitcher.id).throws === 'L'), g.pitcher.id)}</div>${last ? (last.anim = true, '') : ''}
        <div class="dside"><div class="dcnt">${lamps(Math.min(3, d.b), Math.min(2, d.s))}<span class="dround">${d.done ? `${d.r}구 · 끝` : `${d.r + 1}구째`}${dec ? ' <b class="ddec">결정구 ×1.5</b>' : ''}</span></div>
        <div class="dodds">${d.role === 'pit' ? '상대 출루 확률' : '우리 출루 확률'} <b>${pctS(od.obp)}</b> <span class="muted">(시작 ${pctS(d.odds0.obp)})</span> · 삼진 ${pctS(od.K)} · 볼넷 ${pctS(od.BB)}</div>
        ${last ? `<div class="dlast ${((d.role === 'pit') === (last.v > 0)) ? 'pos' : 'neg'}"><b>상대: ${esc(d.role === 'pit' ? last.batLbl : last.pitLbl)}</b> → ${mine(last.v) ? '읽기 성공' : '읽힘'} · ${esc(last.call)}${dObp(last)}<div class="small">${esc(last.txt)}</div></div>` : ''}
        <div class="dtags"><span class="muted">상대 성향</span> ${d.tags.map(t => `<span class="chip">${esc(t)}</span>`).join(' ')}</div>
        <div class="dmine muted">내 선택 기록(상대가 읽음): ${labels.map((l, i) => `${esc(l)} ${cnt[i]}`).join(' · ')}</div></div></div>
      ${duelMeter(U)}
      ${d.done ? `<div class="r drow"><button class="primary big" data-act="duelGo">${d.term === 'K' ? '삼진! 결과 반영 ▶' : d.term === 'BB' ? '볼넷 — 결과 반영 ▶' : '타구 결과 보기 ▶'}</button></div>` : `<div class="dpick">${labels.map((l, i) => `<button data-act="duelPick" data-a="${i}"><b>${esc(l)}</b><span class="small muted">${DUEL_HELP[d.role][i]}</span></button>`).join('')}</div>`}
      <div class="dfoot">${d.r === 0 ? `<button class="sm" data-act="duelSkip">맡긴다 (평소대로)</button><button class="sm" data-act="duelTac">작전·교체 먼저</button>` : ''}<details class="dhelp"><summary>ⓘ 규칙</summary><p class="help">공 하나마다 수 싸움을 합니다. 읽기에 성공하면 그 공이 내게 유리하게(투수: 스트라이크↑ / 타자: 볼·타구↑) 나오고, 3스트라이크면 삼진·4볼이면 볼넷으로 바로 끝납니다. 2스트라이크·3볼의 결정구는 영향이 1.5배입니다. 무작위로 고르면 엔진이 계산한 이 타석의 삼진·볼넷 확률과 같게 맞춰져 있습니다(⚠ 카운트 모델·상대 성향은 게임 설정이며 실제 구종 기록이 아닙니다).</p></details></div></div></div>`;
  }
  function liveRun(mode, quiet) {
    const lv = ui.live, g = lv.ctx.live, start = g.inning, st = g.top;
    while (!g.finished) {
      lvOrders(lv); applyOrders(); if (g.finished) break;
      if (mode !== 'end' && duelOffer(lv, g)) break;   // 승부처: 수 싸움 화면을 띄우고 멈춘다(경기 끝까지는 멈추지 않음)
      const l0 = g.log.length, side0 = g.batSide, us = lv.ctx.userSide, pre = stopState(g, us, lv); lv.lbl = `${g.inning}${g.top ? '초' : '말'}`;
      const sc0 = L.liveScore(g), bb0 = g.bases.map(r => r ? r.id : null), bt0 = g.batter.id, pt0 = g.pitcher.id, o0 = g.outs, half0 = g.inning * 2 + (g.top ? 0 : 1); g.step(); pushLive(l0, side0, sc0);
      const bb1 = g.finished || g.inning * 2 + (g.top ? 0 : 1) !== half0 ? [null, null, null] : g.bases.map(r => r ? r.id : null);
      { const evs = g.log.slice(l0), pa = evs.filter(e => e.k === 'PA').pop(), ps = L.livePreState(bb0, o0, evs), ls = L.liveScore(g), oth = side0 === 'home' ? 'away' : 'home', d0 = sc0[side0] + ps.runs - sc0[oth], d1 = ls[side0] - ls[oth];   /* 도루·폭투 등 타석 전 이벤트를 반영한 '타석 직전' 주자·아웃·점수에서 연출 시작 */
        const flag = pa ? (g.finished && side0 === 'home' && d1 > 0 && d0 <= 0 ? 'walk' : d0 < 0 && d1 > 0 ? 'ahead' : d0 === 0 && d1 > 0 ? 'lead' : d0 < 0 && d1 === 0 ? 'tie' : pa.e === 'K' && pa.outs >= 3 ? 'endk' : null) : null;
        const inst = mode === 'pa' && pref('liveInst', '1') === '1', quiet = pa && !(pa.runs > 0) && !flag && !['1B', '2B', '3B', 'HR', 'ROE'].includes(pa.e);   /* 결과 먼저(기본): 앞선 공 재생 없이 결과를 바로 · 평범한 아웃·삼진·볼넷은 빠른 연출 */
        ui.live.anim = (mode === 'pa' || mode === 'flow') && pa ? { e: pa.e, runs: pa.runs || 0, dout: pa.dout || 0, n: g.log.length, flag, mine: side0 === us, bb0: ps.bb, bb1, bt0: pa.b ? pa.b.id : bt0, pt0: pa.p ? pa.p.id : pt0, o0: pa.dout !== undefined ? pa.outs - pa.dout : ps.o, bat: side0, fast: mode === 'flow' || (mode === 'pa' && !!quiet), inst, noPre: inst || !!quiet } : null;   // 중계 연출은 한 타석씩 볼 때만
        lv.animBase = ui.live.anim ? Object.assign({}, ui.live.anim) : null;   /* 다시 보기용 원본(연출이 쓰면서 바꾸기 전) */
        if ((mode === 'pa' || mode === 'flow') && pa) { const mine = side0 === us; if (['1B', '2B', '3B', 'HR'].includes(pa.e)) FX.play('crack'); if (pa.e === 'K' && !mine) FX.play('k'); if (pa.runs > 0 && mine) { FX.play('roar'); FX.play('fanfare'); } if (pa.e === 'HR' && mine) FX.vib([40, 60, 40]); } }
      if (g.finished) { lv.feed.unshift({ w: '', t: `경기 종료 ${KO[g.away]} ${g.score.away} : ${g.score.home} ${KO[g.home]}`, sys: true }); if (us === 'home' && g.score.home > g.score.away && !g.top && g.inning >= 9) { const last = g.log.slice(l0).filter(e => e.k === 'PA').pop(); if (last && last.runs > 0) { lv.feed.unshift({ w: '', t: '끝내기 승리', sys: true, cm: true }); FX.play('roar'); FX.play('fanfare'); FX.vib([80, 50, 80, 50, 160]); } } break; }
      if (mode === 'pa') break;
      { const post = stopState(g, us, lv), lost = !!(lv.stops.lead && ((pre.diff > 0 && post.diff <= 0) || (pre.diff === 0 && post.diff < 0))), cl = post.close && !lv.closeHit; if ((post.fat && !pre.fat) || (post.risp && !pre.risp) || lost || cl) { if (cl) lv.closeHit = true; lv.feed.unshift({ w: lv.lbl || '', t: post.fat && !pre.fat ? `⏸ 멈춤: ${P(g.pitcher.id) ? P(g.pitcher.id).ko : '투수'}의 남은 체력 ${fatLeft(g)}% (설정 ${lv.stops.fat}% 이하)` : post.risp && !pre.risp ? '⏸ 멈춤: 득점권 주자가 나갔습니다' : lost ? (post.diff < 0 ? '⏸ 멈춤: 역전을 허용했습니다' : '⏸ 멈춤: 동점을 허용했습니다') : (post.diff === 0 ? `⏸ 멈춤: ${g.inning}회 동점 접전` : `⏸ 멈춤: ${g.inning}회 ${Math.abs(post.diff)}점 차 접전`), sys: true, cm: true }); lv.halt = true; break; } }
      if (mode === 'flow') break;
      if (mode === 'inning' && (g.inning !== start || g.top !== st)) break;
    }
    lv.sheet = null; if (!quiet) render();
  }
  function runTactic(kind, arg) {   // 화면을 다시 그리지 않고 작전을 실행(예약 실행에서도 사용)
    const lv = ui.live, g = lv.ctx.live, us = lv.ctx.userSide, E = lv.ctx.E, side0 = g.batSide, sc0 = L.liveScore(g); lv.lbl = `${g.inning}${g.top ? '초' : '말'}`; const l0 = g.log.length, d0 = { kind, arg, l0, inn: g.inning, top: g.top, old: P(g.pitcher.id) ? P(g.pitcher.id).ko : '', name: (kind === 'pc' || kind === 'ph') && P(arg) ? P(arg).ko : '' };
    if (kind === 'ibb') g.ibb(); else if (kind === 'bunt') g.bunt(); else if (kind === 'steal') g.steal(); else if (kind === 'har') g.hitAndRun(); else if (kind === 'po') g.pickoff(arg === undefined || arg === '' ? undefined : +arg); else if (kind === 'mv') g.moundVisit(us);
    else if (kind === 'pc') g.changePitcher(us, E.pitById[arg]);
    else if (kind === 'ph') g.pinchHit(us, g.idx[us] % 9, E.batById[arg]);
    else if (kind === 'pr') { const [bs, id] = arg.split(':'); g.pinchRun(us, +bs, E.batById[id]); }
    else if (kind === 'ds') { const [sl, id] = arg.split(':'); g.swapField(us, +sl, E.batById[id]); }
    else if (kind === 'sw') { const [x, y] = arg.split(':'); g.swapPos(us, +x, +y); }
    if (['pc', 'ph', 'ibb', 'bunt', 'steal'].includes(kind) && g.log.length > l0) (lv.dec = lv.dec || []).push(d0);   // 경기 후 결정 되짚기용
    pushLive(l0, side0, sc0);
  }
  function liveTactic(kind, arg) { const lv = ui.live; runTactic(kind, arg); lv.pick = null; lv.sheet = null; lv.pop = null; render(); }
  const benchOf = () => { const lv = ui.live, g = lv.ctx.live, us = lv.ctx.userSide, E = lv.ctx.E; return L.hitters(U(), true).filter(p => E.batById[p.id] && !g.L[us].includes(E.batById[p.id]) && !g.subs[us].some(s => s.out === E.batById[p.id])); };
  function pcScore(p) { const g = ui.live && ui.live.ctx.live, bt = g && g.batter ? P(g.batter.id) : null, ri = L.restInfo(p); let s = ri.left * 0.5 + L.ovr(p) * 0.5; if (bt && bt.bats && p.throws) { if (bt.bats === 'S') s += 0; else if (bt.bats !== p.throws) s += 0; else s += 6; } if (p.role !== 'SP') s += 3; return s; }   // 체력·종합·같은 손(좌투-좌타) 상성 순
  function advice() {
    const lv = ui.live, ctx = lv.ctx, g = ctx.live, us = ctx.userSide, opp = us === 'home' ? 'away' : 'home', myBat = g.batSide === us, myField = g.fldSide === us, out = [];
    const inn = g.inning, diff = L.liveScore(g)[us] - L.liveScore(g)[opp], b = g.bases, bt = P(g.batter.id), bo = bt ? L.ovr(bt) : 50, bench = benchOf().sort((x, y) => L.ovr(y) - L.ovr(x));
    if (myField) {
      const f = g.pitchFatigue(us), pp = P(g.pitcher.id);
      if (f.over > 0) out.push({ t: `${pp.ko}의 체력이 한계를 넘었습니다 (상대 타자 ${f.bf}명 / 한계 ${f.lim}). 볼넷·피홈런이 늘고 삼진이 줄고 있습니다.`, a: 'pcOpen', l: '투수 교체' });
      else if (f.pct >= 0.85) out.push({ t: `${pp.ko}의 체력이 거의 한계입니다 (${f.bf}/${f.lim}). 다음 위기에서 교체를 고려하세요.`, a: 'pcOpen', l: '투수 교체' });
      { const rn = b[0] && !b[1] ? P(b[0].id) : null; if (rn && !g.tact[us].hold && L.sub(rn).주력 >= 58) out.push({ t: `1루 주자 ${esc(rn.ko)}는 발이 매우 빠릅니다. 주자 견제 지시로 도루를 억제할 수 있습니다.`, a: 'hold', l: '견제 지시' }); }
      { const pa_ = g.log.filter(x => x.k === 'PA' && x.p === g.pitcher).slice(-3), reach = pa_.filter(x => ['BB', 'HBP', '1B', '2B', '3B', 'HR', 'ROE', 'IBB'].includes(x.e)).length; if (g.canVisit(us) && pa_.length >= 2 && reach >= 2 && g.calm[us] === 0) out.push({ t: `${esc(P(g.pitcher.id).ko)}가 최근 ${pa_.length}타자 중 ${reach}명을 내보냈습니다. 마운드 방문으로 안정시키세요 (남은 방문 ${3 - g.visits[us]}번).`, a: 'mv', l: '마운드 방문' }); }
      if (g.outs < 2 && (b[1] || b[2]) && !b[0] && inn >= 7 && Math.abs(diff) <= 2 && bo >= 60) out.push({ t: `1루가 비어 있고 상대 타자(${esc(bt.ko)}, ${bo})가 강합니다. 고의사구로 병살 기회를 만들 수 있습니다.`, a: 'ibb', l: '고의사구' });
      if (b[2] && g.outs < 2 && inn >= 7 && diff >= 0 && diff <= 2 && !g.tact[us].inf) out.push({ t: '1~2점 차 리드에서 3루 주자입니다. 전진 수비로 쉬운 득점을 막아 보세요(안타는 조금 늘어납니다).', a: 'inf', l: '전진 수비' });
    }
    if (myBat) {
      if (b[2] && g.outs < 2 && g.tact[us].bat !== 'contact') out.push({ t: `${g.outs}사 3루입니다. 컨택 접근으로 삼진을 줄이면 땅볼·플라이로도 득점하기 쉽습니다.`, a: 'contact', l: '컨택 접근' });
      if (inn >= 7 && diff < 0 && diff >= -3 && g.tact[us].bat !== 'power' && !b[2]) out.push({ t: `${-diff}점 뒤진 후반입니다. 장타 접근으로 한 방을 노려볼 수 있습니다.`, a: 'power', l: '장타 접근' });
      { const opp2 = P(g.pitcher.id), cm = platoonOf(bt, opp2), alt = bench.map(x => ({ x, m: platoonOf(x, opp2) })).filter(y => y.m && y.m.u >= 0.25 && L.ovr(y.x) >= bo - 4).sort((p1, p2) => (L.ovr(p2.x) + 30 * p2.m.u) - (L.ovr(p1.x) + 30 * p1.m.u))[0]; if (cm && cm.tag === '불리' && alt && inn >= 5) out.push({ t: `${esc(bt.ko)}(${L.handLabel(bt)})은 ${L.handLabel(opp2)} 투수에게 불리합니다. ${esc(alt.x.ko)}(${L.handLabel(alt.x)}, ${L.ovr(alt.x)})가 좌우 상성이 좋습니다.`, a: 'phOpen', l: '대타' }); }
      const bb = bench[0]; if (bb && inn >= 6 && L.ovr(bb) >= bo + 8) out.push({ t: `대타 후보 ${esc(bb.ko)}(${L.ovr(bb)})가 현재 타자 ${esc(bt ? bt.ko : '')}(${bo})보다 확실히 낫습니다.`, a: 'phOpen', l: '대타' });
      const runner = b[0] && !b[1] ? P(b[0].id) : null; if (runner && inn >= 8 && diff <= 0 && runner.p.sba < 0.05 && bench.some(x => x.p.sba > 0.09)) out.push({ t: `접전 후반, 1루 주자 ${esc(runner.ko)}는 발이 느립니다. 대주자를 쓰면 득점 확률이 올라갑니다.`, a: 'prOpen', l: '대주자' });
      { const rn = b[0] && !b[1] ? P(b[0].id) : null; if (rn && g.outs < 2 && bt && L.sub(bt).컨택 >= 55 && L.sub(rn).주력 >= 52 && inn >= 3) out.push({ t: `1루 주자 ${esc(rn.ko)}는 발이 빠르고 타자 ${esc(bt.ko)}는 컨택이 좋습니다. 히트앤드런이 잘 맞는 조합입니다.`, a: 'har', l: '히트앤드런' }); }
      if (g.outs === 0 && b[0] && !b[1] && bo < 48 && inn >= 6 && diff >= -1 && diff <= 0) out.push({ t: '타자가 약하고 무사 1루입니다. 희생번트로 주자를 2루에 보낼 수 있습니다.', a: 'bunt', l: '번트' });
    }
    return out.slice(0, 3);
  }
  const diamond = g => { const b = g.bases; return `<svg class="diamond" viewBox="0 0 120 100" role="img" aria-label="주자 상황"><rect class="${b[1] ? 'on' : ''}" x="52" y="8" width="16" height="16" transform="rotate(45 60 16)"/><rect class="${b[2] ? 'on' : ''}" x="14" y="46" width="16" height="16" transform="rotate(45 22 54)"/><rect class="${b[0] ? 'on' : ''}" x="90" y="46" width="16" height="16" transform="rotate(45 98 54)"/><rect x="52" y="82" width="16" height="12" transform="rotate(45 60 88)" style="fill:var(--surface2)"/></svg>`; };
  function liveScore(g) {
    const A = [], H = []; for (const [a, h] of g.inns) { A.push(a); H.push(h); }
    if (!g.finished) { if (g.top) { A.push(g.h.runs); H.push(null); } else { A.push(g.curInn[0]); H.push(g.h.runs); } }
    const n = Math.max(9, A.length);
    const row = (arr, side) => { let c = ''; for (let i = 0; i < n; i++) { const v = arr[i]; const cur = !g.finished && i === A.length - 1 && ((g.top && side === 'away') || (!g.top && side === 'home')); c += `<td class="${cur ? 'cur' : ''}">${v === undefined || v === null ? (i < A.length ? 'x' : '') : v}</td>`; } return c; };
    return `<table><thead><tr><th class="l"></th>${Array.from({ length: n }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th></tr></thead><tbody><tr><td class="t">${teamTag(g.away)}</td>${row(A, 'away')}<td class="r">${g.score.away + (g.top && !g.finished ? g.h.runs : 0)}</td></tr><tr><td class="t">${teamTag(g.home)}</td>${row(H, 'home')}<td class="r">${g.score.home + (!g.top && !g.finished ? g.h.runs : 0)}</td></tr></tbody></table>`;
  }

  /* ---------------- 세분화 지시: 타자별 접근 · 교체 예약 · 자동 진행 멈춤 조건 ----------------
   * 모두 화면(UI) 단계의 편의 기능이다. 실제 효과는 같은 작전 함수(setTactic·changePitcher·pinchHit)를 같은 시점에 호출하는 것과 같아 엔진은 그대로다. */
  const lvOrders = lv => { lv.batPlan = lv.batPlan || {}; lv.resv = lv.resv || []; lv.stops = lv.stops || { fat: +pref('stopFat', '0') || 0, risp: pref('stopRisp', '0') === '1', close: pref('stopClose', '0') === '1', lead: pref('stopLead', '0') === '1' }; lv.form = lv.form || {}; if (!lv.batBase) lv.batBase = lv.ctx.live.tact[lv.ctx.userSide].bat || 'normal'; return lv; };
  const fatLeft = g => Math.max(0, 100 - Math.round(g.pitchFatigue(g.fldSide).pct * 100));
  function applyOrders() {
    const lv = lvOrders(ui.live), g = lv.ctx.live, us = lv.ctx.userSide, myBat = g.batSide === us, myField = g.fldSide === us, E = lv.ctx.E;
    for (const r of lv.resv.slice()) {
      if (g.finished) break; let note = null, drop = false;
      if (r.kind === 'pc' && myField && fatLeft(g) <= r.thr) {
        const to = E.pitById[r.to], usedP = g.staff[us].used;
        if (!to || usedP.has(to.name) || g.pitcher.id === r.to) { drop = true; note = `예약 취소: ${P(r.to) ? P(r.to).ko : '투수'}를 투입할 수 없습니다`; }
        else { runTactic('pc', r.to); drop = true; note = `예약 실행: 남은 체력 ${r.thr}% 이하 → ${P(r.to).ko} 투입`; }
      } else if (r.kind === 'ph' && myBat && g.batter.id === r.batter) {
        const to = E.batById[r.to]; if (!to || !benchOf().some(p => p.id === r.to)) { drop = true; note = `예약 취소: ${P(r.to) ? P(r.to).ko : '대타'}를 쓸 수 없습니다`; }
        else { runTactic('ph', r.to); drop = true; note = `예약 실행: ${P(r.batter).ko} 타석 → ${P(r.to).ko} 대타`; }
      } else if (r.kind === 'ph' && !g.L[us].some(b => b.id === r.batter)) { drop = true; note = `예약 취소: ${P(r.batter) ? P(r.batter).ko : '타자'}가 이미 교체되었습니다`; }
      if (drop) lv.resv = lv.resv.filter(x => x.id !== r.id); if (note) lv.feed.unshift({ w: lv.lbl || '', t: '⏱ ' + note, sys: true, cm: true });
    }
    if (myBat) { const want = lv.batPlan[g.batter.id] || lv.batBase; if (g.tact[us].bat !== want) g.setTactic(us, 'bat', want); }   // 타자별 접근(없으면 기본 접근)
  }
  /* 예약·멈춤 상태 칩(PC 지시 패널과 휴대폰 작전 탭 공용) */
  function ordersStateChips() {
    const lv = lvOrders(ui.live), n = lv.resv.length, st = [lv.stops.fat ? `체력 ${lv.stops.fat}%` : '', lv.stops.risp ? '득점권' : ''].filter(Boolean);
    return `${n ? `<span class="chip in">예약 ${n}건</span>` : ''}${st.length ? `<span class="chip in">멈춤: ${st.join('·')}</span>` : ''}${Object.keys(lv.batPlan).length ? `<span class="chip in">타자별 접근 ${Object.keys(lv.batPlan).length}명</span>` : ''}`;
  }
  function ordersChips() {
    return `<div class="tacts small" style="margin-top:6px"><button class="sm" data-act="livePop" data-a="plan">예약·멈춤 설정</button>${ordersStateChips()}</div>`;
  }
  /* 휴대폰: 설정 버튼은 ⋯ 더보기 메뉴에 있으므로 작전 탭에는 켜진 상태만 보여 준다(누르면 설정 팝업) */
  function ordersStateLine() {
    const c = ordersStateChips(); return c ? `<div class="tacts small" style="margin-top:6px">${c}<button class="sm" data-act="livePop" data-a="plan">변경</button></div>` : '';
  }
  function stopState(g, us, lv) { const myField = g.fldSide === us, sc = L.liveScore(g), op = us === 'home' ? 'away' : 'home', diff = sc[us] - sc[op]; return { fat: !!(lv.stops.fat && myField && fatLeft(g) <= lv.stops.fat), risp: !!(lv.stops.risp && myField && (g.bases[1] || g.bases[2])), close: !!(lv.stops.close && g.inning >= 7 && Math.abs(diff) <= 2), diff }; }   /* close: 7회 이후 2점 차 이내 · diff: 우리 기준 점수 차(역전·동점 허용 감지) */
  function pickerHtml() {
    const lv = ui.live, ctx = lv.ctx, g = ctx.live, us = ctx.userSide, E = ctx.E, pk = lv.pick; if (!pk) return '';
    const close = '<button class="sm" data-act="livePickClose">닫기</button>';
    const wrap = (title, body, help) => `<div class="sheet-bg" data-act="livePickClose"><div class="sheet" data-stop="1"><div class="grabber"></div><div class="row"><h2>${title}</h2><span class="sp"></span>${close}</div>${help ? `<p class="help" style="margin:0">${help}</p>` : ''}<div class="picker">${body}</div></div></div>`;
    const bench = benchOf().sort((a, b) => L.ovr(b) - L.ovr(a)), btn = (act, b, left, mid, right) => `<button data-act="${act}" data-a="${act === 'liveDo' ? pk.t : ''}" data-b="${b}"><span>${left}</span>${mid}<span class="small">${right || ''}</span></button>`;
    if (pk.t === 'pc') {
      const usedP = new Set([...g.staff[us].used]), cands = L.pitchers(U(), true).filter(p => E.pitById[p.id] && !usedP.has(E.pitById[p.id].name)).sort((a, b) => (a.role === 'SP') - (b.role === 'SP') || pcScore(b) - pcScore(a));   // 선발 투수는 목록 맨 아래(가급적 교체 후보에서 멀게)
      const sepIdx = cands.findIndex(p => p.role === 'SP'), btnOf = (p, i) => `${i === sepIdx && sepIdx > 0 ? '<div class="small muted" style="margin:8px 0 2px">선발 투수 — 가급적 교체하지 않는 것이 좋습니다</div>' : ''}<button data-act="liveDo" data-a="pc" data-b="${p.id}"><span><b>${esc(p.ko)}</b> <span class="muted small">${p.role === 'SP' ? '선발' : '구원'}${L.team(U()).set.bullpen.closer === p.id ? ' · 마무리' : ''}</span></span>${(p.fat || 0) >= 35 ? `<span class="chip bad" title="피로 ${Math.round(p.fat)}: 처음부터 한계 투구에 가까운 상태라 볼넷·피홈런이 늘고 삼진이 줄며, 이 등판 뒤 부상 위험이 ${L.fatInjMul(p.fat).toFixed(1)}배가 됩니다">지침 · 부상 ×${L.fatInjMul(p.fat).toFixed(1)}</span>` : ''}${ovrChip(L.ovr(p))}${gauge(p)}</button>`;
      /* B안: 다음 3타자 상성과 코치 추천 이유를 붙인 상위 3명 카드 + 나머지는 접어 둔다(순위는 L.relRank — 승부처 코치와 같은 점수) */
      const rk = L.relRank(g, us, E), top = rk.filter(x => !x.sp && !x.tired).slice(0, 3), topIds = new Set(top.map(x => x.id)), nb = L.nextBatters(g, 3), cp = P(g.pitcher.id), cf = g.pitchFatigue(us);
      const myF = g.fldSide === us, vsc = v => v === 'good' ? 'g' : v === 'bad' ? 'b' : 'n', vst = v => v === 'good' ? '투수 유리' : v === 'bad' ? '타자 유리' : v === 'even' ? '보통' : '정보 없음';
      const card = (x, i) => `<div class="pcc${i === 0 ? ' rec' : ''}"><div class="row" style="flex-wrap:nowrap"><b>${i === 0 ? '★ ' : ''}${esc(x.ko)}</b><span class="small muted" style="flex:1;min-width:0">${x.hand}${x.closer ? ' · 마무리' : ''} · 종합 ${x.ovr} · 체력 ${x.left}</span><button class="sm${i === 0 ? ' primary' : ''}" data-act="liveDo" data-a="pc" data-b="${x.id}">투입</button></div><div class="row" style="gap:4px;flex-wrap:wrap">${x.vs.map((v, k) => nb[k] ? `<span class="vs ${vsc(v)}">${esc(nb[k].ko)}(${(nb[k].hand || '').replace(/[타]$/, '')}) ${vst(v)}</span>` : '').join('')}</div><div class="small">${i === 0 ? '<b>코치:</b> ' : ''}${esc(x.why.join(' · '))} · <span class="muted">올해 ${esc(x.line)}</span></div></div>`;
      const head = `<p class="help" style="margin:0">지금 투수 <b>${esc(cp ? cp.ko : '')}</b>${cp ? ` (${L.handLabel(cp)})` : ''}${myF ? ` · 상대한 타자 ${cf.bf}명 / 한계 ${cf.lim} · 체력 ${fatLeft(g)}%` : ''}</p>${nb.length ? `<div class="small muted">다음 타자: ${nb.map(b => `${b.ord}번 <b>${esc(b.ko)}</b>(${b.hand || '-'})`).join(' → ')}</div>` : ''}`;
      const rest = cands.filter(p => !topIds.has(p.id));
      const body = (top.length ? top.map(card).join('') : '<p class="muted small">지금 바로 추천할 만한 구원 투수가 없습니다(모두 지침이거나 선발).</p>') + (rest.length ? `<details class="pcrest"${top.length ? '' : ' open'}><summary class="small">다른 투수 ${rest.length}명 보기</summary>${rest.map(btnOf).join('')}</details>` : '');
      return wrap('투수 교체', cands.length ? head + body : '<p class="muted">투입 가능한 투수가 없습니다.</p>', '이미 던진 투수는 다시 나올 수 없습니다. 피로 35 이상(지침)인 투수는 구위가 떨어진 채 시작하고, 등판 뒤 부상 위험이 커집니다. 추천은 체력·종합·다음 3타자 좌우 상성·마무리 아껴 두기로 매긴 점수 순이며(⚠ 게임 설정), 올해 기록은 참고용입니다.');
    }
    if (pk.t === 'ph') {
      const opp = g.fldSide === us ? null : P(g.pitcher.id), cur = P(g.batter.id), adj = p => L.ovr(p) + 30 * ((platoonOf(p, opp) || { u: 0 }).u), ranked = bench.slice().sort((a, b) => adj(b) - adj(a));
      const curM = platoonOf(cur, opp);
      return wrap(`대타 · ${esc(nm(g.batter))} 대신`, ranked.map((p, i) => `<button data-act="liveDo" data-a="ph" data-b="${p.id}"><span><b>${esc(p.ko)}</b> <span class="muted small">${posName[p.pos]}${i === 0 ? ' · 추천' : ''}</span><br>${platChip(p, opp)}</span>${ovrChip(L.ovr(p))}<span class="small">${batLine(p.id)}</span></button>`).join('') || '<p class="muted">대타로 쓸 후보가 없습니다.</p>',
        `${opp ? `상대 투수는 ${L.handLabel(opp) || '투타 정보 없음'}입니다. ${curM ? `현재 타자 ${esc(nm(g.batter))}: ${platChip(cur, opp)}` : ''}` : ''} 좌우 상성(유리/불리)은 투타 정보가 있는 선수에게만 표시됩니다. 교체된 선수는 다시 나올 수 없고, 대타가 같은 수비 위치를 이어받습니다.`);
    }
    if (pk.t === 'pr') {
      if (pk.base === null) { const rs = [0, 1, 2].filter(i => g.bases[i]).map(i => `<button data-act="livePrBase" data-a="${i}"><span><b>${i + 1}루 주자 ${esc(nm(g.bases[i]))}</b></span><span>${ovrChip(L.ovr(P(g.bases[i].id)))}</span><span class="small">주력 ${L.sub(P(g.bases[i].id)).주력}</span></button>`).join(''); return wrap('대주자 · 교체할 주자 선택', rs || '<p class="muted">주자가 없습니다.</p>'); }
      return wrap(`대주자 · ${pk.base + 1}루 ${esc(nm(g.bases[pk.base]))} 대신`, bench.slice().sort((a, b) => L.sub(b).주력 - L.sub(a).주력).map(p => `<button data-act="liveDo" data-a="pr" data-b="${pk.base}:${p.id}"><span><b>${esc(p.ko)}</b> <span class="muted small">${posName[p.pos]}</span></span><span class="chip in">주력 ${L.sub(p).주력}</span>${ovrChip(L.ovr(p))}</button>`).join('') || '<p class="muted">후보가 없습니다.</p>', '대주자는 그 타순과 수비 위치를 이어받습니다. 주력이 높을수록 진루·득점에 유리합니다.');
    }
    if (pk.t === 'ds') {
      const ass = g.assign[us], posOf = b => { const f = ass.find(x => x[0] === b); return f ? f[1] : 'DH'; };
      if (pk.slot === null) return wrap('수비 교체 · 대상 선택', g.L[us].map((b, i) => `<button data-act="liveDsSlot" data-a="${i}"><span>${i + 1}번 <b>${esc(nm(b))}</b></span><span class="chip">${posName[posOf(b)]}</span>${ovrChip(L.ovr(P(b.id)))}</button>`).join(''), '벤치 선수로 바꾸거나 다른 야수와 수비 위치를 맞바꿀 수 있습니다.');
      const tb = g.L[us][pk.slot], tp = posOf(tb);
      const subs = bench.map(p => `<button data-act="liveDo" data-a="ds" data-b="${pk.slot}:${p.id}"><span><b>${esc(p.ko)}</b> <span class="muted small">벤치</span></span>${fitChip(p, tp)}${ovrChip(L.ovr(p))}</button>`).join('');
      const swaps = g.L[us].map((b, i) => ({ b, i })).filter(x => x.i !== pk.slot && posOf(x.b) !== tp).map(x => { const pa_ = P(x.b.id), pb_ = P(tb.id); return `<button data-act="liveDo" data-a="sw" data-b="${pk.slot}:${x.i}"><span><b>${esc(nm(x.b))}</b> <span class="muted small">${posName[posOf(x.b)]} ↔ ${posName[tp]}</span></span>${fitChip(pa_, tp)}${fitChip(pb_, posOf(x.b))}</button>`; }).join('');
      return wrap(`${esc(nm(tb))} (${posName[tp]})`, `<h3>벤치 선수로 교체</h3>${subs || '<p class="muted">후보가 없습니다.</p>'}<h3>수비 위치 맞바꾸기</h3>${swaps || '<p class="muted">바꿀 수 있는 선수가 없습니다.</p>'}`);
    }
    return '';
  }
  const fitChip = (p, ps) => { if (!p || ps === 'DH') return '<span></span>'; const l = L.fitLevel(p, ps); return l === 2 ? '<span class="chip in">주포지션</span>' : l === 1 ? '<span class="chip">가능</span>' : '<span class="chip bad">부적합</span>'; };

  /* ---------------- 화면 안에서 직접 지시(탭) ----------------
   * 경기장 그림의 주자·타자·투수를 눌러 그 자리에서 쓸 수 있는 지시만 팝업으로 연다. 효과는 기존 작전(liveTactic/setTactic)과 같다.
   * 코치 조언의 추천 대상은 맥박 표시로 알려 준다. 아래 '작전' 시트는 전체 목록으로 그대로 남는다. */
  const BASE_NM = ['1루', '2루', '3루'];
  const stealFrom = (bs, outs) => (outs >= 2 ? -1 : (bs[1] && !bs[2] ? 1 : (bs[0] && !bs[1] ? 0 : -1)));   // 엔진 steal()이 고르는 주자와 같은 규칙
  const recTarget = a => ({ hold: 'b0', ibb: 'home', inf: 'b2', pcOpen: 'pit', mv: 'pit', bunt: 'bat', har: 'b0', contact: 'bat', power: 'bat', phOpen: 'bat', prOpen: 'b0' }[a] || null);
  const shortNm = n => { const t = String(n || ''); return t.length > 4 ? t.slice(0, 4) : t; };
  /* 중계 연출(화면용, 경기 결과에는 영향 없음): 낮/밤(주말 낮 경기·평일 야간 ⚠ 연출), 외야·담장·관중석, 마지막 타석 결과의 타구 궤적·홈런 배너·관중 파도·득점 표시.
   *  결과(안타 종류·득점·아웃)는 엔진 기록 그대로이고, 타구 방향만 연출용으로 정한다 */
  function kCards(g) {   // 이 경기에서 내 투수들이 잡은 삼진(관중석 K 팻말처럼)
    const n = g.log.filter(e => e.k === 'PA' && e.e === 'K' && e.p && P(e.p.id) && P(e.p.id).team === U()).length; if (!n) return '';
    return `<div class="kcards" title="이 경기 내 투수 탈삼진 ${n}개">${'<span>K</span>'.repeat(Math.min(n, 20))}${n > 20 ? `<b class="small">+${n - 20}</b>` : ''}</div>`;
  }
  const isDayGame = () => { const dow = L.dateOf(L.S.day).getUTCDay(); return dow === 0 || dow === 6; };   /* 주말 낮 경기·평일 야간 ⚠ 연출 */   /* 주말 낮 경기·평일 야간 ⚠ 연출 */
  /* 흐름(최근 타석 결과의 감쇠 합, 홈 + / 원정 −)과 관중 열기(홈 흐름·접전·후반 이닝) — 표시 전용, 경기 결과에는 영향 없음 */
  function flowOf(g) {
    const ev = g.log.filter(e => e.k === 'PA'); let m = 0;
    for (const e of ev.slice(-14)) { const home = e.b && e.b.team === g.home ? 1 : -1, w = (e.runs || 0) * 14 + ({ HR: 10, '3B': 7, '2B': 6, '1B': 4, BB: 2, HBP: 2, IBB: 1, ROE: 2, K: -3, OUT: -1 }[e.e] || 0) - (e.dout >= 2 ? 6 : 0); m = m * 0.82 + home * w; }
    m = Math.max(-100, Math.min(100, m * 2)); const ls = L.liveScore(g), diff = Math.abs(ls.home - ls.away), late = Math.min(1, (g.inning - 1) / 8);
    const heat = Math.round(Math.max(5, Math.min(100, 35 + 0.3 * m + (diff <= 1 ? 22 : diff <= 3 ? 10 : -8) * (0.5 + late) + (g.finished ? 0 : 0) + (ls.home > ls.away && g.inning >= 9 ? 8 : 0))));
    return { m: Math.round(m), heat };
  }
  function flowHtml(g) {
    const f = flowOf(g), pos = 50 + f.m / 2, who = f.m > 20 ? KO[g.home] : f.m < -20 ? KO[g.away] : null, lv = f.heat >= 80 ? '열광' : f.heat >= 60 ? '뜨거움' : f.heat >= 40 ? '달아오름' : '잠잠';
    return `<div class="flowbar"><div class="fb1"><span class="small">${logo(g.away, 18)}</span><div class="fbt" title="최근 타석 결과로 본 흐름(표시 전용)" style="background:linear-gradient(90deg, ${(BADGE[g.away] || {}).p || '#4a6fa5'} 0%, var(--line) 50%, ${(BADGE[g.home] || {}).p || '#c3262b'} 100%)"><i class="fbm" style="left:${pos.toFixed(1)}%"></i></div><span class="small">${logo(g.home, 18)}</span><span class="small muted fbl">${who ? `흐름 ${who}` : '흐름 팽팽'}</span></div>
      <div class="fb1"><span class="small muted">관중</span><div class="fbh" title="홈 관중 열기(표시 전용)"><i style="width:${f.heat}%"></i></div><span class="small fbl">${f.heat >= 80 ? '🔥 ' : ''}${lv}</span></div></div>`;
  }
  /* 마지막 타석 연출: 엔진이 기록한 결과·주자 이동을 fieldview.js(원근·실제 규격·물리 궤적)로 그린다. 타구 종류·방향은 연출용 */
  function fieldAnim(g, after) {
    const a = ui.live && ui.live.anim; if (!a || a.done || a.n !== g.log.length) return null; a.done = true;
    const sd = a.n * 2654435761 >>> 0, dest = {}, b1 = a.bb1 || [null, null, null]; b1.forEach((id, i) => { if (id) dest[id] = i + 1; });
    let runs = a.runs; const movers = [];
    for (let i = 2; i >= 0; i--) { const id = (a.bb0 || [])[i]; if (!id) continue; const d = dest[id] !== undefined ? dest[id] : runs > 0 ? (runs--, 4) : -1; movers.push([id, i + 1, d]); }
    const bDest = dest[a.bt0] !== undefined ? dest[a.bt0] : a.e === 'HR' ? 4 : (runs > 0 && ['BB', 'HBP', 'IBB', '1B', '2B', '3B', 'ROE'].includes(a.e)) ? 4 : -1;
    const bp = P(a.bt0), pp = a.pt0 ? P(a.pt0) : g.pitcher ? P(g.pitcher.id) : null, bats = bp && bp.bats === 'S' ? (pp && pp.throws === 'L' ? 'R' : 'L') : (bp && bp.bats) || 'R';
    const fc = (BADGE[a.bat === 'home' ? g.away : g.home] || {}).p || '#555', bc = (BADGE[a.bat === 'home' ? g.home : g.away] || {}).p || '#555';
    const bs0 = (a.bb0 || [null, null, null]).map(x => x ? {} : null), o = { e: a.e, runs: a.runs, dout: a.dout, seed: sd, movers, bt: a.bt0, bDest, bs0, o0: a.o0, bats, fast: a.fast };
    const sq = !a.fast && !a.noPre ? lastSeq(g) : null, pre = sq && sq.seq.length > 1 ? sq.seq.slice(0, -1).map(p => ({ kind: p.kind, res: p.res, seed: sq.seed * 31 + p.n })) : [];   /* 앞선 공들(투구 단위 기록과 같은 순서)도 화면에서 재생 */
    const pl = KBOField.play(o), cs = KBOCast.field({ pl, e: a.e, fc, bc, lefty: bats === 'L', pL: !!(pp && pp.throws === 'L'), fast: a.fast, day: after.day, seed: sd, after, pre, pno: pp ? backNo(pp.id) : '' }), an = { tBall: cs.s(pl.tBall), tC: cs.s(pl.tC), end: cs.end }, T = an.tBall;
    let out = an.svg; const H = KBOField.P(0, 0);
    const stamp = { K: ['K', 'kst'], BB: ['볼넷', 'bst'], IBB: ['고의4구', 'bst'], HBP: ['몸에 맞는 공', 'bst'], '2B': ['2루타', 'hst'], '3B': ['3루타', 'hst'], '1B': ['안타', 'hst'], ROE: ['실책', 'bst'] }[a.e];
    if (stamp) out += `<text class="stamp ${stamp[1]}" x="120" y="${a.e === 'K' ? 78 : 30}" text-anchor="middle" style="animation-delay:${(a.e === 'K' ? an.tC + 0.1 : Math.min(T, an.end - 0.3)).toFixed(2)}s">${stamp[0]}</text>`;
    if (a.e === 'HR') out += `<g class="hrban" style="animation-delay:${Math.max(0.5, T - 0.2).toFixed(2)}s"><rect x="40" y="58" width="160" height="34" rx="8"/><text x="120" y="82" text-anchor="middle">HOME RUN!</text></g>`;
    if (a.e !== 'HR') { const sc = pl.run.filter(r => r.d === 4).sort((x, y) => x.seg.t1 - y.seg.t1); if (sc.length) out += `<text class="scorepop" x="120" y="${f1(H[1] - 12)}" text-anchor="middle" style="animation-delay:${cs.s(sc[sc.length - 1].seg.t1).toFixed(2)}s">득점 ${sc.map(r => P(r.id) ? esc(shortNm(P(r.id).ko)) : '').filter(Boolean).join('·')}</text>`; }   /* 여러 명 득점도 한 줄(겹침 방지) — 마지막 주자가 들어올 때 */
    if (a.runs > 0) out += `<text class="runpop" x="120" y="${a.e === 'HR' ? f1(H[1] - 14) : '44'}" text-anchor="middle" style="animation-delay:${Math.max(0.6, an.end - 0.9).toFixed(2)}s">+${a.runs}점</text>`;
    /* 상황 배너는 경기장 안 한 곳만(화면 전체 큰 글씨와 중복되던 것 정리) */
    const hrM = a.e === 'HR' && a.mine, fl = { walk: ['끝내기!', 'walk'], ahead: [hrM ? '역전 홈런!' : '역전!', 'ahead'], lead: [hrM ? '앞서는 홈런!' : '리드!', 'ahead'], tie: ['동점!', 'tie'], endk: ['삼진! 이닝 종료', 'endk'] }[a.flag] || (hrM && a.runs >= 4 ? ['만루 홈런!', 'ahead'] : null);
    if (fl) { const w = fl[0].length >= 6 ? 180 : 140; out += `<g class="flban ${fl[1]}" style="animation-delay:${Math.max(0, an.end - 0.6).toFixed(2)}s"><rect x="${120 - w / 2}" y="${a.e === 'HR' ? 100 : 66}" width="${w}" height="36" rx="10"/><text x="120" y="${a.e === 'HR' ? 125 : 91}" text-anchor="middle">${fl[0]}</text></g>`; }
    a.end = an.end; a.castKey = cs.key; a.preAt = cs.preAt || []; a.seqRef = sq || (a.fast ? null : lastSeq(g)); a.rev = Math.max(0.1, Math.min(a.e === 'K' ? an.tC + 0.1 : Math.min(T, an.end - 0.3), a.e === 'HR' ? Math.max(0.5, T - 0.2) : 1e9, a.runs > 0 ? Math.max(0.6, an.end - 0.9) : 1e9)); if (a.inst) a.rev = 0.1;   /* 홈런 배너·+n점 문구가 뜨는 순간보다 점수판이 늦지 않게 · 결과 먼저: 문구·점수판을 바로 바꾸고 경기장은 결과 장면을 재생 */ a.t0 = performance.now();   /* 화면에서 결과가 드러나는 순간(타구 처리·삼진 콜) */
    return { svg: `<g class="anim${a.e === 'HR' || a.runs > 0 ? ' cheer' : ''}" style="--late:${an.end.toFixed(2)}s">${out}</g>`, end: an.end, key: cs.key };
  }
  function fieldHtml(g, adv) {
    const lv = ui.live, us = lv.ctx.userSide, myBat = g.batSide === us, myField = g.fldSide === us, bs = g.bases, rec = new Set(adv.map(x => recTarget(x.a)).filter(Boolean)), f = g.pitchFatigue(g.fldSide);
    const pb = P(g.batter.id), pp = P(g.pitcher.id), left = Math.max(0, 100 - Math.round(f.pct * 100)), KP = KBOField.P, BPw = KBOField.BP;
    const bats = pb && pb.bats === 'S' ? (pp && pp.throws === 'L' ? 'R' : 'L') : (pb && pb.bats) || 'R';
    const lateCls = ui.live.anim && ui.live.anim.n === g.log.length && !ui.live.anim.done ? ' late' : '';
    const hit = (key, cx, cy, label, on, r, lt) => `<g class="${on ? 'tap' : ''} ${rec.has(key) ? 'rec' : ''}${lt ? lateCls : ''}" ${on ? `role="button" tabindex="0" data-act="livePop" data-a="${key}" aria-label="${esc(label)}"` : ''}><circle class="hit" cx="${f1(cx)}" cy="${f1(cy)}" r="${r || 14}"/>`;
    const base = (i) => { const r = bs[i], rp = r ? P(r.id) : null, [x, y] = KP(BPw[i + 1][0], BPw[i + 1][1]); return `${hit('b' + i, x, y - 4, `${BASE_NM[i]} 주자 ${rp ? rp.ko : ''} 지시`, !!r, 0, true)}${r ? `<text class="rname${lateCls}" x="${f1(x + (i === 0 ? 4 : i === 2 ? -4 : 0))}" y="${f1(y + (i === 1 ? -14 : 9))}" text-anchor="${i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}">${esc(shortNm(rp ? rp.ko : r.name))}</text>` : ''}</g>`; };
    const H = KP(0, 0), M = KP(0, KBOField.MOUND);
    const home = `${hit('home', H[0], H[1] + 2, '홈 플레이트 지시', true, 12, true)}</g>`;
    const bat = `${hit('bat', 200, H[1] + 6, `${myBat ? '내' : '상대'} 타자 ${pb ? pb.ko : ''} 지시`, true, 16, true)}<rect class="chipbg" x="166" y="${f1(H[1] - 6)}" width="68" height="28" rx="6"/><text x="200" y="${f1(H[1] + 4)}" text-anchor="middle" class="b">${esc(shortNm(pb ? pb.ko : g.batter.name))}</text><text x="200" y="${f1(H[1] + 14)}" text-anchor="middle" class="s">${myBat ? '내 타자' : '상대 타자'} · ${g.idx[g.batSide] % 9 + 1}번 ${bats === 'L' ? '좌' : '우'}타</text></g>`;
    const mound = `${hit('pit', M[0], M[1] - 4, `${myField ? '내' : '상대'} 투수 ${pp ? pp.ko : ''} 지시`, true, 12, true)}</g>${hit('pit', 40, H[1] + 6, `${myField ? '내' : '상대'} 투수 ${pp ? pp.ko : ''} 지시`, true, 16, true)}<rect class="chipbg" x="6" y="${f1(H[1] - 6)}" width="68" height="28" rx="6"/><text x="40" y="${f1(H[1] + 4)}" text-anchor="middle" class="b">${esc(shortNm(pp ? pp.ko : g.pitcher.name))}</text><text x="40" y="${f1(H[1] + 12)}" text-anchor="middle" class="s">${myField ? '내 투수' : '상대 투수'} · ${pp && pp.throws === 'L' ? '좌' : '우'}투</text><rect class="sbar" x="12" y="${f1(H[1] + 15)}" width="56" height="3.5" rx="1.5"/><rect class="sfill ${f.over > 0 ? 'dead' : f.pct >= 0.85 ? 'warn' : ''}" x="12" y="${f1(H[1] + 15)}" width="${(56 * left / 100).toFixed(1)}" height="3.5" rx="1.5"/></g>`;
    const fc = (BADGE[g.fldSide === 'home' ? g.home : g.away] || {}).p || '#555', bc = (BADGE[g.batSide === 'home' ? g.home : g.away] || {}).p || '#555';
    /* 중계 재생 중에는 방금 타석의 타자·투수 이름을 보여 주고, 재생이 끝나면 다음 타자로 바뀐다 */
    const a0 = lateCls ? ui.live.anim : null, ob = a0 && a0.bt0 ? P(a0.bt0) : null, op = a0 && a0.pt0 ? P(a0.pt0) : null, oMine = a0 ? a0.bat === ui.live.ctx.userSide : false;
    const early = ob || op ? `<g class="early" aria-hidden="true">${ob ? `<rect class="chipbg" x="166" y="${f1(H[1] - 6)}" width="68" height="28" rx="6"/><text x="200" y="${f1(H[1] + 4)}" text-anchor="middle" class="b">${esc(shortNm(ob.ko))}</text><text x="200" y="${f1(H[1] + 14)}" text-anchor="middle" class="s">${oMine ? '내 타자' : '상대 타자'}</text>` : ''}${op ? `<rect class="chipbg" x="6" y="${f1(H[1] - 6)}" width="68" height="28" rx="6"/><text x="40" y="${f1(H[1] + 4)}" text-anchor="middle" class="b">${esc(shortNm(op.ko))}</text><text x="40" y="${f1(H[1] + 14)}" text-anchor="middle" class="s">${oMine ? '상대 투수' : '내 투수'}</text>` : ''}</g>` : '';
    const idleSp = { fc, bc, lefty: bats === 'L', pL: !!(pp && pp.throws === 'L'), day: isDayGame(), bs: [0, 1, 2].map(i => !!bs[i]) };
    /* 그림은 캔버스(중계 화면, cast.js)가 그리고, 위의 SVG 층은 이름표·누르기 영역·연출 문구만 맡는다. 연출 도중 다시 그려도 같은 장면을 이어서 재생 */
    const an = fieldAnim(g, idleSp), la = ui.live.anim, key = an ? an.key : la && la.castKey && KBOCast.running(la.castKey) ? la.castKey : KBOCast.idle(idleSp);
    const rp = lv.animBase && lv.animBase.n === g.log.length && !g.finished ? `<button class="kreplay" data-act="liveReplay" title="방금 타석을 공 하나하나 다시 봅니다">↺ 다시 보기</button>` : '';
    return `<div class="kwrap">${rp}<canvas class="kcast" data-cast="${key}" aria-hidden="true"></canvas><svg class="fieldsvg kview kover" viewBox="0 -14 240 206" style="--late:${((ui.live.anim && ui.live.anim.end) || 0).toFixed(2)}s" role="group" aria-label="경기장: 주자·타자·투수를 눌러 지시">${[0, 1, 2].map(base).join('')}${an ? an.svg : ''}${home}${early}${mound}${bat}</svg></div>`;
  }
  function popSheet() {
    const lv = ui.live; if (!lv || !lv.pop) return ''; lvOrders(lv);
    const ctx = lv.ctx, g = ctx.live, us = ctx.userSide, myBat = g.batSide === us, myField = g.fldSide === us, bs = g.bases, T = g.tact[us], k = lv.pop === 'home' && g.batSide === us ? 'bat' : lv.pop;   // 내 공격 중 홈 플레이트 = 타자
    const b = (a, label, on, why, hint) => `<button class="big" data-act="popDo" data-a="${a}" ${on ? '' : 'disabled'}>${label}${hint ? `<span class="muted small"> · ${hint}</span>` : ''}${!on && why ? `<span class="why small"> · ${why}</span>` : ''}</button>`;
    const seg = (kind, cur, lbls) => `<div class="seg">${Object.entries(lbls).map(([v, t]) => `<button data-act="popDo" data-a="set:${kind}:${v}" aria-pressed="${cur === v}">${t}</button>`).join('')}</div>`;
    let title = '', body = '';
    if (/^b[012]$/.test(k)) {
      const i = +k[1], r = bs[i], rp = r ? P(r.id) : null; if (!r) { lv.pop = null; return ''; }
      const sp = rp ? L.sub(rp).주력 : null; title = `${BASE_NM[i]} 주자 ${rp ? rp.ko : r.name}`;
      const info = `<div class="small muted">${sp !== null ? `주력 ${sp}` : ''}${rp ? ` · 올 시즌 ${batLine(rp.id)}` : ''}</div>`;
      if (myBat) {
        const sf = stealFrom(bs, g.outs);
        body = info + b(`tac:steal`, '도루', sf === i, g.outs >= 2 ? '2사에는 불가' : sf < 0 ? '도루할 수 있는 주자가 없음' : `선두 주자(${BASE_NM[sf]})만 시도`, '성공하면 한 베이스 진루') + b('tac:har', '히트앤드런', i === 0 && !bs[1] && g.outs < 2, '1루 주자만 · 2사 미만', '주자 스타트 + 타자는 맞히기')
          + b(`open:pr:${i}`, '대주자 교체', true, '', '이 주자를 교체');
      } else {
        const pk = g.h.pk || 0;
        body = info + b(`po:${i}`, `견제구 (${pk}회${pk >= 2 ? ' · 다음은 보크' : ''})`, myField, '', '주자를 잡을 수 있으나 성공률 낮음') + b(`set:hold:${T.hold ? 0 : 1}`, `주자 견제 지시 ${T.hold ? '끄기' : '켜기'}`, true, '', '도루 시도·성공을 크게 줄임')
          + (i === 2 ? b(`set:inf:${T.inf ? 0 : 1}`, `전진 수비 ${T.inf ? '끄기' : '켜기'}`, true, '', '쉬운 득점 방지, 내야 안타 증가') : '');
      }
    } else if (k === 'home') {
      title = '홈 플레이트';
      body = myField ? b('tac:ibb', '고의사구', true, '', '타자를 거르고 병살 기회') + b(`set:inf:${T.inf ? 0 : 1}`, `전진 수비 ${T.inf ? '끄기' : '켜기'}`, true, '', '3루 주자·2사 미만에서 득점 방지') : `<div class="small muted">내 공격 중입니다. 타자 카드를 눌러 접근 방식·번트·대타를 고르세요.</div>`;
    } else if (k === 'bat') {
      const pb = P(g.batter.id); title = `${myBat ? '내' : '상대'} 타자 ${pb ? pb.ko : g.batter.name} (${g.idx[g.batSide] % 9 + 1}번)`;
      const info = `<div class="small muted">${pb ? `${posName[pb.pos] || ''} · OVR ${L.ovr(pb)} · 올 시즌 ${batLine(pb.id)}` : ''}</div>`;
      if (myBat) body = info + `<div class="small" style="margin-top:6px">이 타자의 접근 <span class="muted">(이 타자가 설 때만 적용)</span></div>${seg('bplan', lv.batPlan[g.batter.id] || lv.batBase, BAT_LBL)}<p class="help">${BAT_HELP[lv.batPlan[g.batter.id] || lv.batBase] || '기본: 선수 능력치대로 타석에 섭니다.'}</p><div class="small">모든 타자의 기본 접근 <span class="muted">(타자별 설정이 없을 때)</span></div>${seg('bbase', lv.batBase, BAT_LBL)}`
        + b('tac:bunt', '희생번트', !!(bs[0] || bs[1] || bs[2]) && g.outs < 2, '주자가 있고 2사 미만일 때', '주자를 한 베이스 보냄') + b('open:ph', '대타', true, '', '타자를 교체');
      else body = info + b('tac:ibb', '고의사구', true, '', '타자를 거르고 1루를 채움') + `<p class="help">상대 타자는 지시할 수 없습니다. 투수 카드에서 투구 접근을 정하세요.</p>`;
    } else if (k === 'pit') {
      const pp = P(g.pitcher.id), f = g.pitchFatigue(g.fldSide), left = Math.max(0, 100 - Math.round(f.pct * 100)); title = `${myField ? '내' : '상대'} 투수 ${pp ? pp.ko : g.pitcher.name}`;
      const info = `<div class="small muted">${pp ? `OVR ${L.ovr(pp)} · ` : ''}남은 체력 ${left}%${f.over > 0 ? ' · 한계 초과(구위 저하)' : ''} · 상대 타자 ${f.bf}명</div>`;
      if (myField) body = info + `<div class="small" style="margin-top:6px">투구 접근</div>${seg('pit', T.pit, PIT_LBL)}<p class="help">${PIT_HELP[T.pit] || '기본: 투수 능력치대로 던집니다.'}</p>`
        + b('tac:mv', `마운드 방문 (${g.visits[us]}/3)`, g.canVisit(us), '경기당 3번 · 한 이닝에 한 번', '체력 조금 회복, 다음 3타자 안정') + b('open:pc', '투수 교체', true, '', '불펜에서 고르기') + b('open:plan', '교체 예약 · 자동 진행 멈춤 설정', true, '', '체력 기준 자동 교체, 대타 예약');
      else body = info + `<p class="help">상대 투수는 지시할 수 없습니다.</p>`;
    } else if (k === 'plan') {
      title = '교체 예약 · 자동 진행 멈춤'; const E = ctx.E, f = lv.form, usedP = new Set([...g.staff[us].used]);
      const cands = L.pitchers(U(), true).filter(p => E.pitById[p.id] && !usedP.has(E.pitById[p.id].name) && p.id !== g.pitcher.id).sort((a, c) => pcScore(c) - pcScore(a)).slice(0, 12), bench = benchOf().sort((a, c) => L.ovr(c) - L.ovr(a)).slice(0, 12);
      const sel = (key, opts, cur) => `<select data-sel="${key}" style="flex:1;min-width:0">${opts.map(([v, t]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
      const rl = lv.resv.map(r => `<div class="row small" style="flex-wrap:nowrap"><span style="flex:1;min-width:0">${r.kind === 'pc' ? `남은 체력 ${r.thr}% 이하 → <b>${esc(P(r.to) ? P(r.to).ko : '')}</b> 투입` : `<b>${esc(P(r.batter) ? P(r.batter).ko : '')}</b> 타석 → <b>${esc(P(r.to) ? P(r.to).ko : '')}</b> 대타`}</span><button class="sm" data-act="popDo" data-a="rv:del:${r.id}">취소</button></div>`).join('');
      body = `<div class="small"><b>자동 진행 멈춤</b> <span class="muted">('이닝 끝까지'·'경기 끝까지' 중 이 조건이 새로 생기면 멈춥니다)</span></div>
        <div class="seg">${[[0, '체력 알림 끔'], [30, '남은 체력 30%'], [15, '남은 체력 15%']].map(([v, t]) => `<button data-act="popDo" data-a="set:stopfat:${v}" aria-pressed="${lv.stops.fat === v}">${t}</button>`).join('')}</div>
        <div class="seg"><button data-act="popDo" data-a="set:stoprisp:${lv.stops.risp ? 0 : 1}" aria-pressed="${lv.stops.risp}">내 수비 중 득점권 주자 ${lv.stops.risp ? 'ON' : 'OFF'}</button><button data-act="popDo" data-a="set:stopclose:${lv.stops.close ? 0 : 1}" aria-pressed="${!!lv.stops.close}">7회 이후 접전 ${lv.stops.close ? 'ON' : 'OFF'}</button><button data-act="popDo" data-a="set:stoplead:${lv.stops.lead ? 0 : 1}" aria-pressed="${!!lv.stops.lead}">역전·동점 허용 ${lv.stops.lead ? 'ON' : 'OFF'}</button></div>
        <div class="small muted">멈춤 설정은 다음 경기에도 그대로 씁니다(이 기기 저장).</div>
        <div class="small" style="margin-top:6px"><b>자동 재생</b> <span class="muted">(▶ 자동 진행)</span></div>${watchSeg('popDo', 'set:')}
        <div class="small" style="margin-top:6px"><b>예약</b> <span class="muted">(조건이 되면 자동으로 실행)</span></div>${rl || '<div class="small muted">예약이 없습니다.</div>'}
        <div class="small" style="margin-top:6px">투수 교체 예약</div>
        <div class="row">${sel('rvpcpct', [[40, '남은 체력 40%'], [30, '남은 체력 30%'], [15, '남은 체력 15%']], f.rvpcpct || 30)}${sel('rvpcto', cands.map(p => [p.id, `${p.ko} (${L.ovr(p)})`]), f.rvpcto || '')}<button class="sm primary" data-act="popDo" data-a="rv:addpc" ${cands.length ? '' : 'disabled'}>예약</button></div>
        <div class="small" style="margin-top:6px">대타 예약 <span class="muted">(그 타자 차례가 되면)</span></div>
        <div class="row">${sel('rvphbat', g.L[us].map((x, i) => [x.id, `${i + 1}번 ${nm(x)}`]), f.rvphbat || '')}${sel('rvphto', bench.map(p => [p.id, `${p.ko} (${L.ovr(p)})`]), f.rvphto || '')}<button class="sm primary" data-act="popDo" data-a="rv:addph" ${bench.length ? '' : 'disabled'}>예약</button></div>
        <p class="help">예약은 실제 교체와 같은 효과이며, 실행되면 중계에 ⏱ 표시와 함께 기록되고 경기 후 되짚기에도 포함됩니다. 이미 던진 투수·교체된 선수는 쓸 수 없어 예약이 취소됩니다.</p>`;
    }
    return `<div class="sheet-bg" data-act="livePopClose"><div class="sheet pop" data-stop="1" role="dialog" aria-label="${esc(title)} 지시"><div class="grabber"></div><div class="row"><h2 style="margin:0">${esc(title)}</h2><span class="sp"></span><button class="sm" data-act="livePopClose">닫기</button></div><div class="popbody">${body}</div></div></div>`;
  }
  const LIVE_KEYS = [['Space', '다음 타석 (투구 단위일 땐 다음 공)'], ['F', '승부처까지 / 멈춤'], ['I', '이닝 끝까지'], ['E', '경기 끝까지'], ['P', '투수 교체 열기 (우리 수비 중)'], ['H', '대타 열기 (우리 공격 중)'], ['1 ~ 4', '수비 지시: 기본 · 공격적 승부 · 신중한 승부 · 삼진 유도 (우리 수비 중)'], ['Esc', '열린 시트 닫기'], ['?', '단축키 설정 열기']];
  function liveKey(e) {   /* 중계 단축키(B안). 반환 true = 처리함 */
    const lv = ui.live; if (!lv || pref('liveKeys', '1') !== '1') return false; const g = lv.ctx.live, us = lv.ctx.userSide, k = e.key;
    if (k === 'Escape') { if (lv.pick) { A.livePickClose(); return true; } if (lv.sheet || lv.pop) { lv.sheet = null; lv.pop = null; render(); return true; } if (lv.menu) { lv.menu = false; render(); return true; } return false; }
    if (lv.pick || lv.sheet || lv.pop || lv.duel || lv.duelRes || ui.modal || ui.cf || document.querySelector('.sheet-bg, .modal-bg, .neg-bg')) return false;
    const click = sel => { const b = document.querySelector(sel); if (b && !b.disabled) { b.click(); return true; } return false; };
    if (k === '?') { lv.sheet = 'keys'; render(); return true; }
    if (g.finished) return false;
    if (k === ' ') return pref('liveUnit', 'pa') === 'pitch' ? click('[data-act="livePitch"]') : click('[data-act="liveRun"][data-a="pa"]');
    const u = k.toLowerCase();
    if (u === 'f') return click('[data-act="liveFlow"]');
    if (u === 'i') return click('[data-act="liveRun"][data-a="inning"]');
    if (u === 'e') return click('[data-act="liveRun"][data-a="end"]');
    if (u === 'p' && g.fldSide === us) { A.liveTac('pcOpen'); return true; }
    if (u === 'h' && g.batSide === us) { A.liveTac('phOpen'); return true; }
    if (/^[1-4]$/.test(k) && g.fldSide === us) { A.liveSet('pit', ['normal', 'attack', 'careful', 'strikeout'][+k - 1]); return true; }
    return false;
  }
  function sheetsHtml() {
    const lv = ui.live, ctx = lv.ctx, g = ctx.live, us = ctx.userSide, myBat = g.batSide === us, myField = g.fldSide === us, bs = g.bases, runners = bs[0] || bs[1] || bs[2], T = g.tact[us];
    if (lv.pop) return popSheet();
    if (lv.sheet === 'keys') { const on = pref('liveKeys', '1') === '1', hint = pref('liveKeyHint', '1') === '1';
      return `<div class="sheet-bg" data-act="liveSheetClose"><div class="sheet" data-stop="1"><div class="grabber"></div><div class="row"><h2>중계 단축키</h2><span class="sp"></span><button class="sm" data-act="liveSheetClose">닫기</button></div>
        <label class="row"><input type="checkbox" data-act="liveKeyPref" data-a="liveKeys" ${on ? 'checked' : ''}> 단축키 사용</label><label class="row"><input type="checkbox" data-act="liveKeyPref" data-a="liveKeyHint" ${hint ? 'checked' : ''} ${on ? '' : 'disabled'}> 화면 아래 단축키 줄 표시</label>
        <table class="keytab">${LIVE_KEYS.map(([k, t]) => `<tr><td><kbd>${k}</kbd></td><td>${t}</td></tr>`).join('')}</table>
        <p class="help" style="margin:0">글자를 입력하는 칸, 열린 시트·승부처 화면에서는 동작하지 않습니다(Esc만 닫기). 휴대폰·태블릿 화면에서는 단축키 줄을 보이지 않습니다.</p></div></div>`; }
    if (lv.sheet === 'tact') {
      const seg = (kind, cur, lbls) => `<div class="seg">${Object.entries(lbls).map(([k, v]) => `<button data-act="liveSet" data-a="${kind}" data-b="${k}" aria-pressed="${cur === k}">${v}</button>`).join('')}</div>`;
      return `<div class="sheet-bg" data-act="liveSheetClose"><div class="sheet" data-stop="1"><div class="grabber"></div><div class="row"><h2>작전</h2><span class="sp"></span><button class="sm" data-act="liveSheetClose">닫기</button></div>
        <div><h3>공격 접근 <span class="muted small">(내가 공격할 때)</span></h3>${seg('bat', T.bat, BAT_LBL)}<p class="help">${BAT_HELP[T.bat] || '기본: 선수 능력치대로 타석에 섭니다.'}</p></div>
        <div><h3>투구 접근 <span class="muted small">(내가 수비할 때)</span></h3>${seg('pit', T.pit, PIT_LBL)}<p class="help">${PIT_HELP[T.pit] || '기본: 투수 능력치대로 던집니다.'}</p></div>
        <div><h3>수비 위치</h3><div class="seg"><button data-act="liveSet" data-a="inf" data-b="${T.inf ? 0 : 1}" aria-pressed="${T.inf}">전진 수비 ${T.inf ? 'ON' : 'OFF'}</button><button data-act="liveSet" data-a="hold" data-b="${T.hold ? 0 : 1}" aria-pressed="${T.hold}">주자 견제 ${T.hold ? 'ON' : 'OFF'}</button></div><p class="help">전진 수비: 3루 주자·2사 미만에서 쉬운 득점을 줄이는 대신 내야를 뚫는 안타가 늘어납니다.<br>주자 견제: 1루 주자가 있을 때 도루 시도와 성공을 크게 줄이지만 투구에 약간 부담이 됩니다.</p></div>
        <div><h3>즉시 작전</h3><div class="tacts"><button data-act="liveTac" data-a="bunt" ${myBat && runners && g.outs < 2 ? '' : 'disabled'}>희생번트</button><button data-act="liveTac" data-a="steal" ${myBat && runners && g.outs < 2 ? '' : 'disabled'}>도루</button><button data-act="liveTac" data-a="har" ${myBat && bs[0] && !bs[1] && g.outs < 2 ? '' : 'disabled'}>히트앤드런</button><button data-act="liveTac" data-a="ibb" ${myField ? '' : 'disabled'}>고의사구</button><button data-act="liveTac" data-a="mv" ${g.canVisit(us) ? '' : 'disabled'}>마운드 방문 (${g.visits[us]}/3)</button><button class="${(g.h.pk || 0) >= 2 ? 'warn' : ''}" data-act="liveTac" data-a="po" ${myField && runners ? '' : 'disabled'}>견제구 (${g.h.pk || 0}회${(g.h.pk || 0) >= 2 ? ' · 다음은 보크' : ''})</button></div><p class="help">번트·도루는 내 공격 중 주자가 있고 2사 미만일 때 쓸 수 있습니다.<br>히트앤드런: 1루 주자가 스타트하고 타자는 맞히려 합니다. 삼진·병살이 줄고 주자가 한 베이스 더 가기 쉽지만, 컨택이 약한 타자는 약한 타구가 늘고 빠르지 않은 주자는 이득이 적습니다.<br>견제구: 주자를 잡을 수 있지만 성공률이 낮고, 이닝 중 3번째 견제는 보크입니다.<br>마운드 방문: 경기당 3번까지, 한 이닝에 두 번은 안 됩니다. 투수 체력을 조금 회복시키고 다음 3타자 동안 볼넷·피홈런을 줄입니다.</p></div></div></div>`;
    }
    if (lv.sheet === 'subs') return `<div class="sheet-bg" data-act="liveSheetClose"><div class="sheet" data-stop="1"><div class="grabber"></div><div class="row"><h2>교체</h2><span class="sp"></span><button class="sm" data-act="liveSheetClose">닫기</button></div>
        <div class="seg" style="flex-direction:column;align-items:stretch"><button class="big" data-act="liveTac" data-a="pcOpen" ${myField ? '' : 'disabled'}>투수 교체</button><button class="big" data-act="liveTac" data-a="phOpen" ${myBat ? '' : 'disabled'}>대타</button><button class="big" data-act="liveTac" data-a="prOpen" ${myBat && runners ? '' : 'disabled'}>대주자</button><button class="big" data-act="liveTac" data-a="dsOpen">수비 교체 · 위치 변경</button></div><p class="help">투수 교체는 내 수비 중, 대타·대주자는 내 공격 중에 쓸 수 있습니다. 교체된 선수는 다시 나올 수 없습니다.</p></div></div>`;
    return '';
  }
  /* ---------------- 경기 전 브리핑: 상대 선발·상대 타순·상성, 타순 제안(타순만, 이번 경기만) ---------------- */
  const HAND = { L: '좌', R: '우', S: '양' };
  function screenPre() {
    const pre = ui.pre; if (!pre.pg) pre.pg = L.preGame(); const pg = pre.pg;
    if (!pg) { ui.pre = null; return ''; }
    const sp = pg.oppSp, tn = pg.source === 'tonight', pf = pg.park || {}, ln = sp.line;
    const platChip = u => u.plat === 'good' ? '<span class="chip in">유리</span>' : u.plat === 'bad' ? '<span class="chip warn">불리</span>' : '';
    const pct = v => (v * 100).toFixed(1) + '%', ob = v => v.toFixed(3).replace(/^0/, '');
    const hs = x => x.hand ? `<span class="muted small">${HAND[x.hand] || ''}타</span>` : '';
    const sugList = pg.sug, curIdx = new Map(pg.cur.map((u, i) => [u.id, i]));
    const move = (u, i) => { const d = curIdx.get(u.id) - i; return d > 0 ? `<span class="pos small">▲${d}</span>` : d < 0 ? `<span class="neg small">▼${-d}</span>` : '<span class="muted small">-</span>'; };
    const lhn = pg.cur.filter(u => u.plat === 'good').length, bad = pg.cur.filter(u => u.plat === 'bad').length;
    const srcNote = pg.source === 'preset' ? `<div class="small muted" style="margin-top:6px">기본 라인업: 프리셋(${esc(pg.preset)}) · 오늘 타순을 적용하면 프리셋 대신 이 타순이 쓰입니다.</div>` : tn ? `<div class="small" style="margin-top:6px"><span class="chip in">오늘 타순 적용 중</span> <span class="muted">이번 경기에만 적용 — 저장된 라인업·프리셋은 그대로입니다.</span></div>` : '';
    const abs = pg.absent.length ? `<div class="small muted" style="margin-top:6px">컨디션 난조 결장: ${pg.absent.map(a => `${esc(a.out)} → ${esc(a.in)}`).join(', ')} (이미 반영됨)</div>` : '';
    const tbl = `<div class="tablewrap"><table><thead><tr><th>#</th><th class="l">선수</th><th>손</th><th>상성</th><th>출루</th><th>홈런</th><th>삼진</th></tr></thead><tbody>${pg.cur.map((u, i) => `<tr><td class="n">${i + 1}</td><td class="l"><b>${esc(u.ko)}</b> <span class="muted small">${esc(posName[u.pos] || u.pos)}</span></td><td>${hs(u)}</td><td>${platChip(u)}</td><td class="n">${ob(u.ob)}</td><td class="n">${pct(u.hr)}</td><td class="n">${pct(u.k)}</td></tr>`).join('')}</tbody></table></div>`;
    const cmp = pg.keep ? `<div class="small" style="margin-top:8px">현재 타순이 상대 선발 기준으로 거의 최적입니다 <span class="muted">(제안 효과 ${pg.gain >= 0 ? '+' : ''}${pg.gain.toFixed(2)}점/경기 — 의미 있는 차이 없음)</span></div>`
      : `<div style="margin-top:10px"><b>제안 타순</b> <span class="muted small">같은 9명·같은 수비 위치, 순서만 변경 · 기대 득점 ${pg.curExp.toFixed(2)} → <b class="pos">${pg.sugExp.toFixed(2)}</b> (+${pg.gain.toFixed(2)}/경기)</span></div>
        <div class="tablewrap"><table><thead><tr><th>#</th><th class="l">현재</th><th class="l">제안</th><th></th></tr></thead><tbody>${sugList.map((u, i) => `<tr><td class="n">${i + 1}</td><td class="l muted">${esc(pg.cur[i].ko)}</td><td class="l"><b>${esc(u.ko)}</b> ${platChip(u)}</td><td>${move(u, i)}</td></tr>`).join('')}</tbody></table></div>
        <button class="primary" style="width:100%;min-height:48px;margin-top:8px" data-act="preApply">이번 경기만 제안 타순 적용</button>`;
    const note = `<div class="small muted" style="margin-top:8px">⚠ 기대 득점은 모델 추정입니다 — 경기 엔진과 같은 확률식·진루 규칙으로 계산하되 상대 선발은 평균 ${pg.spInn}이닝(엔진과 같은 분포) 던지고 이후는 상대 불펜 평균으로 계산하며(도루·폭투·작전·연장·9회말 제외) 비교용으로만 씁니다. 실제 경기 결과를 보장하지 않습니다.</div>`;
    return `<div class="lvwrap"><div class="lvhead"><b style="font-family:var(--font-display);font-size:18px">경기 전 브리핑</b><span class="muted small">${L.dateStr(pg.day)} · ${pg.isHome ? '홈' : '원정'} · ${esc(park(pg.home))}</span></div>
      <div class="card"><div class="row"><h2 style="margin:0">${teamTag(pg.opp)}</h2><span class="sp"></span>${pf.hr ? `<span class="muted small">${pf.hr >= 1.08 ? '타자 친화' : pf.hr <= 0.85 ? '투수 친화' : '중립'} 구장 (홈런 ${pf.hr.toFixed(2)})</span>` : ''}</div>
        <div style="margin-top:8px"><b>상대 선발</b> <b>${esc(sp.ko)}</b> <span class="muted small">${sp.hand ? (HAND[sp.hand] || '') + '투' : ''}${sp.ovr !== null ? ' · OVR ' + sp.ovr : ''}</span></div>
        <div class="small muted">${ln ? `올 시즌 ${ln.ip}이닝 · 9이닝당 실점 ${ln.ra9} · 탈삼진 ${ln.k9} · 볼넷 ${ln.bb9} · 피홈런 ${ln.hr9}` : '올 시즌 기록 없음'}</div>
        <div class="small" style="margin-top:6px">상성: 유리 ${lhn}명 · 불리 ${bad}명 <span class="muted">(좌/우·양타 상성, 엔진의 플래툰 보정과 동일)</span></div>${srcNote}${abs}
        ${stakesHtml(L.stakes(L.S.userTeam, pg.opp))}
        <div class="small muted" style="margin-top:8px">상대 타순: ${pg.oppLineup.map(x => `${esc(x.ko)}${x.hand ? `<span class="small">(${HAND[x.hand] || ''})</span>` : ''}`).join(' · ')}</div></div>
      <div class="card"><h2>우리 타순 — 상대 선발 기준</h2><div class="small muted">출루·홈런·삼진은 이 상대 선발에게 각 타자가 낼 타석당 확률입니다(구장·상대 수비 반영).</div>${tbl}${cmp}${tn ? `<button style="width:100%;min-height:44px;margin-top:8px" data-act="preUndo">오늘 타순 적용 취소</button>` : ''}${note}</div>
      <div class="card"><div class="row"><button class="primary big" style="flex:1" data-act="preStart">경기 시작</button><button class="big" data-act="preInstant" title="자동 진행과 같은 방식(코치진 지휘)으로 바로 결과를 냅니다">즉시 결과</button></div>
        <label class="row small" style="gap:6px;margin-top:8px"><input type="checkbox" data-act="preSkip" ${pref('briefSkip', '0') === '1' ? 'checked' : ''}>다음부터 경기 전 브리핑 건너뛰기 <span class="muted">(설정은 이 기기에 저장)</span></label></div></div>`;
  }
  /* 승리 확률(참고용, ⚠ 단순 모델): 현재 이닝·초말·아웃·주자·점수 차에서 남은 경기를 리그 평균 타석 결과(이 게임의 보정 리그 비율)로 2,000번 굴린다.
   *  선수 능력·작전·투수 교체·홈 이점은 넣지 않았고 주루는 단순 규칙(⚠ 가정). 경기 엔진·기록에는 아무 영향이 없다(읽기 전용 계산). */
  function winProb(g, side) { const ph = L.wpHome(g); return side === 'home' ? ph : 1 - ph; }   // 모델은 duel.js(wpHomeAt). 지금 이닝에 낸 점수까지 넣어 계산한다
  /* 승리 확률 변화 표시 기준: 모델이 상황마다 2,000번 시뮬레이션이라 상황 사이 차이에 ±1.5%p 안팎 잡음이 있다 → 3%p 이상만 표시(⚠) */
  const WP_SHOW = 3, sgp = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v) + '%p';
  const vsCls = (t, myField) => t === null ? 'n' : t === '보통' ? 'n' : (myField ? t === '불리' : t === '유리') ? 'g' : 'b';
  const vsTxt = t => t === null ? '정보 없음' : t === '보통' ? '보통' : t === '유리' ? '타자 유리' : '투수 유리';
  /* 승부 정보(B안): 승리 확률 · 직전 타석 변화 · 다음 타자 3명(지금 투수 기준 좌우 상성). 색은 우리 쪽에 좋은지(초록)/나쁜지(빨강) */
  function lvInfoHtml(g, us, myField) {
    const lv = ui.live, nb = L.nextBatters(g, 3), pp = P(g.pitcher.id), v = lv.wpV === undefined ? 0.5 : lv.wpV, lp = lv.feed.find(x => !x.sys), d = lp ? lp.dwp : undefined;
    const dTxt = d === undefined ? '<b class="muted">—</b>' : Math.abs(d) < WP_SHOW ? '<b class="muted" title="모델 잡음 범위(±2%p) 이내">변화 작음</b>' : `<b class="${d > 0 ? 'pos' : 'neg'}">${sgp(d)}</b>`;
    return `<div class="card lvinfo2"><div class="row"><b>승부 정보</b><span class="sp"></span><span class="small muted">${myField ? '우리' : '상대'} 투수 ${esc(pp ? pp.ko : '')}${pp ? ' · ' + L.handLabel(pp) : ''}${myField ? ` · 체력 ${fatLeft(g)}%` : ''}</span></div>
      <div class="liw"><div><div class="small muted">우리 승리 확률</div><b class="lwp ${v >= 0.5 ? 'pos' : 'neg'}">${Math.round(v * 100)}%</b></div><div><div class="small muted">직전 타석</div><span class="ldw">${dTxt}</span></div></div>
      <div class="small muted">다음 타자 · ${myField ? '우리 수비' : '우리 공격'} (지금 투수 기준 좌우 상성)</div><div class="nbx">${nb.map(b => `<div><div class="small muted">${b.ord}번 · ${b.hand || '-'}</div><b>${esc(b.ko)}</b><div><span class="vs ${vsCls(b.tag, myField)}">${vsTxt(b.tag)}</span></div><div class="small muted nbl">${esc(b.line)}</div></div>`).join('')}</div></div>`;
  }
  function wpHtml(g, us) {
    const lv = ui.live, fin = g.finished, k = g.inning * 2 + (g.top ? 0 : 1) + ':' + g.outs + ':' + g.score.home + ':' + g.score.away + ':' + L.liveScore(g)[us] + ':' + g.bases.map(b => b ? 1 : 0).join('') + ':' + fin, hist = lv.wp = lv.wp || [];
    const v0 = lv.wpV, v = lv.wpK === k ? lv.wpV : fin ? (g.score[us] > g.score[us === 'home' ? 'away' : 'home'] ? 1 : g.score.home === g.score.away ? 0.5 : 0) : winProb(g, us), pct = Math.round(v * 100); lv.wpK = k; lv.wpV = v;
    { const nNew = lv.feed.length - (lv.wpN === undefined ? lv.feed.length : lv.wpN), fresh = nNew > 0 ? lv.feed.slice(0, nNew).filter(x => !x.sys) : []; if (fresh.length === 1 && v0 !== undefined && fresh[0].dwp === undefined) fresh[0].dwp = Math.round((v - v0) * 100); lv.wpN = lv.feed.length; }   /* 이번 화면까지 결과 줄이 딱 하나 생겼을 때만 그 타석 전후 승리 확률 차이를 붙인다(여러 타석을 한꺼번에 넘기면 붙이지 않음) */   /* 같은 상황이면 다시 계산하지 않는다(화면을 다시 그릴 때마다 2,000번 시뮬레이션하던 부담 제거) */
    if (!hist.length || hist[hist.length - 1].k !== k) hist.push({ k, v });
    const W = 220, H = 30, pts = hist.map((x, i) => `${(hist.length < 2 ? W : i * W / (hist.length - 1)).toFixed(1)},${(H - 2 - x.v * (H - 4)).toFixed(1)}`).join(' ');
    return `<div class="wpbox" title="참고용 승리 확률: 지금 상황(이닝·아웃·주자·점수 차)에서 리그 평균 타자·투수로 남은 경기를 2,000번 굴린 값입니다. 선수 능력·작전·투수 교체는 반영하지 않습니다(⚠ 단순 모델)."><span class="small muted">우리 승리 확률</span><b class="${pct >= 50 ? 'pos' : 'neg'}">${pct}%</b><span class="wpbar"><i style="width:${pct}%"></i></span>${hist.length > 1 ? `<svg class="wpline" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="mid"/><polyline points="${pts}"/></svg>` : ''}</div>`;
  }
  /* ---------------- OOTP식 경기 화면: 점수판 · 타자/투수 상세 · 양팀 박스 · 상시 감독 지시 · 투구 단위 진행 ----------------
   * 기록은 모두 이 경기 엔진 로그(g.log)와 시즌 기록(L.S.stats)에서 그대로 집계한다. 투구 순서만 ⚠ 연출(pitchseq.js). */
  const RES_KO = { K: '삼진', BB: '볼넷', IBB: '고의4구', HBP: '몸에 맞는 공', '1B': '안타', '2B': '2루타', '3B': '3루타', HR: '홈런', ROE: '실책 출루', OUT: '범타', DP: '병살타' };
  const RES_SH = { K: '삼', BB: '4', IBB: '고4', HBP: '사', '1B': '1', '2B': '2', '3B': '3', HR: '홈', ROE: '실', OUT: '범' };
  const isHit = e => e === '1B' || e === '2B' || e === '3B' || e === 'HR' || e === '번트안타';
  const PKIND = ['직구', '변화구', '유인구'];
  function sideOfBat(g, b) { for (const s of ['home', 'away']) if (g.L[s].includes(b) || g.subs[s].some(x => x.out === b || x.in === b)) return s; return null; }
  /* 이 경기 박스: 타자별·투수별 집계(로그 그대로). 투수 이닝·실점·삼진은 엔진 추적값 */
  function boxOf(g, E) {
    const bat = { home: new Map(), away: new Map() }, pit = { home: new Map(), away: new Map() }, H = { home: 0, away: 0 }, ER = { home: 0, away: 0 };
    for (const x of g.log) {
      if (x.k !== 'PA') continue; const s = sideOfBat(g, x.b); if (!s) continue; const f = s === 'home' ? 'away' : 'home';
      const r = bat[s].get(x.b) || { b: x.b, PA: 0, H: 0, HR: 0, BB: 0, K: 0, res: [] }; bat[s].set(x.b, r);
      r.PA++; if (isHit(x.e)) { r.H++; H[s]++; } if (x.e === 'HR') r.HR++; if (x.e === 'BB' || x.e === 'IBB' || x.e === 'HBP') r.BB++; if (x.e === 'K') r.K++; if (x.e === 'ROE') ER[f]++; r.res.push(x.e);
      const q = pit[f].get(x.p) || { p: x.p, BF: 0, H: 0, BB: 0, HR: 0 }; pit[f].set(x.p, q); q.BF++; if (isHit(x.e)) q.H++; if (x.e === 'BB' || x.e === 'IBB' || x.e === 'HBP') q.BB++; if (x.e === 'HR') q.HR++;
    }
    const tr = E.tracking().pit;
    for (const s of ['home', 'away']) { const cur = s === g.fldSide ? g.pitcher : null; if (cur && !pit[s].has(cur)) pit[s].set(cur, { p: cur, BF: 0, H: 0, BB: 0, HR: 0 }); for (const q of pit[s].values()) { const t = tr[q.p.id] || { outs: 0, R: 0, K: 0 }; q.outs = t.outs; q.R = t.R; q.K = t.K; } }
    return { bat, pit, H, E: ER };
  }
  const ipStr = o => `${Math.floor(o / 3)}${o % 3 ? '.' + (o % 3) : ''}`;
  function scoreBar(g, bx) {
    const A = [], Hh = []; for (const [a, h] of g.inns) { A.push(a); Hh.push(h); }
    if (!g.finished) { if (g.top) { A.push(g.h.runs); Hh.push(null); } else { A.push(g.curInn[0]); Hh.push(g.h.runs); } }
    const n = Math.max(9, A.length), live = side => !g.finished && ((g.top && side === 'away') || (!g.top && side === 'home'));
    const row = (arr, side) => { let c = ''; for (let i = 0; i < n; i++) { const v = arr[i], cur = !g.finished && i === A.length - 1 && live(side); c += `<td class="${cur ? 'cur' : ''}">${v === undefined || v === null ? (i < A.length ? 'x' : '') : v}</td>`; } return c; };
    const R = side => g.score[side] + (live(side) ? g.h.runs : 0);
    return `<table class="lscore"><thead><tr><th class="l"></th>${Array.from({ length: n }, (_, i) => `<th>${i + 1}</th>`).join('')}<th class="rhe">R</th><th class="rhe">H</th><th class="rhe">E</th></tr></thead><tbody>${['away', 'home'].map(s => `<tr><td class="t">${teamTag(s === 'home' ? g.home : g.away)}</td>${row(s === 'home' ? Hh : A, s)}<td class="r rhe">${R(s)}</td><td class="rhe">${bx.H[s]}</td><td class="rhe">${bx.E[s]}</td></tr>`).join('')}</tbody></table>`;
  }
  function seasonBat(id) { const c = L.S.stats.bat[id]; if (!c || !c.PA) return null; const ab = c.PA - c.BB - c.HBP - c.SF, h = c['1B'] + c['2B'] + c['3B'] + c.HR, tb = c['1B'] + 2 * c['2B'] + 3 * c['3B'] + 4 * c.HR; return { avg: ab ? h / ab : 0, obp: (h + c.BB + c.HBP) / c.PA, slg: ab ? tb / ab : 0, HR: c.HR, RBI: c.RBI, SB: c.SB, PA: c.PA }; }
  function seasonPit(id) { const c = L.S.stats.pit[id]; if (!c || !c.BF) return null; return { W: c.W || 0, L: c.L || 0, SV: c.SV || 0, HLD: c.HLD || 0, ip: ipStr(c.outs), ra9: c.outs ? (c.R * 27 / c.outs).toFixed(2) : '-', K: c.K, BB: c.BB }; }
  const r3 = v => v.toFixed(3).replace(/^0/, '');
  function batCard(g, bx, b, myBat) {
    const bp = P(b.id), pp = P(g.pitcher.id), s = bp ? seasonBat(bp.id) : null, side = g.batSide, td = bx.bat[side].get(b);
    const today = td ? `${td.PA}타석 ${td.H}안타${td.HR ? ` ${td.HR}홈런` : ''}${td.BB ? ` 4사구 ${td.BB}` : ''}${td.K ? ` 삼진 ${td.K}` : ''} — ${td.res.map(e => RES_KO[e] || e).join(', ')}` : '첫 타석';
    return `<div class="card ocard"><div class="ohd"><span class="olbl">${myBat ? '우리 타자' : '상대 타자'} · ${g.idx[side] % 9 + 1}번</span><span class="sp"></span>${platChip(bp, pp)}</div><div class="nm">${esc(bp ? bp.ko : b.name)} ${bp ? ovrChip(L.ovr(bp)) : ''}</div><div class="small muted">${bp ? posName[bp.pos] : ''}${bp && L.handLabel(bp) ? ' · ' + L.handLabel(bp) : ''}${bp ? ` · ${bp.age}세` : ''}</div>
      <table class="ostat"><thead><tr><th>타율</th><th>출루율</th><th>장타율</th><th>홈런</th><th>타점</th><th>도루</th></tr></thead><tbody><tr>${s ? `<td>${r3(s.avg)}</td><td>${r3(s.obp)}</td><td>${r3(s.slg)}</td><td>${s.HR}</td><td>${s.RBI}</td><td>${s.SB}</td>` : '<td colspan="6" class="muted">올 시즌 기록 없음</td>'}</tr></tbody></table>
      <div class="small otoday"><b>오늘</b> ${esc(today)}</div>${bp ? subHtml(bp) : ''}</div>`;
  }
  function pitCard(g, bx, myField) {
    const pt = g.pitcher, pp = P(pt.id), s = pp ? seasonPit(pp.id) : null, q = bx.pit[g.fldSide].get(pt) || { outs: 0, R: 0, K: 0, BF: 0, H: 0, BB: 0 }, f = g.pitchFatigue(g.fldSide), left = Math.max(0, 100 - Math.round(f.pct * 100)), fcls = f.over > 0 ? 'dead' : f.pct >= 0.85 ? 'warn' : '';
    return `<div class="card ocard"><div class="ohd"><span class="olbl">${myField ? '우리 투수' : '상대 투수'}</span><span class="sp"></span>${pp && L.handLabel(pp) ? `<span class="chip">${L.handLabel(pp)}</span>` : ''}</div><div class="nm">${esc(pp ? pp.ko : pt.name)} ${pp ? ovrChip(L.ovr(pp)) : ''}</div><div class="small muted">${pp ? (pp.role === 'SP' ? '선발' : '구원') + ` · ${pp.age}세` : ''}</div>
      <table class="ostat"><thead><tr><th>승-패</th><th>세이브</th><th>홀드</th><th>이닝</th><th>RA9</th><th>삼진</th></tr></thead><tbody><tr>${s ? `<td>${s.W}-${s.L}</td><td>${s.SV}</td><td>${s.HLD}</td><td>${s.ip}</td><td>${s.ra9}</td><td>${s.K}</td>` : '<td colspan="6" class="muted">올 시즌 기록 없음</td>'}</tr></tbody></table>
      <div class="small otoday"><b>오늘</b> ${ipStr(q.outs)}이닝 · 타자 ${q.BF} · 피안타 ${q.H} · 4사구 ${q.BB} · 삼진 ${q.K} · 실점 ${q.R}</div>
      <div class="fbar ${fcls}" title="남은 체력 ${left}% (상대 타자 ${f.bf}명 / 한계 ${f.lim}명)" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${left}" aria-label="투수 남은 체력"><i style="width:${left}%"></i></div><div class="small ${f.over > 0 ? 'neg' : 'muted'}">${f.over > 0 ? '체력 바닥 · 한계 초과(구위 저하 중)' : `남은 체력 ${left}%${f.pct >= 0.85 ? ' · 한계에 가까움' : ''}`}</div>${pp ? subHtml(pp) : ''}</div>`;
  }
  function boxCard(g, bx) {
    const lv = ui.live, side = lv.boxSide || lv.ctx.userSide, team = side === 'home' ? g.home : g.away, ass = g.assign[side];
    const rows = g.L[side].map((b, i) => [b, i + 1]), seen = new Set(g.L[side]); for (const r of bx.bat[side].values()) if (!seen.has(r.b)) rows.push([r.b, '']);
    const bt = rows.map(([b, n]) => { const r = bx.bat[side].get(b) || { PA: 0, H: 0, HR: 0, BB: 0, K: 0, res: [] }, a = ass.find(x => x[0] === b), cur = g.batSide === side && g.batter === b; return `<tr class="${cur ? 'cur' : ''}${n === '' ? ' out' : ''}"><td class="n">${n}</td><td class="l">${esc(nm(b))}</td><td class="l muted">${n === '' ? '교체' : a ? posName[a[1]] : '지명'}</td><td>${r.PA}</td><td>${r.H}</td><td>${r.HR}</td><td>${r.BB}</td><td>${r.K}</td><td class="l small">${r.res.map(e => RES_SH[e] || '번').join(' ')}</td></tr>`; }).join('');
    const pt = [...bx.pit[side].values()].map(q => `<tr class="${g.fldSide === side && g.pitcher === q.p ? 'cur' : ''}"><td class="l">${esc(P(q.p.id) ? P(q.p.id).ko : q.p.name)}</td><td>${ipStr(q.outs)}</td><td>${q.BF}</td><td>${q.H}</td><td>${q.BB}</td><td>${q.K}</td><td>${q.R}</td></tr>`).join('');
    return `<div class="seg sm boxtab">${['away', 'home'].map(s => `<button data-act="liveBox" data-a="${s}" aria-pressed="${s === side}">${KO[s === 'home' ? g.home : g.away]}</button>`).join('')}</div>
      <div class="tablewrap"><table class="obox"><thead><tr><th>#</th><th class="l">타자</th><th class="l">위치</th><th>타석</th><th>안타</th><th>홈런</th><th>4사구</th><th>삼진</th><th class="l">결과</th></tr></thead><tbody>${bt}</tbody></table></div>
      <div class="tablewrap"><table class="obox"><thead><tr><th class="l">투수</th><th>이닝</th><th>타자</th><th>피안타</th><th>4사구</th><th>삼진</th><th>실점</th></tr></thead><tbody>${pt || '<tr><td colspan="7" class="muted">-</td></tr>'}</tbody></table></div>
      <div class="small muted">${esc(KO[team])} · 결과: 1·2·3 안타 · 홈 홈런 · 4 볼넷 · 고4 고의4구 · 사 몸에 맞는 공 · 삼 삼진 · 범 범타 · 실 실책 출루 · 번 번트</div>`;
  }
  const fold = (k, title, body, defOpen) => { const lv = ui.live, fo = lv.fold = lv.fold || {}, open = k in fo ? fo[k] : (fo[k] = defOpen); return `<div class="card fold${open ? ' open' : ''}"><button class="foldh" data-act="liveFold" data-a="${k}" aria-expanded="${open}"><span>${title}</span><span class="fic" aria-hidden="true">▾</span></button><div class="foldb">${body}</div></div>`; };
  /* 휴대폰·태블릿 작전 탭: 지금 상황 쪽 지시만, 설명 문구 없이(시안 3) */
  function ordersLite(g, adv) {
    const lv = ui.live, ctx = lv.ctx, us = ctx.userSide, myBat = g.batSide === us, bs = g.bases, runners = bs[0] || bs[1] || bs[2], T = g.tact[us];
    const seg = (kind, cur, lbls) => `<div class="olg seg sm">${Object.entries(lbls).map(([k, v]) => `<button data-act="liveSet" data-a="${kind}" data-b="${k}" aria-pressed="${cur === k}">${v}</button>`).join('')}</div>`;
    const b = (a, l, on, cls) => `<button class="sm ${cls || ''}" data-act="liveTac" data-a="${a}" ${on ? '' : 'disabled'}>${l}</button>`;
    const sw = lv.anim && lv.anim.n === g.log.length && lv.anim.bat && lv.anim.bat !== g.batSide ? '<span class="chip warn">공수 교대</span>' : '';
    const pb = P(g.batter.id), pp = P(g.pitcher.id), f = g.pitchFatigue(g.fldSide), left = Math.max(0, 100 - Math.round(f.pct * 100));
    const who = myBat ? `${esc(pb ? pb.ko : g.batter.name)} (${g.idx[g.batSide] % 9 + 1}번)` : `${esc(pp ? pp.ko : g.pitcher.name)} · 체력 ${left}%`;
    const rec = adv.slice(0, 1).map(x => `<div class="olrec"><span class="olt">★ <b>${x.l}</b> — ${x.t}</span><button class="sm" data-act="liveAdv" data-a="${x.a}">실행</button></div>`).join('');
    const body = myBat ? `${seg('bat', T.bat, BAT_LBL)}<div class="olg olb">${b('bunt', '희생번트', runners && g.outs < 2)}${b('steal', '도루', runners && g.outs < 2)}${b('har', '히트앤드런', bs[0] && !bs[1] && g.outs < 2)}${b('phOpen', '대타', true)}${b('prOpen', '대주자', runners)}${b('dsOpen', '수비 교체', true)}</div>`
      : `${seg('pit', T.pit, PIT_LBL)}<div class="olg olb"><button class="sm" data-act="liveSet" data-a="inf" data-b="${T.inf ? 0 : 1}" aria-pressed="${T.inf}">전진 수비</button><button class="sm" data-act="liveSet" data-a="hold" data-b="${T.hold ? 0 : 1}" aria-pressed="${T.hold}">주자 견제</button>${b('ibb', '고의4구', true)}${b('po', `견제구 ${g.h.pk || 0}`, runners, (g.h.pk || 0) >= 2 ? 'warn' : '')}${b('mv', `마운드 방문 ${g.visits[us]}/3`, g.canVisit(us))}${b('pcOpen', '투수 교체', true)}</div>`;
    return `<div class="card opanel olite"><div class="olh"><b>${myBat ? '공격 지시' : '수비 지시'}</b>${sw}<span class="sp"></span><span class="small muted">${who}${g.calm[us] > 0 ? ` · 안정 ${g.calm[us]}타자` : ''}</span></div>${rec}${body}</div>`;   /* 자동 불펜·수비 위치·예약은 더보기 메뉴(휴대폰에서 스크롤 없이 한 화면) */
  }
  function ordersPanel(g) {
    const lv = ui.live, ctx = lv.ctx, us = ctx.userSide, myBat = g.batSide === us, myField = g.fldSide === us, bs = g.bases, runners = bs[0] || bs[1] || bs[2], T = g.tact[us];
    const seg = (kind, cur, lbls) => `<div class="seg sm">${Object.entries(lbls).map(([k, v]) => `<button data-act="liveSet" data-a="${kind}" data-b="${k}" aria-pressed="${cur === k}">${v}</button>`).join('')}</div>`;
    const b = (a, l, on, cls) => `<button class="sm ${cls || ''}" data-act="liveTac" data-a="${a}" ${on ? '' : 'disabled'}>${l}</button>`;
    const off = `<div class="ogrp${myBat ? ' act' : ''}"><div class="olbl">공격 지시 ${myBat ? '<span class="chip in">지금</span>' : ''}</div>${seg('bat', T.bat, BAT_LBL)}<div class="obtns">${b('bunt', '희생번트', myBat && runners && g.outs < 2)}${b('steal', '도루', myBat && runners && g.outs < 2)}${b('har', '히트앤드런', myBat && bs[0] && !bs[1] && g.outs < 2)}${b('phOpen', '대타', myBat)}${b('prOpen', '대주자', myBat && runners)}</div><p class="help">${BAT_HELP[T.bat] || '기본: 선수 능력치대로 타석에 섭니다.'}</p></div>`;
    const def = `<div class="ogrp${myField ? ' act' : ''}"><div class="olbl">수비 지시 ${myField ? '<span class="chip in">지금</span>' : ''}</div>${seg('pit', T.pit, PIT_LBL)}<div class="obtns"><button class="sm" data-act="liveSet" data-a="inf" data-b="${T.inf ? 0 : 1}" aria-pressed="${T.inf}">전진 수비</button><button class="sm" data-act="liveSet" data-a="hold" data-b="${T.hold ? 0 : 1}" aria-pressed="${T.hold}">주자 견제</button>${b('ibb', '고의4구', myField)}${b('po', `견제구 ${g.h.pk || 0}`, myField && runners, (g.h.pk || 0) >= 2 ? 'warn' : '')}${b('mv', `마운드 방문 ${g.visits[us]}/3`, g.canVisit(us))}${b('pcOpen', '투수 교체', myField)}</div><p class="help">${PIT_HELP[T.pit] || '기본: 투수 능력치대로 던집니다.'}</p></div>`;
    return `<div class="card opanel"><div class="row"><h3 style="margin:0">감독 지시</h3><span class="sp"></span>${lv.anim && lv.anim.n === g.log.length && lv.anim.bat && lv.anim.bat !== g.batSide ? '<span class="chip warn">공수 교대</span>' : ''}<span class="small muted">${myBat ? '우리 공격' : '우리 수비'}</span></div>${myBat ? off + def : def + off}
      <div class="obtns">${b('dsOpen', '수비 교체·위치', true)}<button class="sm" data-act="liveAuto" aria-pressed="${!!ctx.auto}">자동 불펜 ${ctx.auto ? 'ON' : 'OFF'}</button><button class="sm" data-act="liveSheet" data-a="tact">작전 설명</button></div>${ordersChips()}${g.calm[us] > 0 ? `<div class="small muted">투수 안정 효과: 앞으로 ${g.calm[us]}타자</div>` : ''}</div>`;
  }
  /* 투구 단위: 엔진이 정한 타석 결과에 맞춘 투구 순서(⚠ 연출) */
  function mkSeq(g, pa, i) { const dp = ui.live && ui.live.duelPend; if (!pa.dseq && dp && i >= dp.key && pa.b === g.log[i].b && dp.term) pa.dseq = L.duelSeq(dp, pa.e);   /* 승부처 타석: 투구 기록 = 수 싸움에서 주고받은 공(연출이 먼저 그려져도 같게) */
    const seed = ((L.S.day || 0) * 1009 + i * 7 + 3) >>> 0, seq = pa.dseq || (typeof KBOPitch !== 'undefined' ? KBOPitch.seq(pa.e, seed) : []); return { seq, seed, e: pa.e === 'OUT' && (pa.dout || 0) >= 2 ? 'DP' : pa.e, pa, lefty: lhb(pa.b, pa.p), pL: !!(P(pa.p.id) && P(pa.p.id).throws === 'L'), name: P(pa.b.id) ? P(pa.b.id).ko : pa.b.name, pname: P(pa.p.id) ? P(pa.p.id).ko : pa.p.name, bside: sideOfBat(g, pa.b) }; }
  function zoneSvg(list, sd) {
    const pts = list.map(p => { const l = typeof KBOCast !== 'undefined' ? KBOCast.pitchLoc({ kind: p.kind, res: p.res === 'bunt' || p.res === 'hit' || p.res === 'hr' || p.res === 'weak' ? 'foul' : p.res, seed: sd.seed * 31 + p.n, lefty: sd.lefty }) : { x: 0, z: .8 }; const x = Math.max(8, Math.min(112, 60 + l.x * 100)), y = Math.max(8, Math.min(132, 130 - l.z * 100)); const cls = p.res === 'ball' || p.res === 'hbp' ? 'zb' : p.res === 'look' || p.res === 'whiff' ? 'zs' : p.res === 'foul' ? 'zf' : 'zp'; return `<g class="${cls}${p === list[list.length - 1] ? ' zl' : ''}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6.5"/><text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="middle">${p.n}</text></g>`; }).join('');
    return `<svg class="zone" viewBox="0 0 120 140" role="img" aria-label="포수 시점 투구 위치"><rect class="zbg" x="0" y="0" width="120" height="140" rx="6"/><text class="zbat" x="${sd.lefty ? 108 : 12}" y="78" text-anchor="middle">${sd.lefty ? '좌' : '우'}</text><rect class="zr" x="38.5" y="25" width="43" height="55"/><path class="zg" d="M52.8 25V80M67.2 25V80M38.5 43.3H81.5M38.5 61.7H81.5"/><path class="zplate" d="M45 124h30l-3 6-12 6-12-6z"/>${pts}</svg>`;
  }
  function pitchPanel(sd, pending, upto) {
    const g = ui.live.ctx.live;
    if (!sd || !sd.seq.length) return `<div class="card pitchp"><div class="row"><h3 style="margin:0">투구</h3><span class="sp"></span>${lamps(0, 0)}</div><div class="small muted">${sd && sd.e === 'IBB' ? 'KBO는 자동 고의4구라 투구 없이 1루로 보냅니다.' : '타석이 끝나면 투구 순서가 여기에 표시됩니다. 「투구 단위」로 바꾸면 공 하나씩 볼 수 있습니다.'}</div></div>`;
    const part = !pending && upto !== undefined, shown = pending ? sd.seq.slice(0, sd.i) : part ? sd.seq.slice(0, upto + 1) : sd.seq, cur = shown[shown.length - 1], cnt = pending || part ? KBOPitch.after(cur) : { b: cur.b, s: cur.s };   /* part: 중계 화면이 지금 보여 주는 공까지만 */
    const lab = p => p.last && !pending && !part ? (RES_KO[sd.e] || sd.e) : p.call;
    const anim = pending && sd.animI !== sd.i; if (pending) sd.animI = sd.i;
    const bc = BADGE[sd.bside === 'home' ? g.home : g.away] || {}, pc = BADGE[sd.bside === 'home' ? g.away : g.home] || {};
    const scene = pending ? `<div class="dscene">${pitchSvg(cur.kind, cur.res, cur.call, sd.seed * 31 + cur.n, anim, bc.p || '#555', sd.lefty, pc.p || '#555', sd.pL, sd.pa.p.id)}</div>` : '';
    return `<div class="card pitchp${pending || part ? ' live' : ''}"><div class="row"><h3 style="margin:0">${pending || part ? `${esc(sd.name)} 타석 · ${shown.length}구` : `직전 타석 · ${esc(sd.name)} — ${esc(RES_KO[sd.e] || sd.e)}`}</h3><span class="sp"></span>${lamps(cnt.b, cnt.s)}</div>
      <div class="pgrid">${scene}${zoneSvg(shown, sd)}<ol class="plist">${shown.map(p => `<li class="${p.res === 'ball' || p.res === 'hbp' ? 'zb' : p.res === 'look' || p.res === 'whiff' ? 'zs' : p.res === 'foul' ? 'zf' : 'zp'}"><span class="pn">${p.n}</span><span class="pk">${PKIND[p.kind] || ''}</span><b>${esc(lab(p))}</b><span class="pc">${p.b}-${p.s}</span></li>`).join('')}</ol></div>
      <div class="small muted">⚠ 볼카운트·구종·코스는 엔진이 정한 타석 결과에 맞춘 연출입니다(투구 수 기록에 들어가지 않음).</div></div>`;
  }
  function pendFlush() { const lv = ui.live; if (!lv || !lv.pend) return; const p = lv.pend; lv.pend = null; lv.anim = p.anim; if (lv.anim) lv.anim.noPre = true; }   /* 투구 단위로 이미 공을 다 봤으면 결과 장면만 */
  function pendHtml() { const lv = ui.live, p = lv.pend, cur = p.seq[Math.max(0, p.i - 1)], c = KBOPitch.after(cur); return p.snap.replace('<!--BUGCNT-->', `<div class="bs bc"><span class="bl">B${[0, 1, 2].map(i => `<i class="lb ${i < c.b ? 'on' : ''}"></i>`).join('')}</span><span class="bl">S${[0, 1].map(i => `<i class="ls ${i < c.s ? 'on' : ''}"></i>`).join('')}</span></div>`).replace('<!--SUBT-->', pitchLine(cur)).replace('<!--PITCHPANEL-->', pitchPanel(p, true)).replace('<!--PITCHSKIP-->', '<button data-act="livePitchSkip">결과 보기 ⏭</button>').replace('class="lvwrap', 'class="lvwrap pend'); }
  /* 마지막 타석의 투구 순서(같은 타석은 같은 순서) */
  function lastSeq(g) { const lv = ui.live; for (let i = g.log.length - 1; i >= 0; i--) { const x = g.log[i]; if (x.k !== 'PA') continue; if (!lv.seqC || lv.seqC.pa !== x) lv.seqC = mkSeq(g, x, i); return lv.seqC; } return null; }
  /* 작전 서랍 높이: 위쪽 고정 점수판 + 경기장 아래 남는 공간에 맞춘다(너무 작거나 크면 제한) */
  const pitchLine = p => { const c = KBOPitch.after(p); return `<div class="lsub"><small>${p.n}구</small>${PKIND[p.kind] || ''} · ${esc(p.call)} <span class="pcn">${c.b}-${c.s}</span></div>`; };
  const cmpMQ = typeof matchMedia === 'function' ? matchMedia('(max-width: 1099px)') : null, cmpLive = () => !!(cmpMQ && cmpMQ.matches);
  if (cmpMQ && cmpMQ.addEventListener) cmpMQ.addEventListener('change', () => { if (ui.live) render(); });
  function oshFit() { const o = document.querySelector('.osheet'); if (!o) return; const k = document.querySelector('.kwrap'), st = document.querySelector('.lvstick'), ih = window.innerHeight || 700; const av = k && st ? ih - st.offsetHeight - k.getBoundingClientRect().height - 10 : ih * .48; document.documentElement.style.setProperty('--osh', Math.round(Math.max(Math.min(300, ih * .5), Math.min(av, ih * .62))) + 'px'); }
  function screenLive() {
    const lv = ui.live, ctx = lv.ctx, g = ctx.live, us = ctx.userSide, myBat = g.batSide === us, myField = g.fldSide === us, fin = g.finished, E = ctx.E;
    if (lv.pend && !lv.pendBuilding) return pendHtml();
    const unit = pref('liveUnit', 'pa'), bx = boxOf(g, E);
    const fresh0 = !!(lv.anim && !lv.anim.done);   /* fieldHtml이 연출을 '사용함'으로 표시하기 전 상태 */
    const fh = fin ? '' : fieldHtml(g, fin ? [] : advice());   /* 경기장을 먼저 그려 이번 타석 연출의 결과 공개 시각(rev)을 얻는다 */
    /* 결과 숨김: 연출이 결과를 보여 주기 전까지는 직전 화면(이전 타석 기준)을 그대로 두고, 그 순간에 새 내용으로 바꾼다 → 멘트·점수판이 화면보다 앞서지 않는다 */
    const am0 = lv.anim, remain = am0 && am0.rev !== undefined && am0.n === g.log.length ? am0.rev - (performance.now() - (am0.t0 || 0)) / 1000 : 0, hc = lv.holdC || (lv.holdC = {});
    const hold = (k, html, rr) => { const R = rr === undefined ? remain : rr, nowH = performance.now(), c = hc[k]; if (c && c.p !== undefined && nowH >= c.at) { c.v = c.p; c.p = undefined; } if (R > 0.05 && c && c.v !== html) { c.p = html; c.at = nowH + R * 1000; return `<div class="hold${rr === undefined ? '' : ' holdx'}"><div class="hold-o" style="--hd:${R.toFixed(2)}s" aria-hidden="true">${c.v}</div><div class="hold-n" style="--hd:${R.toFixed(2)}s">${html}</div></div>`; } hc[k] = { v: html }; return html; };
    /* 작전 패널은 경기장 이름표(타자·투수)가 다음 타자로 바뀌는 연출 끝(end)에 함께 바꾼다 → 화면은 우리 타자인데 수비 지시가 먼저 뜨지 않게 */
    const remainE = am0 && am0.end !== undefined && am0.n === g.log.length ? am0.end - (performance.now() - (am0.t0 || 0)) / 1000 : 0;
    const cmp = !fin && cmpLive();   /* 휴대폰·태블릿(1100px 미만): 경기장 고정 + 탭 화면(페이지 스크롤 없음) */
    /* 공마다 바뀌는 표시(볼카운트·자막·투구 목록): 중계가 앞선 공을 보여 주는 시각(preAt)마다 단계별로 바꾸고, 결과는 공개 시각(rev)에 바꾼다 */
    const sc0 = lv.stepC || (lv.stepC = {}), seqA = remain > 0.05 && am0.seqRef ? am0.seqRef.seq : [], preA = remain > 0.05 && am0.preAt ? am0.preAt : [], i0 = remain > 0.05 && am0.noPre && seqA.length > 1 ? seqA.length - 2 : -1;
    const stepped = (k, core, wrap) => { const nowH = performance.now(), c = sc0[k]; if (c && c.p !== undefined && nowH >= c.at) { c.v = c.p; c.p = undefined; } if (remain > 0.05 && c) { const el = (nowH - (am0.t0 || 0)) / 1000, old = c.v; c.p = core; c.at = nowH + remain * 1000; const st = [{ a: -999, h: wrap(old, i0) }].concat(preA.map((t, i) => ({ a: t, h: wrap(old, i) })), [{ a: am0.rev, h: wrap(core, 'f') }]); return `<div class="stps">${st.map((x, i) => { const nx = st[i + 1]; return `<div class="stp${nx ? '' : ' fin'}" style="--dl:${(x.a - el).toFixed(2)}s${nx ? `;--du:${Math.max(0.01, nx.a - x.a).toFixed(2)}s` : ''}"${nx ? ' aria-hidden="true"' : ''}>${x.h}</div>`; }).join('')}</div>`; } sc0[k] = { v: core }; return wrap(core, 'f'); };
    const cntAt = i => i === 'f' || i < 0 || !seqA[i] ? { b: 0, s: 0 } : KBOPitch.after(seqA[i]);
    const ppW = (core, i) => i === 'f' || i < 0 || !am0 || !am0.seqRef ? core : pitchPanel(am0.seqRef, false, i);
    const lp = lv.feed.find(x => !x.sys) || lv.feed[0], lpHtml = lp ? `<div class="lastplay ${lp.run ? 'run' : ''}" aria-live="polite"><span class="w">${lp.w || ''}</span><span class="t">${esc(lp.t)}</span></div>` : '<div class="lastplay"><span class="t">「다음 타석」을 눌러 경기를 시작하세요</span></div>';
    const lpH = hold('lp', lpHtml);
    const adv = fin ? [] : advice();
    const situ = `<div class="situ" style="margin-top:6px"><div class="outs" aria-label="${g.outs}아웃">${[0, 1, 2].map(i => `<i class="${i < g.outs && !fin ? 'on' : ''}"></i>`).join('')}</div><span class="small">${g.inning}회${g.top ? '초' : '말'} · ${fin ? '종료' : (g.top ? KO[g.away] : KO[g.home]) + ' 공격'} · ${g.outs}아웃</span><span class="sp"></span>${diamond(g)}</div>`, wpH = wpHtml(g, us), sbar = scoreBar(g, bx), ls = L.liveScore(g);
    /* 휴대폰: 위쪽 고정 영역은 한 줄 미니 점수판만(전체 점수판·흐름은 경기장 아래 접이식 카드) */
    const mscore = `<div class="mscore" aria-label="점수 ${KO[g.away]} ${ls.away} 대 ${KO[g.home]} ${ls.home}"><span class="mt">${logo(g.away, 20)}<b>${KO[g.away]}</b><b class="mr">${ls.away}</b></span><span class="mt"><b class="mr">${ls.home}</b><b>${KO[g.home]}</b>${logo(g.home, 20)}</span><span class="minn">${fin ? '종료' : `${g.top ? '▲' : '▼'}${g.inning}`}</span><span class="outs" aria-label="${g.outs}아웃">${[0, 1, 2].map(i => `<i class="${i < g.outs && !fin ? 'on' : ''}"></i>`).join('')}</span>${diamond(g)}<span class="mwp ${(lv.wpV || .5) >= .5 ? 'pos' : 'neg'}">${Math.round((lv.wpV === undefined ? .5 : lv.wpV) * 100)}%</span></div>`;
    const stick = cmp ? '' : `<div class="lvstick"><div class="card score"><div class="tablewrap">${hold('sbar', sbar)}</div>${hold('situ', situ)}${hold('wp', wpH)}</div>${hold('ms', mscore)}${lpH}</div>`;
    const advHtml = adv.length ? `<div class="card"><h3 style="margin:0 0 6px">코치 조언</h3><div class="advice">${adv.map(a => `<div class="adv"><span>${a.t}</span><button class="sm" data-act="liveAdv" data-a="${a.a}">${a.l}</button></div>`).join('')}</div></div>` : '';
    const feed = lv.feed.map(x => `<li class="${x.cm ? 'sys cm' : x.sys ? 'sys' : x.run ? 'hl' : ''}${x.hot ? ' hot' : ''}"><span class="w">${x.w}</span><span>${esc(x.t)}</span>${x.dwp !== undefined && Math.abs(x.dwp) >= WP_SHOW ? `<b class="dwp ${x.dwp > 0 ? 'pos' : 'neg'}" title="이 타석 전후 우리 승리 확률 변화">${sgp(x.dwp)}</b>` : ''}</li>`).join('');
    const infoH = fin ? '' : lvInfoHtml(g, us, myField);
    const dock = fin ? `<div class="r"><button class="primary" style="font-size:16px" data-act="liveFinish">경기 종료 · 결과 반영 (${KO[g.away]} ${g.score.away} : ${g.score.home} ${KO[g.home]})</button></div>`
      : `${adv.length ? `<div class="r chiprow" aria-label="추천 작전">${adv.slice(0, 2).map(x => `<button class="sm recchip" data-act="liveAdv" data-a="${x.a}">★ ${x.l}</button>`).join('')}</div>` : ''}<div class="r"><button class="${unit === 'pitch' ? '' : 'primary '}flowbtn" data-act="liveFlow">${lv.flowT ? '⏸ 멈춤' : '▶ 승부처까지'}</button>${unit === 'pitch' ? '<button class="primary" data-act="livePitch">다음 공 ▶</button><!--PITCHSKIP-->' : '<button data-act="liveRun" data-a="pa">다음 타석</button>'}<button data-act="liveRun" data-a="inning">이닝 끝</button><button data-act="liveRun" data-a="end">경기 끝</button></div><div class="r r2"><button class="ph-only ophbtn" data-act="liveOsh" aria-pressed="${pref('liveOsh', '0') === '1'}">작전 ▲</button><div class="seg sm unitseg" role="group" aria-label="진행 단위"><button data-act="liveUnit" data-a="pa" aria-pressed="${unit !== 'pitch'}">타석 단위</button><button data-act="liveUnit" data-a="pitch" aria-pressed="${unit === 'pitch'}">투구 단위</button></div><button class="ph-only" data-act="liveSheet" data-a="subs">교체</button><button class="sm" data-act="liveInst" aria-pressed="${pref('liveInst', '1') === '1'}" title="켜면 「다음 타석」을 누르자마자 결과 문구·점수판이 바뀌고, 경기장은 결과 장면만 짧게 보여 줍니다. 끄면 앞선 공부터 재생한 뒤 결과를 공개합니다.">결과 먼저 ${pref('liveInst', '1') === '1' ? 'ON' : 'OFF'}</button></div>${pref('liveKeys', '1') === '1' && pref('liveKeyHint', '1') === '1' ? `<div class="keyhint small muted">단축키 · <kbd>Space</kbd> ${unit === 'pitch' ? '다음 공' : '다음 타석'} · <kbd>F</kbd> 승부처까지 · <kbd>I</kbd> 이닝 끝 · <kbd>E</kbd> 경기 끝 · ${myField ? '<kbd>P</kbd> 투수 교체 · <kbd>1~4</kbd> 수비 지시' : '<kbd>H</kbd> 대타'} · <button class="linkbtn" data-act="liveSheet" data-a="keys">? 설정</button></div>` : `<div class="keyhint small muted"><button class="linkbtn" data-act="liveSheet" data-a="keys">⌨ 단축키 설정</button></div>`}`;
    /* 휴대폰: 작전 서랍(배경을 가리지 않는 아래쪽 패널) — 연 채로 경기를 진행할 수 있다 */
    const osh = !fin && !cmp && pref('liveOsh', '0') === '1';
    const oshHtml = osh ? `<div class="osheet" role="region" aria-label="작전 서랍"><div class="osb">${adv.length ? `<div class="chiprow osrec" aria-label="추천 작전">${adv.slice(0, 2).map(x => `<button class="sm recchip" data-act="liveAdv" data-a="${x.a}">★ ${x.l}</button>`).join('')}</div>` : ''}${ordersPanel(g)}</div><div class="osf"><button data-act="liveOsh">닫기 ▼</button><button class="flowbtn" data-act="liveFlow">${lv.flowT ? '⏸ 멈춤' : '▶ 승부처까지'}</button>${unit === 'pitch' ? '<button class="primary" data-act="livePitch">다음 공 ▶</button>' : '<button class="primary" data-act="liveRun" data-a="pa">다음 타석 ▶</button>'}</div></div>` : '';
    const scored = lv.anim && fresh0 && lv.anim.runs > 0 && lv.anim.n === g.log.length;
    const am = lv.anim, bigT = am && false ? (am.flag === 'walk' ? '끝내기!!' : am.flag === 'ahead' ? (am.e === 'HR' ? '역전 홈런!!' : '역전!') : am.flag === 'lead' ? (am.e === 'HR' ? '앞서는 홈런!!' : '리드!') : am.e === 'HR' ? (am.runs >= 4 ? '만루 홈런!!' : '홈런!') : am.flag === 'tie' ? '동점!' : null) : null, bigHtml = bigT ? `<div class="bigmo${am.fast ? ' fast' : ''}" aria-hidden="true" style="animation-delay:${(Math.max(0, remain) + .2).toFixed(2)}s"><span style="animation-delay:${Math.max(0, remain).toFixed(2)}s">${bigT}</span></div>` : ''; if (am) am.bigDone = true;
    const duelRow = fin ? '' : `${(lv.duelN || 0) < L.duelTerms().maxPerGame ? `<div class="row" style="margin-bottom:8px"><span class="small muted">${L.isDuelSpot(g, lv.duelN || 0) ? '<b class="warn">⚔ 승부처</b> — ' : ''}이 타석을 수 싸움으로 직접 겨룰 수 있습니다 (이번 경기 ${lv.duelN || 0}/${L.duelTerms().maxPerGame})</span><span class="sp"></span><button class="sm" data-act="duelMan">⚔ 직접 승부</button></div>` : ''}`;
    const center = fin || cmp ? '' : `<div class="card"><div class="row"><h3 style="margin:0">경기장</h3><span class="sp"></span><span class="small muted">주자·타자·투수를 눌러 지시</span></div>${fh}${hold('kc', kCards(g))}</div>${lv.pendBuilding ? '<!--PITCHPANEL-->' : stepped('pp', pitchPanel(lastSeq(g), false), ppW)}${duelRow ? `<div class="card">${duelRow}</div>` : ''}${hold('mo', momentCard(g, us, myBat, myField))}`;
    if (cmp) {
      const pb = lv.pendBuilding; if (lv.tab !== 'o' && lv.tab !== 'r') lv.tab = 'o'; const tab = pb ? (lv.tab = 'r') : lv.tab;   /* 투구 단위로 공을 볼 때는 투구 패널이 있는 기록 탭 */
      const bugCore = `<div class="bt"><span class="tn">${logo(g.away, 16)}${esc(KO[g.away])}</span><b>${ls.away}</b><span class="tn">${logo(g.home, 16)}${esc(KO[g.home])}</span><b>${ls.home}</b></div><div class="bs"><span class="bi">${g.top ? '▲' : '▼'}${g.inning}</span><span class="bo" aria-label="${g.outs}아웃">${[0, 1, 2].map(i => `<i class="${i < g.outs ? 'on' : ''}"></i>`).join('')}</span></div><div class="bs bd">${diamond(g)}</div>`;
      const bcnt = c => `<div class="bs bc"><span class="bl">B${[0, 1, 2].map(i => `<i class="lb ${i < c.b ? 'on' : ''}"></i>`).join('')}</span><span class="bl">S${[0, 1].map(i => `<i class="ls ${i < c.s ? 'on' : ''}"></i>`).join('')}</span></div>`;
      const bug = `<div class="bugw" aria-label="점수 ${KO[g.away]} ${ls.away} 대 ${KO[g.home]} ${ls.home}, ${g.inning}회${g.top ? '초' : '말'} ${g.outs}아웃">${stepped('bug', bugCore, (core, i) => `<div class="bug">${core}${pb ? '<!--BUGCNT-->' : bcnt(cntAt(i))}</div>`)}</div>`;
      const subCore = lp ? `<div class="lsub${lp.run ? ' run' : ''}"><small>${lp.w || ''}</small>${esc(lp.t)}</div>` : '<div class="lsub"><small></small>「다음 타석 ▶」을 눌러 경기를 시작하세요</div>';
      const sub = `<div class="lvsub" aria-live="polite">${pb ? '<!--SUBT-->' : stepped('sub', subCore, (core, i) => i === 'f' || i < 0 || !seqA[i] ? core : pitchLine(seqA[i]))}</div>`;
      const TB = [['o', '작전'], ['r', '기록']];
      const tabs = `<div class="lvtabs" role="tablist" aria-label="경기 정보">${TB.map(([k, t]) => `<button role="tab" data-act="liveTab" data-a="${k}" aria-selected="${tab === k}">${t}${k === 'o' && adv.length ? '<i class="tdot" aria-label="추천 작전 있음"></i>' : ''}</button>`).join('')}</div>`;
      const info = `<div class="card lvinfo"><b>${logo(g.away, 22)} ${KO[g.away]} @ ${logo(g.home, 22)} ${KO[g.home]}</b>${L.isRival(g.home, g.away) && (g.home === U() || g.away === U()) ? ` <span class="chip warn">${esc(L.rivalName(g.home, g.away))}</span>` : ''}<div class="small muted">${park(g.home)} · ${ctx.post ? '포스트시즌' : L.dateStr(L.S.day)}${ctx.prep.absent && ctx.prep.absent.length ? ` · 결장 ${ctx.prep.absent.map(a => esc(a.out.ko) + '→' + esc(a.in.ko)).join(', ')}` : ''}</div></div>`;
      const pane = (k, h) => `<div class="lvp" data-p="${k}"${tab === k ? '' : ' hidden'} role="tabpanel">${h}</div>`;
      const panes = pane('o', hold('ord', ordersLite(g, adv) + ordersStateLine(), remainE))
        + pane('r', `${pb ? '<!--PITCHPANEL-->' : stepped('pp', pitchPanel(lastSeq(g), false), ppW)}${hold('mo', momentCard(g, us, myBat, myField))}${hold('om', infoH + batCard(g, bx, g.batter, myBat) + pitCard(g, bx, myField))}${hold('kc', kCards(g))}${info}<div class="card">${hold('osc', `<div class="tablewrap">${sbar}</div>${wpH}${flowHtml(g)}`)}</div><div class="card"><h3 style="margin:0 0 4px">경기 기록</h3>${hold('feed', `<ul class="feed">${feed || '<li class="muted">경기를 시작하세요.</li>'}</ul>`)}</div>${hold('box', boxCard(g, bx))}`);
      const canDuel = (lv.duelN || 0) < L.duelTerms().maxPerGame;
      const menu = `<div class="lvmbg" data-act="liveMenu"></div><div class="lvmenu" role="menu" aria-label="더보기"><button data-act="liveRun" data-a="inning">이닝 끝까지 ⏩</button><button data-act="liveRun" data-a="end">경기 끝까지 ⏭</button><div class="seg sm unitseg" role="group" aria-label="진행 단위"><button data-act="liveUnit" data-a="pa" aria-pressed="${unit !== 'pitch'}">타석 단위</button><button data-act="liveUnit" data-a="pitch" aria-pressed="${unit === 'pitch'}">투구 단위</button></div><button data-act="liveSheet" data-a="subs">교체</button><button data-act="liveInst" aria-pressed="${pref('liveInst', '1') === '1'}">결과 먼저 보기 ${pref('liveInst', '1') === '1' ? 'ON' : 'OFF'}</button><div class="lvm2"><button data-act="liveAuto" aria-pressed="${!!ctx.auto}">자동 불펜 ${ctx.auto ? 'ON' : 'OFF'}</button><button data-act="liveTac" data-a="dsOpen">수비 위치</button></div><button data-act="livePop" data-a="plan">예약·멈춤 설정${(() => { const o = lvOrders(lv), n = o.resv.length, st = [o.stops.fat ? `체력 ${o.stops.fat}%` : '', o.stops.risp ? '득점권' : ''].filter(Boolean); return n || st.length ? ` <span class="small muted">(${[n ? `예약 ${n}건` : '', st.length ? `멈춤 ${st.join('·')}` : ''].filter(Boolean).join(' · ')})</span>` : ''; })()}</button>${canDuel ? `<button data-act="duelMan">⚔ 직접 승부 (${lv.duelN || 0}/${L.duelTerms().maxPerGame})</button>` : ''}<button data-act="liveSheet" data-a="tact">작전 설명</button><button class="warn" data-act="liveAbort">자동으로 끝내기</button></div>`;
      const dockC = `<div class="r"><button class="mbtn" data-act="liveMenu" aria-haspopup="menu">⋯ 더보기</button><button class="flowbtn" data-act="liveFlow">${lv.flowT ? '⏸ 멈춤' : '▶ 승부처까지'}</button>${unit === 'pitch' ? '<button class="primary" data-act="livePitch">다음 공 ▶</button><!--PITCHSKIP-->' : '<button class="primary" data-act="liveRun" data-a="pa">다음 타석 ▶</button>'}</div>${menu}`;
      return `<div class="lvwrap lvc${scored ? ' scored' : ''}${lv.menu ? ' mopen' : ''}" data-tab="${tab}"><div class="lvf"><div class="lvfw">${fh}${bug}</div>${sub}</div>${tabs}<div class="ogrid lvpane">${panes}</div><div class="livedock">${dockC}</div></div>${pickerHtml()}${sheetsHtml()}${duelHtml()}${bigHtml}`;
    }
    return `<div class="lvwrap${scored ? ' scored' : ''}"><div class="lvhead"><b style="font-family:var(--font-display);font-size:18px">${logo(g.away, 28)} ${KO[g.away]} @ ${logo(g.home, 28)} ${KO[g.home]}</b>${L.isRival(g.home, g.away) && (g.home === U() || g.away === U()) ? ` <span class="chip warn">${esc(L.rivalName(g.home, g.away))}</span>` : ''}<span class="muted small">${park(g.home)} · ${ctx.post ? '포스트시즌' : L.dateStr(L.S.day)}${ctx.prep.absent && ctx.prep.absent.length ? ` · 결장 ${ctx.prep.absent.map(a => esc(a.out.ko) + '→' + esc(a.in.ko)).join(', ')}` : ''}</span><span class="sp"></span>${fin ? '' : '<button class="warn sm" data-act="liveAbort">자동으로 끝내기</button>'}</div>
      ${fin ? '' : `<div class="flowwrap">${flowHtml(g)}</div>`}${stick}<div class="ogrid"><div class="ocol ol"><div class="oa om">${fin ? '' : hold('om', infoH + batCard(g, bx, g.batter, myBat) + pitCard(g, bx, myField))}</div><div class="oa ob">${fold('box', '박스 스코어', hold('box', boxCard(g, bx)), !!fin)}</div></div>
      <div class="ocol oc"><div class="oa occ">${center}${advHtml}</div><div class="oa osc">${fold('score', '점수판 · 흐름 · 승리 확률', hold('osc', `<div class="tablewrap">${sbar}</div>${wpH}${fin ? '' : flowHtml(g)}`), !!fin)}</div></div>
      <div class="ocol or"><div class="oa oo">${fin ? '' : hold('ord', ordersPanel(g), remainE)}</div><div class="oa of">${fold('feed', '경기 기록', hold('feed', `<ul class="feed">${feed || '<li class="muted">경기를 시작하세요.</li>'}</ul>`), true)}</div></div></div></div>
      <div class="livedock">${dock}</div>${oshHtml}${pickerHtml()}${fin ? '' : sheetsHtml()}${duelHtml()}${bigHtml}`;
  }


  /* ---------------- 전역 검색 · 선수 비교 · 확정 전 요약 · 프런트 데스크 ---------------- */
  const tipsHtml = () => `<div class="small muted" style="margin-top:6px">이름 일부, <b>초성</b>(예: ㅇㅅㅈ), 팀·포지션·태그를 공백으로 섞어 검색합니다.<br>예) <code>삼성 투수</code> · <code>외국인</code> · <code>FA 포수</code> · <code>2군 내야수</code> · <code>부상</code> · <code>김</code></div>`;
  function searchHtml(q) {
    q = String(q || '').trim(); const rec = (ui.recent || []).filter(r => !!r);
    if (!q) return `${rec.length ? `<div class="small" style="margin-top:8px"><b>최근 검색</b></div>${rec.map(r => `<div class="srow" data-act="searchPick" data-a="${r.k}"><div class="sm1"><b>${esc(r.label)}</b> <span class="muted small">${esc(r.sub || '')}</span></div></div>`).join('')}` : ''}${tipsHtml()}`;
    const isCho = /^[ㄱ-ㅎ]+$/.test(q), pl = L.searchPlayers(q, 30);
    const teams = TEAMS.filter(t => KO[t].includes(q) || (isCho && L.chosung(KO[t]).includes(q))), scr = Object.entries(SCR).filter(([k, v]) => v.includes(q) || (isCho && L.chosung(v).includes(q)));
    const prow = x => { const p = x.p, hid = L.hiddenForeign(p), ov = hid ? `<span class="chip">추정 ${Math.round(L.fEst(p).o)}</span>` : ovrChip(L.ovr(p)); return `<div class="srow" data-act="searchPick" data-a="p:${p.id}"><div class="sm1"><b>${esc(p.ko)}</b> ${p.team === 'FA' ? '<span class="chip warn">FA</span>' : teamTag(p.team)} <span class="muted small">${pos(p)} · ${p.age}세${p.foreign ? ' · ' + (p.aq ? '아시아쿼터' : '외국인') : ''}${p.team in KO && p.team === U() ? (p.active ? ' · 1군' : ' · 2군') : ''}${L.isInj(p) ? ' · 부상' : ''}</span></div><div class="sm2">${ov}<button class="sm" data-act="cmpAdd" data-a="${p.id}" aria-label="${esc(p.ko)} 비교에 추가">⚖</button></div></div>`; };
    return `${teams.length ? `<div class="small" style="margin-top:8px"><b>팀</b></div>${teams.map(t => `<div class="srow" data-act="searchPick" data-a="t:${t}"><div class="sm1">${logo(t, 22)} <b>${KO[t]}</b> <span class="muted small">팀 정보</span></div></div>`).join('')}` : ''}
      ${scr.length ? `<div class="small" style="margin-top:8px"><b>화면</b></div>${scr.map(([k, v]) => `<div class="srow" data-act="searchPick" data-a="s:${k}"><div class="sm1"><b>${v}</b> <span class="muted small">화면 열기</span></div></div>`).join('')}` : ''}
      ${pl.length ? `<div class="small" style="margin-top:8px"><b>선수</b> <span class="muted">${pl.length}명${pl.length >= 30 ? '(상위 30명)' : ''}</span></div>${pl.map(prow).join('')}` : ''}
      ${!teams.length && !scr.length && !pl.length ? '<div class="small muted" style="margin-top:10px">검색 결과가 없습니다.</div>' : ''}`;
  }
  function searchSheet() {
    if (!ui.search) return ''; const q = ui.search.q || '';
    return `<div class="sheet-bg" data-act="searchClose"><div class="sheet" data-stop="1" role="dialog" aria-label="검색"><div class="grabber"></div><div class="row"><input id="gsq" type="search" autocomplete="off" placeholder="선수·팀·화면 검색 (초성 가능)" value="${esc(q)}" style="flex:1;min-width:0" aria-label="검색어"><button class="sm" data-act="searchClose">닫기</button></div><div id="gsres">${searchHtml(q)}</div></div></div>`;
  }
  function cmpTray() {
    const c = ui.cmp || []; if (!c.length || ui.cmpOpen || ui.live) return '';
    return `<div class="cmptray" role="region" aria-label="선수 비교"><span class="small">⚖ 비교</span>${c.map(id => `<span class="chip">${esc(P(id) ? P(id).ko : id)} <button class="linkbtn" data-act="cmpDel" data-a="${id}" aria-label="제외">✕</button></span>`).join('')}<span class="sp"></span><button class="sm primary" data-act="cmpOpen" ${c.length >= 2 ? '' : 'disabled'}>${c.length >= 2 ? '비교 보기' : '1명 더 추가'}</button><button class="sm" data-act="cmpClear">비우기</button></div>`;
  }
  function cmpSheet() {
    if (!ui.cmpOpen) return ''; const r = L.compareRows((ui.cmp || []).filter(id => P(id))); if (!r) { ui.cmpOpen = false; return ''; }
    let grp = '', body = '';
    for (const row of r.rows) { if (row.group !== grp) { grp = row.group; body += `<tr class="grp"><th colspan="${r.cols.length + 1}">${grp}</th></tr>`; } body += `<tr><th class="l">${row.label}</th>${row.vals.map((v, i) => `<td class="${row.best === i ? 'best' : ''}">${v.txt}</td>`).join('')}</tr>`; }
    return `<div class="sheet-bg" data-act="cmpClose"><div class="sheet cmp" data-stop="1" role="dialog" aria-label="선수 비교"><div class="grabber"></div><div class="row"><h2 style="margin:0">선수 비교</h2><span class="sp"></span><button class="sm" data-act="cmpClear">비우기</button><button class="sm" data-act="cmpClose">닫기</button></div>
      <div class="tablewrap"><table class="cmpt"><thead><tr><th></th>${r.cols.map(c => `<th><button class="linkbtn" data-act="cmpPlayer" data-a="${c.id}"><b>${esc(c.name)}</b></button><div class="small muted">${c.team === 'FA' ? 'FA' : KO[c.team] || ''} · ${c.pos} · ${c.age}세</div><button class="sm" data-act="cmpDel" data-a="${c.id}">제외</button></th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>
      <p class="help">굵게 표시된 값이 가장 좋은 쪽입니다(동률은 표시 안 함). ${r.mixed ? '투수와 타자를 섞으면 공통 항목만 비교합니다. ' : ''}${r.cols.some(c => c.hidden) ? '스카우트로 확정되지 않은 외국인은 OVR이 추정치이고 세부 능력은 비공개입니다.' : ''}</p></div></div>`;
  }
  /* 확정 전 요약: 돈·전력·로스터가 바뀌는 결정은 변경 내용을 보여 주고 확정한다 */
  const askConfirm = cfg => { ui.cf = cfg; render(); };
  function confirmSheet() {
    const c = ui.cf; if (!c) return '';
    return `<div class="sheet-bg" data-act="cfClose"><div class="sheet" data-stop="1" role="dialog" aria-label="${esc(c.title)} 확인"><div class="grabber"></div><h2>${esc(c.title)}</h2><div class="small muted">확정하기 전에 변경 내용을 확인하세요.</div>
      <table class="cf"><tbody>${c.rows.map(([k, v, cls]) => `<tr><th class="l">${esc(k)}</th><td class="${cls || ''}">${v}</td></tr>`).join('')}</tbody></table>${(c.notes || []).map(n => `<p class="help ${n.cls || ''}">${n.t}</p>`).join('')}
      <div class="row"><button class="primary big" data-act="cfDo" ${c.disabled ? 'disabled' : ''}>${esc(c.ok || '확정')}</button><button class="big" data-act="cfClose">취소</button></div></div></div>`;
  }
  const plist = ids => ids.map(id => { const p = P(id); return p ? `${esc(p.ko)} <span class="muted small">(${pos(p)} ${L.ovr(p)} · ${money(p.contract.salary)})</span>` : ''; }).join('<br>');
  function confirmTrade() {
    const T = ui.trade, isPk = id => !!(L.isPickTok && L.isPickTok(id)), okId = (id, t) => isPk(id) ? L.pickValid(id, t) : P(id) && P(id).team === t;
    const give = [...T.give].filter(id => okId(id, U())), get = [...T.get].filter(id => okId(id, T.team)), ev = L.evaluateTrade(T.team, give, get), gP = give.filter(id => !isPk(id)), tP = get.filter(id => !isPk(id)), gK = give.filter(isPk), tK = get.filter(isPk);
    const sal = ids => ids.reduce((a, id) => a + P(id).contract.salary, 0), n0 = L.S.teams[U()].ids.length, act = gP.filter(id => P(id).active).length, d = sal(tP) - sal(gP), n1 = n0 - gP.length + tP.length;
    askConfirm({ title: `${KO[T.team]}와 트레이드`, ok: '트레이드 실행', disabled: !(ev && ev.ok) || n1 < 44 || n1 > 130,
      rows: [['보내는 선수', plist(gP) || '-'], ['받는 선수', plist(tP) || '-'], ...(gK.length ? [['보내는 지명권', gK.map(x => esc(L._tiName(x))).join('<br>')]] : []), ...(tK.length ? [['받는 지명권', tK.map(x => esc(L._tiName(x))).join('<br>')]] : []), ['연봉 합계 변화', `${sal(gP).toFixed(1)}억 → ${sal(tP).toFixed(1)}억 (<b class="${d > 0 ? 'neg' : 'pos'}">${d >= 0 ? '+' : ''}${d.toFixed(1)}억</b>)`], ['1군에서 빠지는 선수', `${act}명`], ['로스터 인원', `${n0}명 → <b class="${n1 < 44 || n1 > 130 ? 'neg' : ''}">${n1}명</b> (44~130명)`], ...(L.ttDeal && L.ttDeal() && L.ttDeal().cash ? [['현금 지급', `<b class="neg">${L.ttDeal().cash.toFixed(1)}억</b> (올해 구단 비용으로 반영)`]] : []), ['상대가 받는 가치', ev && ev.ok ? `${ev.vGive} (요구 ${ev.need})` : '-']],
      notes: [{ t: '영입한 선수는 2군으로 들어옵니다. 1군 등록은 직접 하세요. 확정하면 되돌릴 수 없습니다(실행 직전 상태는 되돌리기 ↶ 로 복구할 수 있습니다).' }, ...(n1 < 44 || n1 > 130 ? [{ t: '로스터 인원이 한도를 벗어나 실행할 수 없습니다.', cls: 'neg' }] : [])],
      run: () => A.doTradeNow() });
  }
  function confirmRelease(a) {
    const p = P(a), c = L.releaseCost(a), n = L.S.teams[U()].ids.length, blocked = n <= 44;
    askConfirm({ title: `${p.ko} 방출`, ok: '방출 확정', disabled: blocked,
      rows: [['선수', `${esc(p.ko)} <span class="muted small">(${pos(p)} ${p.age}세 · OVR ${L.ovr(p)} · ${money(p.contract.salary)} · 잔여 ${p.contract.years}년)</span>`], ['위약금 합계', `<b>${c.total.toFixed(1)}억</b>`], ['올해 비용 반영', `${c.thisYear.toFixed(1)}억`], ...(c.rec.length > 1 ? [['연도별', c.rec.map(x => `${x.year}년 ${x.amt.toFixed(1)}억`).join(' · ')]] : []), ['이사회 신뢰도', c.trust < 0 ? `<b class="neg">${c.trust}</b>` : '변화 없음'], ['방출 후 로스터', `${n}명 → ${n - 1}명 (최소 44명)`]],
      notes: [...(c.core ? [{ t: '오랜 핵심 선수 방출로 팬·선수단 반응이 좋지 않습니다.', cls: 'neg' }] : []), ...(blocked ? [{ t: '보유 선수가 최소 44명이라 방출할 수 없습니다.', cls: 'neg' }] : []), { t: '방출은 되돌릴 수 없습니다. 위약금은 올해와 남은 계약 연도에 나뉘어 반영됩니다.' }],
      run: () => A.releaseNow(a) });
  }
  function confirmFA(a) {
    const q = k => $(`[data-sel="${k}"][data-a="${a}"]`), y = q('fayears'), sal = q('fasal'), bon = q('fabonus'), p = P(a), t = U();
    if (!(y && sal) || p.foreign) { A.signFADo(a); return; }
    const offer = { years: +y.value, salary: +sal.value, bonus: bon ? +bon.value : 0 }, ev = L.faEvaluate(p, offer, t);
    if (!ev.ok) { A.signFADo(a); return; }   // 조건이 맞지 않으면 기존 안내(토스트)를 그대로 보여 준다
    const comp = L.faCompCost(p, t), cost = ev.sal + ev.bon / ev.y + comp, room = L.faRoom(t), left = room - cost, n = L.S.teams[t].ids.length;
    askConfirm({ title: `${p.ko} FA 영입`, ok: left < 0 ? '이사회 설득으로 진행' : '계약 확정',
      rows: [['선수', `${esc(p.ko)} <span class="muted small">(${pos(p)} ${p.age}세 · OVR ${L.ovr(p)})</span>`], ['계약', `${ev.y}년 · 연봉 ${ev.sal.toFixed(1)}억${ev.bon ? ` · 계약금 ${ev.bon.toFixed(1)}억` : ''}`], ['총액', `${(ev.per * ev.y).toFixed(1)}억 (연 평균 ${ev.per.toFixed(1)}억)`], ...(comp ? [['FA 보상금(올해)', `${comp.toFixed(1)}억`]] : []), ['올해 부담', `${cost.toFixed(1)}억`], ['FA 여유자금', `${room.toFixed(1)}억 → <b class="${left < 0 ? 'neg' : ''}">${left.toFixed(1)}억</b>`], ['로스터 인원', `${n}명 → ${n + 1}명`]],
      notes: [{ t: left < 0 ? '여유자금이 부족합니다. 진행하면 이사회 설득 절차(성공 확률, 신뢰도 영향)가 이어집니다.' : '영입한 선수는 2군에 등록됩니다.', cls: left < 0 ? 'neg' : '' }], run: () => A.signFADo(a) });
  }
  function screenDesk() {
    const d = L.deskInfo(), S = L.S, sev = { 3: 'bad', 2: 'warn', 1: '' };
    const todo = d.todo.length ? d.todo.map(x => `<div class="row small" style="flex-wrap:nowrap"><span class="chip ${sev[x.sev] || ''}">${x.sev >= 3 ? '긴급' : x.sev === 2 ? '중요' : '확인'}</span><span style="flex:1;min-width:0">${esc(x.text)}</span><button class="sm" data-act="${x.act}" ${x.a !== undefined ? `data-a="${esc(x.a)}"` : ''}>열기</button></div>`).join('') : '<div class="small muted">지금 처리할 일이 없습니다.</div>';
    const dl = d.deadlines.length ? d.deadlines.map(x => `<span class="chip ${x.days <= 5 ? 'warn' : ''}">${esc(x.label)} D-${Math.max(0, x.days)}</span>`).join('') : '<span class="small muted">임박한 마감이 없습니다.</span>';
    const prow = (p, extra) => `<div class="drow small"><button class="linkbtn" data-act="player" data-a="${p.id}"><b>${esc(p.ko)}</b></button><span class="muted">${pos(p)} · ${p.age}세</span>${ovrChip(L.ovr(p))}<span class="dx">${extra}</span></div>`;
    const fo = d.foreign, tiles = [['roster', '로스터'], ['lineup', '라인업'], ['pitching', '투수진'], ['train', '훈련'], ['market', '이적시장'], ['finance', '재정'], ['scout', '스카우팅'], ['story', '스토리']];
    return `<div class="card"><div class="row"><h2 style="margin:0">프런트 데스크</h2><span class="sp"></span><button class="sm" data-act="searchOpen">🔍 검색</button></div><div class="small muted" style="margin-top:4px">지금 처리할 일, 임박한 마감, 선수단·계약·재정 점검을 한 화면에서 봅니다. 읽기 전용이며 항목의 [열기]로 해당 화면에서 처리합니다.</div></div>
      <div class="card"><h2>처리할 일 <span class="chip ${d.todo.length ? 'warn' : ''}">${d.todo.length}</span><button class="copen" data-act="ibCat" data-a="todo">수신함에서 보기 →</button></h2><div class="small muted">처리할 일은 수신함의 '할 일'에 편지로 모았습니다.</div><div class="chips" style="margin-top:8px">${dl}</div></div>
      <div class="grid"><div class="card"><h2>선수단 점검</h2>
        <div class="small"><b>부상자 ${d.inj.length}명</b></div>${d.inj.slice(0, 5).map(x => prow(x.p, `복귀 ${esc(x.ret)} (${x.left}일)`)).join('') || '<div class="small muted">없음</div>'}
        <div class="row small" style="margin-top:8px"><b>지친 투수 ${d.tired.length}명</b><span class="sp"></span><button class="sm" data-act="go" data-a="medical">의료센터 ›</button></div>
        <div class="row small" style="margin-top:6px"><b>2군 콜업 추천 ${d.farm.length}건</b><span class="sp"></span><button class="sm" data-act="go" data-a="farm">퓨처스 ›</button></div></div>
      <div class="card"><h2>계약·재정</h2>${d.fin ? `<div class="kpis"><div class="kpi"><div class="l">FA 여유자금</div><div class="v">${d.fin.room.toFixed(1)}억</div></div><div class="kpi"><div class="l">선수단 보수</div><div class="v">${d.fin.pay.toFixed(1)}억</div></div></div>` : ''}<div class="small muted" style="margin-top:4px">${esc(cbtText(U()))}</div>
        <div class="small" style="margin-top:8px"><b>올해 FA 자격 선수 ${d.faElig.length}명</b></div>${d.faElig.slice(0, 5).map(x => prow(x.p, `${x.grade ? x.grade + '등급 · ' : ''}${money(x.sal)}`)).join('') || '<div class="small muted">없음</div>'}
        <div class="small" style="margin-top:8px"><b>외국인</b> 일반 ${fo.gen}/3 · 아시아쿼터 ${fo.aq}/1${fo.room !== null ? ` · 합산 상한 여유 ${fo.room.toFixed(1)}억` : ''}${fo.swap ? ` · 시즌 중 교체 ${fo.swap.n}/${fo.swap.max}회` : ''}</div>
        <div class="small" style="margin-top:8px"><b>스카우팅</b> 스카우트 ${d.scouts}명 · 관심 후보 ${d.watch}명</div></div></div>
      <div class="card"><h2>바로가기</h2><div class="chips wrap">${tiles.map(([k, t]) => `<button class="sm" data-act="go" data-a="${k}">${t}</button>`).join('')}<button class="sm" data-act="searchOpen">🔍 검색</button>${(ui.cmp || []).length ? `<button class="sm" data-act="cmpOpen" ${(ui.cmp || []).length >= 2 ? '' : 'disabled'}>⚖ 비교(${ui.cmp.length})</button>` : ''}</div></div>`;
  }
  /* ---------------- 연말 성장 공개 · 유망주 성장 서사 ---------------- */
  const GTAG = { 급성장: 'in', 성장: 'in', 유지: '', 하락: 'warn', 급락: 'bad' };
  function growthBanner() {
    const gr = L.growthReveal(); if (!gr || !gr.list.length) return ''; const s = gr.summary, seen = (ui.grSeen || {})[gr.year];
    return `<div class="card growthbn ${seen ? '' : 'new'}"><div class="row"><h2 style="margin:0">🌱 ${gr.year} 시즌 성장 공개</h2><span class="sp"></span><button class="sm primary" data-act="grOpen" ${gr.reveal.length ? '' : 'disabled'}>${seen ? '다시 보기' : '공개 시작'}</button><button class="sm" data-act="grSum">요약</button></div>
      <div class="small muted" style="margin-top:4px">내 선수 ${s.n}명: <b class="pos">상승 ${s.up}</b> · <b class="neg">하락 ${s.down}</b> · 유지 ${s.same} · 평균 ${s.avg >= 0 ? '+' : ''}${s.avg}${s.best ? ` · 최고 ${esc(s.best.name)} +${s.best.d}` : ''}${s.worst && s.worst.d < 0 ? ` · 최대 하락 ${esc(s.worst.name)} ${s.worst.d}` : ''}</div></div>`;
  }
  function growthSheet() {
    const g = ui.gr; if (!g || !L) return ''; const gr = L.growthReveal(); if (!gr) { ui.gr = null; return ''; }
    const close = '<button class="sm" data-act="grClose">닫기</button>';
    if (g.sum) {
      const s = gr.summary, row = x => `<div class="row small" style="flex-wrap:nowrap"><button class="linkbtn" data-act="grPlayer" data-a="${x.id}"><b>${esc(x.name)}</b></button><span class="muted">${x.a1}세 · ${x.pos}</span><span class="sp"></span><span>${x.o0} → <b>${x.o1}</b></span><span class="chip ${GTAG[x.tag]}">${x.d >= 0 ? '+' : ''}${x.d} ${x.tag}</span></div>`;
      const pros = gr.list.filter(x => x.prospect).sort((a, b) => b.d - a.d).slice(0, 6), ups = gr.list.slice().sort((a, b) => b.d - a.d).slice(0, 5), dns = gr.list.filter(x => x.d < 0).sort((a, b) => a.d - b.d).slice(0, 5);
      return `<div class="sheet-bg" data-act="grClose"><div class="sheet" data-stop="1" role="dialog" aria-label="성장 요약"><div class="grabber"></div><div class="row"><h2 style="margin:0">${gr.year} 성장 요약</h2><span class="sp"></span>${gr.reveal.length ? '<button class="sm" data-act="grOpen">처음부터 공개</button>' : ''}${close}</div>
        <div class="kpis" style="margin-top:8px"><div class="kpi"><div class="l">상승</div><div class="v pos">${s.up}</div></div><div class="kpi"><div class="l">하락</div><div class="v neg">${s.down}</div></div><div class="kpi"><div class="l">평균 변화</div><div class="v">${s.avg >= 0 ? '+' : ''}${s.avg}</div></div></div>
        <div class="small" style="margin-top:8px"><b>가장 많이 오른 선수</b></div>${ups.map(row).join('')}${dns.length ? `<div class="small" style="margin-top:8px"><b>가장 많이 내려간 선수</b></div>${dns.map(row).join('')}` : ''}${pros.length ? `<div class="small" style="margin-top:8px"><b>유망주(24세 이하)</b></div>${pros.map(row).join('')}` : ''}
        <p class="help">성장·노화는 시즌 종료 때 이미 확정된 결과를 보여 주는 연출입니다(공개 순서·연출은 결과에 영향이 없습니다).</p></div></div>`;
    }
    const n = gr.reveal.length; if (!n) { ui.gr = null; return ''; } const i = Math.min(g.i, n - 1), x = gr.reveal[i], shown = g.shown;
    const subs = x.s0 ? Object.keys(x.s1).map(k => { const a = x.s0[k], b = x.s1[k], dd = b - a; return `<div class="grow"><span class="k">${k}</span><div class="gbar"><i class="ghost" style="width:${(a - 20) / 60 * 100}%"></i><i class="now ${dd > 0 ? 'up' : dd < 0 ? 'dn' : ''}" data-to="${(b - 20) / 60 * 100}" style="width:${shown ? (a - 20) / 60 * 100 : 0}%"></i></div><b class="num ${dd > 0 ? 'pos' : dd < 0 ? 'neg' : ''}">${shown ? b : '?'}${shown && dd ? ` <span class="small">${dd > 0 ? '▲' : '▼'}${Math.abs(dd)}</span>` : ''}</b></div>`; }).join('') : '<div class="small muted">세부 능력 변화 기록이 없는 저장 파일입니다.</div>';
    return `<div class="sheet-bg" data-act="grClose"><div class="sheet growth" data-stop="1" role="dialog" aria-label="성장 공개"><div class="grabber"></div><div class="row"><span class="small muted">${i + 1} / ${n}</span><div class="gdots">${gr.reveal.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'cur' : ''}"></i>`).join('')}</div><span class="sp"></span><button class="sm" data-act="grSum">요약으로</button>${close}</div>
      <div class="gcard ${shown ? 'on ' + (x.d > 0 ? 'up' : x.d < 0 ? 'dn' : '') : ''}"><div class="small muted">${x.a0}세 → ${x.a1}세 · ${esc(x.pos)}${x.prospect ? ' · ★ 유망주' : ''}</div><h2 style="margin:2px 0">${esc(x.name)}</h2>
        <div class="gnum">${shown ? `<span class="o0">${x.o0}</span><span class="arrow">→</span><b class="o1 ${x.d > 0 ? 'pos' : x.d < 0 ? 'neg' : ''}">${x.o1}</b><span class="chip ${GTAG[x.tag]} gtag">${x.d >= 0 ? '+' : ''}${x.d} ${x.tag}</span>` : `<span class="o0">${x.o0}</span><span class="arrow">→</span><b class="o1">??</b>`}</div>
        <div class="chips">${x.factors.map(f => `<span class="chip">${esc(f)}</span>`).join('')}</div><div class="gsubs">${subs}</div></div>
      <div class="row" style="margin-top:10px">${i > 0 ? '<button class="big" data-act="grPrev">◀ 이전</button>' : ''}${shown ? `<button class="primary big" data-act="grNext">${i < n - 1 ? '다음 선수 ▶' : '요약 보기'}</button>` : '<button class="primary big" data-act="grShow">결과 공개</button>'}</div>
      <p class="help">변화가 작은 선수부터, 가장 큰 변화가 마지막입니다(|변화| 2 이상 최대 15명). 요인은 확인된 사실(나이대·출전 비중·개별 훈련 일수)이며 기여도를 계산한 값이 아닙니다.</p></div></div>`;
  }
  const spark = pts => { const v = pts.map(p => p.o), lo = Math.min(...v), hi = Math.max(...v), w = 90, h = 26, xs = i => (pts.length === 1 ? w / 2 : 4 + i * (w - 8) / (pts.length - 1)), ys = o => (hi === lo ? h / 2 : h - 4 - (o - lo) / (hi - lo) * (h - 8)); return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="OVR 추이 ${v.join(' → ')}"><polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${pts.map((p, i) => `${xs(i).toFixed(1)},${ys(p.o).toFixed(1)}`).join(' ')}"/>${pts.map((p, i) => `<circle cx="${xs(i).toFixed(1)}" cy="${ys(p.o).toFixed(1)}" r="2.2" fill="var(--accent)"/>`).join('')}</svg>`; };
  function prospectRowNote(n) { return `<div class="prow"><div class="row" style="flex-wrap:nowrap"><button class="linkbtn" data-act="player" data-a="${n.id}" style="white-space:nowrap;flex:none"><b>${esc(n.name)}</b></button><span class="muted small">${n.pos} · ${n.age}세 · ${n.active ? '1군' : '2군'}</span>${ovrChip(n.ovr)}<span class="sp"></span>${spark(n.spark)}</div><div class="small">${esc(n.line)}</div>${n.facts.length ? `<div class="small muted">${n.facts.map(esc).join(' · ')}</div>` : ''}</div>`; }
  function pipelineCard() {   /* 육성 파이프라인 다이아몬드(depth.js pipeline): 자리별 현재 주전 + 24세 이하 유망주와 1군 예상 연도 */
    if (!L.pipeline) return ''; let P; try { P = L.pipeline(); } catch (e) { return ''; } if (!P.n) return '';
    const LV = { good: '여유', avg: '보통', weak: '약함', gap: '공백' }, POSXY = { CF: [50, 4], LF: [17, 17], RF: [83, 17], SS: [33, 37], '2B': [67, 37], '3B': [17, 57], '1B': [83, 57], C: [50, 74] };
    const yr = e => e.now ? '<span class="chip in">1군</span>' : e.Y === null ? '<span class="chip">4년+</span>' : `<span class="chip ${e.Y === P.Y0 ? 'in' : ''}">${e.Y === P.Y0 ? '올해' : "'" + String(e.Y).slice(2)}</span>`;
    const node = x => { const top = x.list.slice(0, 3), more = x.list.length - top.length;
      return `<div class="pnhd"><b>${esc(x.ko)}</b> <span class="plv ${x.lvl}" title="3년 안 가장 약한 해의 리그 대비 수준">${LV[x.lvl] || ''}</span></div><div class="small muted pncur">${x.cur.length ? x.cur.map(p => esc(p.ko)).join('·') : '주전 없음'}</div>`
        + (top.length ? top.map(e => `<div class="pnrow" data-act="player" data-a="${e.id}" title="${esc(`${e.ko} ${e.age}세 · OVR ${e.o} → 스카우트 추정 상한 ${e.c === null ? '-' : Math.max(e.o, Math.round(e.c))}${e.o3 !== null ? ` · 3년 뒤 전망 ${Math.round(e.o3)}` : ''}${e.r ? ` · 처음 ${e.r} 진입 예상` : ''}${e.mil ? ' · 군 복무 중' : ''}`)}"><span>${esc(e.ko)}${e.mil ? '🎖' : ''} <span class="muted">${e.o}${e.c !== null && Math.round(e.c) > e.o ? '→' + Math.round(e.c) : ''}</span></span>${yr(e)}</div>`).join('') : '<div class="small muted">유망주 없음</div>')
        + (more > 0 ? `<div class="small muted">+${more}명</div>` : ''); };
    const field = Object.keys(POSXY).map(k => `<div class="pnode lv-${P.slots[k].lvl}" style="left:${POSXY[k][0]}%;top:${POSXY[k][1]}%">${node(P.slots[k])}</div>`).join('');
    return `<div class="card"><div class="row"><h2 style="margin:0">육성 파이프라인</h2><span class="sp"></span><span class="small muted">24세 이하 ${P.n}명 · 1군 예상 연도</span></div>
      <div class="small muted" style="margin-top:4px">자리마다 현재 주전과 뒤를 이을 유망주입니다. 연도는 지금 OVR과 스카우트 추정 상한으로 만든 3년 뎁스 전망에서 처음 주전·백업(투수는 선발 5·불펜 7)에 드는 해이며, 실제 성장과 다를 수 있습니다.</div>
      <div class="pdia">${field}</div><div class="pdia2">${['SP', 'RP'].map(k => `<div class="pnode lv-${P.slots[k].lvl}">${node(P.slots[k])}</div>`).join('')}</div></div>`;
  }
  function prospectCard() {
    const ns = L.prospectNotes(6); if (!ns.length) return '';
    return `<div class="card"><div class="row"><h2 style="margin:0">유망주 노트</h2><span class="sp"></span><span class="small muted">24세 이하 · OVR 순</span></div><div class="small muted" style="margin:4px 0">입단 경로, OVR 추이, 1군 출전 같은 확인된 기록으로 정리합니다. 숨은 잠재력(정점)은 알 수 없으며 표시하지 않습니다.</div>${ns.map(prospectRowNote).join('')}</div>`;
  }
  /* ---------------- 구단 투자 센터 ---------------- */
  /* 투자 성과(이번 시즌): '투자하지 않았다면'과 비교한 효과 — 정확한 값과 추정을 구분해 표시 */
  function investReportCard() {
    const rows = L.investReport ? L.investReport() : null; if (!rows || !rows.length) return '';
    return `<div class="card invrep"><div class="row"><h2 style="margin:0">투자 성과 · ${L.S.year} 시즌</h2><span class="sp"></span><span class="small muted">투자하지 않았다면과 비교</span></div>
      <div class="invrg">${rows.map(r => `<div class="invr"><div class="small muted">${r.icon} ${esc(r.n)}</div><div class="v">${esc(r.main)}</div><div class="small muted">${esc(r.sub)}</div></div>`).join('')}</div>
      ${moreTip('의무 센터의 복귀 단축, 훈련·육성 시설의 연말 성장(같은 난수로 투자 효과만 뺀 계산), 팬 경험의 관중, 좌석·MD 시설의 수입(시설 효과만 뺀 재정 예측과의 차이), 스카우팅 센터의 추가 관찰 건수는 정확한 값입니다. 무작위 부상 예방 건수는 발생 확률 감소에서 계산한 기대값(추정)입니다.')}</div>`;
  }
  /* 착공의 기회비용: 올해 손익 → 시즌 말 이사회 신뢰도 → 내년 FA 여유자금 */
  function invImpactHtml(k) {
    const m = L.investImpact ? L.investImpact(k) : null; if (!m) return '';
    const dT = m.trust1 - m.trust0, sg = v => (v >= 0 ? '+' : '') + v;
    return `<div class="small invimp">착공하면 약정 예산 여유 ${sg(m.room0)} → <b class="${m.room1 < 0 ? 'neg' : ''}">${sg(m.room1)}억</b>${dT ? ` · 약정 초과로 시즌 말 재정 평가 ${sg(dT)} → <b class="neg">내년 FA 여유자금 약 ${sg(m.fa)}억</b>` : ' · 신뢰도·내년 FA 여유자금 영향 없음'} · 완공 뒤 유지비 연 ${m.upkeep}억</div>`;
  }
  function screenInvest() {
    const S = L.S, t = U(), rows = L.investRows(), budget = L.investBudget(), spent = L.investSpent(), left = Math.round((budget - spent) * 10) / 10, up = L.investUpkeep(), I = S.invest, pv = L.finReady() ? L.finPreview(t) : null;
    const dots = (lv, pend, mx) => Array.from({ length: mx || 3 }, (_, j) => j + 1).map(i => `<i class="ldot ${i <= lv ? 'on' : i === pend ? 'pend' : ''}"></i>`).join('');
    const card = r => `<div class="card inv"><div class="row" style="flex-wrap:nowrap"><div class="invic">${r.icon}</div><div style="flex:1;min-width:0"><div class="row" style="gap:8px"><h3 style="margin:0">${esc(r.n)}</h3><span class="ldots" aria-label="${r.lv}단계">${dots(r.lv, r.pend, r.max)}</span>${r.pend ? `<span class="chip warn">${r.pend}단계 공사 중${r.inst && r.inst.left > 0 ? ` · 분할금 ${r.inst.left}회 남음` : ''}</span>` : ''}</div><div class="small muted">${esc(r.desc)}</div></div></div>
      ${r.lock ? `<div class="small neg" style="margin-top:6px">🔒 ${esc(r.lock)}</div>` : ''}${r.cond !== null && r.cond < 100 ? `<div class="small" style="margin-top:6px"><span class="chip ${r.cond < 60 ? 'warn' : ''}">시설 상태 ${r.cond}</span> 효과 ×${(0.5 + 0.5 * r.cond / 100).toFixed(2)} <button class="sm" data-act="investRepair" data-a="${r.key}">보수 ${r.repair}억</button></div>` : ''}${r.specs ? `<div class="row small" style="margin-top:6px;gap:6px;flex-wrap:wrap"><b>특화</b>${Object.keys(r.specs).map(sp => `<button class="sm ${r.spec === sp ? 'primary' : ''}" data-act="investSpec" data-a="${r.key}|${sp}" title="고른 쪽 효과 ×1.3, 반대쪽 ×0.8${r.spec && r.spec !== sp ? ' · 전환 비용 ' + L.investSpecCost(r.key) + '억' : ''}">${esc(r.specs[sp])}</button>`).join('')}${r.spec ? '' : '<span class="muted">3단계 이상 — 갈래를 고르면 한쪽 효과 ×1.3, 반대쪽 ×0.8(처음 선택 무료)</span>'}</div>` : ''}
      <div class="small" style="margin-top:6px">현재 효과: <b>${esc(r.effNow)}</b>${r.pend ? ` → 개막 후 <b>${esc(L.investProjects()[r.key].eff[r.pend])}</b>` : ''}${r.key === 'farm' && r.lv ? ` <span class="chip">도달률 ${Math.round(L.investRamp('farm') * 100)}%</span>` : ''}</div>
      ${r.canBuy ? `<div class="small" style="margin-top:4px">다음 단계: <b>${esc(r.effNext)}</b> · 비용 <b>${r.cost}억</b>${r.marg && r.marg.years > 1 ? ` <span class="muted">(${r.marg.years}시즌 분할 · 연 ${r.marg.per}억)</span>` : ''}${(r.marg ? r.marg.per : r.cost) > left + 1e-9 ? ' <span class="neg">(올해 예산 부족)</span>' : ''}</div>${r.marg ? `<div class="small muted">한계 효용: 이번 단계 +${r.marg.delta}${esc(r.marg.unit)} · 1억당 ${r.marg.perEok}</div>` : ''}${['fan', 'seat', 'md'].includes(r.key) ? `<div class="small muted">${L.investEstimate(r.key, r.lv + 1)}</div>` : ''}${invImpactHtml(r.key)}` : (r.pend ? `<div class="small muted">${r.inst && r.inst.left > 0 ? `남은 분할금을 다음 ${r.inst.left}번의 개막 때 연 ${r.inst.per}억씩 내고, 그다음 개막 때 완공됩니다.` : '다음 시즌 개막 때 완공되어 효과가 시작됩니다.'}</div>` : '<div class="small muted">최고 단계입니다.</div>')}
      <div class="row" style="margin-top:8px"><button class="primary" data-act="investAsk" data-a="${r.key}" ${r.canBuy && !r.lock && (r.marg ? r.marg.per : r.cost) <= left + 1e-9 ? '' : 'disabled'}>${r.pend ? '공사 중' : r.lv >= r.max ? '최고 단계' : (r.lv + 1) + '단계 착공'}</button><span class="small muted">누적 투자 ${r.paid}억</span></div></div>`;
    return `<div class="card"><div class="row"><h2 style="margin:0">구단 투자 센터</h2><span class="sp"></span><span class="small muted">장기 시설 투자 · 효과는 다음 시즌 개막부터</span></div>
      <div class="small muted" style="margin:4px 0">시설에 투자하면 몇 시즌에 걸쳐 훈련·부상·스카우팅·육성에 보정이 붙고, 수익형 시설 3개(관중·객단가·사업 수입)는 구단 상황에 따라 회수 기간이 달라집니다. 비용은 올해 구단 손익(목표·이사회 평가)에 반영되고, 선수단 예산(FA 여유자금)과 경쟁균형세는 직접 바뀌지 않습니다. <b>투자하지 않으면 아무 것도 달라지지 않습니다.</b></div>
      <div class="kpis"><div class="kpi"><div class="l">올해 투자 예산</div><div class="v">${left.toFixed(1)}억</div><div class="small muted">총 ${budget.toFixed(1)}억 · 사용 ${spent.toFixed(1)}억</div></div><div class="kpi"><div class="l">연 유지비</div><div class="v">${up.toFixed(1)}억</div><div class="small muted">완공 시설 투자액의 5%${L.investMode() === 'cut' ? ' · <b class="neg">절반만 납부(노후화)</b>' : ''}</div><div class="row" style="gap:4px;margin-top:4px"><button class="sm ${L.investMode() === 'full' ? 'primary' : ''}" data-act="invMode" data-a="full">전액</button><button class="sm ${L.investMode() === 'cut' ? 'primary' : ''}" data-act="invMode" data-a="cut" title="유지비를 절반만 내면 매 개막 시설 상태 −12(효과 감소), 보수하면 회복">감축</button></div></div>${pv ? `<div class="kpi"><div class="l">손익·예산 약정</div><div class="small muted" style="margin:4px 0">구단 손익과 약정 예산 여유는 재정 화면에서 한 번만 계산해 보여 줍니다.</div><button class="sm" data-act="go" data-a="finance">재정 열기 →</button></div>` : ''}</div></div>
      ${investReportCard()}
      ${opsCard()}
      ${fundCard()}
      ${stadiumCard()}
      <div class="grid">${rows.map(card).join('')}</div>
      ${leagueFacCard()}
      <div class="card"><h2>투자 이력</h2>${I && I.log.length ? I.log.slice(0, 10).map(x => `<div class="small"><span class="muted">${x.ph === 'offseason' || x.ph === 'preseason' ? `${x.y} ${x.ph === 'offseason' ? '오프시즌' : '개막'}` : L.dateStr(x.d)}</span> ${esc(x.text)}</div>`).join('') : '<div class="small muted">투자 이력이 없습니다.</div>'}</div>
      ${investRefCards()}
      <div class="card"><h2>규칙 <span class="chip warn">가정값</span></h2><div class="small muted">프로젝트 8개 × 5단계(체감), 한 번에 한 단계씩 착공. 단계 비용(억): 훈련·의무·스카우팅·육성 6/10/16/24/34, 팬 경험·마케팅 7/12/19/29/41, 좌석·프리미엄석·MD·식음·공연·대관 8/13/20/30/42. <b>특화</b>(3단계부터): 훈련 타격 연구소/피칭 랩, 의무 재활/예방 — 고른 쪽 ×1.3·반대쪽 ×0.8, 바꾸면 3단계 비용의 30%. <b>시너지</b>: 스카우팅·육성 둘 다 3단계 → 육성 ×1.1, 팬 경험·MD 둘 다 3단계 → MD ×1.1. <b>노후화</b>: 유지비를 절반만 내면 매 개막 시설 상태 −12(하한 20), 효과 ×(0.5 + 0.5 × 상태/100), 보수 비용 = 부족한 상태 비율 × 그 시설 누적 비용 × 30%. 대관 수입(연, 1~5단계) 2.2/4.3/6.1/7.6/8.8억 — 구장 대관 수익권이 확인된 구단만 — 뒤 단계일수록 비싸고 효과 증가는 작아집니다. <b>분할 착공</b>: 공사 기간 = 비용 ÷ 12억(올림) 시즌, 분할금을 착공 때와 이후 개막마다 내고 마지막 분할금 다음 개막 때 완공. 연 유지비 = 완공된 단계 비용 합의 5%. 올해 착공(첫 분할금) 합계는 이사회 승인 적자 한도의 80% × 투자 재량 배수 이내. 효과(1~5단계): 훈련 성장 보정 ×1.062/1.109/1.146/1.174/1.195 · 부상 확률 −5.0/−8.7/−11.7/−13.9/−15.6% · 복귀 기간 −6.2/−10.9/−14.6/−17.4/−19.5% · 스카우트 한도 +1/+2/+2/+3/+3, 주간 관찰 3단계부터 +1(5단계 +2) · 성장 출전 보정 +0.050/0.087/0.117/0.139/0.156(완공 후 1·2년차 0%, 3년차 40%, 4년차 70%, 5년차부터 100%) · 기본 관중 +1.2/2.6/4.3/6.3/8.8%(빈 좌석이 있을 때) · 객단가 최대 +1.44/2.96/4.8/6.86/9.24%(좌석 점유율²에 비례), 좌석 −0.4/0.8/1.2/1.6/2.0% · 관중 1인당 사업 수입 = 객단가의 1.0/2.15/3.55/5.27/7.33%. 수익형 시설의 회수 기간은 카드에 지금 관중 기준으로 표시합니다(성적·관중이 바뀌면 달라짐). 새 1~3단계는 이전 3단계 체계의 1~3단계와 효과가 거의 같습니다(기존 저장 그대로 이어짐). 모든 수치는 ⚠ 게임 설정입니다.</div></div>`;
  }
  /* 연간 운영 예산(투자 심화 1-b): 매년 정하는 예산 4개 — 시설 효과의 배수이자 자체 효과 */
  function opsCard() {
    if (!L.opsRows || !L.finReady()) return ''; const rows = L.opsRows(), err = L.opsCheck(), tot = L.opsCost(), b = L.budgetPlan ? L.budgetPlan() : null, f1 = x => (Math.round(x * 10) / 10).toFixed(1);
    const lvName = l => l < 0 ? '감축' : l === 0 ? '기본' : '증액 ' + l;
    const row = r => `<tr><td class="l">${r.icon} ${esc(r.n)}<div class="small muted">${esc(r.eff)}</div></td><td>${err ? `<b>${lvName(r.lv)}</b>` : `<select data-sel="ops|${r.k}" aria-label="${esc(r.n)} 수준">${r.effs.map(e => `<option value="${e.lv}"${e.lv === r.lv ? ' selected' : ''}>${lvName(e.lv)} (${e.cost >= 0 ? '+' : ''}${f1(e.cost)}억)</option>`).join('')}</select>`}</td><td class="${r.cost > 0 ? 'neg' : r.cost < 0 ? 'pos' : ''}">${r.cost >= 0 ? '+' : ''}${f1(r.cost)}억</td></tr>`;
    return `<div class="card"><div class="row"><h2 style="margin:0">연간 운영 예산</h2><span class="sp"></span><span class="small muted">${err ? '시즌 중 고정' : '오프시즌·개막 전 변경 가능'}</span></div>
      <div class="small muted" style="margin:4px 0">시설은 그릇, 운영 예산은 내용물입니다. 매년 수준을 정하며, 증액하면 자체 효과와 함께 관련 시설 효과가 커지고 감축하면 돈을 아끼는 대신 시설 효과도 줄어듭니다.</div>
      <div class="tablewrap"><table><thead><tr><th class="l">예산</th><th>수준</th><th>올해 비용</th></tr></thead><tbody>${rows.map(row).join('')}<tr class="tot"><td class="l">합계</td><td></td><td>${tot >= 0 ? '+' : ''}${f1(tot)}억</td></tr></tbody></table></div>
      ${b ? `<div class="small" style="margin-top:4px">약정 예산 여유 <b class="${b.room >= 0 ? 'pos' : 'neg'}">${b.room >= 0 ? '+' : ''}${f1(b.room)}억</b> (운영 예산 비용 포함 · 재정 화면 '예산 약정과 집행')</div>` : ''}
      ${moreTip('단계당 비용: 트레이닝·의무 / 분석·스카우팅 / 육성 코치진 = 구단 직원급여(2025 감사보고서) × 2.5%, 마케팅·구장 운영 = 작년 매출 × 0.5%. 비용은 그 시즌 행사 비용으로 계상되어 약정 예산의 지출에 들어갑니다. 효과(단계당): 트레이닝·의무 부상 확률·복귀 기간 −5%(감축 +5%), 의무 센터 효과 ×(1+0.15×단계) · 분석·스카우팅 1단계 스카우트 +1, 2단계 +1·주간 관찰 +1, 3단계 +2·관찰 +1(감축 관찰 −1) · 육성 코치진 성장 출전 보정 +0.03, 육성·훈련 시설 효과 ×(1+0.15×단계) · 마케팅 관중 +1.2/+2.0/+2.3%(체감, 빈 좌석이 있을 때)·MD 등 +0.6%/단계, 팬 경험 시설 효과 ×(1+0.15×단계). 감축하면 시설 효과 ×0.7. 기본이면 비용·효과 0. 수치는 모두 ⚠ 게임 설정입니다.')}</div>`;
  }
  /* 자금 조달(로드맵 C) */
  function fundCard() {
    const F = L.fundInfo ? L.fundInfo() : null; if (!F) return ''; const f1 = x => (Math.round(x * 10) / 10).toFixed(1), la = ui.loanAmt || Math.min(F.room, 10), lt = ui.ltAmt || Math.min(F.ltMax, 30), od = !F.ltErr ? L.ltOdds(lt) : null, T = L.fundTerms();
    return `<div class="card"><div class="row"><h2 style="margin:0">자금 조달</h2><span class="sp"></span><span class="chip warn">게임 설정</span></div>
      <div class="small muted" style="margin:4px 0">큰 투자(구장 증설 분담 등)는 한 해 투자 예산으로 감당하기 어렵습니다. 대출이나 이사회 장기 투자 승인으로 그해 약정 예산·투자 예산을 늘릴 수 있지만, 대출은 이후 ${T.yrs}년 원리금으로 예산을 잠식하고 장기 승인은 쓰지 않으면 감점입니다.</div>
      <div class="kpis"><div class="kpi"><div class="l">대출 잔액</div><div class="v">${f1(F.out)}억</div><div class="small muted">올해 원리금 ${f1(F.pay)}억</div></div><div class="kpi"><div class="l">${F.y}시즌 추가 예산</div><div class="v">${f1(F.fundY)}억</div><div class="small muted">대출·장기 승인 몫</div></div>${F.lt ? `<div class="kpi"><div class="l">장기 투자 계획</div><div class="v">${F.lt.y0}~${F.lt.y0 + F.lt.yrs - 1}</div><div class="small muted">해마다 ${f1(F.lt.per)}억 · 올해 집행 ${f1(F.ltUsed)}억${F.lt.miss.length ? ` · 미집행 ${F.lt.miss.join(', ')}` : ''}</div></div>` : ''}</div>
      <div class="setrow"><b class="small">장기 대출</b> <span class="small muted">한 번에 작년 매출의 ${T.loanMax * 100}%, 잔액 ${T.loanCap * 100}%까지 · ${T.yrs}년 원금 균등 상환 · 연 이자 ${T.rate * 100}%</span>
        ${F.err ? `<div class="small muted">${esc(F.err)}</div>` : F.room <= 0 ? '<div class="small muted">대출 한도를 모두 썼습니다.</div>' : `<div class="row" style="gap:6px;margin-top:4px"><label class="small">금액 <input type="number" min="1" max="${F.room}" step="1" value="${la}" data-sel="loanamt" style="width:72px">억</label><span class="small muted">최대 ${F.room}억 · 첫해 원리금 약 ${f1(la / T.yrs + la * T.rate)}억</span><button class="sm primary" data-act="loanTake">대출 받기</button></div>`}</div>
      <div class="setrow"><b class="small">이사회 장기 투자 승인</b> <span class="small muted">${T.ltYrs}시즌 계획 · 작년 매출의 ${T.ltMax * 100}%까지 · 해마다 1/${T.ltYrs}씩 약정 예산에 더함 · 그해 집행이 1/${T.ltYrs}의 ${T.ltUse * 100}% 미만이면 신뢰도 ${T.ltPen}</span>
        ${F.ltErr ? `<div class="small muted">${esc(F.ltErr)}</div>` : `<div class="row" style="gap:6px;margin-top:4px;flex-wrap:wrap"><label class="small">총액 <input type="number" min="1" max="${F.ltMax}" step="1" value="${lt}" data-sel="ltamt" style="width:72px">억</label><span class="small">승인 확률 <b>${Math.round(od.p * 100)}%</b></span><button class="sm primary" data-act="ltAsk">승인 요청</button></div><div class="small muted">${esc(od.why.join(' · '))} · 부결 시 신뢰도 −1</div>`}</div></div>`;
  }
  /* 구장(로드맵 S1~S5) */
  function stadiumCard() {
    const I = L.stadInfo ? L.stadInfo() : null; if (!I) return ''; const r = I.ref || {}, f1 = x => (Math.round(x * 10) / 10).toFixed(1), seats = ui.stSeats || 2000, share = ui.stShare || 0.25, c = L.stadCost(seats, share), od = I.block ? null : L.stadOdds(seats, share), R = I.rights;
    const stChip = r.status ? `<span class="chip ${r.status === '보도확인' ? 'in' : 'warn'}">${esc(r.status)}</span>` : '';
    return `<div class="card"><div class="row"><h2 style="margin:0">구장</h2><span class="sp"></span>${stChip}</div>
      <div class="small" style="margin:4px 0"><b>${esc(r.park || '')}</b> · 소유 ${esc(r.owner || '-')}${r.op ? ` · ${esc(r.op)}` : ''}${r.burden ? ` · 구단 부담 ${r.burden}억${r.total ? `/총 ${r.total}억` : ''}` : ''}${r.name ? `<br><span class="muted">명칭: ${esc(r.name)}</span>` : ''}${r.plan ? `<br><span class="muted">계획: ${esc(r.plan)}</span>` : ''}</div>
      <div class="kpis"><div class="kpi"><div class="l">좌석</div><div class="v">${I.cap.toLocaleString()}</div><div class="small muted">${I.add ? `증설 +${I.add.toLocaleString()}석 · ` : ''}${I.sched.map(([y, v]) => `${y}년 ${v.toLocaleString()}석`).join(', ') || '예정 변화 없음'}</div></div><div class="kpi"><div class="l">평균 관중 · 점유율</div><div class="v">${I.att.toLocaleString()}</div><div class="small muted">${Math.round(I.occ * 100)}%</div></div><div class="kpi"><div class="l">잠재 수요</div><div class="v">${I.dem.toLocaleString()}</div><div class="small muted">좌석 제한이 없을 때의 기대 관중(추정)</div></div></div>
      <div class="setrow"><b class="small">좌석 증설(지자체 협의)</b>
        ${I.proj ? `<div class="small">공사 중: +${I.proj.seats.toLocaleString()}석 · 구단 분담 ${I.proj.share * 100}% ${f1(I.proj.club)}억(연 ${f1(I.proj.per)}억, 남은 분할 ${I.proj.left}회) · ${I.proj.open}년 개막 완공 · 공사 중 좌석 −5%</div>` : I.block ? `<div class="small muted">${esc(I.block)}</div>` : `<div class="row" style="gap:6px;margin-top:4px;flex-wrap:wrap"><select data-sel="stseats" aria-label="증설 규모">${I.sizes.map(v => `<option value="${v}" ${v === seats ? 'selected' : ''}>+${v.toLocaleString()}석(공사 ${v >= 4000 ? 2 : 1}시즌)</option>`).join('')}</select><select data-sel="stshare" aria-label="구단 분담">${I.shares.map(v => `<option value="${v}" ${v === share ? 'selected' : ''}>구단 분담 ${v * 100}%</option>`).join('')}</select><span class="small">총 ${f1(c.total)}억 · 구단 <b>${f1(c.club)}억</b>(연 ${f1(c.club / c.build)}억) · 승인 확률 <b>${Math.round(od.p * 100)}%</b></span><button class="sm primary" data-act="stadAsk">협의 요청</button></div><div class="small muted">${esc(od.why.join(' · '))}${share >= 0.5 && R ? ' · 분담 50% 이상이면 사용권 10년 연장' : ''} · 결렬되면 2시즌 뒤 재협의. 분담금은 약정 예산 지출이라 대출·장기 승인과 함께 쓰는 것이 좋습니다.</div>`}
        ${I.asks.length ? `<div class="small muted">협의 이력: ${I.asks.map(a => `${a.y} +${a.seats.toLocaleString()}석·${a.share * 100}% ${a.ok ? '승인' : '결렬'}(${a.p}%)`).join(' · ')}</div>` : ''}</div>
      ${R ? `<div class="setrow"><b class="small">사용권</b> <span class="small">${R.lost ? '<b class="neg">만료 — 지자체 직영(기타 수입 −20%, 대관 효과 없음)</b>' : `${R.to}년까지`}${R.fee ? ` · 연 사용료 ${f1(R.fee)}억` : ''}${R.next ? ` · 갱신 합의: ${R.next.years}년, 연 ${f1(R.next.fee)}억` : ''}</span>
        ${(R.due || R.lost) && !R.next ? `<div class="row" style="gap:6px;margin-top:4px;flex-wrap:wrap"><button class="sm primary" data-act="rights" data-a="long">25년 갱신(연 ${f1(R.long)}억)</button><button class="sm" data-act="rights" data-a="short">10년 단기(연 ${f1(R.short)}억)</button>${R.lost ? '' : '<button class="sm" data-act="rights" data-a="decline">갱신 거부</button>'}</div>` : ''}</div>` : '<div class="small muted" style="margin-top:6px">사용권 종료 연도가 확인되지 않은 구장이라 사용권 갱신 규칙을 적용하지 않습니다.</div>'}
      ${moreTip('사실(보도 기준, 지자체 원문 대조 전): 10개 구장 모두 지자체 소유라 증설은 지자체 협의가 필요합니다. 증설 단가는 대전 볼파크 외야 3,000석 증축 협약(최대 130억, 구단 25%)에서 1석 약 433만 원. 근거: ' + (r.src || '-') + '. 게임 설정(⚠): 규모·공사 기간·승인 확률·공사 중 좌석 감소·사용권 갱신 사용료(처음 부담액 ÷ 25 × 1.5)와 직영 시 수입 감소.')}</div>`;
  }
  /* 리그 시설 경쟁(로드맵 E) */
  function leagueFacCard() {
    if (!L.facilityRanking) return ''; const R = L.facilityRanking(), log = (L.S.aiInvLog || []).slice(-3).reverse();
    return `<div class="card"><div class="row"><h2 style="margin:0">리그 시설 순위</h2><span class="sp"></span><span class="small muted">누적 투자액 기준 · AI 구단도 같은 규칙</span></div>
      <div class="tablewrap"><table><thead><tr><th class="l">구단</th><th>누적 투자</th><th>단계 합</th><th>좌석</th><th class="l">주요 시설(3단계 이상)</th></tr></thead><tbody>${R.map((x, i) => `<tr${x.me ? ' class="me"' : ''}><td class="l">${i + 1}. ${teamTag(x.t)}</td><td class="n">${x.paid.toFixed(1)}억</td><td class="n">${x.lv}${x.building ? ` <span class="chip warn">공사 ${x.building}</span>` : ''}</td><td class="n">${x.cap.toLocaleString()}${x.seats ? `<div class="small muted">+${x.seats.toLocaleString()}</div>` : ''}</td><td class="l small">${esc(x.top.join(', ') || '-')}</td></tr>`).join('')}</tbody></table></div>
      ${log.length ? `<div class="small muted" style="margin-top:6px">${log.map(g => `<div><b>${g.y}시즌</b> ${esc(g.items.join(' · ') || '투자 없음')}</div>`).join('')}</div>` : ''}</div>`;
  }
  function investRefCards() {
    const fac = L.investFacilities(), me = fac[U()], la = L.investLeagueAtt();
    return `<div class="card"><h2>실제 KBO 시설 투자 현황 <span class="chip warn">참고 · 미검증</span></h2>
      <div class="small muted" style="margin:4px 0">제공받은 자료 기준입니다(원출처 대조 전). 실제 건립비(부지·공사 포함, 모기업 부담으로 추정)는 게임 재정 밖의 일로 보고, 위의 단계는 <b>증축·리모델링·장비 업그레이드</b> 규모(수십억 원)로 두었습니다.</div>
      ${me ? `<div class="small" style="margin-top:6px"><b>${KO[U()]}</b>: ${esc(me.name)} — ${esc(me.cost)}${me.note ? `<br><span class="muted">${esc(me.note)}</span>` : ''}</div>` : ''}
      <details style="margin-top:6px"><summary class="small">전 구단 보기</summary><div class="tablewrap"><table><thead><tr><th class="l">구단</th><th class="l">시설</th><th class="l">투자 규모</th></tr></thead><tbody>${TEAMS.filter(t => fac[t]).map(t => `<tr><td class="l">${teamTag(t)}</td><td class="l small">${esc(fac[t].name)}${fac[t].note ? `<div class="muted">${esc(fac[t].note)}</div>` : ''}</td><td class="l small">${esc(fac[t].cost)}</td></tr>`).join('')}</tbody></table></div></details>
      <div class="small muted" style="margin-top:6px">실제 효과(제공 자료): 전용 재활센터·치료 장비로 부상 복귀 기간 단축·재발 방지, 1군과 같은 구장 환경으로 콜업 적응력 향상, 대형 훈련장 완공 3~5년 뒤부터 신인·육성선수 출신 주전 비중 상승.</div></div>
      <div class="card"><h2>리그 관중 추이(실제) <span class="chip warn">참고 · 미검증</span></h2><div class="tablewrap"><table><thead><tr><th class="l">구분</th><th>2024</th><th>2025</th><th>2026</th></tr></thead><tbody>${la.table.map(r => `<tr><td class="l">${r[0]}</td><td class="n">${r[1]}</td><td class="n">${r[2]}</td><td class="n">${r[3]}</td></tr>`).join('')}</tbody></table></div>
      ${la.mine ? `<div class="small" style="margin-top:6px">우리 구단(게임 데이터): 평균 ${la.mine.att.toLocaleString()}명 / 수용 ${la.mine.cap.toLocaleString()}명 = <b>${la.mine.occ}%</b> (리그 평균 85.4%). 점유율이 높을수록 팬 경험 투자의 관중 효과는 구장 한계에 막혀 줄어듭니다.</div>` : ''}</div>`;
  }
  function confirmInvest(k) {
    const r = L.investRows().find(x => x.key === k), t = U(), pv = L.finPreview(t), bl = L.investCheck(k), left = Math.round((L.investBudget() - L.investSpent()) * 10) / 10, P = L.investProjects()[k], I = L.S.invest;
    const up0 = L.investUpkeep(), up1 = Math.round(((up0 / 0.05 || 0) + r.cost) * 0.05 * 10) / 10;
    askConfirm({ title: `${r.n} ${r.lv + 1}단계 착공`, ok: '착공 확정', disabled: !!bl,
      rows: [['프로젝트', `${r.icon} ${esc(r.n)} (${r.lv}단계 → ${r.lv + 1}단계)`], ['비용', `<b>${r.cost}억</b> (올해 행사 비용으로 즉시 계상)`], ['올해 예상 손익', `${pv.op.toFixed(1)}억 → <b class="${pv.op - r.cost < 0 ? 'neg' : ''}">${(pv.op - r.cost).toFixed(1)}억</b>`], ['올해 투자 예산', `${left.toFixed(1)}억 → ${(left - r.cost).toFixed(1)}억`], ['완공', '다음 시즌 개막 때'], ['효과', `${esc(r.effNow)} → <b>${esc(r.effNext)}</b>`], ['연 유지비(완공 후)', `${up0.toFixed(1)}억 → +${Math.round(r.cost * 0.05 * 10) / 10}억 증가`], ['선수단 예산·경쟁균형세', '변화 없음']],
      notes: [{ t: '착공하면 취소할 수 없고 비용은 돌려받지 못합니다. 효과 수치는 게임 균형을 위한 가정값입니다.' }, ...(bl ? [{ t: bl, cls: 'neg' }] : [])], run: () => A.investDo(k) });
  }
  /* ---------------- 드래프트 데이 ---------------- */
  const rxChip = r => (r ? `<span class="chip ${r.kind === 'steal' ? 'in' : r.kind === 'reach' ? 'warn' : ''}" title="${esc(r.text)}">${r.label}</span>` : '');
  function draftDayCard() {
    const dd = L.draftDay(); if (!dd) return ''; const pct = Math.round(dd.pick / dd.total * 100), d = L.dr();
    const mineList = d.order.map((t, i) => (t === U() ? i + 1 : 0)).filter(Boolean);
    const status = dd.done ? '<b>드래프트 종료</b>' : dd.untilMine === 0 ? '<b class="pos">지금 내 차례입니다</b>' : dd.untilMine === null ? '내 지명은 모두 끝났습니다' : `내 다음 지명(${dd.nextMine}순번)까지 <b>${dd.untilMine}명</b>`;
    return `<div class="card draftday"><div class="row"><h2 style="margin:0">드래프트 데이</h2><span class="sp"></span><span class="small muted">${dd.round}라운드 · ${dd.pick}/${dd.total}</span></div>
      <div class="dprog" role="progressbar" aria-valuemin="0" aria-valuemax="${dd.total}" aria-valuenow="${dd.pick}"><i style="width:${pct}%"></i>${mineList.map(n => `<b class="mk" style="left:${((n - 0.5) / dd.total * 100).toFixed(1)}%" title="내 지명 ${n}순번"></b>`).join('')}</div>
      <div class="small" style="margin-top:6px">${status} · 내 지명 ${dd.myTotal - dd.myLeft}/${dd.myTotal}명 완료 <span class="muted">(내 순번: ${mineList.join(', ')})</span></div></div>`;
  }
  function draftBoardCard() {
    const dd = L.draftDay(); if (!dd) return ''; const S = L.S;
    const cell = c => `<td class="dc ${c.mine ? 'mine' : ''} ${c.cur ? 'cur' : ''} ${c.rx ? c.rx.kind : ''}" title="${c.from ? esc(KO[c.from]) + ' 지명권 → ' + esc(KO[c.team]) + ' (트레이드 양도) ' : ''}${c.id ? esc(P(c.id).ko) + ' — ' + esc(c.rx ? c.rx.text : '') : ''}">${c.id ? `${logo(c.team, 14)}<span>${esc(P(c.id).ko)}</span>` : `<span class="muted">${logo(c.team, 14)}</span>`}${c.from ? '<span class="small muted">↩</span>' : ''}</td>`;
    return `<details class="card"${dd.pick > 0 && !dd.done ? '' : ' open'}><summary><b>지명 보드</b> <span class="muted small">라운드별 전체 지명 · 내 지명 강조 · ▲스틸 초록 / 이른 지명 주황(내 스카우트 보드 기준)</span></summary><div class="tablewrap"><table class="dboard"><thead><tr><th>R</th>${Array.from({ length: dd.per }, (_, i) => `<th>${i + 1}</th>`).join('')}</tr></thead><tbody>${dd.grid.map((row, r) => `<tr><th>${r + 1}</th>${row.map(cell).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  }
  function draftReportCard() {
    const r = L.draftReport(); if (!r) return '';
    return `<div class="card"><h2>드래프트 결과 리포트</h2><div class="small muted">내 스카우트 보드(드래프트 시작 때의 평가 순위)와 실제 지명 순번을 비교합니다. 평가에는 오차가 있고, 지명 순번만으로 선수의 성장이 정해지지 않습니다.</div>
      <div class="kpis" style="margin-top:6px"><div class="kpi"><div class="l">내 지명</div><div class="v">${r.mine.length}명</div></div><div class="kpi"><div class="l">평균 보드 순위</div><div class="v">${r.avgRank === null ? '-' : r.avgRank}</div></div><div class="kpi"><div class="l">스틸 / 이른 지명</div><div class="v">${r.steals} / ${r.reaches}</div></div></div>
      ${r.best && r.best.diff >= 5 ? `<div class="small" style="margin-top:6px">가장 값진 지명: <b>${esc(r.best.name)}</b> — 보드 ${r.best.rank}위를 ${r.best.pick}순번에 지명</div>` : ''}
      <div class="tablewrap" style="margin-top:6px"><table><thead><tr><th class="l">순번</th><th class="l">선수</th><th>보드</th><th>OVR(추정)</th><th class="l">성장 상한(추정)</th><th class="l">평가</th></tr></thead><tbody>${r.mine.map(x => `<tr class="click" data-act="player" data-a="${x.id}"><td class="l n">${x.round}R · ${x.pick}</td><td class="l"><b>${esc(x.name)}</b></td><td class="n">${x.rank === null ? '-' : x.rank + '위'}</td><td class="n">${x.est ? x.est.o : '-'}</td><td class="l small">${x.est ? `${x.est.ceil}±${x.est.sd}` : '-'}</td><td class="l">${x.kind ? rxChip({ kind: x.kind, label: { steal: '스틸', reach: '이른 지명', fair: '예상 범위' }[x.kind], text: '' }) : ''}</td></tr>`).join('')}</tbody></table></div>
      <div class="small muted" style="margin-top:6px">입단 후 성장은 훈련 센터의 유망주 노트와 연말 성장 공개에서 이어서 볼 수 있습니다.</div></div>`;
  }
  /* ---------------- 긴 설명 요약 ----------------
     카드의 긴 설명(규칙·가정·출처)은 한 줄 요약만 보이고, 원문은 「자세히」를 펼치면 그대로 보인다(근거·⚠ 가정 표시는 지우지 않는다).
     요약 속 숫자는 원문에서 뽑아 쓴다(원문과 어긋나지 않게). 입력 요소가 든 설명은 자동으로 접지 않는다(조작이 숨겨지지 않게) */
  const pick = (t, re, i = 1) => { const m = t.match(re); return m ? m[i] : ''; };
  const DESC = [
    ['프로젝트 5개 × 5단계', '시설 5개 × 5단계(체감) · 분할 착공(연 12억 이하) · 수치는 모두 게임 균형용 가정 ⚠'],
    ['2025 감사보고서·보도 기준 매출', t => ['매출 ' + pick(t, /매출 ([\d.,-]+억)/), '영업이익 ' + pick(t, /영업이익 ([\d.,-]+억)/), pick(t, /좌석 ([\d,]+석)/), '객단가 ' + pick(t, /객단가 ([\d,]+원)/)].filter(x => !/ $/.test(x) && x).join(' · ') + ' (2025 감사보고서·보도)'],
    ['스카우트를 고용하고', '관심 후보를 정규시즌 중 매주 관찰해 성장 상한 추정 오차를 줄입니다 · 스카우트가 많을수록 정확'],
    ['능력치 등급 S≥75', '등급 S≥75 · A≥65 · B≥55 · C≥45 · D≥35 · 굵은 등급 = 전문 분야 · 능력치는 가상 값 ⚠'],
    ['수입 = 입장', t => `수입 = 입장 + 모기업 후원 + 중계권${pick(t, /구단당 (\d+억)/) ? '(' + pick(t, /구단당 (\d+억)/) + ')' : ''} + MD · 비용 = 보수 + 운영비 + 기금`],
    ['† 두산은', '† 구단마다 공시 방식이 달라 일부 항목은 추정 분류입니다'],
    ['* 모기업 지원 의존도', t => `* 모기업·계열사 광고·후원 수입 비중: 10개 구단 합산 약 ${pick(t, /합산 약 (\d+%)/)} (구단별 비율은 자세히)`],
    ['포스트시즌: 입장수입', '포스트시즌 배당: 입장수입에서 운영비를 뺀 재원을 순위별로 분배 · 우승 시 모기업 보너스(포상 비율 가정)'],
    ['켜면 관심 목록과 상관없이', '켜면 아래 분류 전체를 매주 자동 관찰합니다(유망·불확실한 후보부터, 스카우트끼리 분산)'],
    ['시즌이 끝나면 외국인 선수 시장', t => `시즌 뒤 외국인 시장에 나올 가상 후보 · 관찰하면 진짜 가치를 미리 압니다${pick(t, /(관심 \d+명 · 주간 관찰 \d+건)/) ? ' · ' + pick(t, /(관심 \d+명 · 주간 관찰 \d+건)/) : ''}`, /^\d{4} 시즌이 끝나면 외국인/],
    ['선수 한 명이 80일간', '80일간 폼·구종 다듬기 → 성공 시 영구 보너스, 실패 시 20일 컨디션 저하 (확률 가정 ⚠)'],
    ['선수단 보수는 현재 계약', '선수단 보수만 게임 값이고 나머지는 2025 영업비용 기준 고정비입니다'],
    ['자리를 누른 뒤 후보를', '자리 → 후보를 누르면 교체 · 선발은 4일 휴식 · 불펜은 상황별 자동 투입'],
    ['연봉 상위 40명 합계', t => `상위 40명(신인·외국인 제외) 합계가 상한 ${pick(t, /상한 ([\d.]+억)/)} 초과 또는 하한 ${pick(t, /하한 ([\d.]+억)/)} 미달이면 기금 납부 · 시즌 종료 시 정산`],
    ['지금 시즌이 끝나면 받는', t => `지금 시즌이 끝나면 받는 선수 · 규정 ${pick(t, /규정 ([^(]+?)\(/).trim()} · 득점 기여로 계산(실제는 기자 투표)`],
    ['대표는 KBO 선수 중', '포지션별 가치 상위로 선발 · 올림픽 3위 이상·AG 금메달이면 병역 특례 · 전력은 가정 ⚠'],
    ['세부 능력을 같은 유형', '리그 평균보다 가장 뒤처진 능력을 골라 개별 훈련 시작 · 30세 이하일수록 효과 큼'],
    ['가치는 능력치·나이·잠재력', t => `시장 가치 기준 · 상대는 ${pick(t, /보통 (\d+%) 이상/) || '12%'}+ 차액 요구 · 시즌 중 ${pick(t, /(\d+)일차까지/) || 110}일차까지 · 영입 선수는 2군 합류`],
    ['차기 WBC', '차기 WBC는 2030년 3월 · 20개국 · 한국 도쿄 조로 가정 ⚠'],
    ['시설에 투자하면', '시설 투자 → 몇 시즌에 걸쳐 훈련·부상·스카우팅·육성·관중 보정 · 비용은 올해 손익에 반영'],
    ['열 머리를 누르면', '열 머리를 눌러 정렬 · 엔진이 집계하는 정규시즌 항목만 표시'],
    ['타순을 누르면 선택', '타순 → 다른 타순(맞바꿈) 또는 후보(교체) · ⠿를 끌어 순서 변경'],
    ['포수·내야수·외야수·지명타자', '포지션·보직별 집중 분야와 강도 설정 · 우선순위: 개별 > 그룹 > 팀'],
    ['빈볼 시비', '악연이 쌓이면(열기 15 이상) 라이벌 · 라이벌전 승패로 팀 컨디션 ±1'],
    ['제공받은 자료 기준입니다(원출처', '제공 자료 기준(원출처 미대조) · 실제 건립비는 게임 재정 밖'],
    ['실제 효과(제공 자료)', '실제 효과(제공 자료): 부상 복귀 단축 · 콜업 적응 · 3~5년 뒤 육성 효과'],
    ['드래프트가 끝나면 스카우트가', '드래프트 뒤 추정 정확도 정산(평균 오차 ≤7 우수 · ≤10 보통, 기준 가정 ⚠)'],
    ['부상자는 1군에 등록할 수 없습니다', '부상자는 1군 등록 불가 · 복귀일이 지나면 2군 대기 → 직접 1군 등록'],
    ['시즌 종료 시 신뢰도 변화', t => `신뢰도: 우승 +12 · 가을야구 +3 · 하위권 −3~−6 · 약정 예산 안 +1·초과 −6${pick(t, /(예상 손익 [+−-]?[\d.]+억)/) ? ' · ' + pick(t, /(예상 손익 [+−-]?[\d.]+억)/) : ''}`],
    ['기본 50에서 시작합니다', '62 이상이면 전원 컨디션 +1 · 35 이하면 −1 (임계값 가정 ⚠)'],
    ['장기 목표', t => `장기 목표 ${(t.match(/\d+년 안에/g) || []).length}개 중 선택 · 달성 시 신뢰도·평판 보상, 실패 시 감점(조건은 자세히)`, /^\d+년 안에 .*달성 시 이사회 신뢰도/],
    ['훈련은 시즌 중 매일 누적', '훈련은 매일 쌓여 연말 성장에 곱해집니다 · 집중 능력이 더 빨리 성장 · 언제든 변경 가능'],
    ['우리 구단(게임 데이터): 평균', t => `관중 점유율 ${pick(t, /= ([\d.]+%)/)} (리그 평균 ${pick(t, /리그 평균 ([\d.]+%)/)}) · 높을수록 팬 경험 투자의 관중 효과가 줄어듭니다`],
    ['가격을 올리면 객단가가', t => `가격↑ → 객단가↑·관중↓(탄력성 0.6, 가정 ⚠) · 다음 경기부터 적용 · 현재 ${pick(t, /평균 관중 ([\d,]+명)/)} / ${pick(t, /좌석 ([\d,]+)/)}석`],
    ['승부사: 포스트시즌', '성격에 따라 컨디션·불만·면담 효과가 달라지고 트레이드 요청·갈등 이벤트가 생깁니다'],
    ['핵심은 FA 여유자금', 'FA 여유자금이 영입·위약금을 결정 · 손익과 성적이 이사회 신뢰도 → 다음 시즌 예산을 바꿉니다'],
  ];
  function summarizeDesc(root) {
    root.querySelectorAll('main .card p, main .card .small.muted, main .card .help, main p.help, main .card > div.small').forEach(e => {
      if (e.closest('table, .dmore, .dsumw') || e.querySelector('p, .small.muted, button, select, input, textarea, details')) return;
      const t = (e.textContent || '').replace(/\s+/g, ' ').trim(); if (t.length < 90) return;   // innerText는 레이아웃을 강제하므로 쓰지 않는다
      const d = DESC.find(x => (x[2] ? x[2].test(t) : false) || t.startsWith(x[0])); if (!d) return;
      const sum = typeof d[1] === 'function' ? d[1](t) : d[1]; if (!sum) return;
      const w = document.createElement('div'); w.className = (e.className || '') + ' dsumw'; const st = e.getAttribute('style'); if (st) w.setAttribute('style', st);
      w.innerHTML = `<span class="dsum">${esc(sum)}</span>${moreTip(e.innerHTML)}`; e.replaceWith(w);
    });
  }
  /* ---------------- 렌더 ---------------- */
  /* 휴대폰(≤560px)에서 가로로 넘치는 표는 행을 카드처럼 쌓아 보여준다(좌우 스크롤 제거). 열 이름은 셀 앞에 라벨로 붙는다 */
  /* 넘치는 표를 한 화면에: ① 글자·여백을 줄이고 긴 글은 줄바꿈 → ② 그래도 넘치면 카드형 행(칸이 적은 표) → ③ 숫자 칸이 아주 많은 기록표·로스터는 이름 칸을 왼쪽에 고정 */
  function stackTables(root) {
    if (!root || !root.querySelectorAll) return;
    const over = w => w.scrollWidth > w.clientWidth + 2, ws = [...root.querySelectorAll('.tablewrap')].filter(w => w.clientWidth && w.querySelector('table') && !w.querySelector('table.rt'));
    const o1 = ws.filter(over); if (!o1.length) return;
    o1.forEach(w => w.querySelector('table').classList.add('tfit'));
    let o2 = o1.filter(over); o2.forEach(w => w.querySelector('table').classList.add('tdense')); o2 = o2.filter(over); const stick = [];   /* ② 조금 넘치면 한 단계 더 촘촘하게 */
    for (const w of o2) {
      const t = w.querySelector('table'), heads = Array.from(t.querySelectorAll('thead th')).map(th => th.textContent.trim());
      if (t.classList.contains('rost') || t.classList.contains('rec') || t.classList.contains('car') || heads.length >= 15 || !heads.length) { t.classList.add('tdense2'); if (over(w)) stick.push(t); else t.classList.add('tfitok'); continue; }   // 로스터·기록표는 행을 한 줄로 유지(카드로 바꾸면 행 높이가 제각각)
      t.classList.add('rt');
      t.querySelectorAll('tbody tr').forEach(tr => Array.from(tr.children).forEach((td, i) => { if (heads[i] && td.tagName === 'TD' && !td.getAttribute('colspan')) td.dataset.l = heads[i]; }));
    }
    layoutStacked(root);
    stick.forEach(t => { t.classList.add('tstick'); const r0 = t.querySelector('thead tr') || t.querySelector('tr'); if (!r0) return; const c0 = r0.children[0], two = !!(c0 && c0.textContent.trim().length <= 1 && r0.children[1]), w0 = c0 ? c0.offsetWidth : 0;   // 「#」 순위 칸이 앞에 있으면 이름 칸까지 고정
      t.querySelectorAll('tr').forEach(tr => { const a = tr.children[0], b = tr.children[1]; if (!a || a.getAttribute('colspan')) return; a.classList.add('sk'); if (two && b) { b.classList.add('sk'); b.style.left = w0 + 'px'; } }); });
  }
  if (typeof document !== 'undefined') document.addEventListener('toggle', e => { if (e.target && e.target.open) stackTables(e.target); }, true);   /* 접힌 칸을 펼칠 때도 맞춘다 */
  /* 카드형 표 배치: 칸마다 실제 내용 폭(항목명+값)을 재서 짧으면 「항목명 …… 값」 한 줄(2~3열), 길면 행 전체 폭(항목명 위·내용 아래).
     읽기 1회(측정) → 쓰기 1회(배치)로 나눠 레이아웃 재계산을 최소화한다 */
  function layoutStacked(root) {
    const ts = [...root.querySelectorAll('table.rt')]; if (!ts.length) return;
    ts.forEach(t => t.classList.add('rtm'));
    const meas = ts.map(t => ({ t, W: t.clientWidth, cells: [...t.querySelectorAll('tbody tr')].flatMap(tr => [...tr.children].slice(1).filter(td => td.tagName === 'TD' && !td.getAttribute('colspan')).map(td => [td, td.offsetWidth])) }));
    ts.forEach(t => t.classList.remove('rtm'));
    for (const { t, W, cells } of meas) {
      if (!W || !cells.length) continue; const GAP = 16, ws = cells.map(c => c[1]).sort((a, b) => a - b), p90 = ws[Math.floor(ws.length * 0.9)] || 0;
      const cols = p90 + GAP <= W / 3 ? 3 : 2, cw = (W - GAP * (cols - 1)) / cols; t.style.setProperty('--rtc', cols);
      for (const [td, w] of cells) td.classList.toggle('wide', w > cw), td.classList.toggle('kv', w <= cw);
      t.querySelectorAll('tbody tr').forEach(tr => { const f = tr.firstElementChild, n = f && f.nextElementSibling;   // 순위처럼 짧은 첫 칸(3자 이하)은 다음 칸 앞에 붙여 보여 준다(칸 하나를 통째로 쓰면 이름이 오른쪽으로 밀림)
        if (f && n && f.tagName === 'TD' && n.tagName === 'TD' && !f.getAttribute('colspan') && !n.querySelector('.rkn') && /^[#\d]\S{0,2}$/.test(f.textContent.trim()) && !f.querySelector('img, svg, button, input, select')) {
          const sp = document.createElement('b'); sp.className = 'rkn'; sp.textContent = f.textContent.trim(); n.prepend(sp); f.classList.add('rkh'); n.classList.remove('kv'); n.classList.add('rkc'); } });
    }
  }
  const INNER_SEL = '.tablewrap, .tall, .plist, .neg-panel, .neg-chat, .mbody, .sheet, .modal-bg, [style*="overflow-y"]';
  function snapInner(root) {
    const sc = [...root.querySelectorAll(INNER_SEL)].map((e, i) => e.scrollTop > 0 || e.scrollLeft > 0 ? [i, e.scrollTop, e.scrollLeft] : null).filter(Boolean);
    const sh = root.querySelector('.sheet'), shk = sh ? (sh.getAttribute('aria-label') || '') + '|' + ((sh.querySelector('h2') || {}).textContent || '') : null;   // 열린 시트: 안쪽 요소 수가 바뀌어도(선택·필터) 같은 시트면 스크롤 유지
    return { sig: [ui.screen, ui.modal, ui.mtab, ui.market, ui.faTab, ui.negOpen, ui.storyTab].join('|'), sc, n: root.querySelectorAll(INNER_SEL).length, det: detKeys(root).map(([d, k]) => [k, d.open]), shk, shTop: sh ? sh.scrollTop : 0, mk: ui.modal ? ui.modal + '|' + (ui.mtab || '') : null, mTop: (root.querySelector('.mbody') || {}).scrollTop || 0 };
  }
  function detKeys(root) {   // details 고유 키: 접기 묶음은 data-fold, 「자세히」는 요약 문구, 나머지는 같은 종류 안에서의 순번
    const seen = {}; return [...root.querySelectorAll('details')].map(d => { let k = d.dataset.fold ? 'f:' + d.dataset.fold : d.classList.contains('dmore') ? 'm:' + ((d.previousElementSibling && d.previousElementSibling.textContent) || (d.closest('.setrow, .dsumw') || d.parentElement).textContent.slice(0, 40)) : 'x:' + (d.className || '') + ':' + ((d.querySelector('summary') || {}).textContent || '').slice(0, 30); seen[k] = (seen[k] || 0) + 1; return [d, k + '#' + seen[k]]; }); }
  function restoreInner(root, k) {
    if (k && k.shk && k.shTop) { const sh = root.querySelector('.sheet'), key = sh ? (sh.getAttribute('aria-label') || '') + '|' + ((sh.querySelector('h2') || {}).textContent || '') : null; if (key === k.shk) sh.scrollTop = k.shTop; }
    if (k && k.mk && k.mTop && k.mk === (ui.modal ? ui.modal + '|' + (ui.mtab || '') : null)) { const mb = root.querySelector('.mbody'); if (mb) mb.scrollTop = k.mTop; }   // 선수 창 안에서 고르기·버튼: 같은 선수·같은 탭이면 스크롤 유지
    if (!k || k.sig !== [ui.screen, ui.modal, ui.mtab, ui.market, ui.faTab, ui.negOpen, ui.storyTab].join('|')) return; const els = [...root.querySelectorAll(INNER_SEL)]; if (els.length === k.n) for (const [i, v, x] of k.sc) { if (!els[i].classList.contains('neg-chat')) { els[i].scrollTop = v; if (x) els[i].scrollLeft = x; } }
    const m = new Map(k.det); for (const [d, key] of detKeys(root)) if (m.has(key)) d.open = m.get(key);   // 순서 번호가 아니라 키로 복원(요약 「자세히」가 생기거나 없어져도 다른 묶음의 열림 상태가 엇갈리지 않게)
  }
  /* 클릭 위치 고정: 버튼을 누른 뒤 다시 그릴 때 위쪽에 경고 카드 등이 새로 끼어도(예: 2군으로 내리면 '1군 빈 자리' 안내가 생김) 누른 묶음이 화면에서 같은 자리에 있도록 한다.
     기준 = 누른 요소가 속한 접기 묶음(data-fold) → 없으면 같은 data-act·data-a 요소. 모달·시트 안 클릭과 화면 전환은 제외 */
  const ancSig = () => [ui.screen, ui.modal, ui.mtab, ui.market, ui.faTab, ui.negOpen, ui.storyTab].join('|');
  function ancMark(el) {
    ui._anc = null; if (!L || ui.live || !el || !el.closest || el.closest('.sheet, .modal-bg, .sheet-bg, .modal, nav, .side, .dock')) return;
    const fold = el.closest('details[data-fold]'), key = fold ? { sel: `details[data-fold="${CSS.escape(fold.dataset.fold)}"]`, e: fold } : el.dataset.act && el.dataset.a !== undefined ? { sel: `[data-act="${CSS.escape(el.dataset.act)}"][data-a="${CSS.escape(el.dataset.a)}"]`, e: el } : null;
    if (key && !key.e.getClientRects().length) return; if (key) ui._anc = { sel: key.sel, top: key.e.getBoundingClientRect().top, sig: ancSig(), t: Date.now() };
  }
  function ancRestore(root) {
    const a = ui._anc; ui._anc = null; if (!a || a.sig !== ancSig() || ui.modal || Date.now() - a.t > 2000) return; const e = [...root.querySelectorAll(a.sel)].find(x => x.getClientRects().length); if (!e) return;   /* 휴대폰 표 변환으로 숨은 복제본이 있으면 보이는 쪽 기준 */
    const d = e.getBoundingClientRect().top - a.top; if (Math.abs(d) > 1) window.scrollBy(0, d);
  }
  function render() {
    { const th = pref('theme', 'light'); if (document.documentElement.dataset.theme !== th) document.documentElement.dataset.theme = th; }
    { const dn = pref('density', 'dense'); if (document.documentElement.dataset.density !== dn) document.documentElement.dataset.density = dn; }   // 화면 밀도(기본 촘촘 — 2026-12 A안)   // 화면 테마(기본 라이트 — 2026-12-15 사용자 요청, 다크를 직접 고른 사람은 그대로)
    const root = $('#root'); applyTheme();
    if (!L) { document.body.classList.remove('modal-open'); root.innerHTML = JF(renderStart() + toastHtml()); return; }
    const scroll = window.scrollY;
    if (ui.pre && !ui.live) { document.body.classList.remove('modal-open'); root.innerHTML = JF(screenPre() + confirmSheet() + toastHtml()); window.scrollTo(0, scroll); return; }   // 경기 전 브리핑(날짜 처리 끝, 경기 시작 전)
    if (ui.clutch && !ui.live) { document.body.classList.remove('modal-open'); root.innerHTML = JF(screenClutch() + toastHtml()); window.scrollTo(0, 0); return; }   // 승부처 개입(clutch.js)
    if (ui.live) { document.body.classList.remove('modal-open'); const osb0 = (root.querySelector('.osheet .osb') || {}).scrollTop || 0, sh0 = root.querySelector('.sheet:not(.duel)'), k0 = sh0 ? ((sh0.querySelector('h2') || {}).textContent || '') : null, t0 = sh0 ? sh0.scrollTop : 0; const pn0 = root.querySelector('.lvc .lvpane'), pt0 = pn0 ? pn0.scrollTop : 0, tb0 = pn0 ? pn0.parentElement.dataset.tab : null; root.innerHTML = JF(screenLive() + toastHtml()); if (typeof KBOCast !== 'undefined') KBOCast.mount(root); if (pt0) { const w1 = root.querySelector('.lvc'); if (w1 && w1.dataset.tab === tb0) w1.querySelector('.lvpane').scrollTop = pt0; } if (osb0) { const b1 = root.querySelector('.osheet .osb'); if (b1) b1.scrollTop = osb0; } oshFit(); if (k0 !== null && t0) { const sh1 = root.querySelector('.sheet:not(.duel)'); if (sh1 && ((sh1.querySelector('h2') || {}).textContent || '') === k0) sh1.scrollTop = t0; } window.scrollTo(0, scroll); return; }   /* 경기 중 선수 고르기 창도 다시 그릴 때 스크롤 유지(수 싸움 창은 결과가 위에 보여야 해서 제외) */   // 경기 화면에서는 이전 화면의 스크롤 잠금이 남지 않게 푼다
    if ((ui.screen === 'lineup' || ui.screen === 'pitching') && pref('seen_lineup', '') !== '1') setPref('seen_lineup', '1');   // 첫 게임 안내: 라인업 확인 단계
    if (ui.screen === 'dash' || ui.screen === 'desk') ui.screen = 'home'; if (ui.screen === 'album') ui.screen = 'story';   // 예전 감독실·프런트 데스크 탭은 홈으로 통합
    const S = ui.screen, f = { records: () => foldGroup('lg_lead', '리그 선두', '부문별 1~8위', screenStandings('lead'), true) + screenRecords(), invest: () => foldCards(screenInvest(), /실제 KBO 시설 투자 현황|리그 관중 추이|규칙 가정값/, 'inv_ref', '참고 자료·가정 보기'), home: () => (setTimeout(celebrate, 60), '') + guideCard() + screenPhaseBanner() + heroCard() + homeAct() + homeOverview() + allStarCard() + goalCard() + decCard() + (L.reportsUnread && L.reportsUnread() ? reportsCard() : '') + deskFold(), inbox: screenInbox, medical: screenMedical, farm: screenFarm, roster: () => d2DutyCard() + smtgCard() + screenRoster(), depth: screenDepth, lineup: () => changeBar() + screenLineup(), pitching: () => changeBar() + screenPitching(), schedule: screenSchedule, opp: screenOpp, standings: () => screenStandings('rank'), awards: () => awardRaceCard() + chronCard() + awardsCard(), career: screenCareer, teams: () => rivalCard() + screenTeams(), story: () => screenStory() + screenAlbum(), album: () => screenStory() + screenAlbum(), intl: screenIntl, news: screenNews, mood: () => foldCards(screenMood(), /^라커룸 분위기|^선수단 분위기|^동료 관계|^감독 커리어/, 'mood_more', '라커룸·선수단 세부'), train: screenTrain, scout: () => draftTeaser() + screenScout(), draft: screenDraft, finance: () => foldCards(screenFinance(), /재정이 게임에 미치는 영향|비용 구조|재정 자료|재정 성장 가정/, 'fin_ref', '자료·가정 보기'), coach: screenCoach, market: () => (faOpen() && ui.market === 'fa' ? gmCard(true) : '') + screenMarket(), offseason: () => gmCard() + rbCard() + d2Card() + screenOffseason(), save: screenSave }[S] || screenHome;
    document.body.classList.toggle('modal-open', !!ui.modal);
    { const c = L.compOpen().find(x => !(ui.compSeen || (ui.compSeen = {}))[x.id]); if (c && !ui.live && !ui.negOpen && !(ui.comp && L.compOpen().some(x => x.id === ui.comp))) { ui.compSeen[c.id] = true; ui.comp = c.id; ui.compF = 'all'; } }   /* 이미 열린 보상 창은 다른 건으로 바꾸지 않는다(필터·다시 그리기 때 엉뚱한 FA 건으로 넘어가던 문제) */   // 새 FA 보상 선택은 처음 생길 때 바로 창을 띄운다
    const keep = snapInner(root);   // 체크박스·버튼으로 다시 그려도 안쪽 스크롤 상자와 펼침 상태를 유지한다
    root.innerHTML = JF(shell((S === 'offseason' ? eventCards() + excPromptCard() : S === 'home' ? excPromptCard() : '') + f()) + (ui.modal ? modalPlayer(ui.modal) : '') + compSheet() + arbSheet() + momentSheet() + sheetHtml() + firedModal() + quickSheet() + swapSheet() + posPickSheet() + fslotSheet() + fbSheet() + scoutSheet() + growthSheet() + subSheet() + confirmSheet() + cmpSheet() + searchSheet() + cmpTray() + negView() + toastHtml());
    summarizeDesc(root); stackTables(root); restoreInner(root, keep); window.scrollTo(0, scroll); ancRestore(root);   /* 스크롤은 펼침 상태·휴대폰 표 변환으로 높이가 다 정해진 뒤 되돌린다(먼저 되돌리면 짧아진 페이지 높이에 걸려 위로 밀림) */
    { const ch = root.querySelector('.neg-chat'); if (ch) ch.scrollTop = ch.scrollHeight; document.body.classList.toggle('modal-open', !!(ui.modal || (ui.negOpen && L.S.neg))); }
    { const gt = root.querySelector('.tabs.grp [aria-selected=true]'); if (gt) { const pr = gt.parentElement; if (pr.scrollWidth > pr.clientWidth) pr.scrollLeft = gt.offsetLeft - pr.offsetLeft - (pr.clientWidth - gt.offsetWidth) / 2; } }   // 휴대폰: 선택된 화면 탭이 보이게
    { const nv = root.querySelector('.fmnav'), cur = nv && nv.querySelector('[aria-current=true]'); if (cur && nv.scrollHeight > nv.clientHeight) { const r = cur.offsetTop - nv.scrollTop; if (r < 0 || r > nv.clientHeight - 40) nv.scrollTop = cur.offsetTop - nv.clientHeight / 2; } }
  }
  const prospectBlockFor = p => { if (p.team !== U() || p.age > 24 || p.foreign) return ''; const n = L.prospectNote(p); return n ? `<div class="card" style="margin:8px 0"><div class="small"><b>성장 서사</b> <span class="muted">(확인된 기록)</span></div>${prospectRowNote(n)}</div>` : ''; };
  function growthAnimate() { setTimeout(() => { document.querySelectorAll('.gbar i.now[data-to]').forEach(i => { i.style.width = i.dataset.to + '%'; }); }, 40); }
  const toastHtml = () => (ui.toast ? `<div class="toast" role="status" data-act="toastClose" title="눌러서 닫기">${esc(ui.toast)}</div>` : '');

  /* ---------------- 승부처 개입(49단계) ---------------- */
  function openClutch(r, before) { ui.clutch = { ctx: r.ctx, info: L.clutchInfo(r.ctx), before, res: null }; ui.lastStop = '승부처'; render(); }
  function screenClutch() {
    const c = ui.clutch, g = c.ctx.live, us = c.ctx.userSide, opp = us === 'home' ? 'away' : 'home';
    if (c.res) { const r = c.res; return `<div class="wrap" style="max-width:640px;margin:0 auto;padding:16px"><div class="card"><h2>${r.good ? '승부처 성공' : '승부처 결과'}</h2><div class="small muted">${esc(c.info.head)} · ${KO[c.info.opp]} 전</div><p style="font-size:16px;margin:12px 0"><b>${esc(r.msg)}</b></p>${(() => { const m = L.clutchSummary(); return `<div class="small muted">올해 승부처 ${m.n}번 — 성공 ${m.good}번 · 그 경기 ${m.w}승</div>`; })()}<div class="row" style="justify-content:flex-end"><button class="primary" data-act="clutchDone">계속</button></div></div></div>`; }
    const i = c.info, sc = L.liveScore(g);
    return `<div class="wrap" style="max-width:640px;margin:0 auto;padding:16px"><div class="card"><h2>승부처 — ${KO[i.opp]} 전</h2>
      <div class="row" style="gap:10px;margin:6px 0"><span>${teamTag(g.away)} <b>${sc.away}</b></span><span class="muted">:</span><span><b>${sc.home}</b> ${teamTag(g.home)}</span></div>
      <div><b>${esc(i.head)}</b></div><div class="small muted" style="margin:4px 0 10px">${i.bat ? '우리 공격' : '우리 수비'} · 타자 ${esc(i.batter)} / 투수 ${esc(i.pitcher)}. 결과는 경기 엔진이 정합니다(같은 선택도 결과가 갈립니다).</div>
      ${i.choices.map(x => `<button class="choice" style="display:block;width:100%;text-align:left;margin:6px 0;padding:10px" data-act="clutchGo" data-a="${x.k}"><b>${esc(x.label)}</b><br><span class="small muted">${esc(x.hint)}</span></button>`).join('')}
      <div class="row" style="justify-content:space-between;margin-top:10px"><button class="ghost sm" data-act="clutchLive">직접 지휘로 전환</button><span class="small muted">설정: 홈 진행 카드의 '승부처'</span></div></div></div>`;
  }
  /* ---------------- 액션 ---------------- */
  function startPlay(g, idx) { if (ui.hl) openLiveHL(g, idx); else openLive(g, idx, false); }
  function afterAdvance(r) {
    if (r.status === 'userGame') { if (pref('briefSkip', '0') !== '1' && L.preGame()) { ui.pre = { g: r.game, idx: r.idx, pg: null }; render(); window.scrollTo(0, 0); return; } startPlay(r.game, r.idx); return; }
    autosave(); render();
  }
  /* 하이라이트 개입: 설정한 이닝 이후 접전이 되기 전까지는 경기 계획대로 자동 진행하고, 그 시점부터 직접 지휘 */
  function openLiveCtx(ctx, intro) {
    ui.live = { ctx, feed: [], lbl: '', pick: null, sheet: null, post: false, before: snapshot(), halfKey: ctx.live.inning + (ctx.live.top ? 't' : 'b'), halfL: ctx.live.log.length }; ui.live.feed.unshift({ w: '', t: intro, sys: true }); render(); window.scrollTo(0, 0);
  }
  function openLiveHL(g, idx) {
    L.mergeTracking(); const ctx = L.startUserGame(g, idx), us = ctx.userSide, done = L.playAuto(ctx, gm => L.isHighlight(gm, us)), gm = ctx.live;
    ui.live = { ctx, feed: [], lbl: '', pick: null, sheet: null, post: false, before: snapshot(), halfKey: ctx.live.inning + (ctx.live.top ? 't' : 'b'), halfL: ctx.live.log.length };
    ui.live.feed.unshift({ w: '', t: done ? `경기 계획대로 자동 진행 — 접전 구간 없이 종료 (${KO[gm.away]} ${gm.score.away} : ${gm.score.home} ${KO[gm.home]})` : `하이라이트 — ${gm.inning}회 ${gm.top ? '초' : '말'} ${KO[gm.away]} ${gm.score.away} : ${gm.score.home} ${KO[gm.home]} 접전, 여기서부터 직접 지휘합니다`, sys: true });
    if (done) { A.liveFinish(); return; }
    render(); window.scrollTo(0, 0);
  }
  function openLive(g, idx, post) {
    L.mergeTracking(post ? L._pstats() : undefined); const ctx = post ? L.startUserPostGame() : L.startUserGame(g, idx);   // 포스트시즌 경기 기록은 정규시즌에 섞지 않는다
    ui.live = { ctx, feed: [], lbl: '', pick: null, sheet: null, post: !!post, before: snapshot(), halfKey: ctx.live.inning + (ctx.live.top ? 't' : 'b'), halfL: ctx.live.log.length }; ui.live.feed.unshift({ w: '', t: `${KO[ctx.live.away]} @ ${KO[ctx.live.home]} — 선발 ${P(ctx.prep.sp.id).ko}`, sys: true }); render(); window.scrollTo(0, 0);
  }
  const A = {
    clutchGo(a) { const c = ui.clutch; if (!c || c.res) return; const r = L.clutchResolve(c.ctx, a); c.res = r; autosave(); render(); },
    clutchDone() { const c = ui.clutch; ui.clutch = null; if (c) openResultSheet(c.before); autosave(); render(); },
    clutchLive() { const c = ui.clutch; if (!c || c.res) return; ui.clutch = null; openLiveCtx(c.ctx, `승부처 — ${c.info.head}, 여기서부터 직접 지휘합니다`); },
    pickteam(a) { ui.team = a; render(); },
    startNext() { const si = $('#seedIn'); if (si) ui.seed = si.value || ''; ui.startStep = 2; window.scrollTo(0, 0); render(); },
    startBack() { const mi = $('#mgrNameIn'); if (mi) ui.mgrName = mi.value; ui.startStep = 1; render(); },
    pickBg(a) { const mi = $('#mgrNameIn'); if (mi) ui.mgrName = mi.value; ui.mgrBg = a; render(); },
    newgame() { const si = $('#seedIn'); if (si) ui.seed = si.value || ''; const seed = parseInt(ui.seed, 10); L = League.create(KBO_BASE, ui.team, Number.isFinite(seed) ? seed : 1 + Math.floor(Math.random() * 99999)); ui.mgrName = (($('#mgrNameIn') || {}).value || '').trim(); if (L.setMgrName) { L.setMgrName(ui.mgrName || '나'); if (L._mgrSeat) L._mgrSeat(); } if (L.setMgrBg) L.setMgrBg(ui.mgrBg || 'coach'); ui.startStep = 1; ui.screen = 'home'; window.scrollTo(0, 0); autosave(); render(); },
    continue() { const s = store.get(SAVE_KEY); if (s) { try { L = League.load(s); ui.screen = 'home'; window.scrollTo(0, 0); render(); } catch (e) { toast('저장 데이터를 읽을 수 없습니다.'); } } },
    negOpen(a) { const [id, kind, topic, evId, rep] = a.split('|'), n = L.S.neg; if (n && n.id === id && n.kind === kind && n.state === 'open' && (!rep || n.replace === rep)) { if (!ui.negBack) ui.negBack = { scroll: window.scrollY, screen: ui.screen, market: ui.market, faTab: ui.faTab, modal: ui.modal }; ui.negOpen = true; ui.modal = null; render(); return; } if (n) L.negClose();
      if (kind === 'meeting' && !evId) { const b = L.meetBlock(id); if (b) { toast(b); return; } }
      const r = L.negStart(id, kind, { topic: topic || undefined, evId: evId || undefined, replace: rep || undefined }); if (!r.ok) { toast(r.msg); return; } if (!ui.negBack) ui.negBack = { scroll: window.scrollY, screen: ui.screen, market: ui.market, faTab: ui.faTab, modal: ui.modal }; ui.negOpen = true; ui.negTab = kind === 'meeting' ? 'cards' : 'offer'; ui.negIn = kind === 'meeting' ? null : L.negBest(id); ui.negRole = null; ui.modal = null; autosave(); render(); },
    negBoard() { const r = L.negBoard(); if (!r.ok && r.msg) toast(r.msg); autosave(); render(); },
    fslotPick(a) { const [cid, rid] = a.split('|'); ui.fslot = null; A.negOpen(`${cid}|foreign|||${rid}`); },
    negTab(a) { ui.negTab = a; render(); const pn = document.querySelector('.neg-panel'); if (pn) pn.scrollTop = 0; },
    negFill() { const n = L.S.neg; if (!n) return; ui.negIn = L._negMin(P(n.id), n.kind, (ui.negIn || {}).years); render(); },
    negSend() { const n = L.S.neg; if (!n) return; const r = L.negOffer(ui.negIn || L.negBest(n.id)); if (!r.ok && r.msg && !r.rejected) toast(r.msg); if (r.signed) buzz(); ui.negIn = n.state === 'open' ? (ui.negIn || L.negBest(n.id)) : ui.negIn; autosave(); render(); },
    negCounter() { const r = L.negCounter(); if (!r.ok && r.msg) toast(r.msg); autosave(); render(); },
    negCard(a) { const r = L.negCard(a, ui.negRole || undefined); if (!r.ok && r.msg) toast(r.msg); if (L.S.neg && L.S.neg.state === 'open' && a !== 'time') ui.negTab = 'cards'; autosave(); render(); },
    meetCard(a) { const r = L.meetCard(a, ui.negRole || undefined); if (!r.ok && r.msg) toast(r.msg); autosave(); render(); },
    negReply(a) { const r = L.negReply(a); if (!r.ok && r.msg) toast(r.msg); autosave(); render(); },
    meetEnd() { const n = L.S.neg; if (n && n.kind === 'meeting') L._meetFinish(n); autosave(); render(); },
    negLeave() { L.negLeave(); autosave(); render(); },
    negExit() { const n = L.S.neg; negSync(); if (n && n.kind === 'meeting' && n.state === 'open' && n.round === 0) { L.S.neg = null; } else if (n && (n.state !== 'open' || n.kind === 'meeting')) L.negClose(); ui.negOpen = false; negBackTo(); autosave(); },
    negDone() { negSync(); L.negClose(); ui.negOpen = false; ui.negIn = null; negBackTo(); autosave(); },
    integrityRun() { ui.integ = L.integrity(); render(); },
    recSet(a) { const [k, v] = a.split('|'), R = ui.rec; if (k === 't') R.t = v; else if (k === 'v') R.v = v; else if (k === 'atc') R.atc = v; else if (k === 'src') R.src = v; else if (k === 'farm') R.farm = v === '1'; else if (k === 'q') R.q = v === '1'; R.n = 50; render(); const w = document.querySelector('table.rec'); if (w && w.parentElement) { w.parentElement.scrollTop = 0; w.parentElement.scrollLeft = 0; } },
    recSort(a) { const [t, k] = a.split('|'), st = ui.rec.s[t]; if (st.k === k) st.d = -st.d; else { st.k = k; st.d = REC_LOW.has(k) ? 1 : -1; } render(); }, recMore() { ui.rec.n += 50; render(); },
    newsCat(a) { ui.newsCat = a || ''; ui.newsN = 30; render(); }, newsMine() { ui.newsMine = !ui.newsMine; ui.newsN = 30; render(); }, newsMore() { ui.newsN = (ui.newsN || 30) + 30; render(); },
    storyTab(a) { if (a === 'chal' || a === 'annal') { ui.carTab = a === 'chal' ? 'goal' : 'annal'; A.go('career'); return; } ui.storyTab = a; render(); }, carTab(a) { ui.carTab = a; render(); }, storyMin(a) { ui.storyMin = +a; render(); },
    rolePick(a) { const [id, r] = a.split('|'), e = L.setRole(id, r); if (e) toast(e); else { toast(`${P(id).ko}: ${r === 'SP' ? '선발' : '구원'}로 지정`); autosave(); } render(); },
    devPlan(a) { const [id, pl] = a.split('|'), e = L.setDevPlan(id, pl); if (e) toast(e); else { toast(`${P(id).ko}: 육성 방향 ${L.planName(pl)}`); autosave(); } render(); },
    abrCall(a) { const e = L.abroadContact(a, 'call'); toast(e || '안부를 전했습니다.'); if (!e) autosave(); render(); },
    abrVisit(a) { const e = L.abroadContact(a, 'visit'); toast(e || '현지를 찾아 응원했습니다.'); if (!e) autosave(); render(); },
    postReq(a) { const e = L.requestPosting(a); toast(e || '포스팅을 공시했습니다. 결과는 재계약 마감 때 나옵니다.'); if (!e) autosave(); render(); },
    grantIv(a) { const e = L.grantInterview(a); toast(e || '단독 인터뷰를 했습니다.'); if (!e) autosave(); render(); },
    hireCoach(a) { const e = L.hireCoach(a); if (e) toast(e); else { toast('코치를 영입했습니다.'); autosave(); } render(); },
    fireCoach(a) { const e = L.fireCoach(a); if (e) toast(e); else autosave(); render(); },
    excConfirm() { const el = $('[data-sel="excprompt"]'); const e = L.confirmExc(el ? el.value : null); if (e) toast(e); else { toast('예외 선수를 확정했습니다.'); autosave(); } render(); },
    allowOver(_a, el) { L.setAllowOver(!!(el && el.checked)); toast(el && el.checked ? '상한 초과 영입을 허용했습니다.' : '상한 초과 영입을 막습니다.'); autosave(); },
    setExc() { const el = $('[data-sel="excsel"]'); if (!el) return; const e = L.setCbtExc(el.value); if (e) toast(e); else { toast('예외 선수를 지정했습니다.'); autosave(); } render(); },
    ticket(a) { if (L.setTicketPolicy(U(), +a)) { toast(`티켓 가격 ${+a === 1 ? '유지' : (+a > 1 ? '+' : '') + Math.round((+a - 1) * 100) + '%'}`); autosave(); render(); } },
    navSheet() { ui.navSheet = !ui.navSheet; render(); },
    ibF(a) { ui.ibf = a; ui.ibx = null; render(); },
    ibSel(a) { ui.ibx = a; render(); const d = document.querySelector('.ibdet'); if (d && window.matchMedia && window.matchMedia('(max-width: 767px)').matches) window.scrollTo(0, 0); },
    ibBack() { ui.ibx = null; render(); },
    ibOpen(a) { ui.ibx = a; ui.ibf = 'all'; A.go('inbox'); },
    skipStart() { const r = L.skipStart(); if (!r.ok) { toast(r.why); return; } autosave(); toast(`${P(r.skipped).ko} 등판을 거릅니다 — ${L.dateStr(r.d)} 선발: ${P(r.next).ko}`); render(); },
    ibCat(a) { ui.ibx = null; ui.ibf = a; A.go('inbox'); },
    goG(a) { ui.sel = null; const g = GROUPS.find(x => x[0] === a); ui.last = ui.last || {}; ui.screen = ui.last[a] && g[2].includes(ui.last[a]) ? ui.last[a] : g[2][0]; ui.modal = null; render(); window.scrollTo(0, 0); },
    go(a) { ui.navSheet = false; ui.sel = null; ui.last = ui.last || {}; const gg = GROUPS.find(x => x[2].includes(a)); if (gg) ui.last[gg[0]] = a; ui.screen = a; ui.modal = null; render(); window.scrollTo(0, 0); },
    reelGo(a) { const w = document.querySelector('.reelw'); if (w) w.scrollBy({ left: (+a) * w.clientWidth * 0.9, behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
    gmToggle(a) { L.setGm(a, !L.gmOn(a)); autosave(); render(); },
    supportAsk() { const cs = L.supportContractShort(), a = +(ui.askAmt || 0) || (cs > 0 ? Math.ceil(cs) : Math.max(1, Math.round(L.budgetPlan().env * 0.02))); const r = L.supportAsk(a); toast(r.msg); autosave(); render(); },
    eraToggle() { L.setEraOn(!L.era().on); autosave(); render(); },
    rbSign(a) { const e = L.signRebuild(+a); if (e) return toast(e); toast(`${a}년 리빌딩 계약을 맺었습니다.`); autosave(); render(); },
    rbEnd() { if (!ui.rbEndAsk) { ui.rbEndAsk = true; render(); return toast('한 번 더 누르면 계약을 중도 종료합니다(이사회 신뢰도 −3).'); } ui.rbEndAsk = false; const e = L.endRebuild(); if (e) return toast(e); autosave(); render(); },
    gmRun() { const d = L.gmRunNow(); toast(d.length ? `단장이 처리했습니다: ${d.join('·')} — 단장 보고서를 확인하세요` : '지금 단계에서 맡길 업무가 없습니다.'); autosave(); render(); },
    adv(a) { ui.lastStop = ''; if (L.S.faMkt && !L.S.faMkt.closed) { toast('FA 협상 기간입니다. 이적시장 > FA 시장에서 날짜를 진행하거나 FA를 마감하세요.'); ui.screen = 'market'; ui.market = 'fa'; render(); return; } if (compGate() || decGate()) return; const live = ui.liveMode && (L.S.phase === 'preseason' || L.S.phase === 'regular'), before = snapshot(); L.clutchUI = !live; L.decUI = true; let r; try { r = L.advance(+a, live, true); } finally { L.clutchUI = false; L.decUI = false; } if (r.status === 'decide') { decStop(r, before); return; } if (r.status === 'draft') { goDraft(before); return; } if (r.status === 'clutch') { openClutch(r, before); return; } if (r.status === 'userGame') { afterAdvance(r); return; } if (r.status === 'seasonEnd') toast('정규시즌이 끝났습니다.'); if (r.status === 'event') toast('새 소식이 도착했습니다. 수신함에서 결정하세요.'); openResultSheet(before); autosave(); render(); },
    advMoment() { if (L.S.faMkt && !L.S.faMkt.closed) { toast('FA 협상 기간입니다. 이적시장 > FA 시장에서 날짜를 진행하거나 FA를 마감하세요.'); ui.screen = 'market'; ui.market = 'fa'; render(); return; } if (compGate() || decGate()) return; const live = ui.liveMode && (L.S.phase === 'preseason' || L.S.phase === 'regular'), before = snapshot(); L.clutchUI = !live; L.decUI = true; let r; try { r = L.advanceMoment(live, ui.hl); } finally { L.clutchUI = false; L.decUI = false; } if (r.status === 'decide') { decStop(r, before); return; } if (r.status === 'draft') { goDraft(before); return; } if (r.status === 'clutch') { openClutch(r, before); return; } if (r.status === 'highlight') { ui.lastStop = r.reason; openLiveCtx(r.ctx, `하이라이트 — ${r.ctx.live.inning}회 ${r.ctx.live.top ? '초' : '말'} ${KO[r.ctx.live.away]} ${r.ctx.live.score.away} : ${r.ctx.live.score.home} ${KO[r.ctx.live.home]} 접전, 여기서부터 직접 지휘합니다`); return; } if (r.status === 'userGame') { ui.lastStop = r.reason || ''; if (r.reason) toast('멈춤: ' + r.reason); afterAdvance(r); return; } ui.lastStop = r.status === 'moment' ? r.reason : (r.status === 'seasonEnd' ? '정규시즌 종료' : ''); if (r.status === 'moment') toast('멈춤: ' + r.reason); if (r.status === 'seasonEnd') toast('정규시즌이 끝났습니다.'); openResultSheet(before); autosave(); render(); },
    stopSet(a, el) { L.setStop(a, el.checked); autosave(); },
    advAuto(a) { ui.lastStop = ''; if (L.S.faMkt && !L.S.faMkt.closed) { toast('FA 협상 기간입니다. 이적시장 > FA 시장에서 날짜를 진행하거나 FA를 마감하세요.'); ui.screen = 'market'; ui.market = 'fa'; render(); return; } if (compGate() || decGate()) return; const before = snapshot(); L.decUI = true; let r; try { r = L.advance(+a, false, true); } finally { L.decUI = false; } if (r.status === 'decide') { decStop(r, before); return; } if (r.status === 'draft') { goDraft(before); return; } openResultSheet(before); if (r.status === 'seasonEnd') toast('정규시즌이 끝났습니다.'); if (r.status === 'event') toast('새 소식이 도착했습니다. 수신함에서 결정하세요.'); autosave(); render(); },
    startPost() { const my = L.standings().find(x => x.team === U()); L.startPostseason(); if (my.rank > 5) { while (!L.S.post.done) L.simPostGame(); } autosave(); render(); },
    postNext() { if (L.userInPost()) { ui.liveMode ? A.postLive() : A.postAuto(); return; } const r = L.simPostGame(); if (r) openPostSheet([r]); autosave(); render(); },
    postAll() { let n = 0; const list = []; while (!L.S.post.done && !L.userInPost() && n++ < 40) { const r = L.simPostGame(); if (r) list.push(r); } if (list.length) openPostSheet(list); autosave(); render(); },
    postLive() { openLive(null, 0, true); },
    preStart() { const pre = ui.pre; if (!pre) return; ui.pre = null; startPlay(pre.g, pre.idx); },
    preInstant() { const pre = ui.pre; if (!pre) return; ui.pre = null; openLive(pre.g, pre.idx, false); const lv = ui.live; if (!lv) return; lv.instant = true; L.playAuto(lv.ctx); A.liveFinish(); },   /* 즉시 결과: 자동 진행과 같은 경로(playAuto → finishUserGame) */
    watchSet(a) { const [x, y] = String(a).split(':'); if (x === 'watch') setPref('watch', WATCH.some(w => w[0] === y) ? y : 'all'); else if (x === 'flow') setPref('flowMs', String(FLOWS.some(f => String(f[0]) === y) ? +y : 700)); else if (x === 'stop') { const [k, v] = y.split('='); if (['stopRisp', 'stopClose', 'stopLead'].includes(k)) setPref(k, v === '1' ? '1' : '0'); if (k === 'stopFat') setPref('stopFat', String([0, 15, 30].includes(+v) ? +v : 0)); } render(); },
    preSkip(_a, el) { setPref('briefSkip', el && el.checked ? '1' : '0'); },
    preUndo() { L.clearTonight(); if (ui.pre) ui.pre.pg = null; toast('오늘 타순 적용을 취소했습니다.'); render(); },
    preApply() {
      const pre = ui.pre, pg = pre && pre.pg; if (!pg || pg.keep) return;
      const nm = list => list.map((u, i) => `${i + 1}. ${esc(u.ko)} <span class="muted small">${esc(posName[u.pos] || u.pos)}</span>`).join('<br>');
      askConfirm({ title: '오늘 타순 적용', ok: '이번 경기만 적용',
        rows: [['현재 타순', nm(pg.cur)], ['제안 타순', nm(pg.sug)], ['기대 득점(추정)', `${pg.curExp.toFixed(2)} → <b class="pos">${pg.sugExp.toFixed(2)}</b> (+${pg.gain.toFixed(2)}/경기)`]],
        notes: [{ t: '이번 경기에만 적용됩니다. 경기가 끝나면 원래 라인업(저장된 라인업·프리셋)으로 돌아가며, 프리셋이 켜져 있어도 오늘은 이 타순이 우선합니다.' }, { t: '기대 득점은 모델 추정이며 결과를 보장하지 않습니다.', cls: 'muted' }],
        run: () => { const err = L.applyTonight(pg.sug.map(u => ({ id: u.id, pos: u.pos }))); if (err) toast(err); else { ui.pre.pg = null; toast('오늘 타순을 적용했습니다.'); } render(); } });
    },
    postAuto() { const c = L.startUserPostGame(); L.playAuto(c); const r = L.finishUserPostGame(c); openPostSheet([r]); autosave(); render(); },
    toOff() { L.startOffseason(); ui.screen = 'offseason'; autosave(); render(); },
    rfilter(a) { ui.rf.f = a; ui.rmore = {}; render(); },
    compClose() { ui.comp = null; render(); },
    compPick(id) { ui.comp = id; ui.compF = 'all'; render(); },
    compF(k) { ui.compF = k; render(); const sh = document.querySelector('.sheet'), st = sh && sh.querySelector('.stick'), ls = st && st.nextElementSibling; if (sh && ls) { const want = sh.scrollTop + ls.getBoundingClientRect().top - sh.getBoundingClientRect().top - st.offsetHeight; if (sh.scrollTop > want) sh.scrollTop = Math.max(0, want); } },   /* 필터를 바꾸면 새 목록의 처음부터 */
    arbOpen(a) { ui.arb = a; ui.arbClub = null; render(); }, arbClose() { ui.arb = null; render(); },
    arbFile(a) { const v = +($('[data-sel="arbclub"]') || {}).value, r = L.arbFile(a, v); if (typeof r === 'string') toast(r); else { autosave(); } render(); },
    arbAccept(a) { const e = L.arbAccept(a); if (e) toast(e); else { toast('연봉조정 결과로 1년 계약했습니다.'); ui.arb = null; autosave(); } render(); },
    arbRefuse(a) { const e = L.arbRefuse(a); if (e) toast(e); else { toast('합의를 거부해 자유계약선수로 공시했습니다.'); ui.arb = null; autosave(); } render(); },
    injAuto(a) { L.S.injAuto = a; toast(a === 'off' ? '부상 자동 관리: 끔(직접 관리)' : a === 'fill' ? '부상 자동 관리: 부상 공백을 2군에서 자동으로 채웁니다' : '부상 자동 관리: 대체 콜업 + 복귀 자동 등록'); autosave(); render(); },
    autoCallup() { const r = L.autoCallup(), nm = { C: '포수', SP: '선발', IF: '내야', OF: '외야', RP: '구원' }; if (!r.done.length) toast(r.skipped.length ? r.skipped[0][1] : '콜업할 2군 선수가 없습니다.'); else { toast(`${r.done.length}명 콜업: ` + r.done.slice(0, 4).map(x => `${P(x.id).ko}(${nm[x.group]})`).join(', ') + (r.done.length > 4 ? ' 외' : '')); autosave(); } render(); },
    rmore(a) { ui.rmore = ui.rmore || {}; ui.rmore[a] = (ui.rmore[a] || 20) + 20; render(); },
    rview(a) { ui.rf.v = a; ui.rmore = {}; render(); },
    player(a) { if (ui.modal !== a) ui.mtab = 'sum'; ui.modal = a; ui.confirm = null; render(); }, mrec(a) { ui.mrec = a; render(); },
    farmF(a) { ui.farmF = a; render(); }, farmS(a) { ui.farmS = a; render(); },
    mtab2(a) { ui.mtab = a; render(); const b = document.querySelector('.modal .mbody'); if (b) b.scrollTop = 0; },
    mnav(a) { const p = P(ui.modal), list = ui.mlist && ui.mlist.includes(p.id) ? ui.mlist.map(P).filter(Boolean) : L.players(p.team).sort((x, y) => L.ovr(y) - L.ovr(x)), i = list.findIndex(x => x.id === p.id), n = list[(i + +a + list.length) % list.length]; if (n) { ui.modal = n.id; ui.confirm = null; render(); } },
    goTrain() { ui.modal = null; ui.screen = 'train'; const g = GROUPS.find(x => x[2].includes('train')); if (g) (ui.last = ui.last || {})[g[0]] = 'train'; render(); window.scrollTo(0, 0); },
    closeModal() { ui.modal = null; ui.confirm = null; render(); },
    toggleActive(a) { const p = P(a); if (!p.active) { openSwap(a); return; } const err = L.moveActive(a, !p.active); if (err) toast(err); else { autosave(); } render(); },
    swapFarm(a) { const [up, dn] = a.split('|'), err = L.swapActive(up, dn); if (err) toast(err); else { toast('콜업/말소를 완료했습니다.'); autosave(); } render(); },
    releaseAsk(a) { confirmRelease(a); },
    releaseNow(a) { if (true) { const r = L.releasePlayer(a); if (!r.ok) toast(r.msg); else { toast(`${P(a).ko} 방출 — 위약금 ${f1(r.cost.total)}억`); ui.modal = null; ui.confirm = null; autosave(); } } render(); },
    autoLineup() { L.autoSettings(U(), 'lineup'); autosave(); render(); },
    retAll(a) { ui.retAll = a === '1'; render(); },
    mgrResignAsk() { ui.resignAsk = true; render(); },
    mgrResignNo() { ui.resignAsk = false; render(); },
    mgrResign() { ui.resignAsk = false; const m = L.mgrResign(); toast(m || '자진 사퇴했습니다. 다음 구단을 고르세요.'); render(); },
    d2prot(a) { const m = L.d2ToggleProt(a); if (m) toast(m); render(); },
    d2wish(a) { const m = L.d2ToggleWish(a); if (m) toast(m); render(); },
    d2auto() { L.S.d2.prot = null; toast('보호선수를 평가 순으로 다시 정했습니다.'); render(); },
    mrepSel(a) { ui.mrep = a; ui.mrepOpen = true; render(); },
    mrepToggle() { ui.mrepOpen = !ui.mrepOpen; render(); },
    trophySel(a) { ui.trophy = ui.trophy === a ? '' : a; render(); },
    lpin(a) { if (L.togglePin(a)) { autosave(); render(); } else toast('고정은 9명까지입니다.'); },
    autoPitch() { L.autoSettings(U(), 'rotation'); L.autoSettings(U(), 'bullpen'); autosave(); render(); },
    lfix(a, b) { const set = L.team(U()).set, i = +a; set.lineup[i].id = b; autosave(); render(); toast('후보로 교체했습니다.'); },
    lmove(a, b) { const i = +a, j = i + (+b), l = L.team(U()).set.lineup; if (j < 0 || j > 8) return; [l[i], l[j]] = [l[j], l[i]]; autosave(); render(); },
    mtab(a) { ui.market = a; render(); },
    tgive(a, el) { ui.trade.give[el.checked ? 'add' : 'delete'](a); render(); }, tget(a, el) { ui.trade.get[el.checked ? 'add' : 'delete'](a); render(); },
    clearTrade() { ui.trade.give.clear(); ui.trade.get.clear(); render(); },
    ttStart() { const r = L.ttStart(ui.trade.team); if (!r.ok) toast(r.msg); ui.trade.cash = 0; autosave(); render(); },
    ttPropose() { const T = ui.trade, r = L.ttPropose([...T.give], [...T.get], +T.cash || 0); if (!r.ok && r.msg) toast(r.msg); autosave(); render(); },
    ttDo(a) { const T = ui.trade, r = L.ttAction(a, { give: [...T.give], get: [...T.get], cash: +T.cash || 0 }); if (!r.ok && r.msg) toast(r.msg); autosave(); render(); },
    ttAccept() { const tt = L.S.tt, c = tt && tt.counter; if (!c) return; const r = L.ttAcceptCounter(); if (r.agreed) { ui.trade.give = new Set(c.give); ui.trade.get = new Set(c.get); ui.trade.cash = c.cash; } else if (r.msg) toast(r.msg); autosave(); render(); },
    ttLeave() { L.ttLeave(); autosave(); render(); },
    doTrade() { confirmTrade(); },
    doTradeNow() { const T = ui.trade, r = L.executeTrade(T.team, [...T.give], [...T.get]); if (r.ok) { toast(`트레이드가 성사되었습니다${r.cash ? ` (현금 ${r.cash}억 지급)` : ''}. 영입한 선수는 2군에 있으니 1군에 등록하세요.`); T.give.clear(); T.get.clear(); T.cash = 0; autosave(); } else toast(r.why || '트레이드가 거절되었습니다.'); render(); },
    openFAMarket() { ui.screen = 'market'; ui.market = 'fa'; render(); window.scrollTo(0, 0); },
    takeOver(a) { if (L.takeOverTeam(a)) { toast(`${KO[a]} 감독으로 취임했습니다.`); ui.screen = 'home'; ui.viewTeam = null; autosave(); } render(); window.scrollTo(0, 0); },
    plan(a) { const [k, v] = a.split(':'), val = v === 'true' ? true : v === 'false' ? false : /^\d+$/.test(v) ? +v : v; if (L.setPlan(k, val)) { autosave(); render(); } },
    policy(a) { const [k, v] = a.split(':'); if (L.setPolicy(k, v)) { autosave(); render(); } },
    evChoice(a) { const [id, k] = a.split('|'), ev0 = ((L.S.events || {}).list || []).find(x => x.id === id); if (k === 'talk' && ev0 && (ev0.type === 'grievance' || ev0.type === 'request') && ev0.data.pid && P(ev0.data.pid)) { A.negOpen(`${ev0.data.pid}|meeting|${ev0.type}|${id}`); return; } const r = L.resolveEvent(id, k); if (r.need === 'swap') { const e = ((L.S.events || {}).list || []).find(x => x.id === id); openSwap(e.data.pid, id); return; } toast(r.msg || ''); if (r.ok) autosave(); render(); },
    persuade(a) { const pr = ui.persuade; if (!pr || pr.id !== a) return; const r = L.persuadeBoard(a, pr.offer); if (!r.ok) { toast(r.msg); } else { toast(r.success ? `이사회가 승인했습니다. ${P(a).ko} 영입 완료 (신뢰도 −${r.drop.toFixed(1)})` : r.msg); ui.persuade = null; autosave(); } render(); },
    protToggle() { ui.protOpen = !ui.protOpen; render(); },
    protAuto() { L.S.protect = undefined; render(); },
    protSet(a) { const S = L.S, cur = new Set(S.protect || L.compProtected(U(), 'B')); if (cur.has(a)) cur.delete(a); else { if (cur.size >= 25) { toast('보호선수는 최대 25명입니다.'); render(); return; } cur.add(a); } L.setProtect([...cur]); autosave(); render(); },
    persuadeCancel() { ui.persuade = null; render(); },
    fontSz(a) { setPref('fs', a); applyFont(); render(); },
    vibTog(a, el) { setPref('vib', el.checked ? '1' : '0'); render(); },
    mascotSet(a) { setPref('mascot', a); render(); },
    mascotClear() { setPref('mascot_img', ''); render(); },
    mascotCodeCopy() { const t = $('#mascotCodeOut'); if (!t) return; const done = () => toast('마스코트 코드를 복사했습니다. 앱의 같은 칸에 붙여넣으세요.'); const sel = () => { t.focus(); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } if (ok) done(); else toast('자동 복사가 막혀 있습니다. 코드 칸을 길게 눌러 전체 선택 후 복사해 주세요.'); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(done, sel); else sel(); },
    mascotCodeApply() { const t = $('#mascotCodeIn'), v = t ? t.value.replace(/\s+/g, '') : ''; const m = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.exec(v); if (!m || v.length > 400000) { toast('마스코트 코드 형식이 아닙니다. "코드 복사"로 받은 글자 전체를 붙여넣어 주세요.'); return; } let bin; try { bin = atob(v.slice(v.indexOf(',') + 1)); } catch (e) { toast('코드에서 이미지를 읽지 못했습니다.'); return; } const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); mascotLoad(new File([u], 'code.' + m[1], { type: 'image/' + m[1] })); },
    mascotPick() { const i = $('#mascotFile'); if (!i) return; try { i.value = ''; if (i.showPicker) i.showPicker(); else i.click(); } catch (e) { try { i.click(); } catch (e2) { toast('이 화면에서는 파일 고르기 창을 열 수 없습니다. 이미지를 복사해 붙여넣거나 끌어다 놓아 주세요.'); } } },
    sfxTog(a, el) { setPref('sfx', el.checked ? '1' : '0'); if (el.checked) FX.play('fanfare'); render(); },
    fav(a) { const f = favs(), i = f.indexOf(a); if (i >= 0) f.splice(i, 1); else f.push(a); autosave(); render(); },
    selClear() { ui.sel = null; render(); },
    lTap(a) { buzz(); const i = +a; if (!ui.sel || ui.sel.kind !== 'lu') ui.sel = { kind: 'lu', i }; else if (ui.sel.i === i) ui.sel = null; else { L.swapLineup(ui.sel.i, i); ui.sel = null; autosave(); } render(); },
    lBench(a) { buzz(); const sel = ui.sel; if (!sel) return; const e = L.replaceLineup(sel.i, a); if (e) toast(e); else { ui.sel = null; autosave(); } render(); },
    lposPick(a) { ui.posPick = +a; render(); }, lposClose() { ui.posPick = null; render(); },
    lposSet(a) { const [i, q] = a.split(':'); L.setLineupPos(+i, q); ui.posPick = null; autosave(); render(); },
    pTap(a) { buzz(); const [k, i] = a.split(':'), sl = pitchSlots().find(s => s.k === k && s.i === +i), cur = ui.sel && ui.sel.kind === 'p' ? ui.sel : null; if (!cur) ui.sel = { kind: 'p', k, i: +i }; else if (cur.k === k && cur.i === +i) ui.sel = null; else { const e = L.assignPitcher(cur.k, cur.i, sl.id); if (e) toast(e); ui.sel = null; autosave(); } render(); },
    pAssign(a) { buzz(); const sel = ui.sel; if (!sel) return; const e = L.assignPitcher(sel.k, sel.i, a); if (e) toast(e); else { ui.sel = null; autosave(); } render(); },
    swapPick(a) { buzz(); const sw = ui.swap; if (!sw) return; let err = null; if (a === 'none') { L.pushUndo('콜업'); err = L.moveActive(sw.up, true); } else err = L.swapActive(sw.up, a); if (err) { toast(err); return; }
      const up = P(sw.up); toast(`${up.ko} 콜업${a === 'none' ? '' : ' — ' + P(a).ko + ' 2군'}`); if (sw.ev) L.resolveEvent(sw.ev, 'callup', true); ui.swap = null; autosave(); render(); },
    swapClose() { ui.swap = null; render(); },
    chgConfirm() { L.confirmChanges(); toast('변경을 확정했습니다.'); autosave(); render(); },
    chgRevert() { if (L.revertToBase()) { toast('변경을 모두 취소했습니다.'); autosave(); } render(); },
    decGo() { decGate(); },
    decPol(a) { if (L.setDecPolicy(a)) toast({ must: '필수 결정만 마감일에 멈춥니다.', all: '모든 결정이 마감일에 멈춥니다.', off: '마감일에도 멈추지 않습니다(기본 선택으로 자동 처리).' }[a]); autosave(); render(); },
    evDeleg(a) { const r = L.evDelegate(a); toast(r.ok === false ? r.msg : `🤝 위임: '${String(r.label).replace(/ \(.*\)$/, '')}' — ${r.msg || '처리했습니다.'}`); autosave(); render(); },
    evDelegType(a, el) { const on = !!(el && el.checked); if (!L.evDelegType(a, on)) { toast('이 결정은 위임할 수 없습니다.'); render(); return; } toast(on ? `앞으로 '${EV_KIND[a] || a}' 결정은 스태프가 추천대로 처리합니다(설정에서 해제).` : `'${EV_KIND[a] || a}' 위임을 해제했습니다.`); autosave(); render(); },
    evDelegOff(a) { L.evDelegType(a, false); toast(`'${EV_KIND[a] || a}' 위임을 해제했습니다.`); autosave(); render(); },
    oddsSet(a) { L.S.oddsExact = a === 'exact'; toast(a === 'exact' ? '결정 카드에 정확한 확률을 보여 줍니다(새 결정부터).' : '결정 카드 확률을 범위로 보여 줍니다(새 결정부터).'); autosave(); render(); },
    inboxAll() { const r = L.resolveAllRecommended(); toast(`${r.length}건을 추천대로 처리했습니다.`); autosave(); render(); },
    undo() { const lab = L.undo(); toast(lab ? `되돌림: ${lab}` : '되돌릴 변경이 없습니다.'); if (lab) autosave(); render(); },
    presetSave(a) { L.pushUndo('라인업 프리셋'); if (L.savePreset(a)) { toast(`현재 라인업을 ${a === 'L' ? '좌투' : '우투'} 상대 프리셋으로 저장했습니다.`); autosave(); } render(); },
    presetClear(a) { L.pushUndo('라인업 프리셋'); L.clearPreset(a); autosave(); render(); },
    presetOn(a, el) { L.pushUndo('라인업 프리셋'); L.setPresetOn(el.checked); autosave(); render(); },
    quickClose() { ui.quick = null; render(); },
    quickAct(a) { const [id, k] = a.split('|'), p = P(id); ui.quick = null;
      if (k === 'toggle') { if (!p.active) { openSwap(id); return; } const err = L.moveActive(id, !p.active); if (err) toast(err); else autosave(); }
      else if (k === 'captain') { const e = L.setCaptain(id); if (e) toast(e); else { toast(L.S.captain === id ? `${p.ko} 주장 임명` : '주장 해임'); autosave(); } }
      else if (k === 'detail') ui.modal = id; render(); },
    captain(a) { const e = L.setCaptain(a); if (e) toast(e); else { toast(L.S.captain === a ? `${P(a).ko}을(를) 주장으로 임명했습니다.` : '주장을 해임했습니다.'); autosave(); } render(); },
    scoutHireA(a) { const e = L.scoutHire(a); if (e) toast(e); else { toast('스카우트를 영입했습니다.'); autosave(); } render(); },
    scoutVisitA(a) { const [id, sc] = a.split(':'); const e = L.scoutVisit(id, sc); if (e) toast(e); else { toast('직접 출장 관찰을 마쳤습니다(3회 관찰 분량).'); autosave(); } render(); },
    scoutVideoA(a) { const [id, sc] = a.split(':'); const e = L.scoutVideo(id, sc); if (e) toast(e); else { toast('영상 분석을 마쳤습니다.'); autosave(); } render(); },
    draftNeed(_a, el) { L.setDraftNeedOn(!!(el && el.checked)); render(); },
    scAutoOn(_a, el) { L.setScoutAuto('on', !!(el && el.checked)); autosave(); render(); },
    scAutoCat(a, el) { L.setScoutAuto('cat:' + a, !!(el && el.checked)); autosave(); render(); },
    scAutoNext(_a, el) { L.setScoutAuto('next', !!(el && el.checked)); autosave(); render(); },
    scAutoTarget(a) { L.setScoutAuto('target', a); autosave(); render(); },
    rptNow(a) { const r = L.reportMake(a); toast('보고서를 받았습니다: ' + r.title); autosave(); render(); },
    rptRead(a) { L.reportRead(a); },
    rptReadAll() { L.reportReadAll(); autosave(); render(); },
    calSel(a) { ui.calSel = +a; render(); },
    oppTab(a) { ui.oppTab = a; render(); }, themeSet(a) { setPref('theme', a); render(); }, densSet(a) { setPref('density', a === 'comfy' ? 'comfy' : 'dense'); render(); }, medTab(a) { ui.medTab = a; render(); },
    oppK(a) { ui.oppK = +a; render(); },
    oppApply() { const err = L.oppApplyToday(); toast(err || '오늘 경기에 추천 라인업을 적용했습니다(저장 라인업은 그대로).'); render(); },
    calMove(a) { const rg = L.calRange(), x = rg[+a]; if (x) { ui.calYM = x; ui.calSel = null; } render(); },
    calToday() { ui.calYM = null; ui.calSel = null; render(); },
    calGo(a) { const n = +a - L.S.day; if (!(n > 0)) { toast('이미 지난 날짜입니다.'); return; } ui.calSel = +a; A.advAuto(String(n)); },
    rgSel(a) { ui.rgSel = a; render(); },
    rgAssign(a) { const [id, R] = a.split(':'); const e = L.setScoutRegion(id, R || null); if (e) toast(e); else { toast(R ? `${L.regionName(R)} 권역을 맡겼습니다` : '권역 배정을 풀었습니다(전국)'); autosave(); } render(); },
    rgSweep(a) { const e = L.regionSweep(a); if (e) toast(e); else { toast('집중 방문을 마쳤습니다'); autosave(); } render(); },
    rgPool(a) { ui.scC = 1; if (a === 'univ') ui.scF = 'univ'; else { ui.scF = 'rg'; ui.scRg = a; } ui.fold.sc_pool = true; render(); setTimeout(() => { const el = document.querySelector('details[data-fold="sc_pool"]'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 30); },
    rtMore() { ui.rtMore = !ui.rtMore; render(); },
    rgFold(a) { const el = document.querySelector(`[data-act="rgFold"][data-a="${a}"]`), op = el ? el.dataset.open === '1' : foldOpen(a, true); ui.fold[a] = !op; setPref('fold_' + a, op ? '0' : '1'); render(); },
    foldOpenGo(a) { ui.fold[a] = true; render(); setTimeout(() => { const el = document.querySelector(`details[data-fold="${a}"]`); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 30); },
    scoutFocusA(a) { const [id, f] = a.split(':'); const e = L.setScoutFocus(id, f); if (e) toast(e); else autosave(); render(); },
    scoutFireA(a) { const e = L.scoutFire(a); if (e) toast(e); else autosave(); render(); },
    scoutWatchA(a) { const e = L.scoutWatch(a); if (e) toast(e); else autosave(); render(); },
    scoutStarA(a) { const e = L.scoutStar(a); if (e) toast(e); else autosave(); render(); },
    scoutAuto() { const n = L.scoutAutoWatch(10, ui.scC || 1); toast(n ? `${n}명을 관심 목록에 추가했습니다.` : '추가할 후보가 없거나 목록이 가득 찼습니다.'); autosave(); render(); },
    scoutProbeA(a) { const [id, sid] = a.split(':'), e = L.scoutProbe(id, sid); if (e) toast(e); else { toast('인성 조사를 마쳤습니다.'); autosave(); } render(); },
    scoutFor(a) { const [id, sid] = a.split(':'), e = L.scoutForeign(id, sid); if (e) toast(e); else { toast('외국인 조사를 마쳤습니다.'); autosave(); } render(); },
    scoutCls(a) { ui.scC = +a; render(); },
    foreignWatchA(a) { const e = L.foreignWatch(a); if (e) toast(e); else autosave(); render(); },
    foreignStarA(a) { const e = L.foreignStar(a); if (e) toast(e); else autosave(); render(); },
    foreignAuto() { const n = L.foreignAutoWatch(4); toast(n ? `${n}명을 관심 목록에 추가했습니다.` : '추가할 후보가 없거나 목록이 가득 찼습니다.'); autosave(); render(); },
    foreignFilter(a) { ui.fF = a; render(); },
    grOpen() { ui.gr = { i: 0, shown: false, sum: false }; render(); }, grShow() { ui.gr.shown = true; render(); growthAnimate(); },
    grNext() { const n = (L.growthReveal() || { reveal: [] }).reveal.length; if (ui.gr.i < n - 1) { ui.gr.i++; ui.gr.shown = false; } else ui.gr.sum = true; render(); }, grPrev() { if (ui.gr.i > 0) { ui.gr.i--; ui.gr.shown = true; } render(); growthAnimate(); },
    grSum() { ui.gr = { i: 0, shown: false, sum: true }; render(); }, grClose() { const gr = L.growthReveal(); if (gr) (ui.grSeen = ui.grSeen || {})[gr.year] = true; ui.gr = null; render(); }, grPlayer(a) { ui.gr = null; A.player(a); },
    econToggle() { const E = L.econ(); L.S.econ = Object.assign({}, L.S.econ || {}, { on: !E.on }); autosave(); toast(!E.on ? '재정 성장 가정을 켰습니다. 다음 시즌 정산부터 적용됩니다.' : '재정 성장 가정을 껐습니다.'); render(); },
    invMode(a) { const e = L.investSetMode(a); if (e) toast(e); autosave(); render(); },
    investRepair(a) { const e = L.investRepair(a); toast(e || '보수했습니다.'); if (!e) autosave(); render(); },
    investSpec(a) { const [k, sp] = a.split('|'); const e = L.investSetSpec(k, sp); toast(e || '특화를 정했습니다.'); if (!e) autosave(); render(); },
    stadAsk() { const r = L.stadAsk(ui.stSeats || 2000, ui.stShare || 0.25); toast(r.msg); if (r.ok) autosave(); render(); },
    rights(a) { const e = L.rightsDecide(a); toast(e || (a === 'decline' ? '갱신하지 않기로 했습니다.' : '갱신에 합의했습니다.')); if (!e) autosave(); render(); },
    loanTake() { const F = L.fundInfo(); const e = L.takeLoan(ui.loanAmt || Math.min(F.room, 10)); toast(e || '대출을 받았습니다.'); if (!e) autosave(); render(); },
    ltAsk() { const F = L.fundInfo(); const r = L.ltAsk(ui.ltAmt || Math.min(F.ltMax, 30)); toast(r.msg); if (r.ok) autosave(); render(); },
    investAsk(a) { confirmInvest(a); }, investDo(a) { const e = L.investBuy(a); if (e) toast(e); else { toast('착공했습니다. 다음 시즌 개막 때 완공됩니다.'); autosave(); } render(); },
    searchOpen() { ui.search = { q: '' }; render(); setTimeout(() => { const i = $('#gsq'); if (i) i.focus(); }, 40); }, searchClose() { ui.search = null; render(); },
    searchPick(a) {
      const k = a.slice(0, 1), v = a.slice(2); ui.recent = ui.recent || []; let label = '', sub = '';
      if (k === 'p' && P(v)) { label = P(v).ko; sub = `${P(v).team === 'FA' ? 'FA' : KO[P(v).team] || ''} ${pos(P(v))}`; } else if (k === 't') { label = KO[v]; sub = '팀 정보'; } else if (k === 's') { label = SCR[v]; sub = '화면'; }
      if (label) ui.recent = [{ k: a, label, sub }].concat(ui.recent.filter(r => r.k !== a)).slice(0, 6);
      ui.search = null; if (k === 'p') A.player(v); else if (k === 't') A.team(v); else if (k === 's') A.go(v); else render();
    },
    cmpAdd(a) { ui.cmp = ui.cmp || []; if (ui.cmp.includes(a)) { toast('이미 비교 목록에 있습니다.'); return; } if (ui.cmp.length >= 3) { toast('비교는 최대 3명까지입니다. 하나를 제외하세요.'); return; } ui.cmp.push(a); toast(`${P(a).ko} 비교 목록에 추가 (${ui.cmp.length}/3)`); render(); if (ui.search) setTimeout(() => { const i = $('#gsq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 0); },
    cmpDel(a) { ui.cmp = (ui.cmp || []).filter(x => x !== a); if (ui.cmp.length < 2) ui.cmpOpen = false; render(); }, cmpClear() { ui.cmp = []; ui.cmpOpen = false; render(); },
    cmpOpen() { if ((ui.cmp || []).length >= 2) { ui.cmpOpen = true; ui.search = null; ui.modal = null; render(); } }, cmpClose() { ui.cmpOpen = false; render(); },
    cmpPlayer(a) { ui.cmpOpen = false; A.player(a); },
    cfDo() { const c = ui.cf; ui.cf = null; if (c && c.run) c.run(); else render(); }, cfClose() { ui.cf = null; render(); },
    subOpen(a) { ui.subFor = a; ui.subCand = null; ui.subMo = null; render(); }, subClose() { ui.subFor = null; render(); },
    subSignA(a) {
      const c = P(ui.subCand || ($('[data-sel="subcand"]') || {}).value), mo = ui.subMo || +($('[data-sel="submo"]') || {}).value || 1, o = P(a); if (!c) { toast('후보를 고르세요.'); return; }
      const cost = L.subCost(mo, o.aq), room = L.finReady() ? L.faRoom(U()) : 1e9, dl = L.postDeadline();
      askConfirm({ title: `${c.ko} 대체 외국인 계약`, ok: '계약 확정', disabled: room < cost, rows: [['대체 대상', `${esc(o.ko)} (${esc(o.inj ? o.inj.dx : '부상')} · 복귀 ${esc(L.injDateStr(o))}) → 재활 선수명단`], ['대체 선수', `${esc(c.ko)} <span class="muted small">(${pos(c)} ${c.age}세 · ${L.hiddenForeign(c) ? '추정 ' + Math.round(L.fEst(c).o) : 'OVR ' + L.ovr(c)})</span>`], ['계약 기간', `${mo}개월`], ['비용', `<b>${cost}억</b> (월 ${o.aq ? '0.28' : '1.4'}억 × ${mo}개월, 올해 비용으로 즉시 확정)`], ['FA 여유자금', `${room.toFixed(1)}억 → ${(room - cost).toFixed(1)}억`], ['일반 외국인 한도', '3명 한도 밖(대체 계약)'], ['포스트시즌', dl.passed ? '<b class="neg">8월 15일 이후라 출전 불가</b>' : '출전 가능(8월 15일 이전)']], notes: [{ t: '계약이 끝나거나 해지하면 즉시 FA로 공시되며 지급한 비용은 돌려받지 못합니다.' }], run: () => A.subSignDo(a) });
    },
    subSignDo(a) { const e = L.subSign(a, ui.subCand || ($('[data-sel="subcand"]') || {}).value, ui.subMo || +($('[data-sel="submo"]') || {}).value || 1); if (e) toast(e); else { toast('대체 외국인을 영입했습니다.'); ui.subFor = null; autosave(); } render(); },
    subExtendA(a) { const e = L.subExtend(a, 1); if (e) toast(e); else { toast('계약을 1개월 연장했습니다.'); autosave(); } render(); },
    subDecideA(a) {
      const [id, ch] = a.split(':'); if (ch === 'convert') { const pv = L.subConvertPreview(id); if (pv && pv.ok) { askConfirm({ title: `${pv.c.ko} 정식 전환`, ok: '정식 전환 확정', rows: [['정식 전환', `${esc(pv.c.ko)} <span class="muted small">(OVR ${L.ovr(pv.c)})</span>`], ['웨이버 대상', `${esc(pv.o.ko)} <span class="muted small">(${money(pv.o.contract.salary)} · 위약금 ${pv.rel.total.toFixed(1)}억)</span>`], ['새 계약', `${pv.sal}억 (잔여 ${pv.rem.toFixed(1)}개월 × 월 1.4억 한도)`], ['교체 횟수', `${pv.sw.n}/${pv.sw.max}회 → ${pv.sw.n + 1}/${pv.sw.max}회`], ['이사회 신뢰도', pv.rel.trust < 0 ? `<b class="neg">${pv.rel.trust}</b>` : '변화 없음']], notes: [{ t: '기존 선수는 방출(웨이버)되고 되돌릴 수 없습니다.' }], run: () => A.subDecideDo(a) }); return; } }
      A.subDecideDo(a);
    },
    subDecideDo(a) { const [id, ch] = a.split(':'); const e = L.subDecide(id, ch); if (e) toast(e); else { toast(ch === 'convert' ? '정식 외국인으로 전환했습니다.' : '대체 계약을 해지했습니다.'); autosave(); } render(); },
    scoutOpen(a) { ui.scoutId = a; render(); }, scoutClose() { ui.scoutId = null; render(); },
    scoutFilter(a) { ui.scF = a; render(); }, scoutSort(a) { ui.scS = a; render(); },
    trainSide(a) { const [s, k, v] = a.split(':'); if (L.setTrainSide(s, k, v)) { autosave(); render(); } },
    trainPreset(a) { const e = L.applyTrainPreset(a); if (e) toast(e); else { toast('훈련 프리셋을 적용했습니다.'); autosave(); } render(); },
    trainPresetSave() { const e = L.saveTrainPreset(($('#presetName') || {}).value); if (e) toast(e); else { toast('현재 설정을 프리셋으로 저장했습니다.'); autosave(); } render(); },
    trainPresetDel(a) { const e = L.deleteTrainPreset(a); if (e) toast(e); else autosave(); render(); },
    slotAddWeakDo(a) { const [id, f] = a.split(':'); const e = L.slotAddWeak(id, f); if (e) toast(e); else { toast('약점 보완 개별 훈련을 시작했습니다.'); autosave(); } render(); },
    skillStartA(a) { const [id, k] = a.split(':'); const e = L.skillStart(id, k); if (e) toast(e); else { toast('기술 습득 프로젝트를 시작했습니다.'); autosave(); } render(); },
    skillCancelA(a) { const e = L.skillCancel(a); if (e) toast(e); else autosave(); render(); },
    planSel(a) { if (ui.planSel !== a) ui.planDraft = null; ui.planSel = a; render(); const el = $('#planSheet'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); },
    planSlot(a) { ui.planCoach = a; ui.planSel = null; ui.planDraft = null; toast('아래 \'코치 없는 선수\'에서 넣을 선수를 고르세요.'); render(); },
    planClose() { ui.planSel = null; ui.planDraft = null; ui.planCoach = undefined; render(); },
    planDraftA(a) { const d = ui.planDraft; if (!d) return; const i = a.indexOf(':'), k = a.slice(0, i), v = a.slice(i + 1); if (k === 'r') d.r = +v; else if (k === 'f2') { d.f2 = v || null; if (d.f2 && !(d.r < 1)) d.r = 0.7; if (!d.f2) d.r = 1; } else d[k] = v; if (k === 'focus' && d.f2 === v) { d.f2 = null; d.r = 1; } render(); },
    planRecommend() { const d = ui.planDraft, p = d && P(d.id); if (!p) return; const pk = L.planAutoPick(p); Object.assign(d, { focus: pk.focus, f2: pk.f2 || null, r: pk.f2 ? pk.r : 1, inten: pk.inten, goal: pk.goal }); render(); },
    planApply() { const d = ui.planDraft; if (!d) return; const p = P(d.id), w = d.goal === 'weak' && p ? (L.trainWeakness(p).find(x => x.focus === d.focus) || {}).stat || null : null; const e = L.planAssign(d.id, d.coach || null, { focus: d.focus, f2: d.f2 || null, r: d.f2 ? d.r : 1, inten: d.inten, goal: d.goal, weak: w }); if (e) toast(e); else { toast(d.isNew ? '개인 지도를 시작했습니다.' : '계획을 바꿨습니다.'); ui.planDraft = null; ui.planCoach = undefined; autosave(); } render(); },
    planEnd(a) { const e = L.slotRemove(a); if (e) toast(e); else { toast('개인 지도를 끝냈습니다. 이제 그룹·팀 설정을 따릅니다.'); ui.planSel = null; ui.planDraft = null; autosave(); } render(); },
    planAutoA() { const r = L.planAuto(); toast(r.n ? `${r.n}명을 코치에게 맡겼습니다: ${r.names.slice(0, 4).join(', ')}${r.n > 4 ? ' 외' : ''}` : '남은 코치 자리가 없거나 맡길 선수가 없습니다.'); if (r.n) autosave(); render(); },
    cbRole(a) { ui.cbRole = a; render(); },
    slotAddDo(a) { const e = L.slotAdd(a); if (e) toast(e); else { toast('개별 훈련을 시작했습니다.'); autosave(); } render(); },
    slotAddPick() { const id = ui.slotPick; if (!id) return toast('추가할 선수를 선택하세요.'); const e = L.slotAdd(id); if (e) toast(e); else { ui.slotPick = ''; autosave(); } render(); },
    slotSetA(a) { const [id, k, v] = a.split(':'), e = L.slotSet(id, k, v); if (e) toast(e); else autosave(); render(); },
    posTrainA(a) { const [id, q] = a.split('|'), e = L.posTrainStart(id, q); if (e) toast(e); else { toast(`${P(id).ko}: ${posName[q]} 포지션 훈련을 시작했습니다.`); autosave(); } render(); },
    posTrainStopA(a) { const e = L.posTrainStop(a); if (e) toast(e); else autosave(); render(); },
    posMainA(a) { const [id, q] = a.split('|'), e = L.posMainChange(id, q); if (e) toast(e); else { toast(`${P(id).ko}의 주 포지션을 ${posName[q]}로 바꿨습니다.`); autosave(); } render(); },
    slotRemoveA(a) { const e = L.slotRemove(a); if (e) toast(e); else autosave(); render(); },
    campSet(a) { const [s, f, lv] = a.split(':'), e = L.setCamp(s, f, +lv); if (e) toast(e); else autosave(); render(); },
    team(a) { ui.viewTeam = a; ui.screen = 'teams'; ui.modal = null; render(); window.scrollTo(0, 0); },
    faOverToggle() { ui.faOver = !ui.faOver; render(); },
    fatab(a) { ui.faTab = a; render(); },
    faDay(a) { const k = L.faAdvance(+a); toast(L.S.faMkt ? `${L.faDateStr(L.S.faMkt.day)}가 되었습니다.` : ''); if (k) autosave(); render(); },
    guideOff() { setPref('guide_off', '1'); render(); },
    frontClose(a) { L.frontSeenUpTo(+a); ui.frontView = null; autosave(); render(); },
    frontView(a) { ui.frontView = +a; render(); }, frontNews(a) { L.frontSeenUpTo(+a); ui.frontView = null; autosave(); A.go('news'); },
    frontSave(a) {   // 1면 PNG: claude.ai 뷰어에서는 downloads 기능(뷰어 확인 후 저장), 단독 파일(index.html)에서는 일반 내려받기
      const el = document.querySelector('.frontsvg'); if (!el) return;
      const toPng = () => new Promise((res, rej) => { try { const xml = new XMLSerializer().serializeToString(el), img = new Image(), url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' })); img.onload = () => { const c = document.createElement('canvas'); c.width = 720; c.height = 960; c.getContext('2d').drawImage(img, 0, 0, 720, 960); URL.revokeObjectURL(url); c.toBlob(b => b ? res(b) : rej(new Error('png')), 'image/png'); }; img.onerror = rej; img.src = url; } catch (e) { rej(e); } });
      const name = `kbo_front_${a}.png`;
      toPng().then(async blob => {
        if (window.claude && window.claude.use) { const dl = await window.claude.use('downloads'); if (!dl) { toast('이 화면에서는 파일 저장을 쓸 수 없습니다.'); return; }
          try { await dl.save({ filename: name, data: blob }); toast('1면 이미지를 저장했습니다.'); } catch (e) { const c = e && e.code; toast(c === 'declined' ? '저장을 취소했습니다.' : c === 'rate_limited' ? '잠시 후 다시 시도해 주세요.' : c === 'host_unavailable' ? '이 앱에서는 저장할 수 없습니다. 브라우저나 컴퓨터에서 열어 주세요.' : '이미지를 저장하지 못했습니다.'); } return; }
        const u = URL.createObjectURL(blob), aa = document.createElement('a'); aa.href = u; aa.download = name; document.body.appendChild(aa); aa.click(); aa.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);   // 단독 실행(index.html)
      }).catch(() => toast('이미지로 저장하지 못했습니다.'));
    },
    hubEv() { const e = document.querySelector('.evcard'); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'start' }); else toast('지금 처리할 일이 없습니다.'); },
    champClose() { ui.champEnd = false; render(); },
    cardsClose() { L.S.cardNew = []; autosave(); render(); },
    asmTip(a) { toast(a); },
    dSel(a) { ui.dsel = a; render(); },
    dTab(a) { ui.dtab = a; render(); },
    depthGo(a) { ui.dsel = a; ui.dtab = 'now'; ui.scoutId = null; A.go('depth'); },
    toastClose() { ui.toast = null; clearTimeout(toast.t); const t = $('.toast'); if (t) t.remove(); },
    faClose() { L.closeFA(); toast('FA 협상을 마감했습니다.'); autosave(); render(); },
    faBeat(a) { const p = P(a), q = k => $(`[data-sel="${k}"][data-a="${a}"]`), y = q('fayears'), b = L.faBeat(p, U(), y ? +y.value : undefined); (ui.faIn = ui.faIn || {})[a] = { years: b.years, salary: b.salary, bonus: b.bonus }; render(); },
    signFA(a) { confirmFA(a); },
    signFADo(a) { const q = k => $(`[data-sel="${k}"][data-a="${a}"]`), y = q('fayears'), sal = q('fasal'), bon = q('fabonus'), e = L.signFA(a, y && sal ? { years: +y.value, salary: +sal.value, bonus: bon ? +bon.value : 0 } : undefined); (ui.faIn = ui.faIn || {})[a] = y && sal ? { years: +y.value, salary: +sal.value, bonus: bon ? +bon.value : 0 } : undefined; if (e && e.startsWith('예산 부족') && y && sal) { ui.persuade = { id: a, offer: { years: +y.value, salary: +sal.value, bonus: bon ? +bon.value : 0 } }; toast(e); autosave(); } else if (e) { toast(e); autosave(); } else { ui.persuade = null; delete ui.faIn[a]; toast(P(a).foreign ? `${P(a).ko} 계약 완료. ${P(a).active ? '1군 엔트리에 등록했습니다.' : '1군 엔트리가 가득 차 2군에서 대기합니다.'}` : `${P(a).ko} 영입 완료. 2군에 등록되었습니다.`); openSignSheet(a); autosave(); } render(); },
    resignAll() { const n = L.resignAll(); toast(`${n}명 재계약했습니다.`); autosave(); render(); },
    foreignSlot(a) { ui.fslot = a; render(); }, fslotClose() { ui.fslot = null; render(); },
    fbOpen(a) { const p = P(a), my = L.fbMine(a); ui.fb = { id: a, tot: my ? my.sal + my.opt : L.fbMin(p, U()), g: my ? (my.sal + my.opt > 0 ? Math.round(my.sal / (my.sal + my.opt) * 20) / 20 : 0.8) : 0.8 }; render(); }, fbClose() { ui.fb = null; render(); },
    fbSubmit(a) { const f = ui.fb, p = P(a); if (!f || !p) return; const tot = Math.max(L.fbMin(p, U()), Math.min(L.foreignCap(p, U()), f.tot)), sal = Math.round(tot * f.g * 10) / 10, e = L.signFA(a, { sal, opt: Math.round((tot - sal) * 10) / 10 }); if (e) toast(e); else { const d = L.fbOffers(a); ui.fb = null; toast(`${p.ko}에게 제시했습니다 — ${d ? Math.max(0, d.dl - L.S.faMkt.day) : 5}일 뒤 선수가 결정합니다.`); } autosave(); render(); },
    fbWithdraw(a) { if (L.fbWithdraw(a)) toast(`${P(a).ko}에 대한 제시를 철회했습니다.`); ui.fb = null; autosave(); render(); },
    resign(a) { const e = L.resign(a); if (e) toast(e); else autosave(); render(); },
    resign1p1(a) { const e = L.resign1p1(a); if (e) toast(e); else { toast('1+1 재계약했습니다.'); autosave(); } render(); },
    tOptUse(a) { const e = L.tOptExercise(a); if (e) toast(e); else { toast('구단 옵션을 행사했습니다.'); autosave(); } render(); },
    toDraft() { L.finishContracts(); L.buildDraft(); L.S.off.step = 'draft'; autosave(); render(); A.draftRun(); },
    draftRun() { clearInterval(ui.draftT); ui.draftT = setInterval(() => { const d = L && L.dr(), off = L && L.S.off; if (!d || d.done || d.joined || !((off && off.step === 'draft') || ui.screen === 'draft')) { clearInterval(ui.draftT); ui.draftT = null; return; } const r = L.draftAiStep(); if (r.done || r.userTurn) { clearInterval(ui.draftT); ui.draftT = null; autosave(); } softRender(); }, 550); render(); },
    draftSkip() { clearInterval(ui.draftT); ui.draftT = null; L.draftAiUntilUser(); autosave(); render(); },
    draftPick(a) { const e = L.draftPick(a); if (e) toast(e); else { autosave(); render(); A.draftRun(); return; } render(); },
    draftSim() { A.draftRun(); },
    draftEnd() { clearInterval(ui.draftT); ui.draftT = null; L.finishSeasonDraft(); toast('드래프트를 마쳤습니다. 지명 선수는 시즌이 끝난 뒤 입단합니다.'); autosave(); render(); },
    draftAuto() { L.draftAutoRest(); autosave(); render(); },
    toFA() { L.finishDraft(); L.openFAMarket(); L.S.off.step = 'fa'; ui.market = 'fa'; autosave(); render(); },
    toSeason() { if (compGate()) return; L.closeFA(); L.startNewSeason(); ui.faIn = {}; ui.screen = 'home'; autosave(); render(); window.scrollTo(0, 0); },
    saveNow() { if (store.set(SAVE_KEY, L.save())) toast('저장했습니다.'); else toast('이 환경에서는 저장할 수 없습니다. 백업 텍스트를 사용하세요.'); },
    exportSave() { const t = { value: L.save() }; ui.saveText = t.value; try { navigator.clipboard.writeText(t.value).then(() => toast('백업 텍스트를 복사했습니다.'), () => toast('텍스트를 직접 복사하세요.')); } catch (e) { toast('텍스트를 직접 복사하세요.'); } },
    importSave() { const t = ($('#saveText') || {}).value; if (!t || !t.trim()) return toast('붙여넣은 텍스트가 없습니다.'); try { L = League.load(t.trim()); ui.screen = 'home'; autosave(); render(); toast('불러왔습니다.'); } catch (e) { toast('올바른 백업 텍스트가 아닙니다.'); } },
    newGameMenu() { L = null; ui.live = null; ui.pre = null; render(); },
    /* 경기 */
    liveRun(a) { flowStop(ui.live); liveRun(a); },
    liveBox(a) { ui.live.boxSide = a; render(); },
    liveFold(a) { const fo = ui.live.fold = ui.live.fold || {}; fo[a] = !fo[a]; render(); },
    liveReplay() { const lv = ui.live, g = lv && lv.ctx.live; if (!lv || !lv.animBase || lv.animBase.n !== g.log.length || lv.pend) return; flowStop(lv); lv.anim = Object.assign({}, lv.animBase, { noPre: false, fast: false, inst: false, replay: true, done: false }); render(); },   /* 방금 타석을 앞선 공부터 보통 속도로(문구·점수판은 이미 결과) */
    liveInst() { setPref('liveInst', pref('liveInst', '1') === '1' ? '0' : '1'); render(); },
    pbpView(a) { const r = (L.S.pbp || [])[+a]; if (!r) return; ui.sheet = { title: `중계 기록 · ${r.lbl || ''} ${KO[r.away] || r.away} ${r.ra} : ${r.rh} ${KO[r.home] || r.home}`, html: pbpHtml(r, true) }; render(); },
    liveUnit(a) { setPref('liveUnit', a === 'pitch' ? 'pitch' : 'pa'); if (a !== 'pitch') pendFlush(); render(); },
    livePitchSkip() { pendFlush(); render(); },
    liveTab(a) { const lv = ui.live; if (!lv) return; lv.tab = a; const w = document.querySelector('.lvc'); if (!w || !lv.pend) { render(); const p1 = document.querySelector('.lvc .lvpane'); if (p1) p1.scrollTop = 0; return; }   /* 숨겨진 탭의 단계 표시는 보이는 순간 시각을 다시 잡아야 해서 다시 그린다(투구 공개 중에는 화면 고정본이라 탭만 전환) */ w.dataset.tab = a; w.querySelectorAll('.lvtabs [role=tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.a === a))); w.querySelectorAll('.lvp').forEach(p => { p.hidden = p.dataset.p !== a; }); const pn = w.querySelector('.lvpane'); if (pn) pn.scrollTop = 0; },
    liveMenu() { const lv = ui.live; if (!lv) return; lv.menu = !lv.menu; const w = document.querySelector('.lvc'); if (w) w.classList.toggle('mopen', lv.menu); else render(); },
    livePitch() {   /* 투구 단위: 타석을 미리 계산해 두고(엔진 그대로) 공 하나씩 보여 준 뒤 결과를 공개한다 */
      const lv = ui.live, g = lv.ctx.live; flowStop(lv);
      if (lv.pend) { lv.pend.i++; if (lv.pend.i >= lv.pend.seq.length) pendFlush(); render(); return; }
      if (g.finished) { render(); return; }
      lvOrders(lv); applyOrders(); lv.sheet = null; lv.pick = null; lv.pop = null;
      const a0 = lv.anim; lv.anim = null; lv.pendBuilding = true; let snap = ''; try { snap = screenLive(); } finally { lv.pendBuilding = false; } lv.anim = a0;
      const before = lastSeq(g); liveRun('pa', true); const sd = lastSeq(g);
      if (!lv.duel && sd && sd !== before && sd.seq.length > 1) { lv.pend = Object.assign({}, sd, { i: 1, snap, anim: lv.anim }); lv.anim = null; }
      render();
    },
    liveFlow() { const lv = ui.live; if (lv.flowT) { flowStop(lv); render(); return; } flowTick(); },
    duelPick(a) { const lv = ui.live; if (!lv.duel) return; const row = L.duelRound(lv.ctx.live, lv.duel, +a); if (row && ((lv.duel.role === 'pit') === (row.v > 0))) FX.vib(20); else if (row) FX.vib([20, 30, 20]); render(); },
    duelGo() { duelGo(); },
    duelSkip() { const lv = ui.live; lv.duelSkip = lv.ctx.live.log.length; lv.duel = null; render(); },
    duelTac() { const lv = ui.live; lv.duelSkip = lv.ctx.live.log.length; lv.duel = null; lv.sheet = 'tact'; render(); },
    duelNext() { const lv = ui.live; lv.duelRes = null; flowTick(); },
    duelClose() { ui.live.duelRes = null; render(); },
    duelMan() { const lv = ui.live, g = lv.ctx.live; if (g.finished || lv.duel || (lv.duelN || 0) >= L.duelTerms().maxPerGame) return; flowStop(lv); openDuel(lv, g, false); render(); },
    liveTac(a) { const lv = ui.live; if (a === 'pcOpen') { lv.pick = { t: 'pc' }; lv.sheet = null; render(); } else if (a === 'phOpen') { lv.pick = { t: 'ph' }; lv.sheet = null; render(); } else if (a === 'prOpen') { lv.pick = { t: 'pr', base: null }; lv.sheet = null; render(); } else if (a === 'dsOpen') { lv.pick = { t: 'ds', slot: null }; lv.sheet = null; render(); } else liveTactic(a); },
    liveOsh() { const on = pref('liveOsh', '0') !== '1'; setPref('liveOsh', on ? '1' : '0'); render(); if (on) requestAnimationFrame(() => { const k = document.querySelector('.kwrap'), st = document.querySelector('.lvstick'); if (k && st) window.scrollBy(0, k.getBoundingClientRect().top - st.offsetHeight - 4); oshFit(); }); },
    liveSheet(a) { ui.live.sheet = a; render(); }, liveSheetClose() { ui.live.sheet = null; render(); }, sheetClose() { ui.sheet = null; render(); },
    liveSet(a, b) { const lv = lvOrders(ui.live), us = lv.ctx.userSide; if (a === 'bat') lv.batBase = b; lv.ctx.live.setTactic(us, a, (a === 'inf' || a === 'hold') ? b === '1' : b); render(); },
    liveAuto() { ui.live.ctx.auto = !ui.live.ctx.auto; render(); },
    livePrBase(a) { ui.live.pick.base = +a; render(); }, liveDsSlot(a) { ui.live.pick.slot = +a; render(); },
    liveAdv(a) { const lv = ui.live, us = lv.ctx.userSide; if (a === 'pcOpen' || a === 'phOpen' || a === 'prOpen') A.liveTac(a); else if (a === 'ibb' || a === 'bunt' || a === 'har' || a === 'mv') liveTactic(a); else if (a === 'inf' || a === 'hold') { lv.ctx.live.setTactic(us, a, true); render(); } else { lvOrders(lv); lv.batPlan[lv.ctx.live.batter.id] = a; applyOrders(); render(); } },
    livePickClose() { ui.live.pick = null; render(); },
    liveKeyPref(a) { setPref(a, pref(a, '1') === '1' ? '0' : '1'); render(); },
    livePop(a) { ui.live.pop = a; render(); }, livePopClose() { ui.live.pop = null; render(); },
    popDo(a) {   // 팝업 지시 실행: 기존 작전과 같은 함수를 호출한다
      const lv = ui.live, [t, x, y] = a.split(':'); lv.pop = null;
      lvOrders(lv); const g = lv.ctx.live, us = lv.ctx.userSide;
      if (t === 'tac') liveTactic(x); else if (t === 'po') liveTactic('po', x);
      else if (t === 'set' && (x === 'bplan' || x === 'bbase')) { if (x === 'bplan') lv.batPlan[g.batter.id] = y; else { lv.batBase = y; } applyOrders(); render(); }
      else if (t === 'set' && x === 'stopfat') { lv.stops.fat = +y; setPref('stopFat', String(+y)); lv.pop = 'plan'; render(); }
      else if (t === 'set' && (x === 'stopclose' || x === 'stoplead')) { const k = x === 'stopclose' ? 'close' : 'lead'; lv.stops[k] = y === '1'; setPref(x === 'stopclose' ? 'stopClose' : 'stopLead', y === '1' ? '1' : '0'); if (k === 'close' && y === '1') lv.closeHit = false; lv.pop = 'plan'; render(); }
      else if (t === 'set' && x === 'watch') { setPref('watch', WATCH.some(w => w[0] === y) ? y : 'all'); lv.pop = 'plan'; render(); }
      else if (t === 'set' && x === 'flow') { setPref('flowMs', String(FLOWS.some(f => String(f[0]) === y) ? +y : 700)); lv.pop = 'plan'; render(); }
      else if (t === 'set' && x === 'stoprisp') { lv.stops.risp = y === '1'; setPref('stopRisp', y === '1' ? '1' : '0'); lv.pop = 'plan'; render(); }
      else if (t === 'rv') {
        const q = n => (document.querySelector(`[data-sel="${n}"]`) || {}).value || lv.form[n];
        if (x === 'del') lv.resv = lv.resv.filter(r => String(r.id) !== y);
        else if (x === 'addpc') { const to = q('rvpcto'), thr = +q('rvpcpct') || 30; if (to) lv.resv.push({ id: ++lv.rvSeq || (lv.rvSeq = 1), kind: 'pc', thr, to }); }
        else if (x === 'addph') { const bt = q('rvphbat'), to = q('rvphto'); if (bt && to) { if (bt === g.batter.id && g.batSide === us) toast('지금 타석에 선 타자입니다. 바로 대타를 쓰려면 타자 팝업의 대타를 누르세요.'); else lv.resv.push({ id: ++lv.rvSeq || (lv.rvSeq = 1), kind: 'ph', batter: bt, to }); } }
        lv.pop = 'plan'; render();
      }
      else if (t === 'set') A.liveSet(x, y);
      else if (t === 'open') { if (x === 'plan') { lv.pop = 'plan'; render(); } else if (x === 'pr') { lv.pick = { t: 'pr', base: +y }; render(); } else if (x === 'pc') { lv.pick = { t: 'pc' }; render(); } else if (x === 'ph') { lv.pick = { t: 'ph' }; render(); } }
    },
    liveDo(a, b) { liveTactic(a, b); },
    liveAbort() { const lv = ui.live; flowStop(lv); lv.duel = null; lv.duelRes = null; lv.ctx.auto = true; const g = lv.ctx.live; L.playAuto(lv.ctx); lv.feed.unshift({ w: '', t: `경기 종료 ${KO[g.away]} ${g.score.away} : ${g.score.home} ${KO[g.home]}`, sys: true }); lv.sheet = null; lv.pick = null; render(); },
    liveFinish() { flowStop(ui.live);
      const lv = ui.live, post = lv.post, before = lv.before; let rv = []; let pbp = null; if (!lv.instant) try { const g0 = lv.ctx.live; pbp = L.pbpSave({ day: L.S.day, post: !!post, lbl: post ? '포스트시즌' : L.dateStr(L.S.day), home: g0.home, away: g0.away, rh: g0.score.home, ra: g0.score.away }, lv.feed); } catch (e) { pbp = null; }   /* 중계 기록 보관(화면에 보였던 문구 그대로) */ try { rv = L.reviewDecisions(lv.ctx.live, lv.dec); } catch (e) { rv = []; } lv.ctx.duels = (lv.duels || []).slice(); const r = post ? L.finishUserPostGame(lv.ctx) : L.finishUserGame(lv.ctx); const dl = L.duelLast;
      ui.live = null; ui.review = rv; autosave(); if (post) openPostSheet([r]); else openResultSheet(before); if (ui.review && ui.sheet && ui.review.length) ui.sheet.html += reviewHtml(ui.review); if (ui.sheet && dl) ui.sheet.html += duelSumHtml(lv.duels, dl); if (ui.sheet && pbp) ui.sheet.html += `<details class="pbpd"><summary class="small">📝 중계 기록 전체 (${pbp.n}줄) — 일정 화면에서도 다시 볼 수 있습니다</summary>${pbpHtml(pbp)}</details>`; ui.review = null; render(); window.scrollTo(0, 0);
    }
  };
  const UNDO_LABEL = { toggleActive: '1군/2군 이동', autoLineup: '라인업 자동 설정', autoPitch: '투수진 자동 설정', lmove: '타순 변경', plan: '경기 계획', train: '훈련 방침', policy: '운영 방침', captain: '주장 변경', quickAct: '빠른 메뉴 변경' };
  Object.assign(UNDO_LABEL, { slotAddWeakDo: '약점 보완 훈련', trainSide: '훈련 설정', trainPreset: '훈련 프리셋', slotAddDo: '개별 훈련 추가', planApply: '개인 지도 계획', planEnd: '개인 지도 종료', planAutoA: '코치에게 맡기기', slotAddPick: '개별 훈련 추가', slotSetA: '개별 훈련 변경', slotRemoveA: '개별 훈련 종료', posTrainA: '포지션 훈련', posTrainStopA: '포지션 훈련 중단', posMainA: '주 포지션 전환', campSet: '비시즌 캠프' });
  Object.keys(UNDO_LABEL).forEach(k => { const f = A[k]; if (f) A[k] = function (...args) { if (L) L.pushUndo(UNDO_LABEL[k]); return f.apply(this, args); }; });
  /* 길게 누르기(0.45초): 선수 행에서 빠른 메뉴 */
  let lpT = null, lpX = 0, lpY = 0, lpFired = false;
  document.addEventListener('pointerdown', e => { lpFired = false; const tr = e.target.closest && e.target.closest('tr[data-act="player"]'); if (!tr || !L || ui.live || e.target.closest('[data-stop]')) return; lpFired = false; lpX = e.clientX; lpY = e.clientY; clearTimeout(lpT); lpT = setTimeout(() => { lpFired = true; ui.quick = tr.dataset.a; render(); if (navigator.vibrate) { try { navigator.vibrate(15); } catch (x) { /* 미지원 */ } } }, 450); });
  document.addEventListener('pointermove', e => { if (lpT && (Math.abs(e.clientX - lpX) > 10 || Math.abs(e.clientY - lpY) > 10)) { clearTimeout(lpT); lpT = null; } });
  ['pointerup', 'pointercancel', 'scroll'].forEach(ev => document.addEventListener(ev, () => { clearTimeout(lpT); lpT = null; if (lpFired) setTimeout(() => { lpFired = false; }, 350); }, true));   // 길게 누른 뒤 클릭이 오지 않아도 다음 탭이 막히지 않게
  let drg = null;
  document.addEventListener('pointerdown', e => { const h = e.target.closest && e.target.closest('[data-drag]'); if (!h || !L) return; drg = { i: +h.dataset.drag, over: null }; e.preventDefault(); });
  document.addEventListener('pointermove', e => { if (!drg) return; const el = document.elementFromPoint(e.clientX, e.clientY), tr = el && el.closest && el.closest('tr[data-lu]'); document.querySelectorAll('tr.dragover').forEach(x => x.classList.remove('dragover')); if (tr) { tr.classList.add('dragover'); drg.over = +tr.dataset.lu; } });
  ['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, () => { if (!drg) return; const d = drg; drg = null; document.querySelectorAll('tr.dragover').forEach(x => x.classList.remove('dragover')); if (d.over !== null && d.over !== d.i) { L.swapLineup(d.i, d.over); ui.sel = null; autosave(); render(); } }));
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('tr[data-act="player"]')) e.preventDefault(); });
  document.addEventListener('toggle', e => { const d = e.target; if (d && d.matches && d.matches('details[data-fold]')) { ui.fold[d.dataset.fold] = d.open; setPref('fold_' + d.dataset.fold, d.open ? '1' : '0'); } }, true);
  document.addEventListener('click', e => {
    if (lpFired) { lpFired = false; e.stopPropagation(); e.preventDefault(); return; }
    const el = e.target.closest('[data-act]'); if (!el) return;
    if ((el.classList.contains('modal-bg') || el.classList.contains('sheet-bg')) && e.target !== el) return;   // 배경을 눌렀을 때만 닫기
    if (el.tagName === 'INPUT' && el.type === 'checkbox') return;   // 체크박스는 change 에서 처리
    const act = el.dataset.act; if (ui.live && ui.live.menu && act !== 'liveMenu') { ui.live.menu = false; const w = document.querySelector('.lvc'); if (w) w.classList.remove('mopen'); }   /* 더보기 메뉴는 다른 버튼을 누르면 닫는다 */
    if (ui.live && ui.live.pend && /^(live|duel)/.test(act) && !/^(livePitch|liveUnit|liveTab|liveMenu)/.test(act)) { pendFlush(); render(); return; }   // 투구 공개 중 다른 지시: 먼저 결과를 공개
    if (A[act]) { ancMark(el); A[act](el.dataset.a, el.dataset.b); }
  });
  document.addEventListener('input', e => { const el = e.target; if (el.id === 'gsq' && ui.search) { ui.search.q = el.value; const r = $('#gsres'); if (r) r.innerHTML = searchHtml(el.value); return; } else if (el.id === 'saveText') ui.saveText = el.value; });
  function mascotLoad(f) {   // 내 마스코트 이미지: 128px로 줄여 이 브라우저에만 저장(파일 고르기·붙여넣기·끌어놓기 공용)
    if (!f || !/^image\/(png|jpeg|webp|gif)$/.test(f.type)) { toast('PNG·JPG·WEBP·GIF 이미지를 골라 주세요.'); return; }
    const rd = new FileReader(); rd.onerror = () => toast('이미지를 읽지 못했습니다.');
    rd.onload = () => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), k = Math.min(1, 128 / Math.max(im.width, im.height)); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); let d = ''; try { d = c.toDataURL('image/png'); } catch (e2) { d = ''; } if (!d) { toast('이미지를 읽지 못했습니다.'); return; } setPref('mascot', 'custom'); setPref('mascot_img', d); if (pref('mascot_img', '') !== d) toast('브라우저 저장 공간이 부족해 저장하지 못했습니다.'); else toast('마스코트 이미지를 바꿨습니다.'); render(); }; im.onerror = () => toast('이미지를 읽지 못했습니다.'); im.src = rd.result; };
    rd.readAsDataURL(f);
  }
  const mascotTarget = () => L && pref('mascot', 'team') === 'custom' && !!$('#mascotFile');
  document.addEventListener('paste', e => { if (!mascotTarget()) return; const t = e.target; if (t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type !== 'file'))) return; const it = [...((e.clipboardData && e.clipboardData.items) || [])].find(x => x.kind === 'file' && String(x.type).indexOf('image/') === 0); if (!it) return; e.preventDefault(); mascotLoad(it.getAsFile()); });
  document.addEventListener('dragover', e => { if (mascotTarget() && e.target.closest && e.target.closest('[data-drop="mascot"]')) { e.preventDefault(); e.target.closest('[data-drop="mascot"]').classList.add('over'); } });
  document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('[data-drop="mascot"]'); if (z) z.classList.remove('over'); });
  document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('[data-drop="mascot"]'); if (!z || !mascotTarget()) return; e.preventDefault(); z.classList.remove('over'); mascotLoad(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });
  document.addEventListener('change', e => {
    const el = e.target; if (!L && el.id !== 'seedIn') return;
    if (el.id === 'seedIn') { ui.seed = el.value; return; }
    if (el.dataset && (el.dataset.act || el.dataset.sel)) ancMark(el);   /* 체크박스·선택 상자도 위치 고정 */
    if (el.id === 'mascotFile') { mascotLoad(el.files && el.files[0]); return; }
    if (el.id === 'liveMode') { ui.liveMode = el.checked; render(); return; }
    if (el.id === 'playMode') { ui.liveMode = el.value !== 'auto'; ui.hl = el.value === 'highlight'; render(); return; }
    if (el.id === 'clutchMode') { L.setClutch(el.value); autosave(); render(); return; }
    if (el.id === 'autoBp') { ui.live.ctx.auto = el.checked; return; }
    if (el.type === 'checkbox' && el.dataset.act && A[el.dataset.act]) { A[el.dataset.act](el.dataset.a, el); return; }
    const sel = el.dataset.sel; if (!sel) return;
    if (sel === 'negyears') { const n = L.S.neg; if (n) { ui.negIn = L._negMin(P(n.id), n.kind, +el.value); render(); } return; }
    if (sel === 'negsal' || sel === 'negbon') { const n = L.S.neg; if (n) { ui.negIn = Object.assign({}, ui.negIn || L.negBest(n.id)); ui.negIn[sel === 'negsal' ? 'salary' : 'bonus'] = Math.max(0, +el.value || 0); render(); } return; }
    if (sel === 'negrole') { ui.negRole = el.value; return; }
    if (sel === 'storyy') { ui.storyY = +el.value; render(); return; }
    if (sel === 'tgf' || sel === 'tgi') { L.pushUndo('역할별 훈련'); const e = L.setTrainGroup(el.dataset.a, sel === 'tgf' ? 'focus' : 'inten', el.value); if (e) toast(e); else autosave(); render(); return; }
    if (sel === 'sccmp') { ui.scCmpB = el.value; render(); return; }
    if (sel === 'skpl') { ui.skPl = el.value; render(); return; }
    if (sel === 'rptscout' || sel === 'rpttrain') { const e = L.setReportEvery(sel === 'rptscout' ? 'scout' : 'train', +el.value); if (e) toast(e); else { toast(+el.value ? `${el.value}일마다 보고서를 받습니다.` : '보고서를 받지 않습니다.'); autosave(); } render(); return; }
    if (sel === 'slotpick') { ui.slotPick = el.value; return; }
    if (sel === 'planpick') { if (el.value) { ui.planSel = el.value; ui.planDraft = null; render(); } return; }
    if (sel === 'plancoach') { if (ui.planDraft) { ui.planDraft.coach = el.value || null; render(); } return; }
    if (['rvpcpct', 'rvpcto', 'rvphbat', 'rvphto'].includes(sel)) { const lv = ui.live; if (lv) { lv.form = lv.form || {}; lv.form[sel] = el.value; } return; }
    if (sel === 'subcand') { ui.subCand = el.value; return; }
    if (sel === 'submo') { ui.subMo = +el.value; render(); return; }
    if (['lpl', 'lpos', 'pslot'].includes(sel)) L.pushUndo('편성 변경');
    const set = L.team(U()).set;
    if (sel === 'rsort') { ui.rf.s = el.value; render(); }
    else if (sel.startsWith('ops|')) { const e = L.setOps(sel.slice(4), +el.value); if (e) toast(e); autosave(); render(); }
    else if (sel === 'askamt') { ui.askAmt = Math.max(1, +el.value || 1); render(); }
    else if (sel === 'loanamt') { ui.loanAmt = Math.max(1, +el.value || 1); render(); }
    else if (sel === 'ltamt') { ui.ltAmt = Math.max(1, +el.value || 1); render(); }
    else if (sel === 'stseats') { ui.stSeats = +el.value; render(); }
    else if (sel === 'stshare') { ui.stShare = +el.value; render(); }
    else if (sel === 'recyear') { ui.rec.year = el.value ? +el.value : null; ui.rec.n = 50; render(); }
    else if (sel === 'recteam') { ui.rec.team = el.value; ui.rec.n = 50; render(); }
    else if (sel === 'ttteam') { ui.trade.team = el.value; ui.trade.get.clear(); ui.trade.cash = 0; render(); }
    else if (sel === 'ttcash') { ui.trade.cash = Math.max(0, Math.round((+el.value || 0) * 10) / 10); render(); }
    else if (sel === 'fasort') { ui.faSort = el.value; render(); }
    else if (sel === 'fbtot' && ui.fb) { const v = parseFloat(el.value); if (isFinite(v)) ui.fb.tot = Math.round(v * 10) / 10; render(); }
    else if (sel === 'fbg' && ui.fb) { ui.fb.g = (+el.value) / 100; render(); }
    else if (sel === 'gmstyle') { L.setGm('style', el.value); autosave(); render(); }
    else if (sel === 'capg') { L.S.cbt.growth = +el.value; L.invalidate(); autosave(); render(); }
    else if (sel === 'fayears') { const a = el.dataset.a, o = L.faDefaultOffer(P(a), U(), +el.value), sal = $(`[data-sel="fasal"][data-a="${a}"]`), bon = $(`[data-sel="fabonus"][data-a="${a}"]`); if (sal) sal.value = o.salary; if (bon) bon.value = o.bonus; }
    else if (sel === 'lpl') { const i = +el.dataset.i, j = set.lineup.findIndex(x => x.id === el.value); if (j >= 0 && j !== i) { const t = set.lineup[i].id; set.lineup[i].id = el.value; set.lineup[j].id = t; } else set.lineup[i].id = el.value; const map = L.resolvePositions(set.lineup.map(x => x.id)); set.lineup.forEach(x => { x.pos = map[x.id]; }); autosave(); render(); toast('선수를 바꾸면 수비 위치를 자동으로 다시 배정합니다. 위치는 직접 바꿀 수도 있습니다.'); }
    else if (sel === 'lpos') { const i = +el.dataset.i, j = set.lineup.findIndex((x, k) => x.pos === el.value && k !== i); if (j >= 0) set.lineup[j].pos = set.lineup[i].pos; set.lineup[i].pos = el.value; autosave(); render(); }
    else if (sel === 'pslot') {
      const b = set.bullpen, get = (k, i) => k === 'rot' ? set.rotation[i] : k === 'close' ? b.closer : k === 'setup' ? b.setup[i] : k === 'mid' ? b.middle[i] : b.long[i];
      const put = (k, i, id) => { if (k === 'rot') set.rotation[i] = id; else if (k === 'close') b.closer = id; else if (k === 'setup') b.setup[i] = id; else if (k === 'mid') b.middle[i] = id; else b.long[i] = id; };
      const k = el.dataset.k, i = +el.dataset.i, old = get(k, i), nid = el.value, slots = pitchSlots(), at = slots.find(s => s.id === nid && !(s.k === k && s.i === i));
      if (at) put(at.k, at.i, old); put(k, i, nid); autosave(); render();
    }
  });
  applyFont();
  let sw0 = null;   // 선수 상세 좌우 스와이프: 같은 팀 선수 이전/다음
  document.addEventListener('touchstart', e => { sw0 = ui.modal && e.target.closest && e.target.closest('.modal') && !e.target.closest('.tablewrap') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  document.addEventListener('touchend', e => { if (!sw0 || !ui.modal || !L) return; const t = e.changedTouches[0], dx = t.clientX - sw0.x, dy = t.clientY - sw0.y; sw0 = null; if (Math.abs(dx) < 70 || Math.abs(dy) > 40) return; const p = P(ui.modal), list = L.players(p.team).sort((x, y) => L.ovr(y) - L.ovr(x)), i = list.findIndex(x => x.id === p.id), n = list[i + (dx < 0 ? 1 : -1)]; if (n) { ui.modal = n.id; ui.confirm = null; render(); } }, { passive: true });
  /* 아래 시트: 손잡이(회색 막대)가 있는 시트는 맨 위에서 아래로 쓸어내려 닫을 수 있다(배경 터치·닫기 버튼과 같은 동작). 위로·옆으로 쓸거나 목록을 스크롤하는 중에는 반응하지 않는다 */
  let sheetDrag = null;
  document.addEventListener('touchstart', e => {
    const sh = e.target.closest && e.target.closest('.sheet'), bg = sh && sh.parentElement; if (!sh || !bg || !bg.classList.contains('sheet-bg') || !bg.dataset.act || e.touches.length !== 1) { sheetDrag = null; return; }
    const t = e.touches[0]; sheetDrag = { sh, bg, x0: t.clientX, y0: t.clientY, t0: Date.now(), dy: 0, on: false, top: sh.scrollTop <= 0, ok: !e.target.closest('input, textarea, select, .tablewrap') };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    const d = sheetDrag; if (!d || !d.ok || e.touches.length !== 1) return; const t = e.touches[0], dy = t.clientY - d.y0, dx = t.clientX - d.x0;
    if (!d.on) { if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) { sheetDrag = null; return; } if (!(d.top && d.sh.scrollTop <= 0 && dy > 10 && dy > Math.abs(dx))) return; d.on = true; d.y0 = t.clientY; d.t0 = Date.now(); d.dy = 0; d.sh.style.transition = 'none'; return; }
    d.dy = Math.max(0, t.clientY - d.y0); d.sh.style.transform = `translateY(${d.dy}px)`;
  }, { passive: true });
  const endSheetDrag = () => {
    const d = sheetDrag; sheetDrag = null; if (!d || !d.on) return; const fast = d.dy / Math.max(1, Date.now() - d.t0) > 0.6; d.sh.style.transition = 'transform .18s ease-out';
    if (d.dy > 110 || (fast && d.dy > 50)) { d.sh.style.transform = 'translateY(100%)'; setTimeout(() => d.bg.dispatchEvent(new MouseEvent('click', { bubbles: true })), 170); } else d.sh.style.transform = '';
  };
  ['touchend', 'touchcancel'].forEach(ev => document.addEventListener(ev, endSheetDrag, { passive: true }));
  window.addEventListener('keydown', e => {
    if (!L) return; const tg = e.target, typing = tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable);
    if (ui.live && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && liveKey(e)) { e.preventDefault(); return; }
    if (e.key === 'Escape') { if (ui.cf) A.cfClose(); else if (ui.search) A.searchClose(); else if (ui.cmpOpen) A.cmpClose(); else if (ui.modal) A.closeModal(); return; }
    if (e.key === 'Enter' && ui.search && tg && tg.id === 'gsq') { const f = document.querySelector('#gsres .srow[data-act="searchPick"]'); if (f) { e.preventDefault(); A.searchPick(f.dataset.a); } return; }
    if (e.key === '/' && !typing && !ui.live && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); A.searchOpen(); }
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey) && !ui.live) { e.preventDefault(); A.searchOpen(); return; }
    if (e.key === ' ' && !typing && !(tg && (tg.tagName === 'BUTTON' || tg.tagName === 'A')) && !ui.live && !ui.pre && !ui.clutch && !ui.modal && !ui.search && !ui.navSheet && !e.repeat && !document.querySelector('.sheet-bg, .modal-bg, .neg-bg')) { const b = document.querySelector('.fmtop .fmgo'); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
    if ((e.key === 'Enter' || e.key === ' ') && tg && tg.getAttribute && tg.getAttribute('role') === 'button' && tg.dataset.act && tg.tagName !== 'BUTTON') { e.preventDefault(); tg.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });
  render();
})();
