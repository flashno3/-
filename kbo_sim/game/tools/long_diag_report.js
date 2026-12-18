/* 장기 흐름 진단 결과 분석: node game/tools/long_diag_report.js <결과 폴더> */
const fs = require('fs'), D = process.argv[2]; const runs = fs.readdirSync(D).filter(f => f.endsWith('.json')).map(f => { try { return JSON.parse(fs.readFileSync(D + '/' + f, 'utf8')); } catch (e) { return null; } }).filter(Boolean);
const KO = { Eagles: '한화', Twins: 'LG', Landers: 'SSG', Bears: '두산', Heroes: '키움', Wiz: 'KT', Dinos: 'NC', Giants: '롯데', Lions: '삼성', Tigers: 'KIA' };
const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const spearman = (a, b) => { const ks = Object.keys(a), n = ks.length; const d2 = ks.reduce((s, k) => s + (a[k] - b[k]) ** 2, 0); return 1 - 6 * d2 / (n * (n * n - 1)); };
const all = { rho: [], champsDistinct: [], maxStreak: [], lgOvr0: [], lgOvr9: [], spread0: [], spread9: [], real: {} };
for (const r of runs.sort((a, b) => (a.T + a.POL + a.SD).localeCompare(b.T + b.POL + b.SD))) {
  const R = r.rows, me = R.map(x => x.rank[r.T]), ch = R.map(x => x.champ);
  let st = 1, mx = 1; for (let i = 1; i < ch.length; i++) { st = ch[i] === ch[i - 1] ? st + 1 : 1; mx = Math.max(mx, st); }
  const rho = []; for (let i = 1; i < R.length; i++) rho.push(spearman(R[i - 1].rank, R[i].rank));
  const sp = x => Math.max(...Object.values(x.ovr)) - Math.min(...Object.values(x.ovr));
  all.rho.push(...rho); all.champsDistinct.push(new Set(ch).size); all.maxStreak.push(mx); all.lgOvr0.push(R[0].lgOvr); all.lgOvr9.push(R[R.length - 1].lgOvr); all.spread0.push(sp(R[0])); all.spread9.push(sp(R[R.length - 1]));
  R.forEach((x, i) => (all.real[i] = all.real[i] || []).push(x.realShare));
  console.log(`■ ${KO[r.T]} ${{ managed: '최소 운영', passive: '방치', gm: '단장 위임(균형)', gmwin: '단장 위임(윈나우)', gmrb: '단장 위임(리빌딩)+리빌딩 계약' }[r.POL] || r.POL} (시드 ${r.SD}) — 순위 ${me.join('→')} · 내 전력 ${R[0].ovr[r.T]}→${R[R.length - 1].ovr[r.T]} · 신뢰도 ${R[0].trust}→${R[R.length - 1].trust} · 우승 ${ch.map(c => KO[c] || '-').join(',')}`);
}
console.log(`\n리그: 평균 전력(구단 1군 상위 26명) ${mean(all.lgOvr0).toFixed(1)} → ${mean(all.lgOvr9).toFixed(1)} · 최강-최약 격차 ${mean(all.spread0).toFixed(1)} → ${mean(all.spread9).toFixed(1)}`);
console.log(`순위 지속성(전년 순위와 순위 상관, 1=그대로 0=무관): 평균 ${mean(all.rho).toFixed(2)}`);
console.log(`10시즌 동안 서로 다른 우승 구단 수: 평균 ${mean(all.champsDistinct).toFixed(1)} · 최장 연속 우승 평균 ${mean(all.maxStreak).toFixed(1)}`);
console.log(`1군 중 실제 KBO 선수 비중: ${Object.keys(all.real).map(i => Math.round(mean(all.real[i]) * 100) + '%').join(' → ')}`);
