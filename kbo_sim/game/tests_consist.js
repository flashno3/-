/* 화면 간 정합성(1단계 정리): 같은 숫자는 한 곳에서 계산 — 부상·이탈, 콜업 후보, 피로·불펜 가용. 모두 읽기 전용 */
const fs=require('fs'),assert=require('assert');
const {League}=require(__dirname+'/src/league.js');require(__dirname+'/src/offseason.js');
{const _oc=League.create;League.create=function(){const L=_oc.apply(this,arguments);if(L.S.userTeam==='Lions'&&L.S.fin&&L.S.fin.teams)L.S.fin.teams.Lions.lastRev+=40;return L};}   /* tests_desk.js 와 같은 보정(삼성 FA 여유자금) */
const base=JSON.parse(fs.readFileSync(__dirname+'/src/gamedata.json'));let n=0;const ok=(c,m)=>{n++;if(!c)throw new assert.AssertionError({message:m})};
const ids=a=>a.map(p=>p.id).sort().join(',');
for(const [seed,team,days] of [[5,'Lions',40],[11,'Tigers',75]]){
 const L=League.create(base,team,seed);L.faAdvance(75);L.closeFA();L.advance(days,false);const S=L.S,t=S.userTeam;
 // 이탈·소집 한 명씩 만들어 분리 확인
 const hs=L.players(t).filter(p=>!L.isInj(p)&&p.type==='B');const u=hs[0],v=hs[1];
 u.inj={dx:'무단이탈',since:`${S.year} 발생`,ret:'2099-12-31',retN:1e9,basis:'테스트',apply:true,generated:false,unrest:true};u.active=false;
 v.inj={dx:'대표팀',since:`${S.year} 발생`,ret:'2099-12-31',retN:1e9,basis:'테스트',apply:true,generated:false,natl:true};v.active=false;L.invalidate();
 const snap=JSON.stringify(S);
 const ab=L.absentList(t),all=L.players(t).filter(p=>L.isInj(p));
 ok(ids(ab.inj.concat(ab.away))===ids(all),'부상+이탈 = isInj 전체(로스터 부상·이탈 필터)');
 ok(!ab.inj.some(p=>ab.away.includes(p)),'부상과 이탈은 겹치지 않음');
 ok(ab.away.some(p=>p.id===u.id)&&ab.away.some(p=>p.id===v.id)&&!ab.inj.some(p=>p.id===u.id||p.id===v.id),'무단이탈·대표팀은 부상 수에서 제외');
 ok(ab.inj.every((p,i)=>i===0||L.injLeft(ab.inj[i-1])<=L.injLeft(p)),'부상 명단 남은 일수 순');
 const d=L.deskInfo();ok(ids(d.inj.map(x=>x.p))===ids(ab.inj),'프런트 점검 부상 수 = 의료센터·홈 부상 수');
 // 콜업 후보 단일 기준
 const cl=L.callupList(t),rec=cl.filter(x=>x.rec);
 ok(cl.every(x=>!x.p.active&&!L.isInj(x.p)&&!x.p.sub&&x.p.team===t),'콜업 후보는 2군·건강');
 ok(rec.every(x=>x.lock===0&&x.gap>1&&x.down&&x.down.active&&x.down.type===x.type),'추천은 재등록 가능 + 차이 1 초과 + 같은 유형 1군과 비교');
 ok(cl.every(x=>Math.abs(x.sc-(x.ovr+(x.f?x.f.score:0)))<0.051),'점수 = OVR + 폼');
 ok(cl.every(x=>!x.f||x.f.ok||x.f.score===0),'표본 부족이면 폼 점수 0');
 ok(ids(d.farm.map(x=>x.p))===ids(rec.map(x=>x.p)),'프런트 점검 콜업 추천 = 퓨처스 추천');
 const set=S.teams[t].set,core=new Set(set.lineup.map(x=>x.id).concat(set.rotation,[set.bullpen.closer]));ok(rec.every(x=>!core.has(x.down.id)),'비교 대상은 핵심(라인업·로테이션·마무리) 제외');
 // 피로·불펜 가용
 const tired=L.players(t).filter(p=>p.type==='P'&&p.active&&!L.isInj(p)&&L.restInfo(p).level==='low');ok(ids(d.tired.map(x=>x.p))===ids(tired),'지친 투수 수 = 의료센터 체력 탭');
 const pen=L.myPenUse();ok(pen.every(x=>!set.rotation.includes(x.p.id)&&x.p.active&&x.r.days===L.restInfo(x.p).days),'불펜 가용 = restInfo 판정');
 ok(pen.every(x=>x.days3.length===3&&x.streak>=0&&x.streak<=3),'연투 표 형식');
 ok(JSON.stringify(S)===snap,'정합성 함수는 상태를 바꾸지 않음');
 // 우리 투수 등판 기록이 쌓이는지(연투 표)
 L.advance(3,false);const R=S.recentO;ok(R&&L.players(t).some(p=>p.type==='P'&&(R.p[p.id]||[]).some(a=>a[0]>=S.day-3)),'우리 투수 최근 등판 기록 수집');
}
console.log('consist tests ok '+n);
