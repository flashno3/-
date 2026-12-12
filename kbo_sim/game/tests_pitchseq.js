/* 투구 단위 진행: 만든 투구 순서가 엔진 타석 결과와 늘 맞는지(카운트 규칙) */
const P = require(__dirname + '/src/pitchseq.js'); let n = 0; const ok = (c, m) => { n++; if (!c) { console.error('FAIL', m); process.exit(1); } };
const ES = ['K', 'BB', 'IBB', 'HBP', '1B', '2B', '3B', 'HR', 'OUT', 'ROE', '번트', '번트안타', '번트(선택)', '번트실패'];
let tot = 0, cnt = 0;
for (const e of ES) for (let sd = 1; sd <= 3000; sd++) { const s = P.seq(e, sd * 7919 + e.length); ok(P.check(e, s), e + ' seed ' + sd + ' ' + JSON.stringify(s)); if (e !== 'IBB') { tot += s.length; cnt++; } }
ok(P.seq('IBB', 1).length === 0, '자동 고의4구는 투구 없음');
ok(P.seq('K', 5).slice(-1)[0].s === 2 && P.seq('BB', 5).slice(-1)[0].b === 3, '삼진 2S·볼넷 3B 직전');
ok(JSON.stringify(P.seq('1B', 42)) === JSON.stringify(P.seq('1B', 42)), '같은 시드는 같은 순서');
console.log('pitchseq tests ok', n, '평균 투구 수', (tot / cnt).toFixed(2));
