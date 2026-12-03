/* 소스 점검: 같은 줄에서 '//' 주석 뒤에 코드가 이어지면 그 코드는 실행되지 않는다(과거에 기준 관중 갱신·계약 정리가 이렇게 사라진 적이 있다) */
const fs=require('fs'),assert=require('assert');let n=0,bad=[];
for(const f of ['league.js','offseason.js','off_common.js','off_growth.js','off_rookies.js','off_contract.js','off_draft.js','off_fa.js','off_rules.js','off_events.js','off_goals.js','off_advance.js','off_rival.js','off_season.js','off_finance.js','off_injury.js','off_salary.js','club_history.js','arcs.js','arcs2.js','legends.js','ceremony.js','allstar.js','aiworld.js','unrest.js','drama.js','military.js','moments.js','intl.js','decide.js','mgrseat.js','lgnews.js','clutch.js','wear.js','gameday.js','career.js','feud.js','foreigncap.js','gm.js','records.js','identity.js','rebuild.js','era.js','profile.js','budget.js','ops.js','negotiate.js','world.js','training.js','scout.js','invest.js','app.js']){
 fs.readFileSync(__dirname+'/src/'+f,'utf8').split('\n').forEach((ln,i)=>{n++;let from=0;for(;;){const k=ln.indexOf('//',from);if(k<0)break;from=k+2;const pre=ln.slice(0,k);if((pre.split("'").length-1)%2||(pre.split('"').length-1)%2||(pre.split('`').length-1)%2)continue;if(/https?:$/.test(pre))continue;
  const post=ln.slice(k+2);if(/[;}]\s+(?:if|for|const|let|S|f|this|p|o|e|L)[\w.$\[\]]*\s*(=[^=]|\()/.test(post)||/\)\s*\{\s*[a-zA-Z_.]+\s*[=(]/.test(post)){bad.push(f+':'+(i+1)+' '+post.trim().slice(0,100));break}}})}
assert.strictEqual(bad.length,0,'주석 뒤에 코드가 있는 줄: '+bad.join(' | '));
// 문법 검사: 소스 전부(app.js 포함)와 빌드 결과물(artifact.html·index.html)의 스크립트. 주석 점검이 놓친 줄 끝 '//'가 뒤 코드를 지워 괄호가 어긋나는 경우도 여기서 잡힌다
{const cp=require('child_process'),vm=require('vm');let syn=[];
 for(const f of fs.readdirSync(__dirname+'/src').filter(x=>x.endsWith('.js')).map(x=>__dirname+'/src/'+x).concat([__dirname+'/../web/src/engine.js'])){try{cp.execFileSync(process.execPath,['--check',f],{stdio:'pipe'})}catch(e){syn.push(f.split('/').pop()+': '+String(e.stderr).split('\n').slice(0,4).join(' '))}}
 for(const h of ['artifact.html','index.html']){const fp=__dirname+'/'+h;if(!fs.existsSync(fp))continue;const html=fs.readFileSync(fp,'utf8');const re=/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;let m,k=0;while((m=re.exec(html))){k++;try{new vm.Script(m[1],{filename:h+'#'+k})}catch(e){syn.push(h+' 스크립트 '+k+': '+e.message)}}}
 assert.strictEqual(syn.length,0,'문법 오류: '+syn.join(' | '));}
console.log('lint tests ok '+n+'줄');
