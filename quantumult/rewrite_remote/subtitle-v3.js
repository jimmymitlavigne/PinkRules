/* V3 copied from working V2.3; optional Emby runtime-aware ordering. SenPlayer custom subtitle adapter for Quantumult X (script-echo-response).
 * Search & detail use ASSRT-compatible JSON. Upstream: Xunlei.
 * Only for subtitles you are authorized to access.
 */
const API = 'https://api-shoulei-ssl.xunlei.com/oracle/subtitle';
const CACHE = 'senplayer.custom.subtitle.v3';
const TTL = 24 * 60 * 60 * 1000;
const BASE = 970000000, RANGE = 10000000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
const ALLOWED = ['srt','ass','ssa','vtt'];
const url = $request.url;
function param(name) {
  const m = url.match(new RegExp('[?&]' + name + '=([^&#]*)'));
  if (!m) return '';
  try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (_) { return ''; }
}
function codeOf(s) {
  const fc = s.match(/^FC2[-_ ]*(?:PPV[-_ ]*)?(\d{5,8})(?!\d)/i);
  if (fc) return 'FC2-PPV-' + fc[1];
  const m = s.match(/^([a-z]{2,8})[-_](\d{2,6})(?!\d)/i);
  if (!m) return '';
  if (/^(?:hd|fhd|uhd|sd|avc|hevc|aac|web|rip|part|cd|disc|dvd|fps|bit|chs|cht|srt|ass|ssa|vtt|hhd|ppv)$/i.test(m[1])) return '';
  return m[1].toUpperCase() + '-' + String(Number(m[2])).padStart(3, '0');
}
function reply(obj) {
  $done({status:'HTTP/1.1 200 OK',headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'},body:JSON.stringify(obj)});
}
function pack(action, subs, keyword) {
  const sub = {result:'succeed',action:action,subs:subs};
  if (action === 'search') sub.keyword = keyword;
  return {status:0,sub:sub};
}
function cacheRead() {
  try {
    const c = JSON.parse($prefs.valueForKey(CACHE) || '{}');
    Object.keys(c).forEach(k => {if (!c[k] || Date.now()-c[k].at > TTL) delete c[k];});
    return c;
  } catch (_) { return {}; }
}
function cacheSave(c) {
  if (!$prefs.setValueForKey(JSON.stringify(c),CACHE)) throw new Error('cache write failed');
}
function key(s) {return String(s || '').toLowerCase().replace(/[^a-z0-9]/g,'');}
function extOf(x) {return String(x.ext || String(x.name || '').split('.').pop()).toLowerCase().replace(/^\./,'');}
function rank(code,x,ext) {
  const n = key(code), stem = key(String(x.name || '').replace(/\.[^.]+$/,''));
  let v = ext === 'srt' ? 100 : 60;
  if (stem === n) v += 300;
  else if (stem.startsWith(n)) v += 220;
  else if (stem.includes(n)) v += 180;
  else if (stem === code.replace(/\D/g,'')) v += 40;
  if (/(^|[_\-\s.])part\s*\d+($|[_\-\s.])/i.test(x.name || '')) v -= 120;
  if (/(^|[_\-\s.])sample($|[_\-\s.])/i.test(x.name || '')) v -= 120;
  v += Math.min(60, Math.floor(validDuration(Number(x.duration)||0)/600000));
  v += Math.min(100, Math.max(0, Number(x.score)||0));
  return v;
}
async function search(code) {
  const r = await $task.fetch({url:API+'?gcid=&cid=&name='+encodeURIComponent(code),headers:{'User-Agent':UA,'Accept':'application/json,text/plain,*/*'},opts:{timeout:8}});
  if (Number(r.statusCode)!==200) throw new Error('upstream HTTP '+r.statusCode);
  const p = JSON.parse(r.body);
  if (Number(p.code)!==0 || !Array.isArray(p.data)) throw new Error('upstream invalid response');
  const seen = new Set(), list=[];
  p.data.forEach((x,i)=>{
    if (!x || typeof x !== 'object') return;
    const ext=extOf(x), link=String(x.url||'').trim();
    if (!ALLOWED.includes(ext) || !/^https?:\/\//i.test(link) || seen.has(link)) return;
    seen.add(link);
    let name=String(x.name||code+'.'+ext).split(/[\\/]/).pop();
    if (!name.toLowerCase().endsWith('.'+ext)) name+='.'+ext;
    list.push({code:code,name:name,ext:ext,url:link,duration:Number(x.duration)||0,score:rank(code,x,ext),size:Number(x.size)||0,order:i,languages:Array.isArray(x.languages)?x.languages.map(String):[],mt:Number(x.mt)||0});
  });
  console.log('[Subtitle V3] upstream='+p.data.length+' accepted='+list.length);
  if (!list.length) return list;
  // Never discard candidates: matching affects ordering only.
  const exact = list.filter(x=>isExact(code,x));
  const other = list.filter(x=>!isExact(code,x));
  function sorted(group) {
    group.sort((a,b)=>b.score-a.score || a.order-b.order);
    if (group.length) {
      const longest=group.reduce((a,b)=>validDuration(b.duration)>validDuration(a.duration)?b:a);
      if(validDuration(longest.duration)>0){group.splice(group.indexOf(longest),1);group.unshift(longest);}
    }
    return group;
  }
  return sorted(exact).concat(sorted(other));
}
const RUNTIME_CACHE='senplayer.video.runtime.v3';
const RUNTIME_TTL=2*60*60*1000;
function runtimeRead(){
  try{
    const now=Date.now(), c=JSON.parse($prefs.valueForKey(RUNTIME_CACHE)||'{}');
    if(!c||typeof c!=='object'||Array.isArray(c))return {};
    for(const code of Object.keys(c)){
      const rec=c[code];
      if(!rec||typeof rec!=='object'||!rec.sources||typeof rec.sources!=='object'){delete c[code];continue;}
      for(const id of Object.keys(rec.sources)){
        const x=rec.sources[id];
        if(!x||!Number.isFinite(x.at)||now-x.at>RUNTIME_TTL||x.at>now+60000||!Number.isFinite(x.ms)||x.ms<=0||x.ms>86400000)delete rec.sources[id];
      }
      if(!Number.isFinite(rec.ambiguousAt)||now-rec.ambiguousAt>RUNTIME_TTL)delete rec.ambiguousAt;
      if(!Object.keys(rec.sources).length&&!rec.ambiguousAt)delete c[code];
    }
    return c;
  }catch(_){return {};}
}
function applyRuntime(code,list){
  // Only move one item after V2 sorting; no changes to upstream query or accepted candidates.
  try{
    const rec=runtimeRead()[code];
    if(!rec||rec.ambiguousAt)return list;
    const values=Object.keys(rec.sources).map(k=>rec.sources[k].ms);
    if(!values.length||values.some(v=>v!==values[0]))return list;
    const ms=values[0];
    let best=-1, gap=Infinity;
    for(let i=0;i<list.length;i++){
      const x=list[i], d=validDuration(x.duration);
      if(!d||!isExact(code,x))continue;
      const diff=Math.abs(d-ms);
      if(diff<gap){best=i;gap=diff;}
    }
    if(best<0)return list;
    for(const x of list)if(validDuration(x.duration))x.videoGapMs=Math.abs(x.duration-ms);
    const picked=list.splice(best,1)[0];list.unshift(picked);
    console.log('[Subtitle V3] '+code+' runtime='+ms+'ms closest gap='+gap+'ms');
  }catch(e){console.log('[Subtitle V3] runtime unavailable; use V2 order');}
  return list;
}
function validDuration(d){return Number.isFinite(d)&&d>0&&d<=86400000?d:0;}
function isExact(code,x){
  if(x.mt===2)return true;
  const n=key(code), s=key(String(x.name||'').replace(/\.[^.]+$/,''));
  return !!n&&s.indexOf(n)>=0;
}
function formatVideoGap(ms){
  if(!Number.isFinite(ms)||ms<0)return '';
  if(ms===0)return '时长一致';
  const total=Math.round(ms/1000);
  if(total===0)return '相差不足 1 秒';
  const h=Math.floor(total/3600), m=Math.floor(total%3600/60), s=total%60;
  const parts=[];
  if(h)parts.push(h+' 小时');
  if(m)parts.push(m+(s||h?' 分':' 分钟'));
  if(s)parts.push(s+' 秒');
  return '相差 '+parts.join(' ');
}
function displayInfo(x){
  const raw=(x.languages||[]).join(' ');
  const tags=[];
  if(/简体|简中|中文字幕|zh-cn|chs/i.test(raw+' '+x.name))tags.push('简体');
  if(/繁体|繁中|zh-tw|cht/i.test(raw+' '+x.name))tags.push('繁体');
  if(/英语|英文|english|(?:^|\s)en(?:\s|$)/i.test(raw))tags.push('英语');
  if(/日语|日文|japanese|(?:^|\s)ja(?:\s|$)/i.test(raw))tags.push('日语');
  if(/韩语|韩文|korean|(?:^|\s)ko(?:\s|$)/i.test(raw))tags.push('韩语');
  const d=validDuration(x.duration);
  if(d){const sec=Math.floor(d/1000);tags.push([Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>('0'+n).slice(-2)).join(':'));}
  const gapText=formatVideoGap(x.videoGapMs);
  if(gapText)tags.push(gapText);
  return tags.length?' · '+tags.join(' / '):'';
}
function fingerprint(x){return JSON.stringify([x.code,x.name,x.ext,x.duration,x.order]);}
function alloc(c,x) {
  const f=fingerprint(x); let h=2166136261;
  for (let i=0;i<f.length;i++) h=Math.imul(h^f.charCodeAt(i),16777619);
  let id=BASE+((h>>>0)%RANGE);
  while(c[id] && fingerprint(c[id])!==f) id=BASE+((id-BASE+1)%RANGE);
  c[id]=Object.assign({},x,{at:Date.now()});
  return id;
}
function lang(name) {
  if (/(?:简体|简中|中文字幕|(?:^|[. _-])(?:chs|zh-cn|sc)(?:[. _-]|$))/i.test(name)) return {desc:'简体中文',langlist:{langchs:true}};
  if (/(?:繁体|繁中|(?:^|[. _-])(?:cht|zh-tw|tc)(?:[. _-]|$))/i.test(name)) return {desc:'繁體中文',langlist:{langcht:true}};
  return {desc:'未知',langlist:{}};
}
function downloadURL(id,x) {
  return 'https://api.assrt.net/v1/sub/custom-download/'+id+'/'+encodeURIComponent(x.code+'.'+x.ext);
}
async function getFile(x) {
  const r=await $task.fetch({url:x.url,headers:{'User-Agent':UA,'Accept':'text/plain,*/*'},opts:{redirection:true}});
  if (Number(r.statusCode)!==200) throw new Error('download HTTP '+r.statusCode);
  const headers=r.headers||{};
  const k=Object.keys(headers).find(k=>k.toLowerCase()==='content-type');
  const type=String(k?headers[k]:'');
  const bytes=r.bodyBytes;
  if (/text\/html|application\/(?:[^;]+\+)?json/i.test(type)) throw new Error('unexpected content type '+type);
  if (typeof r.body==='string' && /^\s*(?:<!doctype\s+html|<html\b|\{)/i.test(r.body)) throw new Error('upstream returned an error page');
  if (bytes && bytes.byteLength>0) return {bodyBytes:bytes,length:bytes.byteLength};
  if (typeof r.body==='string' && r.body.length>0) return {body:r.body,length:r.body.length};
  throw new Error('empty subtitle file');
}
async function deliver(id,c) {
  let x=c[id];
  if (!x) throw new Error('cached subtitle not found: '+id);
  let payload;
  try { payload=await getFile(x); }
  catch(e) {
    console.log('[Subtitle] first download failed: '+String(e));
    const fresh=await search(x.code);
    const same=fresh.find(y=>y.url===x.url)||fresh.find(y=>fingerprint(y)===fingerprint(x))||fresh.find(y=>y.name===x.name && y.ext===x.ext && y.duration===x.duration);
    if (!same) throw new Error('subtitle candidate no longer available');
    x=same;
    payload=await getFile(x);
    c[id]=Object.assign({},x,{at:Date.now()});
    cacheSave(c);
  }
  const types={srt:'application/x-subrip',ass:'text/x-ssa',ssa:'text/x-ssa',vtt:'text/vtt'};
  const response={status:'HTTP/1.1 200 OK',headers:{'Content-Type':types[x.ext]||'application/octet-stream','Content-Disposition':'attachment; filename="'+x.code+'.'+x.ext+'"','Cache-Control':'no-store'}};
  if (payload.bodyBytes) response.bodyBytes=payload.bodyBytes; else response.body=payload.body;
  console.log('[Subtitle] download OK id='+id+' size='+payload.length);
  return $done(response);
}
function item(id,x,detail) {
  const type={srt:'Subrip(srt)',ass:'ASS',ssa:'SSA',vtt:'WebVTT'}[x.ext];
  const o={id:Number(id),native_name:'[迅雷] '+x.name+displayInfo(x),videoname:x.name,revision:0,subtype:type,upload_time:'1970-01-01 00:00:00',vote_score:0,release_site:'迅雷字幕',lang:lang(x.name)};
  if (detail) Object.assign(o,{filename:x.name,title:o.native_name,url:downloadURL(id,x),size:x.size,down_count:0,view_count:0,producer:{producer:'',verifier:'',source:'迅雷字幕',uploader:''},filelist:[{f:x.name,s:Math.ceil(x.size/1024)+'KB',url:downloadURL(id,x)}]});
  return o;
}
function osItem(id,x){
  const meta=(x.languages||[]).join(' ')+' '+x.name;
  const language=/繁体|繁中|zh-tw|cht/i.test(meta)?'zh-tw':/简体|简中|中文字幕|zh-cn|chs/i.test(meta)?'zh-cn':/英语|英文|english/i.test(meta)?'en':/日语|日文|japanese/i.test(meta)?'ja':/韩语|韩文|korean/i.test(meta)?'ko':'und';
  return {id:String(id),type:'subtitle',attributes:{subtitle_id:String(id),language:language,download_count:0,hearing_impaired:false,release:'[迅雷] '+x.name+displayInfo(x),feature_details:{feature_id:0,feature_type:'Movie',year:0,title:x.code,movie_name:x.code,imdb_id:0,tmdb_id:0},files:[{file_id:Number(id),cd_number:1,file_name:x.name}]}};
}
async function osMain(){
  const c=cacheRead();
  if(/\/api\/v1\/download\?/i.test(url)){
    const id=param('file_id'),x=c[id];
    if(!x)return reply({message:'Subtitle expired; search again'});
    return reply({link:downloadURL(id,x),file_name:x.name,message:'Local subtitle adapter'});
  }
  const q=param('query'),code=codeOf(q),page=Math.max(1,Number(param('page'))||1);
  const empty={total_pages:0,total_count:0,per_page:50,page:page,data:[]};
  if(!code||page>1)return reply(empty);
  const candidates=applyRuntime(code,await search(code));
  if(!candidates.length)return reply(empty);
  const rows=candidates.map(x=>osItem(alloc(c,x),x));cacheSave(c);
  return reply({total_pages:1,total_count:rows.length,per_page:Math.max(50,rows.length),page:1,data:rows});
}
async function main(){
  if (/^https:\/\/(?:vip-)?api\.opensubtitles\.com\//i.test(url)) {
    try{return await osMain();}catch(e){console.log('[Subtitle V3] OS '+String(e));return reply({total_pages:0,total_count:0,per_page:50,page:1,data:[]});}
  }
  const c=cacheRead();
  const download=url.match(/\/v1\/sub\/custom-download\/(97[0-9]{7})\/[^/?#]+(?:[?#]|$)/i);
  if (download) {
    try { return await deliver(download[1],c); }
    catch(e) {
      console.log('[Subtitle] download failed id='+download[1]+' '+String(e));
      return $done({status:'HTTP/1.1 502 Bad Gateway',headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'},body:'Subtitle download failed'});
    }
  }
  if (/\/v1\/sub\/detail\?/i.test(url)) {
    const id=param('id'), old=c[id];
    console.log('[Subtitle] detail id='+id+' cache='+(old?'hit':'miss'));
    if (!old) return reply({status:20900,sub:{result:'subtitle not found',action:'detail',subs:[]}});
    return reply(pack('detail',[item(id,old,true)]));
  }
  const q=param('q'), code=codeOf(q);
  if (!code) return reply(pack('search',[],q));
  if (Number(param('pos')||0)>0) return reply(pack('search',[],q));
  const candidates=applyRuntime(code,await search(code));
  const rows=candidates.map(x=>item(alloc(c,x),x,false));
  cacheSave(c);
  console.log('[Subtitle V3] '+code+' : '+rows.length+' subtitles');
  return reply(pack('search',rows,q));
}
main().catch(e=>{console.log('[Subtitle V3] '+String(e)); reply({status:30300,sub:{result:'custom subtitle source unavailable',subs:[]}});});
