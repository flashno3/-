/* KBO 감독 모드: 중계 화면 선수 3D 몸(WebGL)
 * - cast.js의 관절 자세(골반·목·머리·어깨·팔꿈치·손·엉덩이·무릎·발)를 뼈대로 삼아, 그 위에 매끈한 곡면 몸을 매 프레임 새로 만든다.
 *   몸통·팔·다리는 관절을 지나는 곡선을 따라 단면(타원)이 변하는 관으로 만들어 무릎·팔꿈치·허리가 끊김 없이 휜다(목각 인형처럼 토막 나지 않음).
 * - 머리(코·귀), 모자 챙·헬멧 귀덮개·포수 마스크, 글러브, 배트, 스파이크, 유니폼 색 구분(상의·벨트·바지·스타킹)을 넣고 햇빛(낮)·조명탑(밤) 음영을 준다.
 * - 카메라는 cast.js와 같은 원근 투영을 그대로 써서, 2D 캔버스 배경 위에 그대로 겹친다. WebGL이 없으면 null을 돌려 cast.js가 2D 그림으로 그린다.
 * 외부 모델 파일 없이 코드로 만든다(저작권 문제 없음). 표시 전용이며 경기 결과와 무관하다.
 * ⚠ 체형은 모든 선수 같음(키·몸무게 미반영), 얼굴은 단순화. */
(function (root, factory) {
  const m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.KBOBody = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const VS = 'attribute vec3 aP;attribute vec3 aN;attribute vec4 aC;uniform vec3 uPos,uRt,uUp,uFw,uK;uniform vec4 uV;varying vec3 vN;varying vec4 vC;varying vec3 vW;' +
    'void main(){vec3 d=aP-uPos;float X=dot(d,uRt),Y=dot(d,uUp),Z=dot(d,uFw);float sx=uK.y+uK.x*X/Z,sy=uK.z-uK.x*Y/Z;float nx=(sx-uV.x)/uV.z*2.0-1.0,ny=1.0-(sy-uV.y)/uV.w*2.0;' +
    'float n=0.5,f=800.0;gl_Position=vec4(nx*Z,ny*Z,(f+n)/(f-n)*Z-2.0*f*n/(f-n),Z);vN=aN;vC=aC;vW=aP;}';
  const FS = 'precision highp float;varying vec3 vN;varying vec4 vC;varying vec3 vW;uniform vec3 uL,uSun,uSky,uGnd,uPos;uniform float uA;' +
    'void main(){vec3 n=normalize(vN);vec3 v=normalize(uPos-vW);if(dot(n,v)<0.0)n=-n;float d=max(dot(n,uL),0.0);float h=0.5+0.5*n.z;' +
    'vec3 amb=mix(uGnd,uSky,h);float ao=mix(0.78,1.0,clamp(vW.z*0.9,0.0,1.0));vec3 c=vC.rgb*(amb*ao+uSun*d);vec3 hv=normalize(uL+v);' +
    'float sp=pow(max(dot(n,hv),0.0),28.0)*vC.a;float rim=pow(1.0-max(dot(n,v),0.0),3.0)*0.16;c+=uSun*sp+uSky*rim;gl_FragColor=vec4(c*uA,uA);}';
  let gl = null, cv = null, ok = null, L = {}, B = {};
  const MAXV = 30000, MAXI = 120000, PA = new Float32Array(MAXV * 3), NA = new Float32Array(MAXV * 3), CA = new Float32Array(MAXV * 4), IA = new Uint16Array(MAXI);
  let nv = 0, ni = 0, cur = null, drawn = 0;
  function init() {
    if (ok !== null) return ok; ok = false;
    try {
      if (typeof document === 'undefined') return false;
      cv = document.createElement('canvas'); cv.width = 4; cv.height = 4;
      gl = cv.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false, depth: true });
      if (!gl) return false;
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link');
      gl.useProgram(p);
      for (const a of ['aP', 'aN', 'aC']) L[a] = gl.getAttribLocation(p, a);
      for (const u of ['uPos', 'uRt', 'uUp', 'uFw', 'uK', 'uV', 'uL', 'uSun', 'uSky', 'uGnd', 'uA']) L[u] = gl.getUniformLocation(p, u);
      B.p = gl.createBuffer(); B.n = gl.createBuffer(); B.c = gl.createBuffer(); B.i = gl.createBuffer();
      ok = true;
    } catch (e) { ok = false; gl = null; }
    return ok;
  }
  /* ---------- 벡터 ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const Z = [0, 0, 1];
  /* 색: '#rrggbb' → [r,g,b] 0~1 */
  const CC = new Map();
  function rgb(h) { let c = CC.get(h); if (c) return c; const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const n = m ? parseInt(m[1], 16) : 0x555555; c = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; CC.set(h, c); return c; }
  const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], dk = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  /* 키 값 보간(부드럽게) */
  function prof(keys, t) { if (t <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const a = keys[i - 1], b = keys[i], u = (t - a[0]) / (b[0] - a[0]), s = u * u * (3 - 2 * u); return a[1] + (b[1] - a[1]) * s; } return keys[keys.length - 1][1]; }
  /* ---------- 메시 ---------- */
  let XF = null;   /* 지역 → 세계 좌표 변환(cast.js의 W) */
  function vert(pl, c) { if (nv >= MAXV) return -1; const p = XF(pl), i = nv++; PA[i * 3] = p[0]; PA[i * 3 + 1] = p[1]; PA[i * 3 + 2] = p[2]; NA[i * 3] = 0; NA[i * 3 + 1] = 0; NA[i * 3 + 2] = 0; CA[i * 4] = c[0]; CA[i * 4 + 1] = c[1]; CA[i * 4 + 2] = c[2]; CA[i * 4 + 3] = c[3] || 0; return i; }
  function tri(a, b, c) { if (a < 0 || b < 0 || c < 0 || ni + 3 > MAXI) return; IA[ni++] = a; IA[ni++] = b; IA[ni++] = c; }
  /* 고리(단면) 목록을 이어 곡면을 만든다. ring: {c 중심, a·b 단면 축(단위), ra·rb 반지름, col(각도)→색} */
  function surf(rings, M, closeEnds) {
    const base = nv, R = rings.length;
    for (const r of rings) for (let j = 0; j < M; j++) { const an = j / M * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an); vert(add(r.c, add(mul(r.a, ca * r.ra), mul(r.b, sa * r.rb))), r.col(ca, sa)); }
    if (nv - base !== R * M) return;
    for (let i = 0; i + 1 < R; i++) for (let j = 0; j < M; j++) { const a = base + i * M + j, b = base + i * M + (j + 1) % M, c = a + M, d = b + M; tri(a, b, d); tri(a, d, c); }
    if (closeEnds) { for (const [ri, flip] of [[0, true], [R - 1, false]]) { const r = rings[ri], c = vert(r.c, r.col(0, 0)); for (let j = 0; j < M; j++) { const a = base + ri * M + j, b = base + ri * M + (j + 1) % M; if (flip) tri(c, b, a); else tri(c, a, b); } } }
  }
  /* 관절을 지나는 곡선(캐트멀-롬) 위의 점·접선. t: 0~1(길이 비례) */
  function curve(pts) {
    const segL = [], n = pts.length - 1; let tot = 0; for (let i = 0; i < n; i++) { const l = len(sub(pts[i + 1], pts[i])) || 1e-4; segL.push(l); tot += l; }
    const at = t => {
      let s = t * tot, i = 0; while (i < n - 1 && s > segL[i]) { s -= segL[i]; i++; } const u = Math.min(1, Math.max(0, s / segL[i]));
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
      const u2 = u * u, u3 = u2 * u, f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3), g = (a, b, c, d) => 0.5 * ((-a + c) + 2 * (2 * a - 5 * b + 4 * c - d) * u + 3 * (-a + 3 * b - 3 * c + d) * u2);
      const p = [0, 1, 2].map(k => f(p0[k], p1[k], p2[k], p3[k])), tg = [0, 1, 2].map(k => g(p0[k], p1[k], p2[k], p3[k]));
      return { p, t: nrm(len(tg) > 1e-6 ? tg : sub(p2, p1)) };
    };
    return { at, tot };
  }
  /* 관: pts(관절들), rad(t)→[ra, rb], side(t)→단면 a축 힌트, col(t, ca, sa)→색, N 고리 수, M 둘레 분할, 양 끝 반구 마감 */
  function tube(pts, rad, side, col, N, M, capA, capB, cuts) {
    const cu = curve(pts), rings = [];
    const frame = (t) => { const q = cu.at(t), h = side(t); let a = sub(h, mul(q.t, dot(h, q.t))); if (len(a) < 1e-4) a = Math.abs(q.t[2]) < .9 ? cross(q.t, Z) : [1, 0, 0]; a = nrm(a); const b = cross(q.t, a); return { p: q.p, t: q.t, a, b }; };
    const ring = (fr, t, sc, off) => { const r = rad(t); return { c: add(fr.p, mul(fr.t, off || 0)), a: fr.a, b: fr.b, ra: Math.max(1e-4, r[0] * sc), rb: Math.max(1e-4, r[1] * sc), col: (ca, sa) => col(t, ca, sa) }; };
    const K = 3;
    if (capA) { const f0 = frame(0), r0 = rad(0); for (let k = K; k >= 1; k--) { const ph = k / (K + .5) * Math.PI / 2; rings.push(ring(f0, 0, Math.cos(ph), -Math.sin(ph) * Math.min(r0[0], r0[1]) * capA)); } }
    /* 색 경계(cuts)에는 고리를 두 개 붙여 넣어 경계를 또렷하게 */
    const ts = []; for (let i = 0; i <= N; i++) ts.push(i / N); for (const c of cuts || []) ts.push(c - .004, c + .004); ts.sort((x, y) => x - y);
    let last = -1; for (const t of ts) { if (t < 0 || t > 1 || t - last < .002) continue; last = t; rings.push(ring(frame(t), t, 1, 0)); }
    if (capB) { const f1 = frame(1), r1 = rad(1); for (let k = 1; k <= K; k++) { const ph = k / (K + .5) * Math.PI / 2; rings.push(ring(f1, 1, Math.cos(ph), Math.sin(ph) * Math.min(r1[0], r1[1]) * capB)); } }
    surf(rings, M, true);
  }
  /* 타원체: 중심 c, 축 ax(옆)·ay(앞)·az(위), 반지름 r=[옆,앞,위], u 범위(-1 아래 ~ 1 위) */
  function ellip(c, ax, ay, az, r, col, N, M, u0, u1) {
    u0 = u0 === undefined ? -1 : u0; u1 = u1 === undefined ? 1 : u1; const rings = [];
    const a0 = Math.asin(Math.max(-1, Math.min(1, u0))), a1 = Math.asin(Math.max(-1, Math.min(1, u1)));
    for (let i = 0; i <= N; i++) { const an = a0 + (a1 - a0) * i / N, u = Math.sin(an), w = Math.cos(an); rings.push({ c: add(c, mul(az, u * r[2])), a: ax, b: ay, ra: Math.max(1e-4, w * r[0]), rb: Math.max(1e-4, w * r[1]), col: (ca, sa) => col(u, ca, sa) }); }
    surf(rings, M, true);
  }
  /* ---------- 장면 ---------- */
  function begin(W, H, cm, v, day) {
    if (!init()) return false;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const fw = nrm(sub([cm.tgt[0], cm.tgt[1], cm.tgt[2] || 0], cm.pos)), rt = nrm(cross(fw, Z)), up = cross(rt, fw);
    gl.uniform3fv(L.uPos, cm.pos); gl.uniform3fv(L.uRt, rt); gl.uniform3fv(L.uUp, up); gl.uniform3fv(L.uFw, fw); gl.uniform3fv(L.uK, [cm.fl, cm.cx, cm.cy]); gl.uniform4fv(L.uV, [v.x, v.y, v.w, v.h]);
    gl.uniform3fv(L.uL, nrm(day ? [-.45, -.6, .75] : [.15, -.35, 1]));
    gl.uniform3fv(L.uSun, day ? [.78, .74, .66] : [.62, .64, .7]); gl.uniform3fv(L.uSky, day ? [.6, .64, .72] : [.46, .5, .6]); gl.uniform3fv(L.uGnd, day ? [.42, .38, .32] : [.3, .3, .32]);
    cur = { W, H, cm, px: W / v.w }; drawn = 0; return true;
  }
  function flush(alpha) {
    if (!ni) { nv = 0; return; }
    gl.uniform1f(L.uA, alpha === undefined ? 1 : alpha);
    /* 면 법선을 모아 매끈한 꼭짓점 법선 */
    for (let i = 0; i < ni; i += 3) { const a = IA[i] * 3, b = IA[i + 1] * 3, c = IA[i + 2] * 3; const ux = PA[b] - PA[a], uy = PA[b + 1] - PA[a + 1], uz = PA[b + 2] - PA[a + 2], vx = PA[c] - PA[a], vy = PA[c + 1] - PA[a + 1], vz = PA[c + 2] - PA[a + 2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const k of [a, b, c]) { NA[k] += nx; NA[k + 1] += ny; NA[k + 2] += nz; } }
    const bind = (buf, arr, n, loc) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, arr.subarray(0, nv * n), gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); };
    bind(B.p, PA, 3, L.aP); bind(B.n, NA, 3, L.aN); bind(B.c, CA, 4, L.aC);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, B.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, IA.subarray(0, ni), gl.DYNAMIC_DRAW);
    gl.drawElements(gl.TRIANGLES, ni, gl.UNSIGNED_SHORT, 0); drawn++; nv = 0; ni = 0;
  }
  /* 선수 한 명. o: { W(지역→세계), pose, hp(화면 키 px), col, pants, top('cap'|'helm'|'mask'|'ump'), glove, bat:[[손잡이],[끝]], alpha } */
  function fig(o) {
    if (!cur) return; XF = o.W; nv = 0; ni = 0;
    const P = o.pose, hp = o.hp || 100, M = hp > 160 ? 18 : hp > 70 ? 14 : hp > 30 ? 10 : 7, NR = hp > 160 ? 1 : hp > 70 ? .8 : hp > 30 ? .55 : .4, n = k => Math.max(3, Math.round(k * NR));
    const ump = o.top === 'ump', cat = o.top === 'mask';
    const J = rgb(o.col), jersey = [J[0], J[1], J[2], .05], trim = [...dk(J, .55), .05], pants = [...rgb(o.pants || '#efede6'), .04], sock = ump ? [...dk(rgb(o.pants || '#3b4049'), .8), .03] : [...dk(J, .62), .05];
    const skin = [.86, .66, .5, .08], skinD = [.78, .57, .42, .06], shoe = [.07, .07, .08, .5], belt = [.1, .1, .11, .3], white = [.95, .95, .93, .1];
    const top = ump ? [.13, .14, .16, .05] : jersey, prot = [.12, .13, .15, .25];
    const Sv = sub(P.rS, P.lS), Hv = sub(P.rP, P.lP), sn = nrm([Sv[0], Sv[1], 0]), hn = nrm([Hv[0], Hv[1], 0]), frU = cross(Z, sn), frL = cross(Z, hn);
    const pel = P.pel, nck = P.nck, up = nrm(sub(nck, pel));
    /* 몸통: 사타구니 → 엉덩이 → 허리 → 가슴 → 어깨 → 목. 단면 옆 축은 골반 선에서 어깨 선으로 서서히 돈다(허리 비틀림) */
    const crotch = sub(pel, mul(up, .05)), chest = add(lerp(pel, nck, .62), mul(frU, .02)), sh = lerp(pel, nck, .9);
    const wH = [[0, .1], [.12, .16], [.34, .148], [.6, .172], [.8, .2], [.92, .17], [1, .075]], wD = [[0, .07], [.12, .105], [.34, .105], [.6, .128], [.8, .112], [.92, .09], [1, .06]];
    tube([crotch, pel, chest, sh, add(nck, mul(up, .02))], t => [prof(wH, t), prof(wD, t)], t => { const k = Math.min(1, Math.max(0, (t - .2) / .6)); return nrm(lerp(hn, sn, k * k * (3 - 2 * k))); },
      (t, ca, sa) => { if (t < .21) return pants; if (t < .26) return belt; if (cat && t > .34 && t < .93) { const fz = sa * Math.sign(dot(cross(up, sn), frU) || 1); if (fz > -.2) return prot; } return t > .965 ? skinD : top; }, n(14), M, .5, 0, [.21, .26, .965]);
    /* 목 */
    tube([lerp(pel, nck, .93), add(nck, mul(up, .02)), sub(P.hed, [0, 0, .07])], () => [.052, .056], () => sn, () => skinD, n(3), Math.max(6, M - 4), 0, 0);
    /* 머리: 얼굴 앞 방향은 어깨 앞쪽을 따르되 머리 위치 쪽으로 조금 */
    const hed = P.hed, hdir = nrm([frU[0] + (hed[0] - nck[0]) * 2, frU[1] + (hed[1] - nck[1]) * 2, 0]), hs = cross(hdir, Z);
    ellip(hed, hs, hdir, Z, [.083, .098, .112], () => skin, n(10), M);
    if (hp > 45) { ellip(add(hed, add(mul(hdir, .094), [0, 0, -.012])), hs, hdir, Z, [.016, .022, .03], () => skin, 4, 6); for (const sg of [-1, 1]) ellip(add(hed, add(mul(hs, .083 * sg), mul(hdir, -.01))), hs, hdir, Z, [.012, .022, .032], () => skinD, 4, 6); }
    const capC = ump ? [.11, .12, .13, .1] : cat ? [.1, .1, .11, .4] : o.top === 'helm' ? [...dk(J, .8), .7] : jersey;
    if (o.top === 'helm' || cat) {
      ellip(add(hed, [0, 0, .02]), hs, hdir, Z, [.1, .113, .108], () => capC, n(8), M, -.15, 1);
      if (o.top === 'helm') { ellip(add(hed, add(mul(hs, -.075), [0, 0, -.025])), hs, hdir, Z, [.035, .07, .075], () => capC, 5, 8); ellip(add(hed, add(mul(hdir, .1), [0, 0, .03])), hs, hdir, Z, [.08, .045, .01], () => capC, 3, 10); }
      if (cat) ellip(add(hed, add(mul(hdir, .075), [0, 0, -.01])), hs, hdir, Z, [.088, .055, .11], () => [.08, .08, .09, .5], n(6), M);
    } else {
      ellip(add(hed, [0, 0, .032]), hs, hdir, Z, [.092, .106, .088], () => capC, n(7), M, 0, 1);
      ellip(add(hed, add(mul(hdir, .105), [0, 0, .034])), hs, hdir, Z, [.078, .07, .009], () => [...dk(capC, .8), .05], 3, 10);
    }
    /* 팔: 어깨 → 팔꿈치 → 손목. 소매는 상의 색, 심판은 긴소매 */
    for (const s of ['l', 'r']) {
      /* 팔은 몸통 안쪽(쇄골 아래)에서 시작해 삼각근으로 부풀었다가 위팔로 이어진다 → 어깨에 공 모양 이음매가 보이지 않는다 */
      const S0 = P[s + 'S'], E0 = P[s + 'E'], H0 = P[s + 'H'], sOut = nrm(sub(S0, nck)), Sin = add(lerp(S0, nck, .55), mul(up, -.06));
      const lIn = len(sub(S0, Sin)), lArm = len(sub(E0, S0)) + len(sub(H0, E0)), fA = lIn / (lIn + lArm), ua = t => (t - fA) / (1 - fA);
      tube([Sin, add(S0, mul(sOut, -.01)), E0, H0], t => { const r = t < fA ? .05 + .022 * (t / fA) : prof([[0, .072], [.1, .064], [.22, .056], [.47, .041], [.6, .046], [1, .031]], ua(t)); return [r, r * .92]; }, () => frU,
        t => t < fA + .27 * (1 - fA) || ump ? top : skin, n(11), Math.max(6, M - 2), 0, 1, [fA + .27 * (1 - fA)]);
      const hd = nrm(sub(H0, E0)), hside = nrm(cross(hd, frU));
      if (o.glove && s === 'l') ellip(add(H0, mul(hd, .06)), hside, nrm(cross(hside, hd)), hd, cat ? [.12, .07, .14] : [.085, .05, .125], (u, ca, sa) => sa > .3 ? [.36, .2, .09, .2] : [.48, .29, .13, .2], n(6), M);
      else if (o.bat) { /* 배트를 감싸 쥔 주먹: 배트 축이 주먹 가운데를 지나고, 손가락 마디 쪽이 약간 앞으로 */
        const bd = nrm(sub(o.bat[1], o.bat[0])), kx = nrm(cross(bd, hd)), ky = nrm(cross(bd, kx)); ellip(add(H0, mul(ky, -.008)), kx, ky, bd, [.044, .05, .046], () => white, 5, Math.max(8, M - 4)); }
      else ellip(add(H0, mul(hd, .035)), hside, nrm(cross(hside, hd)), hd, [.042, .032, .055], () => skin, 4, Math.max(6, M - 4));
    }
    /* 다리: 엉덩이 → 무릎 → 발목. 무릎 아래 스타킹, 스파이크는 발끝 방향으로 */
    for (const s of ['l', 'r']) {
      /* 다리는 골반 안쪽 높은 곳에서 시작해 엉덩이·허벅지로 이어진다 → 엉덩이 관절에 덩어리가 생기지 않는다 */
      const P0 = lerp(P[s + 'P'], pel, .18), Hin = add(lerp(P0, pel, .55), mul(up, .1)), K0 = P[s + 'K'], F0 = P[s + 'F'], A0 = add(F0, [0, 0, .07]);
      const lIn = len(sub(P0, Hin)), lLeg = len(sub(K0, P0)) + len(sub(A0, K0)), fL = lIn / (lIn + lLeg), ul = t => (t - fL) / (1 - fL);
      tube([Hin, P0, K0, A0], t => { const r = t < fL ? .078 + .01 * (t / fL) : prof([[0, .088], [.2, .078], [.47, .056], [.62, .058], [.8, .046], [1, .036]], ul(t)); return [r, r * 1.04]; }, () => frL,
        t => t < fL + .66 * (1 - fL) ? pants : sock, n(12), Math.max(6, M - 2), 0, 1, [fL + .66 * (1 - fL)]);
      const ft = nrm([frL[0] * .92 + (s === 'l' ? -1 : 1) * hn[0] * .15, frL[1] * .92 + (s === 'l' ? -1 : 1) * hn[1] * .15, 0]), fs = cross(ft, Z);
      ellip(add([F0[0], F0[1], Math.max(.045, F0[2] + .0)], mul(ft, .06)), fs, ft, Z, [.048, .135, .045], (u) => u < -.55 ? [.85, .85, .85, .1] : shoe, n(4), Math.max(6, M - 4));
    }
    if (o.bat) { const a = o.bat[0], b = o.bat[1]; tube([sub(a, mul(nrm(sub(b, a)), .03)), b], t => { const r = prof([[0, .022], [.08, .014], [.45, .02], [.8, .032], [1, .033]], t); return [r, r]; }, () => Z, () => [.78, .6, .38, .25], n(6), Math.max(6, M - 6), 1, 1); }
    flush(o.alpha);
  }
  /* 공(흰 구) */
  function ball(p, r) { if (!cur) return; XF = q => q; nv = 0; ni = 0; ellip(p, [1, 0, 0], [0, 1, 0], Z, [r, r, r], () => [.98, .98, .96, .3], 5, 8); flush(1); }
  function end() { const c = cur; cur = null; return c && drawn ? cv : null; }
  return { begin, fig, ball, end, available: () => init() };
});
