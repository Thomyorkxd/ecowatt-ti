const mk=()=>[...Array(16)].map((_,i)=>({s:"Sala "+(i+1),e:"PC escritorio + monitor",c:28,p:0.15,hs:14,hf:24}));
const DEF={tarifa:236,diasS:22,diasF:8,ef:0.321,redS:2,redF:24,r:0.98,d:-700,rows:mk()};
const KEY="ecowatt2";
let S;
try{S=JSON.parse(localStorage.getItem(KEY)||"null")}catch(e){S=null}
if(!S||!Array.isArray(S.rows)||(S.rows[0]&&S.rows[0].hs===undefined))S=JSON.parse(JSON.stringify(DEF));
const $=s=>document.querySelector(s);
const fmt=(n,d=0)=>(+n).toLocaleString("es-CL",{minimumFractionDigits:d,maximumFractionDigits:d});
const clp=n=>"$"+fmt(Math.round(n));
const num=v=>{v=parseFloat(v);return isNaN(v)?0:v};
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}

function compute(){
  const m=new Map();
  let onlyS=0,onlyF=0;
  S.rows.forEach(r=>{const k=(r.s||"").trim();if(!k)return;
    if(!m.has(k))m.set(k,{n:k,puestos:0,wd:0,we:0,wdm:0,wem:0});
    const o=m.get(k),w=num(r.c)*num(r.p),hs=num(r.hs),hf=num(r.hf);
    o.puestos+=num(r.c);o.wd+=w*hs;o.we+=w*hf;
    o.wdm+=w*Math.max(0,hs-S.redS);o.wem+=w*Math.max(0,hf-S.redF);
    onlyS+=w*Math.min(hs,S.redS)*S.diasS*12;onlyF+=w*Math.min(hf,S.redF)*S.diasF*12});
  const salas=[...m.values()].map(o=>({...o,em:o.wd*S.diasS+o.we*S.diasF,emm:o.wdm*S.diasS+o.wem*S.diasF}));
  const tot=salas.reduce((a,o)=>({puestos:a.puestos+o.puestos,wd:a.wd+o.wd,we:a.we+o.we,em:a.em+o.em,emm:a.emm+o.emm}),{puestos:0,wd:0,we:0,em:0,emm:0});
  const a1=tot.em,mon=[...Array(12)].map((_,i)=>i);
  const ser={base:mon.map(()=>a1),geo:mon.map(i=>a1*Math.pow(S.r,i)),ari:mon.map(i=>Math.max(0,a1+i*S.d)),apag:mon.map(()=>tot.emm)};
  const sum=a=>a.reduce((x,y)=>x+y,0);
  return {salas,tot,ser,sum,a1,onlyS,onlyF,weShare:a1?tot.we*S.diasF/a1:0};
}

let ch1,ch2;
function css(v){return getComputedStyle(document.documentElement).getPropertyValue(v).trim()}
function build(){
  if(ch1)ch1.destroy();if(ch2)ch2.destroy();
  Chart.defaults.color=css("--muted");Chart.defaults.borderColor=css("--line");
  const opt=(yt,xt)=>({responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom"}},scales:{y:{beginAtZero:true,title:{display:true,text:yt}},x:{title:{display:true,text:xt}}}});
  ch1=new Chart($("#c1"),{type:"bar",data:{labels:[],datasets:[{label:"Actual",data:[],backgroundColor:css("--gray")},{label:"Con medida",data:[],backgroundColor:css("--teal")}]},options:opt("kWh/mes","Sala")});
  ch2=new Chart($("#c2"),{type:"line",data:{labels:[...Array(12)].map((_,i)=>i+1),datasets:[
    {label:"Sin medidas",data:[],borderColor:css("--gray"),backgroundColor:css("--gray"),pointRadius:2},
    {label:"Geométrica (r)",data:[],borderColor:css("--teal"),backgroundColor:css("--teal"),pointRadius:2},
    {label:"Aritmética (d)",data:[],borderColor:css("--amber"),backgroundColor:css("--amber"),pointRadius:2},
    {label:"Apagado programado",data:[],borderColor:css("--blue"),backgroundColor:css("--blue"),pointRadius:2}]},options:opt("kWh/mes","Mes")});
  update();
}

function esc(s){return String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
function update(){
  const R=compute(),{salas,tot,ser,sum}=R;
  $("#redSV").textContent=fmt(S.redS,1);$("#redFV").textContent=fmt(S.redF);
  const base=tot.em*12,con=tot.emm*12,ah=base-con;
  $("#kKwh").textContent=fmt(ah);$("#kClp").textContent=clp(ah*S.tarifa);
  $("#kCo2").textContent=fmt(ah*S.ef);$("#kPct").textContent=base?fmt(ah/base*100,1)+" %":"-";
  $("#wk").textContent=base?`Los fines de semana concentran el ${fmt(R.weShare*100,1)} % del consumo actual.`:"";
  $("#calc tbody").innerHTML=salas.map(o=>`<tr><td>${esc(o.n)}</td><td>${fmt(o.puestos)}</td><td>${fmt(o.wd,1)}</td><td>${fmt(o.we,1)}</td><td>${fmt(o.em,1)}</td><td>${clp(o.em*S.tarifa)}</td><td>${fmt(o.emm,1)}</td><td>${fmt(o.em-o.emm,1)}</td><td>${clp((o.em-o.emm)*S.tarifa)}</td></tr>`).join("")||'<tr><td colspan="9">Agrega equipos al inventario para ver los cálculos.</td></tr>';
  $("#calc tfoot").innerHTML=`<tr><td>Total sede</td><td>${fmt(tot.puestos)}</td><td>${fmt(tot.wd,1)}</td><td>${fmt(tot.we,1)}</td><td>${fmt(tot.em,1)}</td><td>${clp(tot.em*S.tarifa)}</td><td>${fmt(tot.emm,1)}</td><td>${fmt(tot.em-tot.emm,1)}</td><td>${clp((tot.em-tot.emm)*S.tarifa)}</td></tr>`;
  const sb=sum(ser.base);
  $("#proj tbody").innerHTML=[["Sin medidas",ser.base],["Geométrica (r)",ser.geo],["Aritmética (d)",ser.ari],["Apagado programado",ser.apag]].map(([n,a])=>{const s=sum(a);return `<tr><td>${n}</td><td>${fmt(a[11],1)}</td><td>${fmt(s)}</td><td>${fmt(sb-s)}</td><td>${clp((sb-s)*S.tarifa)}</td></tr>`}).join("");
  const cerr=S.r===1?R.a1*12:R.a1*(1-Math.pow(S.r,12))/(1-S.r);
  const okc=Math.abs(cerr-sum(ser.geo))<0.01;
  $("#chk").innerHTML=`Verificación: Sn = a1(1 − r^12)/(1 − r) = ${fmt(cerr)} kWh <span class="${okc?"ok":"bad"}">${okc?"coincide con la suma mes a mes":"no coincide"}</span>.`;
  $("#sens tbody").innerHTML=[[`Solo días de semana (−${fmt(S.redS,1)} h/día)`,R.onlyS],[`Solo fines de semana (−${fmt(S.redF)} h/día)`,R.onlyF],["Ambas medidas",R.onlyS+R.onlyF]].map(([n,k])=>`<tr><td>${n}</td><td>${fmt(k)}</td><td>${clp(k*S.tarifa)}</td><td>${fmt(k*S.ef)}</td><td>${base?fmt(k/base*100,1)+" %":"-"}</td></tr>`).join("");
  if(ch1){
    ch1.data.labels=salas.map(o=>o.n);ch1.data.datasets[0].data=salas.map(o=>o.em);ch1.data.datasets[1].data=salas.map(o=>o.emm);ch1.update();
    [ser.base,ser.geo,ser.ari,ser.apag].forEach((a,i)=>ch2.data.datasets[i].data=a);ch2.update();
  }
  save();
}

function renderInv(){
  $("#inv tbody").innerHTML=S.rows.map((r,i)=>`<tr>
  <td><input type="text" data-i="${i}" data-f="s" value="${esc(r.s)}" aria-label="Sala"></td>
  <td><input type="text" data-i="${i}" data-f="e" value="${esc(r.e)}" aria-label="Equipo"></td>
  <td><input type="number" min="0" step="1" data-i="${i}" data-f="c" value="${r.c}" aria-label="Cantidad"></td>
  <td><input type="number" min="0" step="0.01" data-i="${i}" data-f="p" value="${r.p}" aria-label="Potencia en kW"></td>
  <td><input type="number" min="0" max="24" step="0.5" data-i="${i}" data-f="hs" value="${r.hs}" aria-label="Horas por día de semana"></td>
  <td><input type="number" min="0" max="24" step="0.5" data-i="${i}" data-f="hf" value="${r.hf}" aria-label="Horas por día de fin de semana"></td>
  <td><button class="rm" data-del="${i}" aria-label="Quitar fila">Quitar</button></td></tr>`).join("");
}
$("#inv").addEventListener("input",e=>{const t=e.target,i=t.dataset.i;if(i===undefined)return;
  const f=t.dataset.f;S.rows[i][f]=(f==="s"||f==="e")?t.value:num(t.value);update()});
$("#inv").addEventListener("click",e=>{const i=e.target.dataset.del;if(i===undefined)return;S.rows.splice(+i,1);renderInv();update()});
$("#add").onclick=()=>{S.rows.push({s:"Sala nueva",e:"PC escritorio + monitor",c:28,p:0.15,hs:14,hf:24});renderInv();update()};
$("#reset").onclick=()=>{S=JSON.parse(JSON.stringify(DEF));sync();renderInv();update()};
document.querySelectorAll("[data-k]").forEach(el=>el.addEventListener("input",()=>{S[el.dataset.k]=num(el.value);update()}));
function sync(){document.querySelectorAll("[data-k]").forEach(el=>el.value=S[el.dataset.k])}
$("#csv").onclick=()=>{
  const R=compute();let t="Sala;Puestos;kWh/día L-V;kWh/día S-D;kWh/mes;Costo mensual;kWh/mes con medida;Ahorro kWh/mes;Ahorro $/mes\n";
  R.salas.forEach(o=>t+=[o.n,o.puestos,o.wd.toFixed(2),o.we.toFixed(2),o.em.toFixed(2),Math.round(o.em*S.tarifa),o.emm.toFixed(2),(o.em-o.emm).toFixed(2),Math.round((o.em-o.emm)*S.tarifa)].join(";")+"\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+t],{type:"text/csv"}));a.download="ecowatt_resultados.csv";a.click()};
$("#theme").onclick=()=>{const d=document.documentElement,dark=getComputedStyle(d).getPropertyValue("--bg").trim()==="#0B1220";d.dataset.theme=dark?"light":"dark";build()};
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",build);

function parseCSV(text){
  const lines=text.replace(/^\ufeff/,"").split(/\r?\n/).filter(l=>l.trim());
  if(!lines.length)return[];
  const sep=lines[0].includes(";")?";":",";
  const n=x=>parseFloat(String(x).replace(",","."));
  const out=[];
  lines.forEach(l=>{
    const c=l.split(sep).map(x=>x.trim());
    if(c.length<5||isNaN(n(c[2]))||isNaN(n(c[3]))||isNaN(n(c[4])))return;
    out.push({s:c[0],e:c[1],c:n(c[2]),p:n(c[3]),hs:n(c[4]),hf:isNaN(n(c[5]))?0:n(c[5])});
  });
  return out;
}
$("#imp").onclick=()=>$("#file").click();
$("#file").addEventListener("change",e=>{
  const f=e.target.files[0];if(!f)return;
  const rd=new FileReader();
  rd.onload=()=>{const rows=parseCSV(rd.result);
    if(!rows.length){alert("No se encontraron filas válidas. Formato: sala;equipo;cantidad;potencia_kw;horas_semana;horas_finde");return}
    S.rows=rows;renderInv();update()};
  rd.readAsText(f);e.target.value="";
});
$("#live").onclick=async()=>{
  try{const r=await fetch("/api/modelo?dias=14");if(!r.ok)throw 0;const d=await r.json();
    if(!d.rows.length){alert("Aún no hay lecturas completas en la base de datos.");return}
    S.rows=d.rows;renderInv();update()}
  catch(e){alert("No se pudo conectar con el servidor. Inicia el servidor y abre http://localhost:8000 (ver README).")}};
sync();renderInv();build();
