/* 사용: node game/tools/foreign_level.js <시드> <시즌 수> — 시즌별 외국인 출전 가중 평균 OVR(시즌 시작 시점 능력, 타석·상대 타자 수 가중). B/P=일반, AQ=아시아쿼터, new=KBO 첫 시즌 */
const fs=require('fs');const R=process.argv[4]||require('path').join(__dirname,'..');const {League}=require(R+'/src/league.js');require(R+'/src/offseason.js');
const base=JSON.parse(fs.readFileSync(R+'/src/gamedata.json'));const seed=+process.argv[2]||7,YRS=+process.argv[3]||8;
const toOff=L=>{const P=L.startPostseason();let k=0;while(!P.done&&k++<100){if(L.userInPost()){const c=L.startUserPostGame();c.live.playToEnd();L.finishUserPostGame(c);}else L.simPostGame();}L.startOffseason();};
const L=League.create(base,'Lions',seed);L.faAdvance(75);L.closeFA();const S=L.S;
const prevF=new Set(Object.values(S.players).filter(p=>p.foreign&&!p.virtual).map(p=>p.id));const tot={};
for(let y=0;y<YRS;y++){const ovr0={};for(const p of Object.values(S.players))if(p.foreign)ovr0[p.id]=L.ovr(p);
 L.advance(300,false);const g={};
 for(const id in ovr0){const p=S.players[id];const st=p.type==='B'?S.stats.bat[id]:S.stats.pit[id];const n=st?(p.type==='B'?st.PA:st.BF):0;if(!n)continue;const k=p.type+(p.aq?'AQ':''),ret=prevF.has(id)?'ret':'new';
  for(const kk of [k,k+ret]){const a=g[kk]||(g[kk]={w:0,s:0,n:0});a.w+=n;a.s+=n*ovr0[id];a.n++;const b=tot[kk]||(tot[kk]={w:0,s:0,n:0});if(y>=2){b.w+=n;b.s+=n*ovr0[id];b.n++;}}}
 console.log(S.year,Object.keys(g).sort().map(k=>`${k} ${(g[k].s/g[k].w).toFixed(1)}(${g[k].n})`).join(' | '));
 for(const id in ovr0)if(S.stats.bat[id]||S.stats.pit[id])prevF.add(id);
 toOff(L);L.finishContracts();L.buildDraft();L.draftAutoRest();L.finishDraft();L.finishFA();L.startNewSeason();}
console.log('3년차 이후 합계',Object.keys(tot).sort().map(k=>`${k} ${(tot[k].s/tot[k].w).toFixed(1)}(${tot[k].n})`).join(' | '));
