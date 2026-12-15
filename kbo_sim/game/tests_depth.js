const fs=require('fs'),assert=require('assert');
const {League}=require(__dirname+'/src/league.js');require(__dirname+'/src/offseason.js');
const base=JSON.parse(fs.readFileSync(__dirname+'/src/gamedata.json'));let n=0;const ok=(c,m)=>{n++;if(!c)throw new assert.AssertionError({message:m})};
const SH=['C','1B','2B','3B','SS','LF','CF','RF'];
for(const [team,seed] of [['Lions',5],['Bears',11]]){
 const L=League.create(base,team,seed),S=L.S;L.faAdvance(75);L.closeFA();for(let i=0;i<2;i++)L.scoutHire(S.scoutMkt[0].id);L.scoutAutoWatch(12,1);L.advance(60,false);
 // 1) 은퇴 확률 식 = 게임 retireChance(이야기 보정 없는 선수)
 let rc=0;for(const p of Object.values(S.players)){if(!(p.team in S.teams)||p.arcRet)continue;ok(Math.abs(L._depthRetireP(p.age,L.ovr(p))-L.retireChance(p))<1e-9,'은퇴 확률 식 일치 '+p.ko);rc++}ok(rc>200,'은퇴 식 표본 '+rc);
 const pl=L.depthPlan();ok(pl.years.length===4&&pl.years.map(y=>y.Y).join()===[0,1,2,3].map(k=>S.year+k).join(),'4개 시즌');
 // 2) 해마다: 수비 주전은 서로 다른 선수, 그 자리 소화 가능, 빠지는 선수 없음
 for(const y of pl.years){const ids=SH.map(s=>y.d[s].st&&y.d[s].st.p.id).filter(Boolean);ok(new Set(ids).size===ids.length,'주전 중복 없음 '+y.Y);
  for(const s of SH){const st=y.d[s].st;if(st)ok(L.fitLevel(st.p,s)>=1,'소화 가능 '+s);for(const e of [st,...y.d[s].bk].filter(Boolean)){const l=pl.lines.get(e.p.id)[y.k];ok(!l.why,'빠진 선수 제외 '+e.p.ko+' '+y.Y)}}
  ok(y.d.SP.list.every(e=>e.p.role==='SP')&&y.d.RP.list.every(e=>e.p.role!=='SP'),'투수 역할');ok(y.d.SP.list.length<=5,'로테이션 5명');
  if(y.k===0)ok(y.d.SP.list.every(e=>e.p.team===team),'올해는 소속 선수만')}
 // 3) FA: 계약 1년 이하 + 자격 → 내년부터 빠짐
 for(const p of L.players(team)){if(p.foreign||!p.fa)continue;const l=pl.lines.get(p.id);if(p.contract.years<=1&&p.fa.svc+1>=L.faReq(p))ok(/FA 자격/.test(l[1].why||'')||/은퇴|입대|상무|복무/.test(l[1].why||''),'FA 예정자 이탈 '+p.ko);
  if(p.contract.years>=3&&!/은퇴|입대|상무|시한/.test(l[1].why||''))ok(!l[1].why,'다년 계약 유지 '+p.ko)}
 // 4) 정답 누설 금지: 진짜 정점·숨은 원석 값을 바꿔도 결과가 같다
 const snap=()=>{L._dplan=null;const q=L.depthPlan();return JSON.stringify({r:q.risk,y:q.years.map(y=>y.str),f:L.prospectAll().map(p=>{const f=L.depthFit(p,q);return f&&f.txt}),rec:SH.map(s=>L.depthRecs(s,q).map(x=>x.p.id))})};
 const before=snap(),saved=[];for(const p of Object.values(S.players))if(p.peak!==undefined){saved.push([p,p.peak,p.hid]);p.peak=Math.min(85,p.peak+17);if(p.hid)p.hid={k:'x'}}
 const after=snap();for(const [p,pk,h] of saved){p.peak=pk;p.hid=h}ok(before===after,'진짜 정점·원석 정보 미사용');ok(snap()===before,'원복');
 // 5) 필요도: 형식 유지, 인원 기준 이상, 0~1
 const nd=L.draftNeeds();ok(Object.keys(nd).join()==='C,IF,OF,SP,RP','필요도 그룹');for(const g in nd){const x=nd[g];ok(x.need>=0&&x.need<=1&&x.need>=Math.round(Math.max(0,x.target-x.have)/x.target*100)/100-1e-9,'필요도 ≥ 인원 기준 '+g);ok(x.need>=x.depth-1e-9,'필요도 ≥ 뎁스 '+g)}
 // 6) 추천: 자리 일치, 관찰한 후보 먼저, 결과 문구
 for(const s of L.depthSlots()){const r=L.depthRecs(s,pl,5);ok(r.every(x=>L.depthSlotOf(x.p)===s&&x.p.team==='DRAFT'&&x.f.txt),'추천 자리 '+s);for(let i=1;i<r.length;i++)ok(r[i-1].obs>=r[i].obs,'관찰 먼저 '+s)}
 let fits=0;for(const p of L.prospectAll()){const f=L.depthFit(p,pl);if(f){fits++;ok(['start','backup','long'].includes(f.kind)&&f.Y>=S.year+1,'후보 입단 해 이후 '+f.Y)}}ok(fits>=8,'뎁스에 맞는 후보 '+fits);   /* 2026-12-15 신인 공개 평가 보정 뒤 후보 평가가 낮아져 10명 안팎 */
 // 7) 로스터가 바뀌면 다시 계산
 const top=pl.years[0].d.SS.st;if(top){L.removeFromTeam(team,top.p.id);top.p.team='FA';const q=L.depthPlan();ok(q!==pl&&(!q.years[0].d.SS.st||q.years[0].d.SS.st.p.id!==top.p.id),'로스터 변경 반영')}
 ok(typeof L.depthWhy(pl.order[0],pl)==='string','공백 설명');
}
// 8) 복무 중 선수: 전역 전 시즌엔 없고 전역 뒤 시즌에 돌아온다
{const L=League.create(base,'Lions',7),S=L.S;L.faAdvance(75);L.closeFA();const m=Object.values(S.players).find(p=>p.team==='MIL'&&p.milTeam==='Lions'&&p.milReturn);
 if(m){const pl=L.depthPlan(),l=pl.lines.get(m.id);for(const x of l){const back=m.milReturn<=x.Y*12+5;ok(back?!x.why:/복무/.test(x.why||''),'복무·전역 '+x.Y)}}else ok(true,'복무자 없음');}
console.log('depth tests ok',n);
