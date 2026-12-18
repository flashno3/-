/* 사용: node game/tools/peak_trace.js <시드> <시즌 수> '' <출력.json> — 정점 보유 선수별 성장·수준 맞춤·시즌 중 변화 분해 */
const fs=require('fs');const R=process.argv[4]||require('path').join(__dirname,'..');const {League}=require(R+'/src/league.js');require(R+'/src/offseason.js');
const base=JSON.parse(fs.readFileSync(R+'/src/gamedata.json'));const seed=+process.argv[2]||7,YRS=+process.argv[3]||10;
const toOff=L=>{const P=L.startPostseason();let k=0;while(!P.done&&k++<100){if(L.userInPost()){const c=L.startUserPostGame();c.live.playToEnd();L.finishUserPostGame(c);}else L.simPostGame();}L.startOffseason();};
const PR=League.prototype,T={};const tr=id=>T[id]||(T[id]={rows:[]});
const op=PR.progress;PR.progress=function(p,r,play){if(this.S.players[p.id]!==p)return op.apply(this,arguments);const o0=this.ovr(p),pk0=p.peak,a0=p.age;const ret=op.apply(this,arguments);if(pk0!==undefined)tr(p.id).rows.push({y:this.S.year,a:p.age,o0,pk0,pk1:p.peak,dp:this.ovr(p)-o0,play,type:p.type,foreign:!!p.foreign});return ret;};
const on=PR.normalizeTalent;PR.normalizeTalent=function(){const S=this.S,b={};for(const id in S.players)b[id]=this.ovr(S.players[id]);const ret=on.apply(this,arguments);for(const id in T){const p=S.players[id];if(!p||!(id in b))continue;const row=T[id].rows[T[id].rows.length-1];if(row&&row.y===S.year-1)row.dn=this.ovr(p)-b[id];}S._nl=(S._nl||[]).concat([ret]);return ret;};
const L=League.create(base,'Lions',seed);L.faAdvance(75);L.closeFA();const S=L.S;
for(let y=0;y<YRS;y++){const s0={};for(const id in S.players)s0[id]=L.ovr(S.players[id]);L.advance(300,false);
 for(const id in T){const p=S.players[id];if(p&&id in s0){T[id].ds=T[id].ds||{};T[id].ds[S.year]=L.ovr(p)-s0[id];}}
 /* 신규로 정점 가진 선수도 시즌 변화 추적 위해 s0에 없는 건 무시 */
 toOff(L);L.finishContracts();L.buildDraft();L.draftAutoRest();L.finishDraft();L.finishFA();L.startNewSeason();}
/* 분석: 29세 행(정점 마지막 해)에 도달한 선수 */
const out=[];for(const id in T){const rs=T[id].rows;const last=rs[rs.length-1];if(!last||last.a!==30&&last.a!==29)continue;const p=S.players[id];
 const first=rs[0];const sum=k=>rs.reduce((s,r)=>s+(r[k]||0),0);const dsS=Object.entries(T[id].ds||{}).filter(([y])=>+y>=first.y).reduce((s,[,v])=>s+v,0);
 out.push({id,type:last.type,n:rs.length,a0:first.a-1,o0:first.o0,pk0:first.pk0,pkEnd:last.pk1===undefined?last.pk0:last.pk1,oEnd:p?L.ovr(p):null,prog:sum('dp'),norm:sum('dn'),season:dsS,play:rs.reduce((s,r)=>s+(r.play===undefined?1:r.play),0)/rs.length});}
const grp=(f,lab)=>{const a=out.filter(f);if(!a.length)return;const m=k=>(a.reduce((s,x)=>s+(x[k]||0),0)/a.length).toFixed(2);console.log(lab,'n',a.length,'시작나이',m('a0'),'추적년',m('n'),'시작OVR',m('o0'),'시작정점',m('pk0'),'끝정점',m('pkEnd'),'끝OVR',m('oEnd'),'| 성장합',m('prog'),'수준맞춤합',m('norm'),'시즌중합',m('season'),'출전비율',m('play'));};
grp(x=>x.pk0>=60,'시작정점≥60');grp(x=>x.pkEnd>=60,'끝정점≥60');grp(x=>x.pkEnd>=50&&x.pkEnd<60,'끝정점50-60');grp(x=>x.pkEnd<50,'끝정점<50');
grp(x=>x.pkEnd>=60&&x.play>=0.6,'끝정점≥60 출전≥0.6');grp(x=>x.pkEnd>=60&&x.play<0.6,'끝정점≥60 출전<0.6');
console.log('수준맞춤',JSON.stringify(S._nl.map(r=>({B:+r.B.toFixed(3),P:+r.P.toFixed(3),tB:r.trim&&r.trim.B,tP:r.trim&&r.trim.P}))));
fs.writeFileSync(process.argv[5]||'pk_out.json',JSON.stringify(out));
