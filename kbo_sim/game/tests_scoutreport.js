const fs=require('fs'),assert=require('assert');
const {League}=require(__dirname+'/src/league.js');require(__dirname+'/src/offseason.js');
{const _oc=League.create;League.create=function(){const L=_oc.apply(this,arguments);if(L.S.userTeam==='Lions'&&L.S.fin&&L.S.fin.teams)L.S.fin.teams.Lions.lastRev+=40;return L};}   /* 2026-12 원태인 4년 195억 재계약(연 45억 비용) 뒤 삼성 FA 여유자금이 음수 → 스카우트 고용 시험용 예산(이 테스트는 예산 규칙이 아니라 스카우팅을 본다) */
const base=JSON.parse(fs.readFileSync(__dirname+'/src/gamedata.json'));let n=0;const ok=(c,m)=>{n++;if(!c)throw new assert.AssertionError({message:m})};
const L=League.create(base,'Lions',6),S=L.S;L.faAdvance(75);L.closeFA();for(let i=0;i<3;i++)L.scoutHire(S.scoutMkt[0].id);L.scoutAutoWatch(12,1);for(const p of L.prospectList().filter(p=>p.hint&&p.hint!=='done').slice(0,10))L.scoutWatch(p.id);L.advance(100,false);
const all=L.prospectAll();let seen=0,obs=0;
for(const p of all){const b=L.scoutBrief(p),e=L.scoutEst(p);ok(b&&b.e.n===e.n,'보고서');seen++;
 ok(b.now%5===0&&b.fv%5===0&&b.now>=20&&b.fv<=80,'20–80 5단위');ok(b.fvLo<=b.fv&&b.fv<=b.fvHi,'미래 가치 범위');ok(b.know>=0&&b.know<=100,'파악도');
 if(e.n===0){ok(b.verdict.k==='need'&&b.ranges.length===0,'미관찰은 관찰 필요·범위 비공개')}else{obs++;ok(b.ranges.length===Object.keys(L.sub(p)).length,'세부 범위 전부');for(const r of b.ranges){ok(r.lo<=r.hi&&r.lo>=20&&r.hi<=80,'범위 '+r.k);ok(r.hi-r.lo<=Math.round(2*b.sd)+1,'폭 ≤ 2σ')}
  const m=L.mockOf(p);const rd=m.my<=110?Math.ceil(m.my/10):null;ok(b.verdict.k===(!rd?'no':rd<=5?'go':rd<=9?'maybe':'late'),'결론 = 내 평가 라운드 '+m.my)}
 ok(b.path.length===5&&b.path.every((q,i)=>q.Y===b.path[0].Y+i)&&b.path[0].Y===(p.pro.cls===2?S.year+2:S.year+1),'성장 경로 연도');{const bad=b.path.find(q=>!(q.lo<=q.o+1e-9&&q.o<=q.hi+1e-9));ok(!bad,"띠 안에 예상")}
 ok(b.scouts.length===S.scouts.length&&b.scouts.every(x=>x.n===((p.sc&&p.sc.by&&p.sc.by[x.sid])||{n:0}).n),'스카우트별 관찰 수');ok(b.pub.ceil===Math.round(p.scout.ceil),'공개 기본 평가')}
ok(obs>=12,'관찰 후보 '+obs);
// 정답 누설 금지: 진짜 정점·원석 정보를 바꿔도 보고서(의견 문구 제외)가 같다
const strip=b=>JSON.stringify(Object.assign({},b,{scouts:b.scouts.map(x=>({n:x.n,est:x.est}))}));
const snap=()=>{L._dplan=null;L._mock={};return all.map(p=>strip(L.scoutBrief(p))).join('|')};const b0=snap(),sv=[];
for(const p of all){sv.push([p,p.peak,p.hid]);p.peak=Math.min(85,p.peak+15);if(p.hid)p.hid={k:'x'}}const b1=snap();for(const [p,pk,h] of sv){p.peak=pk;p.hid=h}ok(b0===b1,'진짜 정점·원석 미사용');
console.log('scoutreport tests ok',n);
