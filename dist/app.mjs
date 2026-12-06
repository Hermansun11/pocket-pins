import * as maplibregl from "./vendor/maplibre-gl.mjs";
maplibregl.setWorkerUrl(new URL("./vendor/maplibre-gl-worker.mjs",import.meta.url).href);
import {clean,keyOf,coords,parseCoords,rank,importText,mergePlaces,geoJSON} from "./core.mjs";
const $=id=>document.getElementById(id), STORE="pocketpins.records.v1";
const el=(tag,t="",cls="")=>{const x=document.createElement(tag);x.textContent=t;x.className=cls;return x;};
const button=(t,fn,cls="quiet")=>{const x=el("button",t,cls);x.type="button";x.onclick=fn;return x;};
const link=(t,u)=>{const x=el("a",t);x.href=u;x.target="_blank";x.rel="noopener noreferrer";return x;};
const demo=[["渡轮大楼",[-122.3935,37.7955],"建筑","沿着海湾散步的起点"],["艺术宫",[-122.4484,37.8029],"建筑","看圆顶和湖景"],["阿拉莫广场",[-122.4346,37.7762],"公园","傍晚去看彩绘女士建筑"],["金门公园",[-122.4862,37.7689],"公园","适合留半天"],["金门大桥观景点",[-122.4754,37.8073],"户外","靠海风大"],["双子峰",[-122.4477,37.7546],"户外","俯瞰城景"]].map(([name,coord,category,note],i)=>({id:"demo"+i,name,coord,category,note,demo:true,source:"",flag:i===3?"visited":"want"}));
const originDefault={name:"旧金山市中心（演示）",coord:[-122.4194,37.775]};
let items=[],storageReady=true;
try{
 items=(JSON.parse(localStorage.getItem(STORE)||"[]")).filter(x=>x?.id&&typeof x.name==="string"&&(!x.coord||coords(...x.coord))).slice(0,8000);
}catch{storageReady=false;items=[];}
let fallback=null,leaf=null;
let origin=items.length?null:originDefault, mode="all", selected=null, pendingId=null, draft=null, saveDraft=null, picking=false, map=null, mapReady=false, popup=null, serial=0, req=null, last=0, centerWas=false;
const saved=()=>items.length?items:demo;
function status(t,err=false){$("status").textContent=t;$("status").classList.toggle("error",err);}
function persist(next){
 items=next;
 try{if(!storageReady)throw new Error();localStorage.setItem(STORE,JSON.stringify(items));return true;}
 catch{status("浏览器未能保存这次更改。请导出备份，再关闭页面。",true);return false;}
}
function mapLink(c,n){return "https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:c[1]+","+c[0]});}
const fmt=x=>x===null?"":x<1?Math.round(x*1000)+" 米":x.toFixed(1)+" 公里";
const filtered=()=>saved().filter(x=>mode==="all"||x.flag===mode);
function closeSuggestions(){$("suggestions").replaceChildren();$("suggestions").hidden=true;}
function invalidate(){serial++;req?.abort();req=null;$("originSearch").disabled=false;$("gps").disabled=false;closeSuggestions();}
function setOrigin(name,xy,moving=true){
 invalidate();pendingId=null;origin={name,coord:xy};picking=false;if(mapReady)map.getCanvas().style.cursor="";if(fallback)fallback.getContainer().style.cursor="";$("chooseMap").textContent="在地图上选点";
 status("已更新起点。距离为直线距离，不是步行路线。");
 if(moving&&fallback)fallback.setView([xy[1],xy[0]],Math.max(12,fallback.getZoom()));else if(moving&&mapReady)map.easeTo({center:xy,zoom:Math.max(12,map.getZoom()),duration:420});render();
}
function browsePin(x){
 selected=x.id;render();
 if(fallback){fallback.setView([x.coord[1],x.coord[0]],Math.max(14,fallback.getZoom()));const d=el("div","","popup");d.append(el("strong",x.name),el("p",x.note||x.category),link("在地图服务查看",mapLink(x.coord,x.name)));L.popup().setLatLng([x.coord[1],x.coord[0]]).setContent(d).openOn(fallback);return;}
 if(mapReady){map.easeTo({center:x.coord,zoom:Math.max(14,map.getZoom()),duration:420});
 const d=el("div","","popup");d.append(el("strong",x.name),el("p",x.note||x.category),link("在地图服务查看",mapLink(x.coord,x.name)));
 popup?.remove();popup=new maplibregl.Popup({offset:10}).setLngLat(x.coord).setDOMContent(d).addTo(map);}
}
function saveWindow(x){saveDraft=x;$("saveName").value=x.name;$("saveNote").value=x.note||"";$("saveDialog").showModal();$("saveName").focus();}
function resolveAt(id,xy,label){
 const old=items.find(x=>x.id===id);if(!old)return;
 saveWindow({...old,name:old.name.includes(".")&&old.source?label:old.name,coord:xy});pendingId=null;invalidate();
}
function card({item:x,km}){
 const c=el("article","","card"+(x.id===selected?" selected":""));
 c.append(button(x.name,()=>browsePin(x),"title"),el("strong",fmt(km)),el("p",[x.category,x.demo?"演示":x.flag==="visited"?"去过":"想去",x.note].filter(Boolean).join(" · ")));
 const a=el("div","","actions");a.append(link("地图",mapLink(x.coord,x.name)));if(x.source)a.append(link("原链接",x.source));
 if(!x.demo)a.append(button(x.flag==="visited"?"改为想去":"标为去过",()=>{persist(items.map(y=>y.id===x.id?{...y,flag:y.flag==="visited"?"want":"visited"}:y));render();}),button("移除",()=>{if(confirm("移除「"+x.name+"」？")){persist(items.filter(y=>y.id!==x.id));render();}}));
 c.append(a);return c;
}
function render(){
 $("originLabel").textContent=origin?origin.name:"还未设置起点";
 $("clearOrigin").hidden=!origin;$("addAtOrigin").disabled=!origin;
 $("datasetLabel").textContent=items.length?"我的收藏 · "+items.length+" 条":"演示 · 旧金山公开地标";
 const pins=filtered().filter(x=>x.coord), all=rank(pins,origin?.coord,Number($("radius").value));
 const l=$("cards");l.replaceChildren();
 if(!all.length)l.append(el("p",pins.length?"此范围内没有你的收藏。可以扩大范围，或者拖到别处再查。":"没有符合条件的已定位收藏。","empty"));
 for(const x of all.slice(0,150))l.append(card(x));
 if(all.length>150)l.append(el("p","已显示最近 150 条。地图仍显示全部符合筛选的点。","micro"));
 const pd=items.filter(x=>!x.coord);$("pendingBox").hidden=!pd.length;$("pendingTitle").textContent="待定位 · "+pd.length+" 条";$("pending").replaceChildren();
 pd.slice(0,100).forEach(x=>{const d=el("div","","card");d.append(el("span",x.name),button("找坐标",()=>{pendingId=x.id;invalidate();$("originInput").value=x.name.includes(".")?"":x.name;$("originInput").focus();status("为「"+x.name+"」找坐标：搜索一个地点或在地图上选点。");}));if(x.source)d.append(link("原链接",x.source));$("pending").append(d);});
 if(pd.length>100)$("pending").append(el("p","这里只展示前 100 条待定位，完整备份可导出。","micro"));
 if(fallback&&leaf){
 leaf.group.clearLayers();leaf.origin.clearLayers();
 for(const x of pins){const ico=L.divIcon({className:"leaf-pin"+(x.demo?" demo":"")+(x.id===selected?" selected":""),iconSize:[17,17]});const m=L.marker([x.coord[1],x.coord[0]],{icon:ico,title:x.name});m.on("click",()=>{if(picking)choosePoint(x.coord);else browsePin(x);});leaf.group.addLayer(m);}
 if(origin)L.circleMarker([origin.coord[1],origin.coord[0]],{radius:8,fillColor:"#266cbd",fillOpacity:1,color:"white",weight:2}).addTo(leaf.origin);
 }
 if(mapReady&&!fallback){map.getSource("pins")?.setData({type:"FeatureCollection",features:pins.map(x=>({type:"Feature",geometry:{type:"Point",coordinates:x.coord},properties:{id:x.id,demo:!!x.demo,selected:x.id===selected}}))});
 map.getSource("origin")?.setData(origin?{type:"Feature",geometry:{type:"Point",coordinates:origin.coord},properties:{}}:{type:"FeatureCollection",features:[]});}
}
function fit(){
 if(!mapReady)return;
 const a=filtered().filter(x=>x.coord);
 if(!a.length){status("没有已定位的收藏可以展示。",true);return;}
 if(fallback){if(a.length===1){fallback.setView([a[0].coord[1],a[0].coord[0]],14);return;}fallback.fitBounds(a.map(x=>[x.coord[1],x.coord[0]]),{padding:[45,45],maxZoom:14});return;}
 if(a.length===1){map.easeTo({center:a[0].coord,zoom:14});return;}
 const b=new maplibregl.LngLatBounds();a.forEach(x=>b.extend(x.coord));map.fitBounds(b,{padding:60,maxZoom:14,duration:450});
}
function choosePoint(xy){picking=false;$("chooseMap").textContent="在地图上选点";if(fallback)fallback.getContainer().style.cursor="";else map.getCanvas().style.cursor="";if(pendingId)resolveAt(pendingId,xy,"地图选点");else setOrigin("地图选点",xy,false);}
function initFallback(){
 if(fallback)return;
 try{
  if(map){map.remove();map=null;} const container=$("map");container.replaceChildren();
  const base=items.find(x=>x.coord)?.coord||originDefault.coord;
  fallback=L.map(container,{worldCopyJump:true}).setView([base[1],base[0]],12);
  const layer=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,keepBuffer:1,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(fallback);
  layer.on("tileerror",()=>{$("mapFail").hidden=false;});layer.on("tileload",()=>{$("mapFail").hidden=true;});
  leaf={group:typeof L.markerClusterGroup==="function"?L.markerClusterGroup({disableClusteringAtZoom:15,animate:false}):L.layerGroup(),origin:L.layerGroup()};leaf.group.addTo(fallback);leaf.origin.addTo(fallback);
  fallback.on("click",e=>{if(picking)choosePoint([e.latlng.wrap().lng,e.latlng.lat]);});
  mapReady=true;$("mapFail").hidden=true;render();if(items.length&&items.some(x=>x.coord))fit();
 }catch{$("mapFail").hidden=false;}
}
function initMap(){
 try{
 map=new maplibregl.Map({container:"map",style:"https://tiles.openfreemap.org/styles/liberty",center:items.find(x=>x.coord)?.coord||originDefault.coord,zoom:12,pitch:0,dragRotate:false,pitchWithRotate:false,attributionControl:false,maxPitch:0});
 map.touchZoomRotate.disableRotation();map.addControl(new maplibregl.AttributionControl({compact:true}),"bottom-right");map.addControl(new maplibregl.NavigationControl({showCompass:false}),"bottom-right");
 map.once("load",()=>{
  const empty={type:"FeatureCollection",features:[]};
  map.addSource("pins",{type:"geojson",data:empty,cluster:true,clusterRadius:42,clusterMaxZoom:14});
  map.addLayer({id:"clusters",type:"circle",source:"pins",filter:["has","point_count"],paint:{"circle-color":"#167064","circle-radius":["step",["get","point_count"],16,10,20,50,24],"circle-stroke-color":"white","circle-stroke-width":2}});
  map.addLayer({id:"count",type:"symbol",source:"pins",filter:["has","point_count"],layout:{"text-field":["get","point_count_abbreviated"],"text-size":12,"text-font":["Noto Sans Regular"]},paint:{"text-color":"white"}});
  map.addLayer({id:"points",type:"circle",source:"pins",filter:["!",["has","point_count"]],paint:{"circle-color":["case",["get","demo"],"#a76035","#087564"],"circle-radius":["case",["get","selected"],10,7],"circle-stroke-color":"#fff","circle-stroke-width":2}});
  map.addSource("origin",{type:"geojson",data:empty});map.addLayer({id:"origin-halo",type:"circle",source:"origin",paint:{"circle-radius":15,"circle-color":"#3477cf","circle-opacity":.25}});
  map.addLayer({id:"origin-mark",type:"circle",source:"origin",paint:{"circle-radius":7,"circle-color":"#266cbd","circle-stroke-width":2,"circle-stroke-color":"#fff"}});
  map.on("click",async e=>{
   if(picking){choosePoint([e.lngLat.wrap().lng,e.lngLat.lat]);return;}
   const f=map.queryRenderedFeatures(e.point,{layers:["points","clusters"]})[0];if(!f)return;
   if(f.layer.id==="clusters"){const z=await map.getSource("pins").getClusterExpansionZoom(f.properties.cluster_id);map.easeTo({center:f.geometry.coordinates,zoom:z});return;}
   const x=saved().find(z=>z.id===f.properties.id);if(x)browsePin(x);
  });
  mapReady=true;render();if(items.length)fit();
 });
 setTimeout(()=>{if(!mapReady)initFallback();},11000);
 map.on("idle",()=>{if(mapReady)$("mapFail").hidden=true;});
 }catch{initFallback();}
}
function pointChoice(name,c,address=""){
 const x=button(name,()=>pendingId?resolveAt(pendingId,c,name):setOrigin(name,c),"match");if(address)x.append(el("small",address));return x;
}
const cache=new Map();
async function searchOrigin(e){
 e.preventDefault(); const q=clean($("originInput").value,180);invalidate();const tick=serial;
 const xy=parseCoords(q);if(xy){if(pendingId)resolveAt(pendingId,xy,"自定义坐标");else setOrigin("自定义坐标",xy);return;}
 if(q.length<2){status("请输入地点、地址，或经度,纬度。",true);return;}
 const own=items.filter(x=>x.coord&&keyOf(x.name).includes(keyOf(q))).slice(0,4).map(x=>pointChoice(x.name,x.coord,"你的收藏"));
 if(own.length){$("suggestions").replaceChildren(...own);$("suggestions").hidden=false;status("找到收藏中的地点。");return;}
 if(!cache.has(q)&&Date.now()-last<1400){status("搜索太快，请稍等一秒。",true);return;}
 $("originSearch").disabled=true;status("正在搜索公开地点…");
 let controller=null,timeout=0;
 try{
  let matches=cache.get(q);
  if(!matches){
   last=Date.now();controller=new AbortController();req=controller;timeout=setTimeout(()=>controller.abort(),8500);
   const url="https://photon.komoot.io/api/?"+new URLSearchParams({q,limit:"12",lang:"default"});
   const r=await fetch(url,{signal:controller.signal,credentials:"omit",headers:{Accept:"application/json"}});
   if(!r.ok)throw new Error("map");
   const data=await r.json(),seen=new Set();
   const streetNum=q.match(/(\d+(?:-\d+)?)\s*号(?!线)/)?.[1];
   matches=(data.features||[]).flatMap(f=>{const p=f.properties||{}, c=f.geometry?.coordinates, loc=Array.isArray(c)&&coords(c[0],c[1]);if(!loc||streetNum&&String(p.housenumber||"")!==streetNum)return [];
    const road=[p.street,p.housenumber].filter(Boolean).join(" "),n=clean(p.name||road||p.city),s=[road,p.district,p.city,p.state,p.country].filter((v,i,a)=>v&&v!==n&&a.indexOf(v)===i).join(" · ");
    let k=n+c.map(v=>v.toFixed(3)).join(",");
    if(!n||seen.has(k))return [];seen.add(k);return [{n,s,c:loc}];}).slice(0,6);
   if(cache.size>25)cache.delete(cache.keys().next().value);cache.set(q,matches);
  }
  if(tick!==serial)return;
  if(!matches.length){status("没有匹配地点。试着加上城市，或者在地图上选点。",true);return;}
  $("suggestions").replaceChildren(...matches.map(p=>pointChoice(p.n,p.c,p.s)));$("suggestions").hidden=false;status("请选择正确的城市和地址。");
 }catch{if(tick===serial)status("在线地址搜索暂时没有返回。可以重试、粘贴经纬度，或在地图上选点。",true);}
 finally{clearTimeout(timeout);if(tick===serial){req=null;$("originSearch").disabled=false;}}
}
$("originForm").onsubmit=searchOrigin;
$("gps").onclick=()=>{
 if(!isSecureContext||!navigator.geolocation){status("这个页面无法请求定位，请搜索或选点。",true);return;}
 invalidate();const id=serial;$("gps").disabled=true;status("正在请求浏览器定位…");
 navigator.geolocation.getCurrentPosition(({coords:r})=>{if(id!==serial)return;const xy=[r.longitude,r.latitude];if(pendingId)resolveAt(pendingId,xy,"我的位置");else setOrigin("我的位置",xy);},e=>{if(id!==serial)return;$("gps").disabled=false;status(e.code===1?"你没有授权定位，可以搜地标或选点。":"暂时无法定位，可以搜地标或选点。",true);},{timeout:9000,maximumAge:0});
};
$("mapCenter").onclick=()=>{if(!mapReady){status("底图还没准备好。",true);return;}const c=(fallback||map).getCenter().wrap(),xy=[c.lng,c.lat];if(pendingId)resolveAt(pendingId,xy,"地图中心");else setOrigin("地图中心",xy,false);};
$("chooseMap").onclick=()=>{if(!mapReady){status("底图还没准备好。",true);return;}invalidate();picking=!picking;(fallback?fallback.getContainer():map.getCanvas()).style.cursor=picking?"crosshair":"";$("chooseMap").textContent=picking?"取消选点":"在地图上选点";status(picking?"点地图上的位置。":"已取消选点。");if(picking&&window.innerWidth<=700)$("map").scrollIntoView({behavior:"smooth",block:"center"});};
$("clearOrigin").onclick=()=>{invalidate();pendingId=null;origin=null;status("已清除起点，显示所有收藏。");render();};
$("fit").onclick=fit;$("radius").onchange=render;$("filters").onclick=e=>{let m=e.target.dataset.mode;if(!m)return;mode=m;[...e.currentTarget.querySelectorAll("button")].forEach(b=>{b.setAttribute("aria-pressed",String(b.dataset.mode===m));b.classList.toggle("active",b.dataset.mode===m);});render();};
$("addAtOrigin").onclick=()=>{if(origin)saveWindow({name:origin.name,coord:origin.coord,note:"",source:"",category:"未分类",flag:"want"});};
$("closeSave").onclick=()=>$("saveDialog").close();
$("saveForm").onsubmit=e=>{e.preventDefault();if(!saveDraft)return;let name=clean($("saveName").value,100);if(!name){$("saveName").focus();return;}const x={...saveDraft,id:saveDraft.id||crypto.randomUUID(),name,note:clean($("saveNote").value,400)};
 const first=!items.length, next=saveDraft.id?items.map(z=>z.id===x.id?x:z):[...items,x];const done=persist(next);$("saveDialog").close();render();if(done)status("地点已保存到此浏览器。");if(first&&origin===originDefault){origin=null;render();fit();}};
const dialog=$("importDialog");
function resetImport(){draft=null;$("commitImport").disabled=true;$("preview").hidden=true;}
$("openImport").onclick=()=>{resetImport();$("file").value="";$("paste").value="";dialog.showModal();};
$("closeImport").onclick=()=>dialog.close();
$("file").onchange=async()=>{const f=$("file").files[0];resetImport();if(!f)return;if(f.size>2_000_000){$("preview").hidden=false;$("preview").textContent="文件过大：请选择小于 2 MB 的文件。";return;}try{$("paste").value=await f.text();previewImport();}catch{$("preview").hidden=false;$("preview").textContent="文件无法读取。";}};
$("paste").oninput=resetImport;
function previewImport(){
 const p=$("preview");p.hidden=false;p.replaceChildren();draft=null;$("commitImport").disabled=true;
 try{const {rows,skipped}=importText($("paste").value),{out,added,duplicate}=mergePlaces(items,rows);if(out.length>8000)throw new Error("这个浏览器最多保存 8,000 条；请分成几份文件备份。");
  const located=rows.filter(x=>x.coord).length;
  p.append(el("strong",located+" 条有坐标 · "+(rows.length-located)+" 条待定位"),el("p","新增 "+added+" 条，重复 "+duplicate+" 条"+(skipped?"，跳过 "+skipped+" 条非地点或空条目。":"。")));
  const l=el("ul");rows.slice(0,8).forEach(x=>l.append(el("li",x.name+(x.coord?"":"（待定位）"))));p.append(l);draft=rows;$("commitImport").disabled=added===0;
 }catch(e){p.append(el("p",e.message));}
}
$("previewBtn").onclick=previewImport;
$("commitImport").onclick=()=>{if(!draft)return;const first=!items.length,{out,added}=mergePlaces(items,draft),done=persist(out);dialog.close();resetImport();if(first&&origin===originDefault)origin=null;mode="all";document.querySelector('[data-mode="all"]').click();render();fit();if(done)status("导入 "+added+" 条。没有坐标的地点在「待定位」里。");};
$("sourceBtn").onclick=()=>{
 if(!items.length){status("还没有个人收藏，可以先导入或保存一个地点。");return;}
 const href=URL.createObjectURL(new Blob([JSON.stringify(geoJSON(items),null,2)],{type:"application/geo+json"}));
 const a=el("a");a.href=href;a.download="pocket-pins.geojson";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000);status("已发起备份下载，包含已定位和待定位收藏。");
};
render();initMap();
