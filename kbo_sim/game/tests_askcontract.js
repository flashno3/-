// 추가 지원 요청: 기존 계약 사유 가산(+30%p × 부족분 비율) — 대상·상한·꼼수 차단·저장 호환
const fs=require('fs'),assert=require('assert');
const {League}=require(__dirname+'/src/league.js');require(__dirname+'/src/offseason.js');
const base=JSON.parse(fs.readFileSync(__dirname+'/src/gamedata.json'));let n=0;const ok=(c,m)=>{n++;if(!c)throw new assert.AssertionError({message:m})};
const pct=o=>Math.round(o.p*100);
// 1) 시작 부족 구단만 가산, 다른 구단은 그대로
for(const t of ['Lions','Twins','Tigers','Bears','Eagles','Giants']){const L=League.create(base,t,1),f=L.S.fin.teams[t],room=L.faRoom(t),cs=L.supportContractShort(t);
 ok(Math.abs(cs-Math.max(0,-Math.round(room*10)/10))<=0.1,`${t} 부족분 기록 ${cs}/${room.toFixed(1)}`);
 const amt=Math.max(1,Math.ceil(cs)),o=L.supportOdds(amt,t),hasB=o.why.some(w=>/기존 계약/.test(w));ok(hasB===(cs>0),`${t} 가산 여부`);
 if(cs>0){f.shortOpen=null;const o0=L.supportOdds(amt,t);ok(o.p>=0.85-1e-9||Math.abs((o.p-o0.p)-0.3*Math.min(cs,amt)/amt)<1e-9,`${t} 가산폭 ${pct(o0)}→${pct(o)}`);ok(o.p<=0.85,'상한')}}
// 2) 부족분보다 크게 요청하면 비율만큼만
{const L=League.create(base,'Lions',2),cs=L.supportContractShort();ok(cs>5,'삼성 시작 부족 '+cs);const o=L.supportOdds(cs*2),f=L.S.fin.teams.Lions,s=f.shortOpen;f.shortOpen=null;const o0=L.supportOdds(cs*2);f.shortOpen=s;ok(Math.abs((o.p-o0.p)-0.15)<0.011,'2배 요청 → +15%p')}
// 3) 꼼수 차단: 여유 있는 구단이 돈을 써서 부족을 만들어도 가산 없음
{const L=League.create(base,'Eagles',1),t='Eagles';ok(L.supportContractShort()===0,'시작 부족 없음');const f=L.S.fin.teams[t];f.opex+=L.faRoom(t)+20;ok(L.faRoom(t)<0,'지출로 부족 발생');ok(L.supportContractShort()===0&&!L.supportOdds(10).why.some(w=>/기존 계약/.test(w)),'감독이 만든 부족에는 가산 없음')}
// 4) 부족이 메워지면 가산 사라짐 · 승인되면 부족 해소
{const L=League.create(base,'Lions',3),t='Lions',f=L.S.fin.teams[t],cs=L.supportContractShort();const keep=f.boardExtra||0;f.boardExtra=keep+cs+1;ok(L.supportContractShort()===0,'여유가 생기면 가산 없음');f.boardExtra=keep;
 let win=0;for(let s=1;s<=40;s++){const M=League.create(base,'Lions',s),c=M.supportContractShort(),r=M.supportAsk(Math.ceil(c));ok(r.ok,'요청 '+s);if(r.win){win++;ok(M.faRoom('Lions')>=-0.05,'승인 시 부족 해소')}else ok(M.S.fin.teams.Lions.trust<100,'거절 신뢰 −1')}
 ok(win>=14&&win<=34,`40개 시드 승인 ${win}회(기대 약 24)`)}
// 5) 저장/불러오기·구 저장(기록 없음)
{const L=League.create(base,'Twins',4),cs=L.supportContractShort();const L2=League.load(L.save());ok(L2.supportContractShort()===cs,'저장 유지');delete L2.S.fin.teams.Twins.shortOpen;ok(L2.supportContractShort()===0,'구 저장은 가산 없음(보수적)')}
// 6) 다음 시즌: 오프시즌 FA 개장 때 다시 기록, 지난 기록은 쓰지 않음
{const L=League.create(base,'Lions',5),t='Lions';L.faAdvance(75);L.closeFA();L.advance(300,false);const P=L.startPostseason();let g=0;while(!P.done&&g++<100){if(L.userInPost()){const c=L.startUserPostGame();c.live.playToEnd();L.finishUserPostGame(c)}else L.simPostGame()}
 L.startOffseason();ok(L.supportContractShort()===0||L.S.fin.teams[t].shortOpen.y===L.S.year+1,'지난 시즌 기록 미사용');L.finishContracts();if(L.finishDraft)try{L.finishDraft()}catch(e){}L.openFAMarket();const so=L.S.fin.teams[t].shortOpen;ok(so&&so.y===L.S.year+1&&Math.abs(so.v-Math.max(0,-L.faRoom(t)))<0.11,`오프시즌 개장 기록 ${so&&so.v}`)}
console.log('askcontract tests ok',n);
