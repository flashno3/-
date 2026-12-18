/* 외국인 재계약 1+1 구단 옵션(V331, off_contract.js tOpt) */
const fs=require('fs'),assert=require('assert');
const {League}=require(__dirname+'/src/league.js');require(__dirname+'/src/offseason.js');
const base=JSON.parse(fs.readFileSync(__dirname+'/src/gamedata.json'));let n=0;const hit={};const H=k=>{hit[k]=(hit[k]||0)+1};const ok=(c,m)=>{n++;if(!c)throw new assert.AssertionError({message:m})};
const toOff=L=>{L.advance(300,false);const P=L.startPostseason();let k=0;while(!P.done&&k++<100){if(L.userInPost()){const c=L.startUserPostGame();c.live.playToEnd();L.finishUserPostGame(c);}else L.simPostGame();}L.startOffseason();};
const toNext=L=>{L.finishContracts();L.buildDraft();L.draftAutoRest();L.finishDraft();L.openFAMarket();L.faAdvance(75);L.closeFA();L.finishFA();L.startNewSeason();};
const deadOf=(L,t,y,re)=>((L.S.fin.teams[t].dead)||[]).filter(x=>x.year===y&&re.test(x.who)).reduce((a,x)=>a+x.amt,0);
const T=League.create(base,'Dinos',1).tOptTerms();ok(T.up===1.1&&T.buy===0.06,'조건');
// 1) 1+1 재계약 → 다음 시즌 뒤 옵션 행사
{const L=League.create(base,'Dinos',11),S=L.S,U=S.userTeam;L.faAdvance(75);L.closeFA();toOff(L);
 const fx=S.off.rep.expiring.map(id=>S.players[id]).filter(p=>p.foreign);ok(fx.length>0,'계약 만료 외국인 '+fx.length);
 const p=fx[0],ask=L.resignAsk(p),q=L.tOptQuote(p,ask);ok(Math.abs(q.s2-Math.round(q.s1*1.1*10)/10)<1e-9||q.s2<q.s1*1.1,'2년 차 = 1.1배(상한 내)');ok(Math.abs(q.buy-Math.round(q.s2*0.06*10)/10)<1e-9,'바이아웃 6%');
 ok(L.resign1p1(p.id)===null,'1+1 재계약');ok(!S.off.rep.expiring.includes(p.id),'만료 목록에서 빠짐');ok(p.contract.years===1&&p.contract.salary===q.s1,'1년 차 연봉');
 ok(p.contract.tOpt&&p.contract.tOpt.y===S.year+2&&p.contract.tOpt.sal===q.s2&&p.contract.tOpt.buy===q.buy,'옵션 기록');ok(!L.tOptDue(p),'올해 결정할 옵션 아님');
 const dom=S.off.rep.expiring.map(id=>S.players[id]).find(x=>!x.foreign);if(dom)ok(/외국인/.test(L.resign1p1(dom.id)||''),'국내 선수 불가');
 toNext(L);ok(p.team===U&&L.tOptDue(p)&&L.tOptDue(p).y===S.year+1,'시즌 중: 이번 시즌 뒤 결정');
 toOff(L);if(p.team===U&&!p.retired){H('행사');ok(S.off.rep.expiring.includes(p.id)&&L.tOptDue(p),'결산 단계에 옵션 결정 대기');
  const e=L.tOptExercise(p.id);if(e===null){ok(p.contract.salary===q.s2&&!p.contract.tOpt&&p.contract.years===1,'행사 → 2년 차 연봉 1년');ok(!S.off.rep.expiring.includes(p.id),'만료 목록 정리');ok(deadOf(L,U,S.year+1,/바이아웃/)===0,'행사하면 바이아웃 없음');}
  else ok(/합산 상한/.test(e),'상한 초과만 실패 '+e);}}
// 2) 포기(재계약 안 함) → 바이아웃이 다음 시즌 보수에
{const L=League.create(base,'Dinos',12),S=L.S,U=S.userTeam;L.faAdvance(75);L.closeFA();toOff(L);
 const p=S.off.rep.expiring.map(id=>S.players[id]).find(x=>x.foreign);L.resign1p1(p.id);const buy=p.contract.tOpt.buy;toNext(L);toOff(L);
 if(p.team===U&&L.tOptDue(p)){H('포기');const d0=deadOf(L,U,S.year+1,/바이아웃/);L.finishContracts();ok(p.team==='FA'&&!p.contract.tOpt,'방출 → 시장');ok(Math.abs(deadOf(L,U,S.year+1,/바이아웃/)-d0-buy)<1e-9,'바이아웃 부과 '+buy);
  ok((S.tOptLog||[]).some(x=>x.id===p.id&&x.act==='drop'),'포기 기록');}}
// 3) 1년 재계약으로 대신하면 옵션 포기(바이아웃)
{const L=League.create(base,'Dinos',13),S=L.S,U=S.userTeam;L.faAdvance(75);L.closeFA();toOff(L);
 const p=S.off.rep.expiring.map(id=>S.players[id]).find(x=>x.foreign);L.resign1p1(p.id);toNext(L);
 toOff(L);if(p.team===U&&L.tOptDue(p)){H('1년대신');const b=L.tOptDue(p).buy;ok(L.resign(p.id)===null,'1년 재계약');ok(!p.contract.tOpt,'옵션 정리');ok(Math.abs(deadOf(L,U,S.year+1,/바이아웃/)-b)<1e-9,'바이아웃 부과');}}
// 3b) 시즌 중 방출도 옵션 포기(방출 비용 미리보기에 바이아웃 포함)
{const L=League.create(base,'Dinos',14),S=L.S,U=S.userTeam;L.faAdvance(75);L.closeFA();toOff(L);
 const a=S.off.rep.expiring.map(id=>S.players[id]).find(x=>x.foreign);L.resign1p1(a.id);toNext(L);L.advance(20,false);
 if(a.team===U&&L.tOptDue(a)){H('시즌중방출');const rc=L.releaseCost(a.id),b=L.tOptDue(a).buy;ok(rc.buy===b&&Math.abs(rc.total-Math.round((rc.rec.reduce((x,y)=>x+y.amt,0)+b)*10)/10)<1e-9,'방출 비용에 바이아웃 포함');
  const d0=deadOf(L,U,S.year,/바이아웃/),r=L.releasePlayer(a.id);ok(r.ok!==false,'방출 '+(r.msg||''));ok(Math.abs(deadOf(L,U,S.year,/바이아웃/)-d0-b)<1e-9,'시즌 중 방출 → 이번 시즌 바이아웃');ok(!a.contract.tOpt,'옵션 정리');}}
// 4) AI: 1+1 체결·행사/포기, 기록 일관성. 시장(신규) 계약에는 옵션 없음
{let set=0,use=0,drop=0;for(const sd of [21,22]){const L=League.create(base,'Dinos',sd),S=L.S;L.faAdvance(75);L.closeFA();toOff(L);
  const ai=Object.values(S.players).filter(p=>p.foreign&&p.team in S.teams&&p.team!==S.userTeam&&p.contract.tOpt);set+=ai.length;
  for(const p of ai){ok(p.contract.tOpt.y===S.year+2,'AI 옵션 시즌');ok(p.contract.tOpt.sal>=p.contract.salary,'2년 차 ≥ 1년 차');}
  toNext(L);ok(Object.values(S.players).filter(p=>p.foreign&&p.contract&&p.contract.tOpt).every(p=>p.contract.tOpt.y===S.year+1),'시장 계약 외국인에 새 옵션 없음');
  toOff(L);for(const x of (S.tOptLog||[]).filter(x=>x.y===S.year&&x.t!==S.userTeam)){const p=S.players[x.id];if(x.act==='use'){use++;ok(p.team===x.t&&p.contract.salary===x.sal,'AI 행사 → 2년 차 연봉');}else{drop++;ok(deadOf(L,x.t,S.year+1,/바이아웃/)>=x.buy-1e-9,'AI 포기 바이아웃');}}}
 ok(set>0,'AI 1+1 체결 '+set);ok(use+drop>0,'AI 옵션 결정 '+use+'/'+drop);console.log('AI 1+1',set,'행사',use,'포기',drop);}
ok(['행사','포기','시즌중방출','1년대신'].every(k=>hit[k]),'모든 사용자 경로 실행 '+JSON.stringify(hit));console.log('topt tests ok',n);
