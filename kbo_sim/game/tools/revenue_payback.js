/* 수익형 투자 회수 기간 표(로드맵 B): node game/tools/revenue_payback.js game  — 구단별 1~5단계(각 단계 착공 시점) 회수 시즌, x = 회수 불가 */
const fs=require("fs");const G=process.argv[2];const {League}=require(G+"/src/league.js");require(G+"/src/offseason.js");
const base=JSON.parse(fs.readFileSync(G+"/src/gamedata.json"));
for(const t of ["Eagles","Lions","Twins","Bears","Giants","Tigers","Dinos","Heroes","Landers","Wiz"]){const L=League.create(base,t,1);const o=[];for(const k of ["fan","seat","md"]){const I=L._inv(true);const ys=[];for(let lv=0;lv<5;lv++){I.eff[k]=lv;if(!lv)delete I.eff[k];const g=L.investPayback(k);ys.push(g.years===null?"x":g.years);}delete I.eff[k];o.push(k+":"+ys.join(" "))}const v=L.finPreview(t);console.log(t.padEnd(8),(v.att/v.cap).toFixed(2),o.join(" | "))}
