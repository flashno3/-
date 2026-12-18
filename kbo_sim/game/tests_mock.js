const fs=require('fs'),assert=require('assert');
const {League}=require(__dirname+'/src/league.js');require(__dirname+'/src/offseason.js');
{const _oc=League.create;League.create=function(){const L=_oc.apply(this,arguments);if(L.S.userTeam==='Lions'&&L.S.fin&&L.S.fin.teams)L.S.fin.teams.Lions.lastRev+=40;return L};}   /* 2026-12 원태인 4년 195억 재계약(연 45억 비용) 뒤 삼성 FA 여유자금이 음수 → 스카우트 고용 시험용 예산(이 테스트는 예산 규칙이 아니라 스카우팅을 본다) */
const base=JSON.parse(fs.readFileSync(__dirname+'/src/gamedata.json'));let n=0;const ok=(c,m)=>{n++;if(!c)throw new assert.AssertionError({message:m})};
const L=League.create(base,'Lions',4),S=L.S;L.faAdvance(75);L.closeFA();for(let i=0;i<3;i++)L.scoutHire(S.scoutMkt[0].id);L.scoutAutoWatch(12,1);for(const p of L.prospectList().filter(p=>p.hint&&p.hint!=='done').slice(0,14))L.scoutWatch(p.id);L.advance(120,false);
for(const cls of [1,2]){const m=L.mockDraft(cls),list=cls===2?L.prospectList2():L.prospectList();ok(m.size===list.length,'학년 '+cls+' 전원');
 const ranks=[...m.values()].map(v=>v.rank).sort((a,b)=>a-b);ok(ranks.every((r,i)=>r===i+1),'순위 1..N');
 for(const [id,v] of m){const p=S.players[id];
  if(v.rank<=110){ok(v.rd===Math.ceil(v.rank/10),'라운드');const i=v.rank-(v.rd-1)*10;ok(v.tier===(i<=3?'상':i<=7?'중':'하'),'상중하 '+v.rank);ok(v.label===`${v.rd}R ${v.tier}`,'표기')}else ok(v.label==='지명권 밖'&&!v.rd,'지명권 밖');
  if(v.val==='under')ok(v.obs&&v.rank-v.my>=15,'저평가 조건');if(v.val==='over')ok(v.obs&&v.my-v.rank>=15,'고평가 조건');if(!v.obs)ok(!v.val,'미관찰은 판정 없음');
  ok(L.mockOf(p)===v,'mockOf')}
 // 공개 순위 = 공개 기본 평가 순서
 const pub=list.slice().sort((a,b)=>L.scoutScore(b)-L.scoutScore(a)||(a.id<b.id?-1:1));pub.forEach((p,i)=>ok(m.get(p.id).rank===i+1,'공개 평가 순서'))}
// 정답 누설 금지: 진짜 정점·현재 능력·원석 정보를 바꿔도 같다
const snap=()=>{L._mock={};return JSON.stringify([1,2].map(c=>[...L.mockDraft(c)]))};const b0=snap(),sv=[];
for(const p of L.prospectAll()){sv.push([p,p.peak,p.hid]);p.peak=Math.min(85,p.peak+15);if(p.hid)p.hid={k:'x'}}const b1=snap();for(const [p,pk,h] of sv){p.peak=pk;p.hid=h}
ok(b0===b1,'진짜 정점·원석 미사용');
const und=[...L.mockDraft(1).values()].filter(v=>v.val==='under').length,ovr=[...L.mockDraft(1).values()].filter(v=>v.val==='over').length;ok(und+ovr>=1,'차이 판정 발생 '+und+'/'+ovr);
// 드래프트 진행 중에는 표시하지 않음(표의 AI 합의 순위 사용), 끝나면 내년 학년이 새 올해 학년
L.advance(300,false);const P=L.startPostseason();let g=0;while(!P.done&&g++<100){if(L.userInPost()){const c=L.startUserPostGame();c.live.playToEnd();L.finishUserPostGame(c)}else L.simPostGame()}
L.startOffseason();L.finishContracts();const d=L.buildDraft();ok(d.pool.every(id=>L.mockOf(S.players[id])===null),'드래프트 중 숨김');
console.log('mock tests ok',n);
