/* 계약 만료: FA 자격(등록일수)이 없는 국내 선수는 재계약하지 않아도 FA 시장에 나가지 않는다(구단 보유권, 시장가로 1년 자동 재계약) */
const fs=require('fs'),assert=require('assert');const {League}=require(__dirname+'/src/league.js');require(__dirname+'/src/offseason.js');
const base=JSON.parse(fs.readFileSync(__dirname+'/src/gamedata.json'));let n=0;const ok=(c,m)=>{n++;if(!c)throw new assert.AssertionError({message:m})};
const season=L=>{L.advance(300,false);const P=L.startPostseason();let g=0;while(!P.done&&g++<100){if(L.userInPost()){const c=L.startUserPostGame();c.live.playToEnd();L.finishUserPostGame(c)}else L.simPostGame()}};
for(const [seed,team] of [[5,'Lions'],[9,'Tigers']]){const L=League.create(base,team,seed);L.faAdvance(75);L.closeFA();const S=L.S;
 for(let y=0;y<3;y++){season(L);const before=new Set(S.players?Object.values(S.fa||[]).map(p=>p.id||p):[]);const fa0=new Set((S.fa||[]).map(x=>x.id||x));
  L.startOffseason();const off=S.off,exp=off.rep.expiring.slice();   // 내 팀: 직접 협상 대상(자격 없는 연봉 2억 이상·35세 이상 포함)을 일부러 재계약하지 않는다
  L.finishContracts();
  const added=(S.fa||[]).map(x=>S.players[x.id||x]).filter(p=>p&&!fa0.has(p.id));
  const bad=added.filter(p=>!p.foreign&&!L.faEligible(p)&&p.faInfo&&p.faInfo.from&&!p.faInfo.cut);   /* AI 구단 방출(faInfo.cut)은 의도된 예외 */
  ok(bad.length===0,`${S.year} 자격 없는 선수가 FA 시장으로: ${bad.map(p=>p.ko+'('+(p.fa&&p.fa.svc)+'/'+L.faReq(p)+')').join(',')}`);
  for(const id of exp){const p=S.players[id];if(p&&!p.foreign&&!L.faEligible(p))ok(p.team===S.userTeam&&p.contract.years>=1,`${p.ko} 자동 재계약`)}
  L.buildDraft();L.draftAutoRest();L.finishDraft();L.openFAMarket();L.faAdvance(75);L.closeFA();L.startNewSeason()}}
// 부상 중인 외국인은 영입해도 1군 엔트리에 오르지 않는다(부상자 명단 대기)
{const L=League.create(base,'Lions',5);L.faAdvance(5);const S=L.S,t=S.userTeam;const p=Object.values(S.players).find(q=>q.foreign&&q.team==='FA'&&q.type==='P');
 const now=L.todayN();p.inj={dx:'어깨 통증',ret:new Date((now+40)*864e5).toISOString().slice(0,10),retN:now+40,apply:true};ok(L.isInj(p),'부상 상태');
 S.fa=S.fa.filter(x=>x!==p.id);p.team=t;S.teams[t].ids.push(p.id);L._foreignJoin(p);ok(!p.active,'부상 외국인은 1군 등록 안 됨');ok(L.players(t).filter(q=>q.active&&L.isInj(q)).length===0,'1군에 부상자 없음');
 p.inj.retN=now-1;p.inj.ret='2000-01-01';ok(!L.isInj(p));L._foreignJoin(p);ok(p.active||L.players(t).filter(x=>x.active).length>=26,'건강하면 등록')}
// 협상: 호감도가 오르면 화면의 '선수 기대 연봉 범위'와 실제 요구액이 함께 내려간다
{const L=League.create(base,'Twins',5);L.faAdvance(5);const S=L.S;S.fbOff=true;/* 협상 테이블 경로(시장 기간 외국인은 입찰제라 협상 차단 — tests_negotiate 3) */const mine=L.foreignOf('Twins')   /* 2027 외국인 4명 확정 구단(삼성은 미확정 자리를 비워 두고 시작) */.find(q=>!q.aq&&!q.sub);const p=Object.values(S.players).find(q=>q.foreign&&q.team==='FA'&&!q.aq&&L.askSalary(q)>2&&!L._rsvBlock(q,S.userTeam));   /* 다른 구단의 2027 보류선수는 계약 불가 */
 ok(L.negStart(p.id,'foreign',{replace:mine.id}).ok,'협상 시작');const at=m=>{S.neg.mood=m;L._negRangeSync(S.neg);return {r:S.neg.range.slice(),req:L._negEval(p,{years:1,salary:1,bonus:0},'foreign').req}};
 const lo=at(20),hi=at(90);ok(hi.r[1]<lo.r[1]&&hi.r[0]<lo.r[0],'호감도↑ → 범위↓ '+lo.r+' → '+hi.r);ok(hi.req<lo.req,'호감도↑ → 요구액↓ '+lo.req+' → '+hi.req)}
// 새 시즌 개막: 복귀가 3~4월 이후인 부상자(오프시즌 달력으로는 건강으로 보임)가 1군 엔트리에 올라오지 않는다
for(const [seed,team] of [[5,'Lions'],[9,'Tigers']]){const L=League.create(base,team,seed);L.faAdvance(75);L.closeFA();const S=L.S;season(L);L.startOffseason();const off=S.off;
 for(const id of off.rep.expiring.slice())L.resign(id);L.finishContracts();L.buildDraft();L.draftAutoRest();L.finishDraft();L.openFAMarket();L.faAdvance(75);L.closeFA();
 const hurt=[];for(const t of Object.keys(S.teams))for(const p of L.players(t).filter(q=>q.active).slice(0,3)){p.inj={dx:'테스트 부상',ret:(S.year+1)+'-04-10',retN:Math.floor(Date.UTC(S.year+1,3,10)/864e5),apply:true};hurt.push(p)}
 L.startNewSeason();const bad=hurt.filter(p=>p.active&&L.isInj(p));ok(bad.length===0,`개막 때 부상자 1군: ${bad.map(p=>p.ko).join(',')}`);
 for(const t of Object.keys(S.teams))ok(L.players(t).filter(p=>p.active&&L.isInj(p)).length===0,t+' 1군 부상자 없음');ok(L.players(S.userTeam).filter(p=>p.active).length>=18,'1군 인원 유지')}
// 입단 경로 표기: 어색한 '내가 외국인 선수 계약' 대신 짧고 자연스러운 표현
{const L=League.create(base,'Lions',5);const f=(how,aq)=>L.fromLabel({myFrom:{y:2027,how},aq});
 ok(f('드래프트 2라운드 지명')==='2라운드 지명','지명');ok(f('FA 영입')==='FA 영입','FA');ok(f('외국인 선수 계약')==='외국인 영입','옛 표기 변환');ok(f('외국인 선수 계약',true)==='아시아쿼터 영입','아시아쿼터');ok(f('트레이드(KIA)')==='트레이드 영입(KIA)','트레이드');ok(f('부상 대체 외국인')==='대체 외국인 영입','대체');ok(L.fromLabel({})==='','없음')}
// 내가 FA를 영입하면 소식·요약에 계약 내용과 원소속 구단의 보상(보상선수·보상금)이 나온다
for(const nm of ['박동원','김호령'])   /* 김태군 KIA 잔류 계약(2026-12-07) → 다른 등급 표본으로 김호령(C) */{const L=League.create(base,'Lions',5);const S=L.S,t=S.userTeam;S.fin.teams[t].lastRev+=400;const p=S.fa.map(id=>S.players[id]).find(q=>q.ko===nm);const g=p.faInfo.grade,old=p.faInfo.from;
 const ids0=S.teams[old].ids.length,rev0=S.fin.teams[old].evRev||0;S.faMkt.bids={};ok(L.signFA(p.id,L.faDefaultOffer(p,t))===null,'영입');
 ok(S.news.slice(0,4).some(x=>x.text.includes('영입')),'영입 소식');ok(S.news.slice(0,4).some(x=>/FA 보상/.test(x.text)),'보상 소식');
 const sm=L.signSummary(p.id);ok(sm&&sm.lines.length&&sm.comp&&sm.comp.from===old,'요약에 보상 포함');ok((S.fin.teams[old].evRev||0)>rev0,'원소속 구단 수입에 보상금 반영');
 if(g==='A'||g==='B')ok(sm.comp.player&&S.players[(S.compLog.slice(-1)[0]).pid].team===old&&S.teams[old].ids.length===ids0+1,'보상선수가 원소속 구단으로 이적')}
console.log('fares tests ok',n);
