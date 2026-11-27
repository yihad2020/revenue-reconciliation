const $ = id => document.getElementById(id);
const money = n => n == null ? "—" : n.toLocaleString("en-US", {style:"currency",currency:"USD"});
let data, filtered = [], page = 1;
const size = 15;
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function totals(rows) {
  return rows.reduce((a,r) => ({finance:a.finance+(r.finance??0),reconciled:a.reconciled+(r.reconciled??0)}),{finance:0,reconciled:0});
}
function metric(label,value,detail) {
  const card=el("div",undefined,"metric");
  card.append(el("span",label),el("strong",value),el("small",detail));
  return card;
}
function grouped(rows,key) {
  const map=new Map();
  for(const r of rows){if(!map.has(r[key]))map.set(r[key],[]);map.get(r[key]).push(r);}
  return [...map].map(([label,items])=>({label,...totals(items)}));
}
function chart(rows) {
  const days=grouped(rows,"date").sort((a,b)=>a.label.localeCompare(b.label));
  const root=$("chart");root.replaceChildren();
  if(!days.length){root.textContent="No data";return;}
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 720 265");svg.setAttribute("role","img");svg.setAttribute("aria-label","Daily finance and reconciled revenue comparison");
  const min=Math.min(0,...days.flatMap(d=>[d.finance,d.reconciled])),max=Math.max(1,...days.flatMap(d=>[d.finance,d.reconciled]));
  const x=i=>65+i*630/Math.max(1,days.length-1),y=n=>220-(n-min)*190/(max-min);
  function draw(tag,attrs,text){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text)e.textContent=text;svg.append(e);}
  for(let i=0;i<=4;i++){const value=min+(max-min)*i/4;draw("line",{x1:65,x2:695,y1:y(value),y2:y(value),stroke:"#e0e6ed"});draw("text",{x:57,y:y(value)+4,"text-anchor":"end",fill:"#64748b","font-size":10},Math.round(value).toLocaleString());}
  for(const [key,color] of [["finance","#235c9f"],["reconciled","#38a38a"]]){
    draw("polyline",{points:days.map((d,i)=>x(i)+","+y(d[key])).join(" "),fill:"none",stroke:color,"stroke-width":2.5});
    if(days.length===1)draw("circle",{cx:x(0),cy:y(days[0][key]),r:4,fill:color});
  }
  for(const i of [...new Set([0,Math.floor((days.length-1)/2),days.length-1])])draw("text",{x:x(i),y:245,fill:"#64748b","font-size":11,"text-anchor":"middle"},days[i].label.slice(5));
  root.append(svg);
}
function channels(rows){
  const items=grouped(rows,"channel").sort((a,b)=>b.finance-a.finance),max=Math.max(1,...items.flatMap(d=>[Math.abs(d.finance),Math.abs(d.reconciled)]));
  $("channels").replaceChildren(...items.map(d=>{const box=el("div",undefined,"channel"),label=el("div",undefined,"channel-label"),bars=el("div",undefined,"bars");label.append(el("span",d.label),el("strong",money(d.reconciled)));for(const value of [d.finance,d.reconciled]){const bar=el("i");bar.style.width=Math.abs(value)/max*100+"%";bar.title=money(value);bars.append(bar);}box.append(label,bars);return box;}));
}
function render(){
  filtered=data.rows.filter(r=>(!$("channel").value||r.channel===$("channel").value)&&(!$("status").value||r.status===$("status").value)&&(!$("from").value||r.date >= $("from").value)&&(!$("to").value||r.date <= $("to").value));
  const t=totals(filtered),matched=filtered.filter(r=>r.status==="Matched").length,missing=filtered.filter(r=>r.status==="Missing source").length;
  $("metrics").replaceChildren(metric("Finance revenue",money(t.finance),"Available Finance amounts"),metric("Reconciled revenue",money(t.reconciled),"Available storefront amounts"),metric("Matched groups",matched+" / "+filtered.length,filtered.length?(matched/filtered.length*100).toFixed(1)+"% match rate":"No groups"),metric("Net variance",missing?"—":money(t.finance-t.reconciled),missing?missing+" groups missing a source":(filtered.length-matched)+" groups outside tolerance"));
  chart(filtered);channels(filtered);renderTable();
}
function renderTable(){
  const pages=Math.max(1,Math.ceil(filtered.length/size));page=Math.min(page,pages);
  $("count").textContent=filtered.length+" date/channel groups";
  $("rows").replaceChildren(...filtered.slice((page-1)*size,page*size).map(r=>{
    const tr=el("tr");
    for(const value of [r.date,r.channel,money(r.finance),money(r.reconciled),money(r.difference)])tr.append(el("td",value));
    tr.append(el("td",r.status,r.status.toLowerCase().replaceAll(" ","-")));
    const cell=el("td");
    if(r.status!=="Matched"){const b=el("button",r.review||"Inspect","review");b.onclick=()=>{const body=$("detail-body");body.replaceChildren(el("p",r.date+" · "+r.channel),el("p","Difference: "+money(r.difference)),el("p",r.explanation||"Review the source records. No cause has been established for this group."));$("detail").showModal();};cell.append(b);}else cell.textContent="—";
    tr.append(cell);return tr;
  }));
  $("page").textContent="Page "+page+" of "+pages;$("prev").disabled=page<=1;$("next").disabled=page>=pages;
}
async function load(url,options){
  $("message").textContent="Reconciling…";$("sample").disabled=true;
  const submit=$("upload").querySelector("button");submit.disabled=true;
  try{const response=await fetch(url,options),result=await response.json();if(!response.ok)throw new Error(result.error||"Reconciliation failed.");data=result;
    $("channel").replaceChildren(el("option","All channels"));$("channel").firstChild.value="";
    for(const c of [...new Set(data.rows.map(r=>r.channel))].sort())$("channel").append(el("option",c));
    $("status").value="";$("from").value="";$("to").value="";page=1;
    const dates=data.rows.map(r=>r.date).sort();$("period").textContent=(data.sample?"Sample dataset · ":"Uploaded dataset · ")+(dates.length?dates[0]+" to "+dates.at(-1):"No groups")+" · "+data.orders+" orders";
    $("dashboard").hidden=false;$("message").textContent="";render();
  }catch(e){$("message").textContent=e.message;}finally{$("sample").disabled=false;submit.disabled=false;}
}
$("sample").onclick=()=>load("/api/sample");
$("upload").onsubmit=e=>{e.preventDefault();load("/api/reconcile",{method:"POST",body:new FormData(e.target)});};
for(const id of ["channel","status","from","to"])$(id).onchange=()=>{page=1;render();};
$("reset").onclick=()=>{for(const id of ["channel","status","from","to"])$(id).value="";page=1;render();};
$("prev").onclick=()=>{page--;renderTable();};$("next").onclick=()=>{page++;renderTable();};
$("close").onclick=()=>$("detail").close();
$("download").onclick=()=>{
  const cell=v=>'"'+String(v??"").replaceAll('"','""')+'"';
  const rows=[["date","channel","finance_revenue_usd","reconciled_revenue_usd","difference","status"],...filtered.map(r=>[r.date,r.channel,r.finance,r.reconciled,r.difference,r.status])];
  const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const a=el("a");a.href=url;a.download="reconciliation-comparison.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
load("/api/sample");
