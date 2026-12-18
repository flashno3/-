/* 외국인 입찰(V327, fbid.js) + 외국인 이름 현실화 */
const fs=require('fs'),assert=require('assert');
const {League}=require(__dirname+'/src/league.js');require(__dirname+'/src/offseason.js');
const base=JSON.parse(fs.readFileSync(__dirname+'/src/gamedata.json'));let n=0;const ok=(c,m)=>{n++;if(!c)throw new assert.AssertionError({message:m})};
const near=(a,b,e)=>Math.abs(a-b)<=(e||1e-6);
const FB=League.create(base,'Dinos',1).fbTerms();
const cand=(L,aq)=>L.faList().filter(x=>x.foreign&&!x.deep&&!!x.aq===!!aq&&L.foreignOK(L.S.userTeam,x)&&L.foreignSignable(x,L.S.userTeam)&&!L._rsvBlock(x,L.S.userTeam)&&!L._noReturn(x,L.S.userTeam));
// 1) 시장 기간: signFA 는 제시만 등록(즉시 계약 아님), 결정일 = 첫 제시 +5, 수정해도 결정일 유지
{const L=League.create(base,'Dinos',1),S=L.S,t=S.userTeam;ok(L.fbOn(),'시장 기간 입찰 켜짐');const c=cand(L)[0];ok(!!c,'후보');
 const e=L.signFA(c.id);ok(e===null,'제시 등록 '+e);ok(c.team==='FA','즉시 계약 아님');const my=L.fbMine(c.id);ok(!!my,'내 제시');const tot=L.fbMin(c,t);ok(near(my.sal+my.opt,tot,0.051),'기본 제시 = 요구액(상한 이내)');ok(near(my.sal,Math.round(tot*FB.gUser*10)/10),'기본 보장 80%');
 ok(L.fbOffers(c.id).dl===S.faMkt.day+FB.wait,'결정일 = 첫 제시 +5');L.faAdvance(2);const dl=L.fbOffers(c.id)?L.fbOffers(c.id).dl:null;
 if(dl!==null){ok(L.signFA(c.id,{sal:tot,opt:0})===null,'제시 수정');ok(L.fbOffers(c.id).dl===dl,'수정해도 결정일 그대로');ok(L.fbMine(c.id).opt===0,'수정 반영');}
 ok(/상한/.test(L.signFA(c.id,{sal:L.foreignCap(c,t)+1,opt:0})||''),'상한 초과 거절');ok(/요구액/.test(L.signFA(c.id,{sal:Math.max(0,tot-1.5),opt:0})||''),'요구액 미만 거절');
 ok(L.fbWithdraw(c.id),'철회');ok(!L.fbMine(c.id),'철회 반영');}
// 2) 점수식·확률: 합 100, 직접 계산과 일치, 보장 비중이 높을수록 점수↑
{const L=League.create(base,'Dinos',2),S=L.S,t=S.userTeam;L.faAdvance(1);const c=cand(L).find(x=>L.fbOffers(x.id))||cand(L)[0];
 const pa=L.fbParts(c,t,10,4),pb=L.fbParts(c,t,14,0);ok(pb.score>pa.score,'보장 100% > 보장 71%');ok(near(pa.g,FB.g0+FB.g1*10/14),'보장 계수');ok(near(pa.score,14*pa.g*pa.role*pa.app*pa.rel*pa.own),'점수 = 총액×요소 곱');
 ok([FB.sp[0],FB.sp[1],FB.rp[0],FB.rp[1],FB.bat[0],FB.bat[1]].some(x=>near(x,pa.role)),'역할 계수 값');ok(pa.app>0.9&&pa.app<1.1,'구단 매력 범위');
 const od=L.fbOdds(c,{t,sal:10,opt:4});ok(near(od.reduce((a,x)=>a+x.pct,0),100,1e-6),'확률 합 100');ok(od.some(x=>x.t==='OVS'),'해외 리그 포함');
 const sc=od.filter(x=>x.t!=='OVS').map(x=>{const o=x.t===t?{sal:10,opt:4}:L.fbOffers(c.id).offers.find(y=>y.t===x.t);return {t:x.t,s:L.fbParts(c,x.t,o.sal,o.opt).score,p:x.pct}}),ov=L._fbOvs(c),mx=Math.max(ov,...sc.map(x=>x.s)),W=x=>Math.pow(x/mx,FB.K),Z=sc.reduce((a,x)=>a+W(x.s),0)+W(ov);
 for(const x of sc)ok(near(x.p,W(x.s)/Z*100,1e-6),'확률 = 점수^10 비율 '+x.t);
 const hid=cand(L).find(x=>L.hiddenForeign(x));if(hid){ok(near(L._fbRel('Twins',hid),1+FB.relAI),'AI 스카우트 관계');ok(L._fbRel(t,hid)>=1&&L._fbRel(t,hid)<=1+FB.relMax,'내 스카우트 관계 범위');}
 const own=L.faList().find(x=>x.foreign&&x.faInfo&&x.faInfo.from);if(own)ok(near(L.fbParts(own,own.faInfo.from,10,0).own,FB.own),'원소속 가산');}
// 3) 결정: 결정일에 한 구단 계약 또는 해외 리그(시장에서 사라짐), 옵션 기록, 시장 마감 때 남은 제시 전부 결정
{let signed=0,ovs=0,mine=0;for(const sd of [3,4,5]){const L=League.create(base,'Eagles',sd),S=L.S,t=S.userTeam;const c=cand(L)[0];L.signFA(c.id);
  for(let d=0;d<12;d++)L.faAdvance(1);ok(!L.fbOffers(c.id),'결정일 지나면 제시 정리');ok(c.team!=='FA'||!S.fa.includes(c.id),'결정됨');if(c.team===t){mine++;ok(L.foreignOf(t).includes(c),'우리 외국인');ok(c.contract.opt>=0&&near(c.contract.gsal+c.contract.opt,c.contract.salary,0.051),'옵션·보장 기록');}
  const log=S.fbLog||[];ok(log.length>0,'결정 기록');for(const x of log){const p=S.players[x.id];if(x.to==='OVS'){ovs++;ok(p.ovs&&!S.fa.includes(x.id),'해외 리그 → 시장 제외');}else{signed++;ok(p.team===x.to,'계약 구단 일치');ok(p.contract.optY===S.year,'개막 전 계약 → 올해 옵션');}}
  for(const tt of Object.keys(S.teams)){ok(L.foreignOf(tt).filter(x=>!x.aq).length<=3,'일반 3명 이하 '+tt);ok(L.foreignOf(tt).filter(x=>x.aq).length<=1,'AQ 1명 이하 '+tt);}
  L.faAdvance(75);L.closeFA();ok(!S.faMkt||!S.faMkt.fo||!Object.keys(S.faMkt.fo).length,'마감 때 남은 제시 없음');}
 ok(signed>10,'KBO 구단 계약 다수 '+signed);ok(ovs>0,'해외 리그 행 발생 '+ovs);}
// 4) AI 제시: 빈자리 수만큼만(계약+제시 ≤ 슬롯), 한 선수에 같은 구단 중복 없음
{const L=League.create(base,'Dinos',6),S=L.S;for(let d=0;d<8;d++){L.faAdvance(1);for(const t of Object.keys(S.teams)){if(t===S.userTeam)continue;ok(L.foreignOf(t).filter(x=>!x.aq).length+L.fbPend(t,false)<=3,'일반 계약+제시 ≤ 3 '+t);ok(L.foreignOf(t).filter(x=>x.aq).length+L.fbPend(t,true)<=1,'AQ 계약+제시 ≤ 1 '+t);}
  for(const id in S.faMkt.fo){const ts=S.faMkt.fo[id].offers.map(o=>o.t);ok(new Set(ts).size===ts.length,'구단 중복 제시 없음');}}}
// 5) 내 자리(계약+제시) 한도
{const L=League.create(base,'Dinos',7),S=L.S,t=S.userTeam;const cs=cand(L).filter(x=>!L.fbOffers(x.id));let k=0;for(const c of cs){if(L.foreignOf(t).filter(x=>!x.aq).length+L.fbPend(t,false)>=3)break;if(L.signFA(c.id)===null)k++;}
 const more=cand(L).find(x=>!L.fbMine(x.id));if(L.foreignOf(t).filter(x=>!x.aq).length+L.fbPend(t,false)>=3&&more)ok(/3자리/.test(L.signFA(more.id)||''),'한도 초과 제시 거절');ok(k>0,'제시 여러 건');}
// 6) 옵션 지급: 시즌 중 예상 절반, 결산 때 WAR 3 이상 전액, 못 받은 몫은 보수에서 제외
{const L=League.create(base,'Dinos',8),S=L.S,t=S.userTeam;const c=cand(L)[0];const tot=L.fbMin(c,t);L.signFA(c.id,{sal:Math.round(tot*0.6*10)/10,opt:Math.round(tot*0.4*10)/10});L.faAdvance(75);L.closeFA();
 if(c.team===t){const o=c.contract.opt;ok(o>0,'옵션 계약');ok(near(L.fOptUnpaid(t),Math.round(o*0.5*10)/10,0.051),'시즌 전 예상 = 절반');const v=L.finPreview(t);ok(near(v.optRef,L.fOptUnpaid(t)),'재정 예상에 반영');
  L.advance(300,false);const P=L.startPostseason();let g=0;while(!P.done&&g++<100){if(L.userInPost()){const x=L.startUserPostGame();x.live.playToEnd();L.finishUserPostGame(x)}else L.simPostGame()}
  const w=L.fSeasonWar(c),exp=Math.round(o*(1-Math.max(0,Math.min(1,w/3)))*10)/10;ok(near(L.fOptUnpaid(t),exp,0.051),'결산 기준 = WAR '+w.toFixed(2));}
 else ok(true,'선수가 다른 곳 선택(옵션 시험 생략)');}
// 7) 끄기: S.fbOff 면 예전처럼 즉시 계약
{const L=League.create(base,'Dinos',1),S=L.S;S.fbOff=true;ok(!L.fbOn(),'꺼짐');const c=cand(L)[0];ok(L.signFA(c.id)===null,'즉시 계약');ok(c.team===S.userTeam,'바로 우리 선수');L.faAdvance(3);ok(!S.faMkt.fo||!Object.keys(S.faMkt.fo).length,'AI 제시 없음');}
// 8) 결정성·저장/불러오기
{const run=()=>{const L=League.create(base,'Dinos',9);L.faAdvance(20);return JSON.stringify([L.S.fbLog,L.S.faMkt.fo])};ok(run()===run(),'같은 시드 같은 결과');
 const L=League.create(base,'Dinos',9);L.faAdvance(3);const c=cand(L).find(x=>!L.fbOffers(x.id));L.signFA(c.id);const L2=League.load(L.save?L.save():JSON.stringify(L.S));if(L2){ok(!!L2.fbMine(c.id),'저장 후 내 제시 유지');L.faAdvance(6);L2.faAdvance(6);ok(JSON.stringify(L.S.fbLog)===JSON.stringify(L2.S.fbLog),'불러온 뒤 같은 결정');}}
// 9) 이름 현실화: 무작위 음절 조합이 아닌 목록 이름, 중복 없음
{const L=League.create(base,'Dinos',3),S=L.S;const v=Object.values(S.players).filter(p=>p.foreign&&p.virtual&&p.fpy);ok(v.length>50,'가상 외국인');const c={};for(const p of v)c[p.ko]=(c[p.ko]||0)+1;ok(Object.values(c).every(x=>x===1),'이름 중복 없음');
 ok(!v.some(p=>(/^(카르|로페|스미|브라|해리|로저|필립|콜린|다니|헤이|샌더|프레|그랜)(스|슨|즈|트|드|로|닐|크|또|츠)$/.test(p.ko)&&!['로페스','헤이스','그랜트','브라운','해리스','로저스','필립스','콜린스','다니엘'].includes(p.ko))),'예전 음절 조합 이름 없음');
 const r={a:[0.1,0.9,0.5,0.99],i:0,random(){return this.a[this.i++%4]}};ok(typeof L._fnamePick(0.1,0.2,false)==='string'&&L._fnamePick(0.1,0.2,false).length>=1,'일반 이름');const tw=L._fnamePick(0.66,0.3,true);ok(typeof tw==='string'&&tw.length>=2,'AQ 이름 '+tw);
 const tk=new Set();for(let i=0;i<400;i++)tk.add(L._foreignName(r,false,tk));ok(tk.size===400,'목록 소진 시 대체 이름도 중복 없음');}
// 10) 입찰 결과 기록: 시장 구분·제시 목록·확률·우리 제시
{const L=League.create(base,'Dinos',4),S=L.S,t=S.userTeam;const c=cand(L)[0];L.signFA(c.id,{sal:10,opt:Math.max(0,Math.round((L.fbMin(c,t)-10)*10)/10)});L.faAdvance(10);const log=S.fbLog||[];ok(log.length>0,'기록');
 for(const x of log){ok(x.mk==='pre','개막 전 시장 구분');ok(Array.isArray(x.offers)&&x.offers.length===x.n,'제시 목록 = 제시 구단 수');ok(x.to==='OVS'||x.offers.some(o=>o.t===x.to),'고른 구단은 제시 목록에 있음');ok(x.pct>0&&x.pct<=100,'선택 확률');ok(x.offers.every(o=>o.g>=0&&o.g<=100&&o.tot>0),'총액·보장 비율');if(x.to!=='OVS'){const p=S.players[x.id];const w=x.offers.find(o=>o.t===x.to);ok(Math.abs(p.contract.salary-w.tot)<0.051,'계약 총액 = 기록 총액');}}
 const me=log.find(x=>x.id===c.id);if(me){ok(me.mine&&me.my&&me.my.pct>=0,'우리 제시 기록');ok((me.to===t)===(c.team===t),'성사 여부 일치');}}
// 11) 옵션 현황·결산 기록: fOptInfo = fOptUnpaid, 결산 뒤 optLog·재정 기록에 미지급액
{let done=0;for(const sd of [8,10,11]){if(done)break;const L=League.create(base,'Dinos',sd),S=L.S,t=S.userTeam;for(const c of cand(L).slice(0,3)){const tot=L.fbMin(c,t);L.signFA(c.id,{sal:Math.round(tot*0.6*10)/10,opt:Math.round(tot*0.4*10)/10});}L.faAdvance(75);L.closeFA();
  const oi=L.fOptInfo(t);if(!oi.rows.length)continue;done=1;ok(near(oi.unpaid,L.fOptUnpaid(t)),'현황 = 손익 반영식');ok(near(oi.max,oi.rows.reduce((a,r)=>a+r.opt,0),0.051),'최대 = 선수별 합');ok(oi.rows.every(r=>!r.fin&&near(r.paid,Math.round(r.opt*0.5*10)/10,0.051)),'시즌 전 절반 예상');
  L.advance(300,false);const P=L.startPostseason();let g=0;while(!P.done&&g++<100){if(L.userInPost()){const x=L.startUserPostGame();x.live.playToEnd();L.finishUserPostGame(x)}else L.simPostGame()}
  const fin=L.fOptInfo(t);ok(fin.rows.every(r=>r.fin),'결산 시점 확정');L.startOffseason();const lg=S.optLog&&S.optLog[0];ok(lg&&lg.y===S.year&&lg.mine,'결산 기록');ok(near(lg.mine.paid,fin.paid,0.051)&&near(lg.mine.max,fin.max,0.051),'기록 = 결산 직전 현황');
  const h=S.fin.hist[S.fin.hist.length-1];ok(near(h.teams[t].optUnpaid,fin.unpaid),'재정 기록에 미지급액');}
 ok(done,'옵션 계약 성사 시드 있음');}
// 12) 옵션 기준 WAR = 시즌 실제 기록(능력치 가치 war(p) 아님): 기록이 없으면 0, 기록 WAR과 일치
{const L=League.create(base,'Dinos',2),S=L.S;const p=L.players(S.userTeam).find(x=>x.type==='B');ok(L.fSeasonWar(p)===0,'개막 전 기록 없음 → 0');L.faAdvance(75);L.closeFA();L.advance(30,false);const q=L.players(S.userTeam).filter(x=>x.type==='B').find(x=>L.saberB(x));ok(q&&near(L.fSeasonWar(q),L.saberB(q).WAR),'타자 = 기록 WAR');const r=L.players(S.userTeam).filter(x=>x.type==='P').find(x=>L.saberP(x));ok(r&&near(L.fSeasonWar(r),L.saberP(r).WAR),'투수 = 기록 WAR');}
console.log('fbid ok',n);
