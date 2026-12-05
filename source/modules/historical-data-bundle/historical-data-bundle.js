/* Version: 1.1.2 */
/* Updated: 2026-12-05 */
"use strict";
const BASE="https://api.bybit.com/v5/market/";
const SHARE="https://ai-sistem-treader-share.shkeltinsh-b-r.workers.dev/api/share/history-bundle";
const SYMBOL="BTCUSDT", DAY=86400000;
const FRAMES=[{name:"15m",api:"15",ms:900000},{name:"1h",api:"60",ms:3600000}];
const $=id=>document.getElementById(id), sleep=ms=>new Promise(r=>setTimeout(r,ms));
let sharePayload=null;
const utc=ms=>new Date(ms).toISOString().replace(".000Z","Z");
const esc=v=>{const s=String(v??"");return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
const csv=(cols,rows)=>[cols.join(","),...rows.map(r=>cols.map(c=>esc(r[c])).join(","))].join("\r\n");
async function hash(value){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");}
function save(name,value,type="text/csv;charset=utf-8"){const u=URL.createObjectURL(new Blob(["\uFEFF",value],{type})),a=document.createElement("a");a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);}
function saveBinary(name,value,type="application/zip"){const u=URL.createObjectURL(new Blob([value],{type})),a=document.createElement("a");a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);}
function zipBundle(files){
 const encoder=new TextEncoder(),local=[],central=[];let offset=0;
 const crc32=bytes=>{let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;};
 const stamp=new Date(),time=(stamp.getHours()<<11)|(stamp.getMinutes()<<5)|(stamp.getSeconds()>>1),date=((stamp.getFullYear()-1980)<<9)|((stamp.getMonth()+1)<<5)|stamp.getDate();
 const put16=(view,pos,value)=>view.setUint16(pos,value,true),put32=(view,pos,value)=>view.setUint32(pos,value,true);
 for(const file of files){
  const name=encoder.encode(file.name),data=typeof file.content==="string"?encoder.encode(file.content):file.content,crc=crc32(data);
  const localHeader=new Uint8Array(30+name.length),lv=new DataView(localHeader.buffer);
  put32(lv,0,0x04034b50);put16(lv,4,20);put16(lv,6,0x0800);put16(lv,8,0);put16(lv,10,time);put16(lv,12,date);put32(lv,14,crc);put32(lv,18,data.length);put32(lv,22,data.length);put16(lv,26,name.length);put16(lv,28,0);localHeader.set(name,30);
  local.push(localHeader,data);
  const directory=new Uint8Array(46+name.length),dv=new DataView(directory.buffer);
  put32(dv,0,0x02014b50);put16(dv,4,20);put16(dv,6,20);put16(dv,8,0x0800);put16(dv,10,0);put16(dv,12,time);put16(dv,14,date);put32(dv,16,crc);put32(dv,20,data.length);put32(dv,24,data.length);put16(dv,28,name.length);put16(dv,30,0);put16(dv,32,0);put16(dv,34,0);put16(dv,36,0);put32(dv,38,0);put32(dv,42,offset);directory.set(name,46);central.push(directory);
  offset+=localHeader.length+data.length;
 }
 const centralSize=central.reduce((sum,item)=>sum+item.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);
 put32(ev,0,0x06054b50);put16(ev,4,0);put16(ev,6,0);put16(ev,8,files.length);put16(ev,10,files.length);put32(ev,12,centralSize);put32(ev,16,offset);put16(ev,20,0);
 const parts=[...local,...central,end],total=parts.reduce((sum,item)=>sum+item.length,0),archive=new Uint8Array(total);let cursor=0;for(const part of parts){archive.set(part,cursor);cursor+=part.length;}return archive;
}

function buildBundleFiles(items,bundleManifestText){
 const files=[];
 for(const item of items){
  if(!item||typeof item.filename!=="string"||!item.filename.endsWith(".csv"))throw Error("У датасета отсутствует корректное имя CSV-файла");
  if(typeof item.csv!=="string"||!item.manifest)throw Error("Датасет не содержит CSV или Manifest: "+item.filename);
  files.push({name:item.filename,content:item.csv},{name:item.filename.replace(".csv","-manifest.json"),content:JSON.stringify(item.manifest,null,2)});
 }
 if(items.length!==5)throw Error("Для Bundle требуются ровно пять датасетов");
 files.push({name:"BTCUSDT_historical_bundle_manifest.json",content:bundleManifestText});
 return files;
}

async function request(endpoint,params){
 const url=BASE+endpoint+"?"+new URLSearchParams(params);
 for(let n=0;n<4;n++){let res;try{res=await fetch(url,{cache:"no-store"});}catch(e){throw Error("Сетевая/CORS ошибка при запросе "+endpoint+": "+e.message);}
 if((res.status===429||res.status>=500)&&n<3){await sleep(600*(n+1));continue;}
 if(!res.ok){const body=(await res.text()).slice(0,220);throw Error("Bybit HTTP "+res.status+" ("+endpoint+"): "+body);}
 const data=await res.json();if(data.retCode!==0)throw Error("Bybit retCode "+data.retCode+" ("+endpoint+"): "+data.retMsg);
 if(!Array.isArray(data.result?.list))throw Error("Неожиданный формат Bybit ("+endpoint+")");return data.result.list;
 }throw Error("Превышено число повторных запросов к "+endpoint);
}
function parseDecimal(value){
 const text=String(value);
 const match=/^([+-]?)(\\d+)(?:\\.(\\d+))?$/.exec(text);
 if(!match)throw Error("Некорректное десятичное значение: "+text);
 const fraction=match[3]||"",digits=match[2]+fraction,sign=match[1]==="-"?"-":"";
 return {coefficient:BigInt(sign+digits),scale:fraction.length};
}
function decimalCompare(left,right){
 const a=parseDecimal(left),b=parseDecimal(right),scale=Math.max(a.scale,b.scale),factorA=10n**BigInt(scale-a.scale),factorB=10n**BigInt(scale-b.scale);
 const x=a.coefficient*factorA,y=b.coefficient*factorB;return x<y?-1:x>y?1:0;
}
function decimalSum(values){
 if(!values.length)return "0";
 const parsed=values.map(parseDecimal),scale=Math.max(...parsed.map(x=>x.scale)),factor=x=>10n**BigInt(scale-x.scale);
 const total=parsed.reduce((sum,x)=>sum+x.coefficient*factor(x),0n),negative=total<0n,absolute=(negative?-total:total).toString().padStart(scale+1,"0");
 if(scale===0)return (negative?"-":"")+absolute;
 const integer=absolute.slice(0,-scale),fraction=absolute.slice(-scale).replace(/0+$/,"");
 return (negative?"-":"")+integer+(fraction?"."+fraction:"");
}
function decimalEqual(left,right){return decimalCompare(left,right)===0;}
function isDecimalString(value){try{parseDecimal(value);return true;}catch{return false;}}

async function candles(type,frame,datasetStart,datasetEnd,onPage){
 const endpoint=type==="MARK_PRICE"?"mark-price-kline":"kline",map=new Map();let cursor=datasetEnd-1,previous=null,pages=0,dupes=0,out=0;
 while(cursor>=datasetStart){const list=await request(endpoint,{category:"linear",symbol:SYMBOL,interval:frame.api,start:String(datasetStart),end:String(cursor),limit:"1000"});pages++;onPage(pages);if(!list.length)break;let oldest=Infinity;
 for(const raw of list){const t=Number(raw?.[0]);if(Number.isSafeInteger(t))oldest=Math.min(oldest,t);if(!Number.isSafeInteger(t)||t<datasetStart||t>=datasetEnd){out++;continue;}if(map.has(t)){dupes++;continue;}
 const v=raw.slice(1,type==="MARK_PRICE"?5:7);if(v.length!==(type==="MARK_PRICE"?4:6))throw Error("Некорректная строка "+type);
 const [o,h,l,c]=v;const ok=v.every(isDecimalString)&&decimalCompare(o,"0")>0&&decimalCompare(h,o)>=0&&decimalCompare(h,c)>=0&&decimalCompare(l,o)<=0&&decimalCompare(l,c)<=0&&decimalCompare(h,l)>=0&&(type==="MARK_PRICE"||(decimalCompare(v[4],"0")>=0&&decimalCompare(v[5],"0")>=0));
 map.set(t,{timestamp:utc(t),timestamp_ms:t,symbol:SYMBOL,interval:frame.name,price_type:type,open:raw[1],high:raw[2],low:raw[3],close:raw[4],...(type==="LAST_PRICE"?{base_volume:raw[5],quote_volume:raw[6]}:{}),ohlc_valid:String(ok),quality_status:ok?"valid":"invalid",_valid:ok});
 }
 if(!Number.isFinite(oldest)||oldest<=datasetStart)break;if(previous!==null&&oldest>=previous)throw Error("Пагинация "+endpoint+" не движется назад");previous=oldest;cursor=oldest-1;if(cursor>=datasetStart)await sleep(220);
 }
 const rows=[...map.values()].sort((a,b)=>a.timestamp_ms-b.timestamp_ms),present=new Set(rows.map(r=>r.timestamp_ms)),expected=(datasetEnd-datasetStart)/frame.ms;let missing=0;for(let t=datasetStart;t<datasetEnd;t+=frame.ms)if(!present.has(t))missing++;
 return {rows,expected,missing,duplicates:dupes,out_of_range:out,pages,invalid:rows.filter(r=>!r._valid).length};
}
async function funding(datasetStart,datasetEnd,onPage){
 const map=new Map();let cursor=datasetEnd-1,previous=null,pages=0,duplicates=0,out=0;
 while(cursor>=datasetStart){const list=await request("funding/history",{category:"linear",symbol:SYMBOL,startTime:String(datasetStart),endTime:String(cursor),limit:"200"});pages++;onPage(pages);if(!list.length)break;let oldest=Infinity;
 for(const item of list){const t=Number(item?.fundingRateTimestamp);if(!Number.isSafeInteger(t)){out++;continue;}oldest=Math.min(oldest,t);if(t<datasetStart||t>=datasetEnd){out++;continue;}if(map.has(t)){duplicates++;continue;}const rate=Number(item.fundingRate);map.set(t,{timestamp:utc(t),timestamp_ms:t,symbol:SYMBOL,funding_rate:item.fundingRate,rate_valid:String(Number.isFinite(rate))});}
 if(!Number.isFinite(oldest)||oldest<=datasetStart)break;if(previous!==null&&oldest>=previous)throw Error("Пагинация funding/history не движется назад");previous=oldest;cursor=oldest-1;if(cursor>=datasetStart)await sleep(220);
 }
 const rows=[...map.values()].sort((a,b)=>a.timestamp_ms-b.timestamp_ms),intervals=rows.slice(1).map((r,i)=>(r.timestamp_ms-rows[i].timestamp_ms)/3600000);
 return {rows,expected:null,missing:null,duplicates,out_of_range:out,pages,interval_hours:intervals};
}
function aggregate15m(data,type){
 const map=new Map();for(const r of data.rows){const key=Math.floor(r.timestamp_ms/3600000)*3600000;if(!map.has(key))map.set(key,[]);map.get(key).push(r);}
 return [...map.entries()].sort((a,b)=>a[0]-b[0]).map(([t,rs])=>{
  const sorted=rs.sort((a,b)=>a.timestamp_ms-b.timestamp_ms),complete=sorted.length===4&&sorted.every((r,i)=>r.timestamp_ms===t+i*900000&&r._valid!==false),first=sorted[0],last=sorted.at(-1);
  const high=sorted.reduce((best,r)=>!best||decimalCompare(r.high,best)>0?r.high:best,""),low=sorted.reduce((best,r)=>!best||decimalCompare(r.low,best)<0?r.low:best,"");
  return {timestamp:utc(t),timestamp_ms:t,symbol:SYMBOL,interval:"1h",price_type:type,open:first?.open??"",high,low,close:last?.close??"",...(type==="LAST_PRICE"?{base_volume:decimalSum(sorted.map(r=>r.base_volume)),quote_volume:decimalSum(sorted.map(r=>r.quote_volume))}:{}),aggregation_valid:String(complete)};
 });
}
function showResult(item){
 const node=document.createElement("article");node.className="result";const title=document.createElement("h3");title.textContent=item.key;node.append(title);
 const quality=item.complete===null?"события: "+item.rows.length+" · дубли: "+item.duplicates+" · вне диапазона: "+item.out_of_range:"строк: "+item.rows.length+" · ожидалось: "+item.expected+" · пропусков: "+item.missing+" · дублей: "+item.duplicates+" · невалидных: "+item.invalid+" · вне диапазона: "+item.out_of_range;
 const note=document.createElement("p");note.className="note "+(item.complete===true?"good":"warn");note.textContent=quality+" · SHA-256: "+item.manifest.csv_sha256.slice(0,16)+"…";node.append(note);
 const details=document.createElement("details"),summary=document.createElement("summary");summary.textContent="Предпросмотр первых 10 строк";details.append(summary);const pre=document.createElement("pre");pre.className="preview";pre.textContent=item.rows.slice(0,10).map(r=>Object.values(r).slice(0,7).join(" · ")).join("\n")||"Нет данных";details.append(pre);node.append(details);
 const actions=document.createElement("div");actions.className="actions";for(const [label,fn] of [["Скачать CSV",()=>save(item.filename,item.csv)],["Скачать Manifest",()=>save(item.filename.replace(".csv","-manifest.json"),JSON.stringify(item.manifest,null,2),"application/json")]]){const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);actions.append(b);}node.append(actions);$("resultList").append(node);
}
async function createShare(){ $("sharePanel").hidden=false;$("shareStatus").textContent="Передаём пять датасетов в хранилище…";$("retryShare").disabled=true;try{const res=await fetch(SHARE,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(sharePayload)});const data=await res.json();if(!res.ok||!data.ok)throw Error(data.error||"HTTP "+res.status);$("shareUrl").value=data.url;$("shareStatus").textContent="Общая ссылка создана. Хранение — 30 дней.";$("shareStatus").className="note good";}catch(e){$("shareStatus").textContent="Не удалось создать ссылку: "+e.message;$("shareStatus").className="note bad";}finally{$("retryShare").disabled=false;}}
$("copyShare").addEventListener("click",async()=>{const input=$("shareUrl");if(!input.value)return;try{await navigator.clipboard.writeText(input.value);$("shareStatus").textContent="Ссылка скопирована.";}catch{input.focus();input.select();$("shareStatus").textContent="Ссылка выделена для копирования.";}});$("retryShare").addEventListener("click",()=>{if(sharePayload)void createShare();});
$("start").addEventListener("click",async()=>{const button=$("start"),days=Number($("days").value);button.disabled=true;$("results").hidden=true;$("sharePanel").hidden=true;$("resultList").replaceChildren();$("progress").value=0;
 try{const end=Math.floor(Date.now()/3600000)*3600000,start=end-days*DAY,items=[];const specs=[["LAST_PRICE","15m"],["LAST_PRICE","1h"],["MARK_PRICE","15m"],["MARK_PRICE","1h"],["FUNDING_RATE","funding"]];
 const raw15={};let n=0;
 for(const [type,frameName] of specs){const datasetEnd=frameName==="1h"?Math.floor(Date.now()/3600000)*3600000:end,datasetStart=datasetEnd-days*DAY;$("status").textContent="Загрузка "+type+" "+frameName+"…";let data,rows,complete;
 if(frameName==="funding"){data=await funding(datasetStart,datasetEnd,p=>$("status").textContent="Funding · страница "+p);rows=data.rows;complete=data.duplicates===0&&data.out_of_range===0&&rows.length>0;}
 else{const frame=FRAMES.find(f=>f.name===frameName),sourceFrame=frameName==="1h"?FRAMES[0]:frame; if(frameName==="1h"){if(!raw15[type])throw Error("Отсутствует исходный 15m набор для проверки 1h");data=await candles(type,frame,datasetStart,datasetEnd,p=>$("status").textContent=type+" 1h · страница "+p);const aggregated=aggregate15m(raw15[type],type),byTime=new Map(aggregated.map(r=>[r.timestamp_ms,r]));let mismatches=0;for(const row of data.rows){const a=byTime.get(row.timestamp_ms);const mismatch=!a||a.aggregation_valid!=="true"||["open","high","low","close"].some(k=>!decimalEqual(a[k],row[k]))||(type==="LAST_PRICE"&&["base_volume","quote_volume"].some(k=>!decimalEqual(a[k],row[k])));row.aggregation_valid=String(!mismatch);if(mismatch){mismatches++;row.quality_status="invalid";}}data.aggregation_mismatches=mismatches;data.invalid+=mismatches;}else{data=await candles(type,sourceFrame,datasetStart,datasetEnd,p=>$("status").textContent=type+" 15m · страница "+p);raw15[type]=data;}rows=data.rows;complete=data.missing===0&&data.duplicates===0&&data.invalid===0&&data.out_of_range===0&&rows.length===data.expected;}
 const columns=frameName==="funding"?["timestamp","timestamp_ms","symbol","funding_rate","rate_valid"]:["timestamp","timestamp_ms","symbol","interval","price_type","open","high","low","close",...(type==="LAST_PRICE"?["base_volume","quote_volume"]:[]),...(frameName==="1h"?["aggregation_valid"]:[]),"ohlc_valid","quality_status"];
 const content="\uFEFF"+csv(columns,rows),manifest={schema_version:1,exchange:"Bybit",api_version:"V5",endpoint:frameName==="funding"?"/v5/market/funding/history":type==="MARK_PRICE"?"/v5/market/mark-price-kline":"/v5/market/kline",category:"linear",symbol:SYMBOL,price_type:type,interval:frameName==="funding"?null:frameName,range_semantics:"[start, end)",requested_start:utc(datasetStart),requested_end:utc(datasetEnd),retrieved_at:new Date().toISOString(),row_count:rows.length,quality:{expected:data.expected,received:rows.length,missing:data.missing,duplicates:data.duplicates,invalid:data.invalid,out_of_range:data.out_of_range,complete},...(frameName==="funding"?{observed_interval_hours:data.interval_hours}:{}),csv_sha256:await hash(content)};
 const item={key:SYMBOL+" "+type+" "+frameName,filename:SYMBOL+"_"+type.toLowerCase()+"_"+frameName+".csv",rows,csv:content,manifest,complete,expected:data.expected,duplicates:data.duplicates,out_of_range:data.out_of_range,invalid:data.invalid||0,missing:data.missing};
 items.push({filename:item.filename,symbol:SYMBOL,interval:frameName,price_type:type,expected:item.expected,received:rows.length,missing:item.missing,duplicates:item.duplicates,invalid_count:item.invalid,out_of_range:item.out_of_range,start:utc(datasetStart),end:utc(datasetEnd),csv:content,manifest});showResult(item);n++;$("progress").value=n/5*100;
 }
 const last=items.filter(x=>x.price_type==="LAST_PRICE"&&x.interval==="15m")[0],mark=items.filter(x=>x.price_type==="MARK_PRICE"&&x.interval==="15m")[0];
 const lts=last.csv.split("\r\n").slice(1).filter(Boolean).map(x=>x.split(",")[1]),mts=mark.csv.split("\r\n").slice(1).filter(Boolean).map(x=>x.split(",")[1]);const alignment=lts.length===mts.length&&lts.every((t,i)=>t===mts[i]);
 const bundleManifest={schema_version:1,symbol:SYMBOL,range:{start:utc(start),end:utc(end)},retrieved_at:new Date().toISOString(),last_mark_timestamp_alignment:alignment,datasets:items.map(x=>({price_type:x.price_type,interval:x.interval,manifest:x.manifest}))};
 const bundleManifestText=JSON.stringify(bundleManifest,null,2);
 const bundleFiles=buildBundleFiles(items,bundleManifestText);
 const archive=zipBundle(bundleFiles);
 const downloadBundle=document.createElement("button");downloadBundle.type="button";downloadBundle.className="primary";downloadBundle.textContent="Скачать весь Bundle одним ZIP-файлом";downloadBundle.addEventListener("click",()=>saveBinary("BTCUSDT_historical_bundle.zip",archive));$("resultList").prepend(downloadBundle);
 const bundleButton=document.createElement("button");bundleButton.type="button";bundleButton.textContent="Скачать общий Manifest пакета";bundleButton.addEventListener("click",()=>save("BTCUSDT_historical_bundle_manifest.json",bundleManifestText,"application/json"));$("resultList").prepend(bundleButton);
 sharePayload={schema_version:1,days,source:"Bybit V5 public linear market API",last_mark_timestamp_alignment:alignment,bundle_manifest:bundleManifest,datasets:items};
 $("results").hidden=false;$("status").textContent="Пять наборов загружены. Last/Mark 15m timestamp "+(alignment?"совпадают.":"НЕ совпадают.")+" Формируем общую ссылку…";await createShare();$("status").textContent="Загрузка завершена. Каждый CSV и Manifest доступны отдельно.";
 }catch(e){$("status").textContent="ОШИБКА: "+e.message+"\nНабор не считается полностью проверенным.";$("status").classList.add("bad");$("results").hidden=false;}finally{button.disabled=false;}
});

 const endpoint=type==="MARK_PRICE"?"mark-price-kline":"kline",map=new Map();let cursor=datasetEnd-1,previous=null,pages=0,dupes=0,out=0;
 while(cursor>=datasetStart){const list=await request(endpoint,{category:"linear",symbol:SYMBOL,interval:frame.api,start:String(datasetStart),end:String(cursor),limit:"1000"});pages++;onPage(pages);if(!list.length)break;let oldest=Infinity;
 for(const raw of list){const t=Number(raw?.[0]);if(Number.isSafeInteger(t))oldest=Math.min(oldest,t);if(!Number.isSafeInteger(t)||t<datasetStart||t>=datasetEnd){out++;continue;}if(map.has(t)){dupes++;continue;}
 const v=raw.slice(1,type==="MARK_PRICE"?5:7);if(v.length!==(type==="MARK_PRICE"?4:6))throw Error("Некорректная строка "+type);
 const [o,h,l,c]=v;const ok=v.every(isDecimalString)&&decimalCompare(o,"0")>0&&decimalCompare(h,o)>=0&&decimalCompare(h,c)>=0&&decimalCompare(l,o)<=0&&decimalCompare(l,c)<=0&&decimalCompare(h,l)>=0&&(type==="MARK_PRICE"||(decimalCompare(v[4],"0")>=0&&decimalCompare(v[5],"0")>=0));
 map.set(t,{timestamp:utc(t),timestamp_ms:t,symbol:SYMBOL,interval:frame.name,price_type:type,open:raw[1],high:raw[2],low:raw[3],close:raw[4],...(type==="LAST_PRICE"?{base_volume:raw[5],quote_volume:raw[6]}:{}),ohlc_valid:String(ok),quality_status:ok?"valid":"invalid",_valid:ok});
 }
 if(!Number.isFinite(oldest)||oldest<=datasetStart)break;if(previous!==null&&oldest>=previous)throw Error("Пагинация "+endpoint+" не движется назад");previous=oldest;cursor=oldest-1;if(cursor>=datasetStart)await sleep(220);
 }
 const rows=[...map.values()].sort((a,b)=>a.timestamp_ms-b.timestamp_ms),present=new Set(rows.map(r=>r.timestamp_ms)),expected=(datasetEnd-datasetStart)/frame.ms;let missing=0;for(let t=datasetStart;t<datasetEnd;t+=frame.ms)if(!present.has(t))missing++;
 return {rows,expected,missing,duplicates:dupes,out_of_range:out,pages,invalid:rows.filter(r=>!r._valid).length};
}
async function funding(datasetStart,datasetEnd,onPage){
 const map=new Map();let cursor=datasetEnd-1,previous=null,pages=0,duplicates=0,out=0;
 while(cursor>=datasetStart){const list=await request("funding/history",{category:"linear",symbol:SYMBOL,startTime:String(datasetStart),endTime:String(cursor),limit:"200"});pages++;onPage(pages);if(!list.length)break;let oldest=Infinity;
 for(const item of list){const t=Number(item?.fundingRateTimestamp);if(!Number.isSafeInteger(t)){out++;continue;}oldest=Math.min(oldest,t);if(t<datasetStart||t>=datasetEnd){out++;continue;}if(map.has(t)){duplicates++;continue;}const rate=Number(item.fundingRate);map.set(t,{timestamp:utc(t),timestamp_ms:t,symbol:SYMBOL,funding_rate:item.fundingRate,rate_valid:String(Number.isFinite(rate))});}
 if(!Number.isFinite(oldest)||oldest<=datasetStart)break;if(previous!==null&&oldest>=previous)throw Error("Пагинация funding/history не движется назад");previous=oldest;cursor=oldest-1;if(cursor>=datasetStart)await sleep(220);
 }
 const rows=[...map.values()].sort((a,b)=>a.timestamp_ms-b.timestamp_ms),intervals=rows.slice(1).map((r,i)=>(r.timestamp_ms-rows[i].timestamp_ms)/3600000);
 return {rows,expected:null,missing:null,duplicates,out_of_range:out,pages,interval_hours:intervals};
}
function aggregate15m(data,type){
 const map=new Map();for(const r of data.rows){const key=Math.floor(r.timestamp_ms/3600000)*3600000;if(!map.has(key))map.set(key,[]);map.get(key).push(r);}
 return [...map.entries()].sort((a,b)=>a[0]-b[0]).map(([t,rs])=>{const sorted=rs.sort((a,b)=>a.timestamp_ms-b.timestamp_ms),complete=sorted.length===4&&sorted.every((r,i)=>r.timestamp_ms===t+i*900000);const first=sorted[0],last=sorted.at(-1);return {timestamp:utc(t),timestamp_ms:t,symbol:SYMBOL,interval:"1h",price_type:type,open:first?.open??"",high:sorted.length?String(Math.max(...sorted.map(r=>Number(r.high)))):"",low:sorted.length?String(Math.min(...sorted.map(r=>Number(r.low)))):"",close:last?.close??"",...(type==="LAST_PRICE"?{base_volume:sorted.reduce((s,r)=>s+Number(r.base_volume),0),quote_volume:sorted.reduce((s,r)=>s+Number(r.quote_volume),0)}:{}),aggregation_valid:String(complete)};});
}
function showResult(item){
 const node=document.createElement("article");node.className="result";const title=document.createElement("h3");title.textContent=item.key;node.append(title);
 const quality=item.complete===null?"события: "+item.rows.length+" · дубли: "+item.duplicates+" · вне диапазона: "+item.out_of_range:"строк: "+item.rows.length+" · ожидалось: "+item.expected+" · пропусков: "+item.missing+" · дублей: "+item.duplicates+" · невалидных: "+item.invalid+" · вне диапазона: "+item.out_of_range;
 const note=document.createElement("p");note.className="note "+(item.complete===true?"good":"warn");note.textContent=quality+" · SHA-256: "+item.manifest.csv_sha256.slice(0,16)+"…";node.append(note);
 const details=document.createElement("details"),summary=document.createElement("summary");summary.textContent="Предпросмотр первых 10 строк";details.append(summary);const pre=document.createElement("pre");pre.className="preview";pre.textContent=item.rows.slice(0,10).map(r=>Object.values(r).slice(0,7).join(" · ")).join("\n")||"Нет данных";details.append(pre);node.append(details);
 const actions=document.createElement("div");actions.className="actions";for(const [label,fn] of [["Скачать CSV",()=>save(item.filename,item.csv)],["Скачать Manifest",()=>save(item.filename.replace(".csv","-manifest.json"),JSON.stringify(item.manifest,null,2),"application/json")]]){const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);actions.append(b);}node.append(actions);$("resultList").append(node);
}
async function createShare(){ $("sharePanel").hidden=false;$("shareStatus").textContent="Передаём пять датасетов в хранилище…";$("retryShare").disabled=true;try{const res=await fetch(SHARE,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(sharePayload)});const data=await res.json();if(!res.ok||!data.ok)throw Error(data.error||"HTTP "+res.status);$("shareUrl").value=data.url;$("shareStatus").textContent="Общая ссылка создана. Хранение — 30 дней.";$("shareStatus").className="note good";}catch(e){$("shareStatus").textContent="Не удалось создать ссылку: "+e.message;$("shareStatus").className="note bad";}finally{$("retryShare").disabled=false;}}
$("copyShare").addEventListener("click",async()=>{const input=$("shareUrl");if(!input.value)return;try{await navigator.clipboard.writeText(input.value);$("shareStatus").textContent="Ссылка скопирована.";}catch{input.focus();input.select();$("shareStatus").textContent="Ссылка выделена для копирования.";}});$("retryShare").addEventListener("click",()=>{if(sharePayload)void createShare();});
$("start").addEventListener("click",async()=>{const button=$("start"),days=Number($("days").value);button.disabled=true;$("results").hidden=true;$("sharePanel").hidden=true;$("resultList").replaceChildren();$("progress").value=0;
 try{const end=Math.floor(Date.now()/3600000)*3600000,start=end-days*DAY,items=[];const specs=[["LAST_PRICE","15m"],["LAST_PRICE","1h"],["MARK_PRICE","15m"],["MARK_PRICE","1h"],["FUNDING_RATE","funding"]];
 const raw15={};let n=0;
 for(const [type,frameName] of specs){const datasetEnd=frameName==="1h"?Math.floor(Date.now()/3600000)*3600000:end,datasetStart=datasetEnd-days*DAY;$("status").textContent="Загрузка "+type+" "+frameName+"…";let data,rows,complete;
 if(frameName==="funding"){data=await funding(datasetStart,datasetEnd,p=>$("status").textContent="Funding · страница "+p);rows=data.rows;complete=data.duplicates===0&&data.out_of_range===0&&rows.length>0;}
 else{const frame=FRAMES.find(f=>f.name===frameName),sourceFrame=frameName==="1h"?FRAMES[0]:frame; if(frameName==="1h"){if(!raw15[type])throw Error("Отсутствует исходный 15m набор для проверки 1h");data=await candles(type,frame,datasetStart,datasetEnd,p=>$("status").textContent=type+" 1h · страница "+p);const aggregated=aggregate15m(raw15[type],type),byTime=new Map(aggregated.map(r=>[r.timestamp_ms,r]));let mismatches=0;for(const row of data.rows){const a=byTime.get(row.timestamp_ms);const mismatch=!a||a.aggregation_valid!=="true"||["open","high","low","close"].some(k=>Math.abs(Number(a[k])-Number(row[k]))>1e-8)||(type==="LAST_PRICE"&&["base_volume","quote_volume"].some(k=>Math.abs(Number(a[k])-Number(row[k]))>1e-8));row.aggregation_valid=String(!mismatch);if(mismatch){mismatches++;row.quality_status="invalid";}}data.aggregation_mismatches=mismatches;data.invalid+=mismatches;}else{data=await candles(type,sourceFrame,datasetStart,datasetEnd,p=>$("status").textContent=type+" 15m · страница "+p);raw15[type]=data;}rows=data.rows;complete=data.missing===0&&data.duplicates===0&&data.invalid===0&&data.out_of_range===0&&rows.length===data.expected;}
 const columns=frameName==="funding"?["timestamp","timestamp_ms","symbol","funding_rate","rate_valid"]:["timestamp","timestamp_ms","symbol","interval","price_type","open","high","low","close",...(type==="LAST_PRICE"?["base_volume","quote_volume"]:[]),...(frameName==="1h"?["aggregation_valid"]:[]),"ohlc_valid","quality_status"];
 const content="\uFEFF"+csv(columns,rows),manifest={schema_version:1,exchange:"Bybit",api_version:"V5",endpoint:frameName==="funding"?"/v5/market/funding/history":type==="MARK_PRICE"?"/v5/market/mark-price-kline":"/v5/market/kline",category:"linear",symbol:SYMBOL,price_type:type,interval:frameName==="funding"?null:frameName,range_semantics:"[start, end)",requested_start:utc(datasetStart),requested_end:utc(datasetEnd),retrieved_at:new Date().toISOString(),row_count:rows.length,quality:{expected:data.expected,received:rows.length,missing:data.missing,duplicates:data.duplicates,invalid:data.invalid,out_of_range:data.out_of_range,complete},...(frameName==="funding"?{observed_interval_hours:data.interval_hours}:{}),csv_sha256:await hash(content)};
 const item={key:SYMBOL+" "+type+" "+frameName,filename:SYMBOL+"_"+type.toLowerCase()+"_"+frameName+".csv",rows,csv:content,manifest,complete,expected:data.expected,duplicates:data.duplicates,out_of_range:data.out_of_range,invalid:data.invalid||0,missing:data.missing};
 items.push({filename:item.filename,symbol:SYMBOL,interval:frameName,price_type:type,expected:item.expected,received:rows.length,missing:item.missing,duplicates:item.duplicates,invalid_count:item.invalid,out_of_range:item.out_of_range,start:utc(datasetStart),end:utc(datasetEnd),csv:content,manifest});showResult(item);n++;$("progress").value=n/5*100;
 }
 const last=items.filter(x=>x.price_type==="LAST_PRICE"&&x.interval==="15m")[0],mark=items.filter(x=>x.price_type==="MARK_PRICE"&&x.interval==="15m")[0];
 const lts=last.csv.split("\r\n").slice(1).filter(Boolean).map(x=>x.split(",")[1]),mts=mark.csv.split("\r\n").slice(1).filter(Boolean).map(x=>x.split(",")[1]);const alignment=lts.length===mts.length&&lts.every((t,i)=>t===mts[i]);
 const bundleManifest={schema_version:1,symbol:SYMBOL,range:{start:utc(start),end:utc(end)},retrieved_at:new Date().toISOString(),last_mark_timestamp_alignment:alignment,datasets:items.map(x=>({price_type:x.price_type,interval:x.interval,manifest:x.manifest}))};
 const bundleManifestText=JSON.stringify(bundleManifest,null,2);
 const bundleFiles=buildBundleFiles(items,bundleManifestText);
 const archive=zipBundle(bundleFiles);
 const downloadBundle=document.createElement("button");downloadBundle.type="button";downloadBundle.className="primary";downloadBundle.textContent="Скачать весь Bundle одним ZIP-файлом";downloadBundle.addEventListener("click",()=>saveBinary("BTCUSDT_historical_bundle.zip",archive));$("resultList").prepend(downloadBundle);
 const bundleButton=document.createElement("button");bundleButton.type="button";bundleButton.textContent="Скачать общий Manifest пакета";bundleButton.addEventListener("click",()=>save("BTCUSDT_historical_bundle_manifest.json",bundleManifestText,"application/json"));$("resultList").prepend(bundleButton);
 sharePayload={schema_version:1,days,source:"Bybit V5 public linear market API",last_mark_timestamp_alignment:alignment,bundle_manifest:bundleManifest,datasets:items};
 $("results").hidden=false;$("status").textContent="Пять наборов загружены. Last/Mark 15m timestamp "+(alignment?"совпадают.":"НЕ совпадают.")+" Формируем общую ссылку…";await createShare();$("status").textContent="Загрузка завершена. Каждый CSV и Manifest доступны отдельно.";
 }catch(e){$("status").textContent="ОШИБКА: "+e.message+"\nНабор не считается полностью проверенным.";$("status").classList.add("bad");$("results").hidden=false;}finally{button.disabled=false;}
});
