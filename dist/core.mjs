export const clean=(x,n=160)=>String(x??"").trim().slice(0,n);
export const keyOf=x=>clean(x).toLowerCase().replace(/[\s_-]+/g,"");
const earth=6371,rad=x=>Math.PI*x/180;
export function coords(lon,lat){
 if(lon==null||lat==null||!String(lon).trim()||!String(lat).trim())return null;
 lon=Number(lon);lat=Number(lat);
 return Number.isFinite(lon)&&Number.isFinite(lat)&&Math.abs(lon)<=180&&Math.abs(lat)<=90?[lon,lat]:null;
}
export function parseCoords(q){
 const m=String(q).trim().match(/^(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)$/);
 return m?coords(m[1],m[2]):null;
}
function parseLatLon(s){const m=String(s).trim().match(/^(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)$/);return m?coords(m[2],m[1]):null;}
export function dist(a,b){
 const [lon,lat]=a,[lo,la]=b;
 const t=Math.sin(rad(la-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(la))*Math.sin(rad(lo-lon)/2)**2;
 return 2*earth*Math.asin(Math.sqrt(Math.min(1,Math.max(0,t))));
}
export function rank(list,point,radius=Infinity){return list.filter(x=>x.coord).map(x=>({item:x,km:point?dist(point,x.coord):null})).filter(x=>x.km===null||x.km<=radius).sort((a,b)=>(a.km??0)-(b.km??0));}
export function readCSV(input){
 const delim=(input.split(/\r?\n/,1)[0].includes("\t"))?"\t":",";
 let cell="", row=[],quoted=false,closed=false,out=[];
 const save=()=>{row.push(cell.trim());cell="";closed=false;};
 const finish=()=>{save();if(row.some(Boolean))out.push(row);row=[];};
 for(let i=0;i<input.length;i++){
  const c=input[i];
  if(quoted){if(c==='"'){if(input[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
  if(c===delim){save();continue;}
  if(c==="\r"||c==="\n"){if(c==="\r"&&input[i+1]==="\n")i++;finish();continue;}
  if(c==='"'&&!cell.trim()&&!closed){quoted=true;cell="";continue;}
  if(closed&&c.trim())throw new Error("引号后的字段格式不正确");
  if(!closed)cell+=c;
 }
 if(quoted)throw new Error("CSV 中有未闭合的引号");
 if(row.length||cell||closed)finish();
 return out;
}
export function safeLink(raw){try{const u=new URL(clean(raw,2000));return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.href:"";}catch{return "";}}
export function parseLink(raw){
 const href=safeLink(raw);if(!href)return null;const u=new URL(href);
 const host=u.hostname.toLowerCase(),p=u.searchParams, path=u.pathname;
 let name="",coord=null;
 if(/(^|\.)google\.[a-z.]+$/.test(host)&&path.startsWith("/maps")){
  const m=href.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if(m)coord=coords(m[2],m[1]);
  const query=p.get("query")||p.get("q")||p.get("destination");
  if(!coord&&query){const xy=parseLatLon(query);if(xy)coord=xy;else name=query;}
  if(!name){const m=path.match(/\/place\/([^/]+)/);if(m)try{name=decodeURIComponent(m[1]).replace(/\+/g," ");}catch{}}
 }else if(host==="maps.apple.com"){
  name=p.get("name")||p.get("q")||p.get("address")||"";
  const ll=p.get("ll")||p.get("coordinate");const xy=ll&&parseLatLon(ll);if(xy&&name)coord=xy;
 }else if(/(^|\.)openstreetmap\.org$/.test(host)){
  coord=coords(p.get("mlon"),p.get("mlat"));
 }
 let known=coord?"链接有明确点位":"链接未提供可直接提取的点位";
 return {name:clean(name,100)||clean(host.replace(/^www\./,""),100),coord,source:href,category:"链接",note:known,flag:"want"};
}
const aliases={name:["name","title","place","名称","地名","地点","店名","name:zh"],lat:["lat","latitude","纬度","y"],lon:["lon","lng","longitude","经度","x"],category:["category","type","分类","标签"],note:["note","notes","description","备注"],source:["source","url","link","链接","原链接","来源"],flag:["status","flag","状态"]};
function rowProps(p){
 const o={};for(const [k,v] of Object.entries(p||{}))o[keyOf(k)]=v;
 const get=k=>aliases[k].map(a=>o[keyOf(a)]).find(v=>v!==undefined&&v!==null&&String(v).trim()!=="");
 const source=safeLink(get("source"));
 return {name:clean(get("name"),100),coord:coords(get("lon"),get("lat")),category:clean(get("category"),35)||"未分类",note:clean(get("note"),400),source,flag:["visited","done","去过"].includes(keyOf(get("flag")))?"visited":"want"};
}
export function importText(raw){
 const value=String(raw??"").replace(/^\uFEFF/,"").trim();if(!value)throw new Error("请选择文件或粘贴内容");
 if(value.length>2_000_000)throw new Error("单次导入请小于 2 MB");
 let out=[], skipped=0;
 if(value[0]==="{"||value[0]==="["){
  try{
   const d=JSON.parse(value),features=d.type==="FeatureCollection"?d.features:d.type==="Feature"?[d]:null;
   if(!Array.isArray(features))throw new Error("不是 GeoJSON FeatureCollection 或 Feature");
   if(features.length>5000)throw new Error("单次最多 5,000 条");
   for(const f of features){if(f?.geometry&&f.geometry.type!=="Point"){skipped++;continue;}
    const p=rowProps(f?.properties), g=f?.geometry?.coordinates; p.coord=Array.isArray(g)?coords(g[0],g[1]):p.coord;
    if(p.name||p.coord||p.source)out.push(p);else skipped++;}
  }catch(e){throw new Error("GeoJSON 无法导入："+e.message);}
 }else if(value.split(/\r?\n/).filter(Boolean).every(s=>/^\s*https?:\/\//i.test(s))){
  out=value.split(/\r?\n/).filter(Boolean).map(parseLink).filter(Boolean);
 }else{
  const [head,...rows]=readCSV(value);if(!head?.some(k=>Object.values(aliases).flat().map(keyOf).includes(keyOf(k))))throw new Error("请在 CSV 第一行提供列名，例如 name,latitude,longitude");
  for(const row of rows){
   const r=rowProps(Object.fromEntries(head.map((c,i)=>[c,row[i]])));
   if(!r.coord&&r.source){const a=parseLink(r.source);if(a?.coord)r.coord=a.coord;if(!r.name&&a)r.name=a.name;}
   if(r.name||r.coord||r.source)out.push(r);else skipped++;
  }
 }
 if(out.length>5000)throw new Error("单次最多 5,000 条");
 if(!out.length)throw new Error("没找到可以导入的地点"+(skipped?"；只支持点位，不支持线和区域":""));
 return {rows:out.map((x,i)=>({...x,name:x.name||"地点 "+(i+1)})),skipped};
}
export function mergePlaces(existing,incoming,mk=()=>crypto.randomUUID()){
 const index=new Set(existing.map(signature)),out=[...existing];let duplicate=0;
 for(const x of incoming){const sig=signature(x);if(index.has(sig)){duplicate++;continue;}index.add(sig);out.push({...x,id:mk()});}
 return {out,duplicate,added:out.length-existing.length};
}
function signature(x){return x.coord?keyOf(x.name)+"/"+x.coord.map(v=>v.toFixed(5)).join(","):x.source?"url:"+x.source:"name:"+keyOf(x.name);}
export function geoJSON(list){
 return {type:"FeatureCollection",features:list.map(x=>({type:"Feature",geometry:x.coord?{type:"Point",coordinates:x.coord}:null,properties:{name:x.name,category:x.category,note:x.note,source:x.source,status:x.flag}}))};
}
