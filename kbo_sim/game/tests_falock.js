/* 이적 FA 1년 양도 금지(V330, off_fa.js faLock) */
const fs=require('fs'),assert=require('assert');
const {League}=require(__dirname+'/src/league.js');require(__dirname+'/src/offseason.js');
const base=JSON.parse(fs.readFileSync(__dirname+'/src/gamedata.json'));let n=0;const ok=(c,m)=>{n++;if(!c)throw new assert.AssertionError({message:m})};
const dN=(y,m,d)=>Math.floor(Date.UTC(y,m-1,d)/864e5);
const byName=(L,ko,t)=>Object.values(L.S.players).find(p=>p.ko===ko&&p.team===t);
const toOff=L=>{L.advance(300,false);const P=L.startPostseason();let k=0;while(!P.done&&k++<100){if(L.userInPost()){const c=L.startUserPostGame();c.live.playToEnd();L.finishUserPostGame(c);}else L.simPostGame();}L.startOffseason();};
// 1) 실제 이적 계약(데이터): 구자욱 SSG 2026-12-03, 홍창기 KIA 2026-12-10 → 1년 뒤 같은 날 해제. 잔류 FA는 금지 없음
{const L=League.create(base,'Dinos',1),S=L.S;
 const gu=byName(L,'구자욱','Landers'),hong=byName(L,'홍창기','Tigers');ok(gu&&hong,'실제 이적 선수 존재');
 ok(gu.faLock&&gu.faLock.from==='Lions'&&gu.faLock.n0===dN(2026,12,3)&&gu.faLock.n1===dN(2027,12,3)&&!gu.faLock.est,'구자욱 계약일·해제일');
 ok(hong.faLock&&hong.faLock.from==='Twins'&&hong.faLock.n1===dN(2027,12,10),'홍창기 해제일');
 ok(L.faLocked(gu)&&L.faLocked(hong),'개막 전 양도 불가');ok(/2027년 12월 3일/.test(L.faLockStr(gu)),'해제일 문구');
 const won=byName(L,'원태인','Lions');ok(won&&!won.faLock&&!L.faLocked(won),'잔류 FA(원태인) 금지 없음');
 ok(Object.values(S.players).filter(p=>p.faLock).length===2,'시작 시 잠금은 실제 이적 2명뿐');
 ok(!L._aiTradeOk(gu),'AI 트레이드 후보 제외');}
// 2) 사용자 트레이드 차단(받기·보내기 둘 다), 트레이드 화면 문구
{const L=League.create(base,'Landers',2),S=L.S;L.faAdvance(75);L.closeFA();
 const gu=byName(L,'구자욱','Landers');ok(gu&&L.faLocked(gu),'정규시즌에도 잠금');
 const other=L.players('Tigers').find(p=>!p.foreign&&!L.faLocked(p));const ev=L.evaluateTrade('Tigers',[gu.id],[other.id]);ok(!ev.ok&&/양도할 수 없습니다/.test(ev.why)&&/2027년 12월 3일/.test(ev.why),'내보내기 차단 '+ev.why);
 const hong=byName(L,'홍창기','Tigers'),mine=L.players('Landers').find(p=>!p.foreign&&!L.faLocked(p));const ev2=L.evaluateTrade('Tigers',[mine.id],[hong.id]);ok(!ev2.ok&&/홍창기/.test(ev2.why),'받기 차단');
 const ev3=L.evaluateTrade('Tigers',[mine.id],[other.id]);ok(ev3.ok||!/양도할 수 없습니다/.test(ev3.why||''),'잠금 없는 선수는 영향 없음');
 ok(/양도할 수 없습니다/.test(L._pkRules('Tigers',[gu.id],[other.id])||''),'지명권 협상 경로 차단');}
// 3) 시즌 진행 중 AI 트레이드에 잠긴 선수가 나오지 않음, 오프시즌(11/20 달력)에도 잠금, FA 시장 달력(1/1+일차)에서 해제
{const L=League.create(base,'Dinos',3),S=L.S;L.faAdvance(75);L.closeFA();
 const gu=byName(L,'구자욱','Landers'),hong=byName(L,'홍창기','Tigers');toOff(L);
 const mv=(S.aiTrades||[]).filter(r=>r.pa.id===gu.id||r.pb.id===gu.id||r.pa.id===hong.id||r.pb.id===hong.id);ok(mv.length===0,'시즌 중 AI 트레이드에 잠긴 선수 없음');
 ok(S.phase==='offseason'&&L.calN()===dN(2027,11,20),'오프시즌 달력 11/20');ok(L.faLocked(gu)===(gu.team==='Landers'),'오프시즌 시작: 아직 잠금(12/3 전)');
 L.finishContracts();L.buildDraft();L.draftAutoRest();L.finishDraft();L.openFAMarket();ok(L.calN()===dN(2028,1,1),'FA 시장 달력 1/1');ok(!L.faLocked(gu)&&!L.faLocked(hong),'1년 지나 해제');
 // 4) 오프시즌 FA 이적 계약 → 그 날짜 기준 1년 잠금, 원소속 잔류는 잠금 없음
 L.faAdvance(75);const moved=Object.values(S.players).filter(p=>p.faLock&&p.faLock.n0>=dN(2028,1,1));
 ok(moved.length>0,'오프시즌 이적 FA 잠금 생성 '+moved.length);
 for(const p of moved){ok(p.faLock.t===p.team&&p.faLock.from!==p.team,'이적 구단·원소속 '+p.ko);ok(p.faLock.n0<=dN(2028,1,1)+75&&p.faLock.n1-p.faLock.n0>=365&&p.faLock.n1-p.faLock.n0<=366,'1년');ok(L.faLocked(p),'잠금 '+p.ko);}
 L.closeFA();L.finishFA();L.startNewSeason();ok(moved.every(p=>p.team!==p.faLock.t||L.faLocked(p)),'다음 시즌 개막: 잠금 유지');
 // 방출 뒤에는 금지 끝(소속 변경)
 const p0=moved.find(p=>p.team===p.faLock.t);if(p0){const keep=p0.team;p0.team='FA';ok(!L.faLocked(p0),'소속이 바뀌면 금지 끝');p0.team=keep;}}
console.log('falock tests ok',n);
