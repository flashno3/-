// 코치 개인 지도(코치 보드): 용량·초과 감쇠·보조 분야 비율·코치 보정·해임 처리·맡기기·저장 호환
const fs=require('fs'),assert=require('assert');
const {League}=require(__dirname+'/src/league.js');require(__dirname+'/src/offseason.js');
const base=JSON.parse(fs.readFileSync(__dirname+'/src/gamedata.json'));let n=0;const ok=(c,m)=>{n++;if(!c)throw new assert.AssertionError({message:m})};
const mk=(seed,team)=>{const L=League.create(base,team||'Lions',seed);L.faAdvance(75);L.closeFA();return L};
// 1) 용량·호환·초과
{const L=mk(3),S=L.S,t=S.userTeam,cs=L.coachesOf(t);
 for(const c of cs){const g=L.coachGrade(L.coachMainRating(c));ok(L.coachCap(c)==={S:5,A:4,B:3,C:2,D:1,E:1}[g],'등급별 용량 '+c.name)}
 const pc=cs.find(c=>c.role==='투수'),bc=cs.find(c=>c.role==='타격'),gc=cs.find(c=>c.role==='총괄');
 const bat=L.players(t).filter(p=>p.type==='B'&&!p.foreign),pit=L.players(t).filter(p=>p.type==='P'&&!p.foreign);
 ok(typeof L.planAssign(bat[0].id,pc.id,{focus:'contact'})==='string','투수 코치는 타자 지도 불가');
 ok(typeof L.planAssign(pit[0].id,bc.id,{focus:'stuff'})==='string','타격 코치는 투수 지도 불가');
 if(gc)ok(L.planAssign(pit[0].id,gc.id,{focus:'prevent'})===null&&L.planAssign(pit[0].id,null)===null,'총괄 코치는 모두 지도');
 L.planAssign(pit[0].id,null);const cfg0=L.trainCfg();cfg0.slots=[];L._trainSave(cfg0);
 const cap=L.coachCap(pc);for(let i=0;i<=cap;i++)ok(L.planAssign(pit[i].id,pc.id,{focus:'control',inten:'normal'})===null,'배정 '+i);
 const st=L.planStatus();ok(pit.slice(0,cap).every(p=>st[p.id].coach===pc&&!st[p.id].over)&&st[pit[cap].id].over,'용량까지 정상, 이후 초과');
 const col=L.coachBoard().cols.find(c=>c.coach===pc);ok(col.n===cap+1&&col.cap===cap,'보드 인원');
 ok(L.slotAdd(bat[0].id,'power')===null&&L.planGeneralCount()===1,'코치 없는 개별 훈련은 한도에 따로 셈');
 // 앞 선수를 빼면 초과 선수가 정상으로
 ok(L.slotRemove(pit[0].id)===null&&!L.planStatus()[pit[cap].id].over,'자리 비면 초과 해소');
 // 코치 바꾸면 새 코치 마지막 순서
 const pc2=cs.filter(c=>c.role==='투수')[1];ok(L.planAssign(pit[1].id,pc2.id)===null&&L.trainCfg().slots[L.trainCfg().slots.length-1].id===pit[1].id,'코치 변경은 맨 뒤');
 ok(typeof L.planAssign(pit[1].id,pc2.id,{r:0.55})==='string'&&typeof L.planAssign(pit[1].id,pc2.id,{focus:'power'})==='string'&&typeof L.planAssign(pit[1].id,'C99999')==='string','검증');}
// 2) 효과: 코치 지도 > 팀 평균 보정, 초과 ×0.6, 비율 분배
{const L=mk(5),S=L.S,t=S.userTeam;L.S.phase='regular';const pc=L.coachesOf(t).filter(c=>c.role==='투수').sort((a,b)=>b.control-a.control)[0];
 const pit=L.players(t).filter(p=>p.type==='P'&&!p.foreign&&!L.isInj(p)&&p.age<=30);const [a,b]=pit;
 const cfg=L.trainCfg();cfg.slots=[];L._trainSave(cfg);
 L.planAssign(a.id,pc.id,{focus:'control',f2:'stamina',r:0.7,inten:'normal'});L.slotAdd(b.id,'control','normal');
 for(let i=0;i<40;i++)L._trainDay();
 ok(Math.abs(a.tr.ec.control/(a.tr.ec.stamina)-0.7/0.3*L.planCoachCf(pc,'P','control')/L.planCoachCf(pc,'P','stamina'))<1e-6,'주/보조 비율과 코치 보정 누적');
 ok(L.planCoachCf(pc,'P','control')>L.trainCoach('P','control').cf,'개인 지도 보정이 팀 보정보다 큼(최고 제구 코치)');
 ok(L._trainEff(a).w.bb>1&&L._trainEff(a).stamina>0,'두 분야 모두 효과');
 const e1=L._trainEff(b).mult;ok(e1>1,'코치 없는 개별 훈련 효과');
 const inj=L._trainInjFor(a);ok(Math.abs(inj-1)<1e-9,'제구·체력 보통 → 부상 배율 1');
 L.planAssign(a.id,null,{focus:'prevent',f2:'control',r:0.5});ok(Math.abs(L._trainInjFor(a)-(0.5*(1-(0.2*({25:0.8}[0]||(a.age<=25?0.8:a.age<=30?1:1.4))))+0.5))<1e-9,'부상 배율 비율 혼합');
 const pv=L.planPreview(a.id),pv2=L.planPreview(a.id,{coach:pc.id,focus:'control',f2:null,r:1});ok(pv&&pv2&&pv2.bonus>=0&&typeof pv.bonus==='number','예상 보정');}
// 3) 초과 감쇠 실측: 같은 조건 두 선수, 하나는 초과
{const L=mk(7),S=L.S,t=S.userTeam;S.phase='regular';const pc=L.coachesOf(t).filter(c=>c.role==='투수')[0],cap=L.coachCap(pc);
 const pit=L.players(t).filter(p=>p.type==='P'&&!p.foreign&&!L.isInj(p));const cfg=L.trainCfg();cfg.slots=[];L._trainSave(cfg);
 for(let i=0;i<=cap;i++)L.planAssign(pit[i].id,pc.id,{focus:'stuff',inten:'normal'});
 for(let i=0;i<30;i++)L._trainDay();
 const x=pit[0],y=pit[cap];if(!L.isInj(x)&&!L.isInj(y)&&x.tr.total===y.tr.total){const ex=x.tr.ec.stuff,ey=y.tr.ec.stuff;ok(Math.abs(ey/ex-0.6)<1e-9,'초과 ×0.6 누적')}}
// 4) 해임 → 코치 없음, 맡기기, 저장/불러오기
{const L=mk(9),S=L.S,t=S.userTeam;const cfg=L.trainCfg();cfg.slots=[];L._trainSave(cfg);
 const r=L.planAuto();const b=L.coachBoard();ok(r.n>0&&b.cols.every(c=>!c.coach||c.n<=c.cap)&&b.over===0,'맡기기: 용량 안에서만 '+r.n);
 ok(L.planAuto().n===0||L.coachBoard().over===0,'두 번 눌러도 초과 없음');
 const col=b.cols.find(c=>c.coach&&c.n>0),ids=col.ids.slice();S.fin.teams[t].lastRev+=50;ok(L.fireCoach(col.coach.id)===null,'해임');
 ok(ids.every(id=>{const sl=L.trainCfg().slots.find(x=>x.id===id);return sl&&!sl.coach}),'해임 코치 담당은 코치 없음으로');
 const st=L.planStatus();ok(Object.values(st).filter(x=>!x.coach&&!x.over).length<=L.slotLimit(),'코치 없음 한도 밖은 초과 처리');
 const L2=League.load(L.save());ok(JSON.stringify(L2.trainCfg())===JSON.stringify(L.trainCfg())&&JSON.stringify(L2.planStatus(),(k,v)=>k==='coach'&&v?v.id:v)===JSON.stringify(L.planStatus(),(k,v)=>k==='coach'&&v?v.id:v),'저장/불러오기');}
// 5) 코치 지도가 없으면 이전과 결과 동일(누적에 ec가 없음)
{const L=mk(11),S=L.S,t=S.userTeam;S.phase='regular';const p=L.players(t).find(q=>q.type==='B'&&!q.foreign&&!L.isInj(q));L.slotAdd(p.id,'power','heavy');for(let i=0;i<20;i++)L._trainDay();
 ok(Object.keys(p.tr.ec||{}).length===0,'코치 없는 한도 안 개별 훈련은 기존 누적만');const a=p.tr.acc,cf=L.trainCoach('B','power').cf;
 const exp=1+0.18*Object.keys(a).reduce((s,f)=>{const i=L.trainFocusInfo('B')[f];return s+(i?a[f]/p.tr.total*i.base*(f==='power'?cf:L.trainCoach('B',f).cf):0)},0)*(L.investMult?L.investMult('train',p):1);
 ok(Math.abs(L._trainEff(p).mult-exp)<1e-9,'효과 공식 불변');}
console.log('train5 ok',n);
