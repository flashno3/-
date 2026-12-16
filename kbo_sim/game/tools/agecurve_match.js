/* 사용: node game/tools/agecurve_match.js <시드> <시즌 수> — 결과 JSON: 나이 구간별 [평균, 95% 구간 반폭, 쌍 수]. season=시즌 성적 환산 OVR 변화(실측과 같은 방법), true=게임 내부 능력치 변화 */
/* 관측(실제 KBO 이력)과 같은 방법으로 게임 시뮬레이션의 나이별 변화 측정: 시즌 비율 → 리그 대비 → seasonOvr, 생존자만, 두 시즌 모두 150 이상 */
const fs=require('fs');const R=process.argv[4]||require('path').join(__dirname,'..');const {League}=require(R+'/src/league.js');require(R+'/src/offseason.js');
const base=JSON.parse(fs.readFileSync(R+'/src/gamedata.json'));const seed=+process.argv[2]||7,YRS=+process.argv[3]||8;
const toOff=L=>{const P=L.startPostseason();let k=0;while(!P.done&&k++<100){if(L.userInPost()){const c=L.startUserPostGame();c.live.playToEnd();L.finishUserPostGame(c);}else L.simPostGame();}L.startOffseason();};
const L=League.create(base,'Lions',seed);L.faAdvance(75);L.closeFA();const S=L.S;L._histInit();
const br=x=>{const pa=x.PA,h=(x['1B']||0)+(x['2B']||0)+(x['3B']||0),ab=pa-x.BB-(x.HBP||0)-(x.SF||0),bip=ab-x.K-x.HR;return {k:x.K/pa,bb:x.BB/pa,hr:x.HR/pa,babip:bip>0?h/bip:null,xbh:h>0?((x['2B']||0)+(x['3B']||0))/h:null};};
const pr=x=>{const t=x.BF,bip=t-x.K-x.BB-(x.HBP||0)-x.HR;return {k:x.K/t,bb:x.BB/t,hr:x.HR/t,babip:bip>0?(x.H-x.HR)/bip:null};};
const sum=o=>{const a={};for(const id in o)for(const k in o[id])a[k]=(a[k]||0)+o[id][k];return a;};
const rec={},tru={};
for(let y=0;y<YRS;y++){L.advance(300,false);
 const LBr=br(sum(S.stats.bat)),LPr=pr(sum(S.stats.pit));
 for(const id in S.stats.bat){const x=S.stats.bat[id],p=S.players[id];if(!p||p.type!=='B'||!x.PA)continue;const r=br(x);(rec[id]=rec[id]||[]).push([S.year,x.PA,r.k/LBr.k,r.bb/LBr.bb,r.hr/LBr.hr,r.babip===null?null:r.babip/LBr.babip,r.xbh===null?null:r.xbh/LBr.xbh,p.age,L.ovr(p)]);}
 for(const id in S.stats.pit){const x=S.stats.pit[id],p=S.players[id];if(!p||p.type!=='P'||!x.BF)continue;const r=pr(x);(rec[id]=rec[id]||[]).push([S.year,x.BF,r.k/LPr.k,r.bb/LPr.bb,r.hr/LPr.hr,r.babip===null?null:r.babip/LPr.babip,p.age,L.ovr(p)]);}
 toOff(L);L.finishContracts();L.buildDraft();L.draftAutoRest();L.finishDraft();L.finishFA();L.startNewSeason();}
const bins=[[19,22],[23,24],[25,26],[27,29],[30,32],[33,35],[36,45]];const out={};
for(const t of ['B','P']){const acc=bins.map(()=>[]),acT=bins.map(()=>[]);
 for(const id in rec){const p=S.players[id];if(!p||p.type!==t||!(p.team in S.teams))continue;const rows=rec[id];
  const so=rows.map(r=>L.seasonOvr(p,t==='B'?r.slice(0,7):r.slice(0,6)));
  for(let i=1;i<rows.length;i++){const a=rows[i-1],b=rows[i];if(b[0]!==a[0]+1||a[1]<150||b[1]<150)continue;const ag=b[t==='B'?7:6],k=bins.findIndex(([l,h])=>ag>=l&&ag<=h);if(k<0)continue;acc[k].push(so[i]-so[i-1]);acT[k].push(b[t==='B'?8:7]-a[t==='B'?8:7]);}}
 const f=a=>{const m=a.reduce((x,y)=>x+y,0)/a.length,sd=Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length);return [+m.toFixed(2),+(1.96*sd/Math.sqrt(a.length)).toFixed(2),a.length];};
 out[t]=bins.map(([l,h],k)=>({bin:l+'-'+h,season:f(acc[k]),true:f(acT[k])}));}
const cnt={};for(const id in rec){const p=S.players[id];const surv=p&&p.team in S.teams;for(const r of rec[id]){if(!p||p.type!=='B'||r[1]<150)continue;const ag=r[7];if(ag>22)continue;const c=cnt[r[0]]||(cnt[r[0]]={all:0,surv:0});c.all++;if(surv)c.surv++;}}out.young150=cnt;
console.log(JSON.stringify(out));
