/* Version: 1.3.2 */
/* Updated: 2026-12-07 */
import { MARKET_DATA_CATALOG } from "../../domain/trading/market-data/catalog.js?v=1.0.1";
import {
 parseDecimal as parseDecimalExact,
 decimalCompare as decimalCompareExact,
 decimalSum as decimalSumExact,
 decimalEqual as decimalEqualExact,
 isDecimalString as isDecimalStringExact
} from "../../domain/trading/market-data/decimal.mjs?v=1.0.0";
import {
 normalizeBybitCandle,
 auditTimestampGrid
} from "../../domain/trading/market-data/quality.mjs?v=1.0.0";
import { buildDatasetManifest, buildBundleManifest } from "../../domain/trading/market-data/manifest.mjs?v=1.0.0";
const BASE=MARKET_DATA_CATALOG.exchanges.BYBIT.baseUrl+"/v5/market/";
const SYMBOL=MARKET_DATA_CATALOG.defaultSymbol, DAY=86400000;
const FRAMES=["15m","1h"].map(name=>{
 const interval=MARKET_DATA_CATALOG.candleIntervals.find(item=>item.id===name);
 return {name,api:interval.bybit,ms:interval.durationMs};
});
const AUXILIARY=[
 {type:"OPEN_INTEREST",label:MARKET_DATA_CATALOG.dataTypes.OPEN_INTEREST.label,endpoint:MARKET_DATA_CATALOG.dataTypes.OPEN_INTEREST.exchanges.BYBIT.endpoint,periodKey:"intervalTime",limit:200},
 {type:"LONG_SHORT_RATIO",label:MARKET_DATA_CATALOG.dataTypes.LONG_SHORT_RATIO.label,endpoint:MARKET_DATA_CATALOG.dataTypes.LONG_SHORT_RATIO.exchanges.BYBIT.endpoint,periodKey:"period",limit:500}
];
const $=id=>document.getElementById(id), sleep=ms=>new Promise(r=>setTimeout(r,ms));
function parseDateRange(startValue,endValue,now=Date.now()){
 const valid=value=>{if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const parsed=Date.parse(value+"T00:00:00.000Z");return Number.isFinite(parsed)&&new Date(parsed).toISOString().slice(0,10)===value;};
 if(!valid(startValue)||!valid(endValue))throw Error("Укажите корректные даты начала и окончания.");
 const start=Date.parse(startValue+"T00:00:00.000Z"),end=Date.parse(endValue+"T00:00:00.000Z")+DAY;
 if(start>=end)throw Error("Дата начала должна быть раньше даты окончания.");
 const date=new Date(now),today=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate());
 if(end>today)throw Error("Можно выгружать только полностью завершённые календарные дни UTC. Выберите дату окончания не позднее вчерашнего дня.");
 return {start,end};
}
const utc=ms=>new Date(ms).toISOString().replace(".000Z","Z");
function applyManifestContract(manifest,dataType,interval){
 // Event streams have no fixed candle grid; integrity does not prove complete historical coverage.
 const qualityComplete=typeof manifest.quality.complete==="boolean"
  ?manifest.quality.complete
  :false;
 const validated=buildDatasetManifest({
  exchange:"Bybit",marketType:"linear",symbol:SYMBOL,dataType,interval,
  endpoint:manifest.endpoint,start:manifest.requested_start,end:manifest.requested_end,
  retrievedAt:manifest.retrieved_at,rowCount:manifest.row_count,
  quality:{...manifest.quality,complete:qualityComplete},csvSha256:manifest.csv_sha256
 });
 Object.assign(manifest,validated);
}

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

function buildBundleFiles(items,snapshots,bundleManifestText){
 const files=[];
 for(const item of items){
  if(!item||typeof item.filename!=="string"||!item.filename.endsWith(".csv"))throw Error("У датасета отсутствует корректное имя CSV-файла");
  if(typeof item.csv!=="string"||!item.manifest)throw Error("Датасет не содержит CSV или Manifest: "+item.filename);
  files.push({name:item.filename,content:item.csv},{name:item.filename.replace(".csv","-manifest.json"),content:JSON.stringify(item.manifest,null,2)});
 }
 if(items.length<5||items.length>13)throw Error("Bundle должен содержать от пяти обязательных до 13 доступных датасетов");
 const required=new Set(["LAST_PRICE:15m","LAST_PRICE:1h","MARK_PRICE:15m","MARK_PRICE:1h","FUNDING_RATE:funding"]);
 const available=new Set(items.map(item=>item.price_type+":"+item.interval));
 for(const key of required)if(!available.has(key))throw Error("В Bundle отсутствует обязательный набор "+key);
 if(!snapshots?.instrumentMetadata||!snapshots?.riskLimit)throw Error("Для Bundle обязательны оба текущих снимка: Instrument Metadata и Risk Limit");
 files.push({name:"instrument-metadata.json",content:snapshots.instrumentMetadata.content},{name:"risk-limit.json",content:snapshots.riskLimit.content},{name:"BTCUSDT_historical_bundle_manifest.json",content:bundleManifestText});
 return files;
}

async function requestPayload(endpoint,params){
 const url=BASE+endpoint+"?"+new URLSearchParams(params);
 for(let n=0;n<4;n++){let res;try{res=await fetch(url,{cache:"no-store"});}catch(e){throw Error("Сетевая/CORS ошибка при запросе "+endpoint+": "+e.message);}
 if((res.status===429||res.status>=500)&&n<3){await sleep(600*(n+1));continue;}
 if(!res.ok){const body=(await res.text()).slice(0,220);throw Error("Bybit HTTP "+res.status+" ("+endpoint+"): "+body);}
 const data=await res.json();if(data.retCode!==0)throw Error("Bybit retCode "+data.retCode+" ("+endpoint+"): "+data.retMsg);
 if(!Array.isArray(data.result?.list))throw Error("Неожиданный формат Bybit ("+endpoint+")");return data;
 }throw Error("Превышено число повторных запросов к "+endpoint);
}
async function request(endpoint,params){return (await requestPayload(endpoint,params)).result.list;}
async function currentSnapshot(endpoint,baseParams,label){
 const retrievedAt=new Date().toISOString(),pages=[];let cursor="";
 do{
  const params={...baseParams};if(cursor)params.cursor=cursor;
  const payload=await requestPayload(endpoint,params);pages.push(payload);
  const next=payload.result?.nextPageCursor||"";
  if(next&&next===cursor)throw Error("Пагинация "+label+" повторила cursor");
  cursor=next;
 }while(cursor);
 const snapshot={schema_version:1,snapshot_type:"current_at_retrieval",historical_values_for_requested_range:false,requested_range_is_not_supported_by_endpoint:true,warning:"Это текущий снимок на время получения. Он не подтверждает значения параметров на исторические даты выбранного диапазона.",exchange:"Bybit",api_version:"V5",endpoint:"/v5/market/"+endpoint,category:"linear",symbol:SYMBOL,retrieved_at:retrievedAt,pages};
 const content=JSON.stringify(snapshot,null,2);
 return {content,sha256:await hash(content),retrieved_at:retrievedAt,endpoint:snapshot.endpoint};
}
async function loadCurrentSnapshots(onStatus){
 onStatus("Получение текущего Instrument Metadata…");
 const instrumentMetadata=await currentSnapshot("instruments-info",{category:"linear",symbol:SYMBOL,limit:"1000"},"Instrument Metadata");
 const metadataRows=JSON.parse(instrumentMetadata.content).pages.flatMap(page=>page.result.list||[]);
 if(!metadataRows.some(row=>row.symbol===SYMBOL))throw Error("Bybit не вернул Instrument Metadata для "+SYMBOL);
 onStatus("Получение текущих Risk Limit tiers…");
 const riskLimit=await currentSnapshot("risk-limit",{category:"linear",symbol:SYMBOL},"Risk Limit");
 const riskRows=JSON.parse(riskLimit.content).pages.flatMap(page=>page.result.list||[]);
 if(!riskRows.length||riskRows.some(row=>row.symbol!==SYMBOL))throw Error("Bybit не вернул корректные Risk Limit tiers для "+SYMBOL);
 return {instrumentMetadata,riskLimit};
}
function parseDecimal(value){return parseDecimalExact(value);}
function decimalCompare(left,right){return decimalCompareExact(left,right);}
function decimalSum(values){return decimalSumExact(values);}
function decimalEqual(left,right){return decimalEqualExact(left,right);}
function isDecimalString(value){return isDecimalStringExact(value);}

async function candles(type,frame,datasetStart,datasetEnd,onPage){
 const endpoint=type==="MARK_PRICE"?"mark-price-kline":type==="INDEX_PRICE"?"index-price-kline":type==="PREMIUM_INDEX_PRICE"?"premium-index-price-kline":"kline",map=new Map();let cursor=datasetEnd-1,previous=null,pages=0,dupes=0,out=0;
 while(cursor>=datasetStart){const list=await request(endpoint,{category:"linear",symbol:SYMBOL,interval:frame.api,start:String(datasetStart),end:String(cursor),limit:"1000"});pages++;onPage(pages);if(!list.length)break;let oldest=Infinity;
 for(const raw of list){const t=Number(raw?.[0]);if(Number.isSafeInteger(t))oldest=Math.min(oldest,t);if(!Number.isSafeInteger(t)||t<datasetStart||t>=datasetEnd){out++;continue;}if(map.has(t)){dupes++;continue;}
 const normalized=normalizeBybitCandle(raw,{symbol:SYMBOL,interval:frame.name,dataType:type});
 map.set(t,{...normalized,price_type:type,_valid:normalized.quality_status==="valid"});
 }
 if(!Number.isFinite(oldest)||oldest<=datasetStart)break;if(previous!==null&&oldest>=previous)throw Error("Пагинация "+endpoint+" не движется назад");previous=oldest;cursor=oldest-1;if(cursor>=datasetStart)await sleep(220);
 }
 const rows=[...map.values()].sort((a,b)=>a.timestamp_ms-b.timestamp_ms),expected=(datasetEnd-datasetStart)/frame.ms;
 const grid=auditTimestampGrid(rows.map(row=>row.timestamp_ms),{startMs:datasetStart,endMs:datasetEnd,stepMs:frame.ms});
 return {rows,expected,missing:grid.missing,grid_audit:grid,duplicates:dupes,out_of_range:out,pages,invalid:rows.filter(r=>!r._valid).length};
}
async function funding(datasetStart,datasetEnd,onPage){
 const map=new Map();let cursor=datasetEnd-1,previous=null,pages=0,duplicates=0,out=0,invalid=0;
 while(cursor>=datasetStart){const list=await request("funding/history",{category:"linear",symbol:SYMBOL,startTime:String(datasetStart),endTime:String(cursor),limit:"200"});pages++;onPage(pages);if(!list.length)break;let oldest=Infinity;
 for(const item of list){const t=Number(item?.fundingRateTimestamp);if(!Number.isSafeInteger(t)){out++;continue;}oldest=Math.min(oldest,t);if(t<datasetStart||t>=datasetEnd){out++;continue;}if(map.has(t)){duplicates++;continue;}const valid=isDecimalString(item.fundingRate);if(!valid)invalid++;map.set(t,{timestamp:utc(t),timestamp_ms:t,symbol:SYMBOL,funding_rate:item.fundingRate,rate_valid:String(valid)});}
 if(!Number.isFinite(oldest)||oldest<=datasetStart)break;if(previous!==null&&oldest>=previous)throw Error("Пагинация funding/history не движется назад");previous=oldest;cursor=oldest-1;if(cursor>=datasetStart)await sleep(220);
 }
 const rows=[...map.values()].sort((a,b)=>a.timestamp_ms-b.timestamp_ms),intervals=rows.slice(1).map((r,i)=>(r.timestamp_ms-rows[i].timestamp_ms)/3600000);
 return {rows,expected:null,missing:null,duplicates,out_of_range:out,invalid,pages,interval_hours:intervals};
}
async function auxiliarySeries(kind,frame,start,end,onPage){
 const cfg=AUXILIARY.find(x=>x.type===kind);if(!cfg)throw Error("Неизвестный источник "+kind);
 const map=new Map(),seen=new Set();let cursor="",pages=0,duplicates=0,out=0,invalid=0;
 do{
  const params={category:"linear",symbol:SYMBOL,[cfg.periodKey]:frame.name==="15m"?"15min":"1h",startTime:String(start),endTime:String(end-1),limit:String(cfg.limit)};
  if(cursor)params.cursor=cursor;
  const payload=await requestPayload(cfg.endpoint,params);pages++;onPage(pages);
  for(const item of payload.result.list){
   const t=Number(item?.timestamp);if(!Number.isSafeInteger(t)){out++;continue;}if(t<start||t>=end){out++;continue;}if(map.has(t)){duplicates++;continue;}
   const ok=kind==="OPEN_INTEREST"
    ?isDecimalString(item.openInterest)&&isDecimalString(item.singleOpenInterest)&&decimalCompare(item.openInterest,"0")>=0&&decimalCompare(item.singleOpenInterest,"0")>=0
    :isDecimalString(item.buyRatio)&&isDecimalString(item.sellRatio)&&decimalCompare(item.buyRatio,"0")>=0&&decimalCompare(item.buyRatio,"1")<=0&&decimalCompare(item.sellRatio,"0")>=0&&decimalCompare(item.sellRatio,"1")<=0;
   if(!ok)invalid++;
   map.set(t,kind==="OPEN_INTEREST"?{timestamp:utc(t),timestamp_ms:t,symbol:SYMBOL,interval:frame.name,open_interest:item.openInterest,single_open_interest:item.singleOpenInterest,quality_status:ok?"valid":"invalid"}:{timestamp:utc(t),timestamp_ms:t,symbol:SYMBOL,interval:frame.name,buy_ratio:item.buyRatio,sell_ratio:item.sellRatio,quality_status:ok?"valid":"invalid"});
  }
  const next=payload.result?.nextPageCursor||"";if(next&&seen.has(next))throw Error("Пагинация "+cfg.endpoint+" повторила cursor");if(next)seen.add(next);cursor=next;if(cursor)await sleep(220);if(pages>10000)throw Error("Защитный предел страниц "+cfg.endpoint);
 }while(cursor);
 const rows=[...map.values()].sort((a,b)=>a.timestamp_ms-b.timestamp_ms),expected=(end-start)/frame.ms,present=new Set(rows.map(x=>x.timestamp_ms));let missing=0;
 for(let t=start;t<end;t+=frame.ms)if(!present.has(t))missing++;
 return {rows,expected,missing,duplicates,out_of_range:out,pages,invalid};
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
 const quality=item.complete===null?"события: "+item.rows.length+" · невалидных: "+item.invalid+" · дубли: "+item.duplicates+" · вне диапазона: "+item.out_of_range:"строк: "+item.rows.length+" · ожидалось: "+item.expected+" · пропусков: "+item.missing+" · дублей: "+item.duplicates+" · невалидных: "+item.invalid+" · вне диапазона: "+item.out_of_range;
 const note=document.createElement("p");note.className="note "+(item.complete===true?"good":"warn");note.textContent=quality+" · SHA-256: "+item.manifest.csv_sha256.slice(0,16)+"…";node.append(note);
 const details=document.createElement("details"),summary=document.createElement("summary");summary.textContent="Предпросмотр первых 10 строк";details.append(summary);const pre=document.createElement("pre");pre.className="preview";pre.textContent=item.rows.slice(0,10).map(r=>Object.values(r).slice(0,7).join(" · ")).join("\n")||"Нет данных";details.append(pre);node.append(details);
 const actions=document.createElement("div");actions.className="actions";for(const [label,fn] of [["Скачать CSV",()=>save(item.filename,item.csv)],["Скачать Manifest",()=>save(item.filename.replace(".csv","-manifest.json"),JSON.stringify(item.manifest,null,2),"application/json")]]){const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);actions.append(b);}node.append(actions);$("resultList").append(node);
}
function initializeDateInputs(){
 const now=new Date(),today=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate());
 const yesterday=new Date(today-DAY).toISOString().slice(0,10),startDate=new Date(today-365*DAY).toISOString().slice(0,10);
 $("startDate").value=startDate;$("endDate").value=yesterday;$("startDate").max=yesterday;$("endDate").max=yesterday;
}
initializeDateInputs();
$("start").addEventListener("click",async()=>{const button=$("start");let range;try{range=parseDateRange($("startDate").value,$("endDate").value);}catch(e){$("status").textContent="ОШИБКА: "+e.message;$("status").classList.add("bad");$("results").hidden=false;return;}button.disabled=true;$("results").hidden=true;$("resultList").replaceChildren();$("progress").value=0;
 try{const {start,end}=range,items=[],optionalFailures=[];const specs=[["LAST_PRICE","15m",false],["LAST_PRICE","1h",false],["MARK_PRICE","15m",false],["MARK_PRICE","1h",false],["FUNDING_RATE","funding",false],["INDEX_PRICE","15m",true],["INDEX_PRICE","1h",true],["PREMIUM_INDEX_PRICE","15m",true],["PREMIUM_INDEX_PRICE","1h",true]];
 const raw15={};let n=0;
 for(const [type,frameName,optional] of specs){try{const datasetStart=start,datasetEnd=end;$("status").textContent="Загрузка "+type+" "+frameName+"…";let data,rows,complete;
 if(frameName==="funding"){data=await funding(datasetStart,datasetEnd,p=>$("status").textContent="Funding · страница "+p);rows=data.rows;complete=null;}
 else{const frame=FRAMES.find(f=>f.name===frameName),sourceFrame=frameName==="1h"?FRAMES[0]:frame; if(frameName==="1h"){if(!raw15[type])throw Error("Отсутствует исходный 15m набор для проверки 1h");data=await candles(type,frame,datasetStart,datasetEnd,p=>$("status").textContent=type+" 1h · страница "+p);const aggregated=aggregate15m(raw15[type],type),byTime=new Map(aggregated.map(r=>[r.timestamp_ms,r]));let mismatches=0;for(const row of data.rows){const a=byTime.get(row.timestamp_ms);const mismatch=!a||a.aggregation_valid!=="true"||["open","high","low","close"].some(k=>!decimalEqual(a[k],row[k]))||(type==="LAST_PRICE"&&["base_volume","quote_volume"].some(k=>!decimalEqual(a[k],row[k])));row.aggregation_valid=String(!mismatch);if(mismatch){mismatches++;row.quality_status="invalid";}}data.aggregation_mismatches=mismatches;data.invalid+=mismatches;}else{data=await candles(type,sourceFrame,datasetStart,datasetEnd,p=>$("status").textContent=type+" 15m · страница "+p);raw15[type]=data;}rows=data.rows;complete=data.missing===0&&data.duplicates===0&&data.invalid===0&&data.out_of_range===0&&rows.length===data.expected;}
 const columns=frameName==="funding"?["timestamp","timestamp_ms","symbol","funding_rate","rate_valid"]:["timestamp","timestamp_ms","symbol","interval","price_type","open","high","low","close",...(type==="LAST_PRICE"?["base_volume","quote_volume"]:[]),...(frameName==="1h"?["aggregation_valid"]:[]),"ohlc_valid","quality_status"];
 const content="\uFEFF"+csv(columns,rows),manifest={schema_version:1,exchange:"Bybit",api_version:"V5",endpoint:frameName==="funding"?"/v5/market/funding/history":type==="MARK_PRICE"?"/v5/market/mark-price-kline":type==="INDEX_PRICE"?"/v5/market/index-price-kline":type==="PREMIUM_INDEX_PRICE"?"/v5/market/premium-index-price-kline":"/v5/market/kline",category:"linear",symbol:SYMBOL,price_type:type,interval:frameName==="funding"?null:frameName,range_semantics:"[start, end)",requested_start:utc(datasetStart),requested_end:utc(datasetEnd),retrieved_at:new Date().toISOString(),row_count:rows.length,quality:{expected:data.expected,received:rows.length,missing:data.missing,duplicates:data.duplicates,invalid:data.invalid,out_of_range:data.out_of_range,complete,integrity_valid:frameName==="funding"?(data.duplicates===0&&data.out_of_range===0&&data.invalid===0):undefined},...(frameName==="funding"?{observed_interval_hours:data.interval_hours}:{}),csv_sha256:await hash(content)};
 applyManifestContract(manifest,type,frameName==="funding"?null:frameName);const item={key:SYMBOL+" "+type+" "+frameName,filename:SYMBOL+"_"+type.toLowerCase()+"_"+frameName+".csv",rows,csv:content,manifest,complete,expected:data.expected,duplicates:data.duplicates,out_of_range:data.out_of_range,invalid:data.invalid||0,missing:data.missing};
 items.push({filename:item.filename,symbol:SYMBOL,interval:frameName,price_type:type,expected:item.expected,received:rows.length,missing:item.missing,duplicates:item.duplicates,invalid_count:item.invalid,out_of_range:item.out_of_range,start:utc(datasetStart),end:utc(datasetEnd),csv:content,manifest});showResult(item);n++;$("progress").value=n/13*100;
 }catch(error){if(!optional)throw error;optionalFailures.push({source:type,interval:frameName,error:error.message});n++;$("progress").value=n/13*100;}}
 for(const cfg of AUXILIARY){for(const frame of FRAMES){try{
  $("status").textContent="Загрузка "+cfg.label+" "+frame.name+"…";
  const data=await auxiliarySeries(cfg.type,frame,start,end,p=>$("status").textContent=cfg.label+" "+frame.name+" · страница "+p);
  const complete=data.missing===0&&data.duplicates===0&&data.invalid===0&&data.out_of_range===0&&data.rows.length===data.expected;
  const columns=cfg.type==="OPEN_INTEREST"?["timestamp","timestamp_ms","symbol","interval","open_interest","single_open_interest","quality_status"]:["timestamp","timestamp_ms","symbol","interval","buy_ratio","sell_ratio","quality_status"];
  const content="\uFEFF"+csv(columns,data.rows),manifest={schema_version:1,exchange:"Bybit",api_version:"V5",endpoint:"/v5/market/"+cfg.endpoint,category:"linear",symbol:SYMBOL,source_type:cfg.type,interval:frame.name,range_semantics:"[start, end)",requested_start:utc(start),requested_end:utc(end),retrieved_at:new Date().toISOString(),row_count:data.rows.length,quality:{expected:data.expected,received:data.rows.length,missing:data.missing,duplicates:data.duplicates,invalid:data.invalid,out_of_range:data.out_of_range,complete},csv_sha256:await hash(content)};
  applyManifestContract(manifest,cfg.type,frame.name);const item={key:SYMBOL+" "+cfg.label+" "+frame.name,filename:SYMBOL+"_"+cfg.type.toLowerCase()+"_"+frame.name+".csv",rows:data.rows,csv:content,manifest,complete,expected:data.expected,duplicates:data.duplicates,out_of_range:data.out_of_range,invalid:data.invalid,missing:data.missing};
  items.push({filename:item.filename,symbol:SYMBOL,interval:frame.name,price_type:cfg.type,expected:item.expected,received:data.rows.length,missing:data.missing,duplicates:data.duplicates,invalid_count:data.invalid,out_of_range:data.out_of_range,start:utc(start),end:utc(end),csv:content,manifest});
  showResult(item);n++;$("progress").value=n/13*100;
 }catch(error){optionalFailures.push({source:cfg.type,interval:frame.name,error:error.message});n++;$("progress").value=n/13*100;}}}

 const last=items.filter(x=>x.price_type==="LAST_PRICE"&&x.interval==="15m")[0],mark=items.filter(x=>x.price_type==="MARK_PRICE"&&x.interval==="15m")[0];
 const timestamps=item=>item.csv.split("\r\n").slice(1).filter(Boolean).map(x=>x.split(",")[1]);const lts=timestamps(last),mts=timestamps(mark);const alignment=lts.length===mts.length&&lts.every((t,i)=>t===mts[i]);const timestampAlignment={last_mark:alignment};for(const type of ["INDEX_PRICE","PREMIUM_INDEX_PRICE"]){const candidate=items.find(x=>x.price_type===type&&x.interval==="15m");const ts=candidate?timestamps(candidate):[];timestampAlignment["last_"+type.toLowerCase()]=candidate?lts.length===ts.length&&lts.every((t,i)=>t===ts[i]):null;}
 const snapshots=await loadCurrentSnapshots(message=>$("status").textContent=message);
 const payloadFiles=[];
 for(const item of items)payloadFiles.push({name:item.filename,content:item.csv},{name:item.filename.replace(".csv","-manifest.json"),content:JSON.stringify(item.manifest,null,2)});
 payloadFiles.push({name:"instrument-metadata.json",content:snapshots.instrumentMetadata.content},{name:"risk-limit.json",content:snapshots.riskLimit.content});
 const bundleManifest={schema_version:3,symbol:SYMBOL,range:{start:utc(start),end:utc(end),semantics:"[start,end)",end_date_selection:"inclusive UTC calendar date; stored end is exclusive"},retrieved_at:new Date().toISOString(),last_mark_timestamp_alignment:alignment,timestamp_alignment:timestampAlignment,optional_failures:optionalFailures,datasets:items.map(x=>({price_type:x.price_type,interval:x.interval,manifest:x.manifest})),snapshots:{
  instrument_metadata:{filename:"instrument-metadata.json",snapshot_type:"current_at_retrieval",retrieved_at:snapshots.instrumentMetadata.retrieved_at,endpoint:snapshots.instrumentMetadata.endpoint,sha256:snapshots.instrumentMetadata.sha256,historical_values_for_requested_range:false},
  risk_limit:{filename:"risk-limit.json",snapshot_type:"current_at_retrieval",retrieved_at:snapshots.riskLimit.retrieved_at,endpoint:snapshots.riskLimit.endpoint,sha256:snapshots.riskLimit.sha256,historical_values_for_requested_range:false}
 },files:await Promise.all(payloadFiles.map(async file=>({filename:file.name,sha256:await hash(file.content)})))};
 const bundleIndex=buildBundleManifest({
  retrievedAt:bundleManifest.retrieved_at,
  datasets:items.map(item=>item.manifest),
  snapshots:[snapshots.instrumentMetadata,snapshots.riskLimit].map(snapshot=>({endpoint:snapshot.endpoint,retrieved_at:snapshot.retrieved_at,sha256:snapshot.sha256})),
  failures:optionalFailures
 });
 bundleManifest.dataset_count=bundleIndex.dataset_count;
 bundleManifest.failures=bundleIndex.failures;
 const bundleManifestText=JSON.stringify(bundleManifest,null,2);
 const bundleFiles=buildBundleFiles(items,snapshots,bundleManifestText);
 const archive=zipBundle(bundleFiles);
 const downloadBundle=document.createElement("button");downloadBundle.type="button";downloadBundle.className="primary";downloadBundle.textContent="Скачать весь Bundle одним ZIP-файлом";downloadBundle.addEventListener("click",()=>saveBinary("BTCUSDT_historical_bundle.zip",archive));$("resultList").prepend(downloadBundle);
 $("results").hidden=false;$("status").textContent="Загружено наборов: "+items.length+". Last/Mark 15m timestamp "+(alignment?"совпадают.":"НЕ совпадают.")+(optionalFailures.length?" Опциональные источники не загружены: "+optionalFailures.map(x=>x.source+" "+x.interval).join(", ")+".":"")+" Добавлены текущие снимки Instrument Metadata и Risk Limit (не исторические значения). ZIP и отдельные CSV/Manifest готовы.";
 }catch(e){$("status").textContent="ОШИБКА: "+e.message+"\nНабор не считается полностью проверенным.";$("status").classList.add("bad");$("results").hidden=false;}finally{button.disabled=false;}
});
