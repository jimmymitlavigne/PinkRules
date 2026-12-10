/* Subtitle V2 for Quantumult X. Search intercepts matched requests before the native server; empty results on upstream misses. Optional OpenSubtitles adapter is experimental. */
(async function subtitleV2($request,$response,$task,$prefs,$done,console) {
  'use strict';
  const API='https://api-shoulei-ssl.xunlei.com/oracle/subtitle';
  const STORE='subtitle.adapter.v2', TTL=86400000, BASE=1900000000, RANGE=100000000;
  const INCLUDE_FUZZY=true; // Keep all eligible results; precise matches first.
  const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
  const EXT=['srt','ass','ssa','vtt'];
  const BAD=new Set('hhd fhd uhd hd sd ppv fc com net www part cd disc dvd avc hevc aac ch sub subs mp web rip bd uncensored leak vr fps bit kbps chs cht big gb'.split(' '));
  const url=$request.url;
  const param=(k)=>{const m=url.match(new RegExp('[?&]'+k+'=([^&#]*)'));try{return m?decodeURIComponent(m[1].replace(/\+/g,' ')):'';}catch(e){return '';}};
  const num=(v)=>Number.isFinite(Number(v))?Number(v):0;
  const key=(v)=>String(v||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  function identify(v){
    let s=String(v||'').trim();
    if (/^(?:\/|~\/|[a-z]:[\\/])/i.test(s)) s=s.split(/[\\/]/).pop();
    s=s.replace(/^(?:[a-z0-9-]+\.(?:com|net|org|xyz|cc|tv|me|la|vip)@)/i,'');
    s=s.replace(/^(?:\[[^\]]*\]|【[^】]*】)\s*/g,'').trim();
    s=s.replace(/^(?:(?:fhd|uhd|hd|4k|1080p|720p)[ ._-]+)+/i,'');
    const fc=s.match(/^fc2[\s_-]*(?:ppv)?[\s_-]*(\d{5,8})(?!\d)/i);
    if(fc)return {code:'FC2-PPV-'+fc[1],fc:true,n:fc[1]};
    const m=s.match(/^(\d{3,4})?([a-z]{2,8})[-_]?(\d{2,6})(?!\d)/i);
    if(!m||BAD.has(m[2].toLowerCase()))return null;
    const label=m[2].toUpperCase(), n=String(Number(m[3])).padStart(3,'0');
    return {code:(m[1]||'')+label+'-'+n,short:m[1]?label+'-'+n:'',label,n:Number(m[3]),prefix:m[1]||''};
  }
  function matches(t,name){
    const s=String(name||'').toUpperCase();
    if(t.fc)return new RegExp('FC2[\\s_-]*(?:PPV)?[\\s_-]*0*'+Number(t.n)+'(?!\\d)','i').test(s);
    const re=/(?:^|[^A-Z0-9])(\d{3,4})?([A-Z]{2,8})[\s_-]?(\d+)(?!\d)/g;
    let m;while((m=re.exec(s)))if(m[2]===t.label&&Number(m[3])===t.n&&(!m[1]||m[1]===t.prefix))return true;
    return false;
  }
  function duration(x){const d=num(x.duration);return d>0&&d<=86400000?Math.floor(d):0;}
  function score(t,x,ext,d){
    const s=String(x.name||''), stem=key(s.replace(/\.[^.]+$/,'')), k=key(t.code);
    let n=ext==='srt'?100:60;
    n+=stem===k?300:stem.startsWith(k)?220:stem.includes(k)?180:matches(t,s)?160:0;
    if (/(^|[_\-\s.])(?:part\s*\d+|sample)($|[_\-\s.])/i.test(s))n-=120;
    return n+Math.min(60,Math.floor(d/600000))+Math.min(100,Math.max(0,num(x.score)));
  }
  function rank(t,data){
    const byUrl=new Map();
    for(let i=0;i<data.length;i++){
      const x=data[i];if(!x||typeof x!=='object')continue;
      const link=String(x.url||'').trim();
      const ext=String(x.ext||String(x.name||'').split('.').pop()).trim().toLowerCase().replace(/^\./,'');
      if(!/^https?:\/\/[^/\s]+/i.test(link)||!EXT.includes(ext))continue;
      const d=duration(x), relevant=num(x.mt)===2||matches(t,x.name);
      if(!relevant&&!INCLUDE_FUZZY)continue;
      let name=String(x.name||t.code+'.'+ext).split(/[\\/]/).pop();
      if(!name.toLowerCase().endsWith('.'+ext))name+='.'+ext;
      const rec={code:t.code,ext,url:link,name,duration:d,score:score(t,x,ext,d),order:i,relevant,languages:Array.isArray(x.languages)?x.languages.map(String):[],size:Math.max(0,num(x.size))};
      const old=byUrl.get(link);if(!old||Number(rec.relevant)>Number(old.relevant)||(rec.relevant===old.relevant&&rec.score>old.score))byUrl.set(link,rec);
    }
    function sort(a){a.sort((x,y)=>y.score-x.score||x.order-y.order);if(a.length){const longest=a.reduce((x,y)=>y.duration>x.duration?y:x);if(longest.duration>0){a.splice(a.indexOf(longest),1);a.unshift(longest);}}return a;}
    const all=[...byUrl.values()];
    const exact=all.filter(x=>x.relevant), fuzzy=all.filter(x=>!x.relevant);
    console.log('[Subtitle V2] upstream='+data.length+' eligible='+all.length+' exact='+exact.length+' fuzzy='+fuzzy.length);
    return sort(exact).concat(sort(fuzzy));
  }
  async function query(code){
    const r=await $task.fetch({url:API+'?gcid=&cid=&name='+encodeURIComponent(code),headers:{'User-Agent':UA,Accept:'application/json,text/plain,*/*'},opts:{timeout:8}});
    if(num(r.statusCode)!==200)throw Error('Xunlei HTTP '+r.statusCode);
    const p=JSON.parse(r.body);if(Number(p.code)!==0||!Array.isArray(p.data))throw Error('Invalid Xunlei response');
    return p.data;
  }
  async function search(t){let list=rank(t,await query(t.code));if(!list.length&&t.short)list=rank(t,await query(t.short));return list;}
  function read(){
    try{const c=JSON.parse($prefs.valueForKey(STORE)||'{}');if(!c||Array.isArray(c)||typeof c!=='object')return {};for(const k of Object.keys(c))if(!c[k]||Date.now()-c[k].at>TTL)delete c[k];return c;}catch(e){return {};}
  }
  function save(c){if(!$prefs.setValueForKey(JSON.stringify(c),STORE))throw Error('Cache write failed');}
  function identity(x){return JSON.stringify([x.code,x.url]);}
  function alloc(c,x){let h=2166136261;const s=identity(x);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);let id=BASE+(h>>>0)%RANGE;while(c[id]&&identity(c[id])!==s)id=BASE+(id-BASE+1)%RANGE;c[id]={...x,at:Date.now()};return id;}
  function lang(x){
    const raw=x.languages.join(' '), s=raw+' '+x.name, flags={};
    const rules=[['langchs','简体','zh-cn',/简体|简中|(?:^|[._\s-])(?:chs|zh-cn)(?:[._\s-]|$)/i],['langcht','繁体','zh-tw',/繁体|繁中|(?:^|[._\s-])(?:cht|zh-tw)(?:[._\s-]|$)/i],['langeng','英语','en',/英语|英文|(?:^|[._\s-])(?:eng|english)(?:[._\s-]|$)/i],['langjpn','日语','ja',/日语|日文|(?:^|[._\s-])(?:jpn|ja)(?:[._\s-]|$)/i],['langkor','韩语','ko',/韩语|韩文|(?:^|[._\s-])(?:kor|ko)(?:[._\s-]|$)/i]];
    const found=rules.filter(r=>r[3].test(s));found.forEach(r=>flags[r[0]]=true);
    return {langlist:flags,desc:found.map(r=>r[1]).join(' / ')||'未知',os:found.length?found[0][2]:'und'};
  }
  function time(d){if(!d)return '';const s=Math.floor(d/1000);return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':');}
  function label(x){return '[迅雷#'+x.index+'] '+x.name+' · '+lang(x).desc+(x.duration?' · '+time(x.duration):'');}
  function filename(x){return x.code+(x.index>1?'.'+x.index:'')+'.'+x.ext;}
  function dl(id,x){return 'https://api.assrt.net/v1/sub/custom-download-v2/'+id+'/'+encodeURIComponent(filename(x));}
  function assrt(id,x,detail){
    const l=lang(x), o={id:Number(id),native_name:label(x),videoname:x.name,revision:0,subtype:{srt:'Subrip(srt)',ass:'Advanced SubStation Alpha(ass)',ssa:'Sub Station Alpha(ssa)',vtt:'WebVTT(vtt)'}[x.ext],upload_time:'1970-01-01 00:00:00',vote_score:0,release_site:'迅雷字幕',lang:{langlist:l.langlist,desc:l.desc}};
    if(detail)Object.assign(o,{filename:filename(x),title:o.native_name,url:dl(id,x),size:x.size,down_count:0,view_count:0,producer:{producer:'',verifier:'',source:'迅雷字幕',uploader:''},filelist:[{f:filename(x),s:x.size?Math.ceil(x.size/1024)+'KB':'',url:dl(id,x)}]});
    return o;
  }
  function os(id,x){const l=lang(x);return {id:String(id),type:'subtitle',attributes:{subtitle_id:String(id),language:l.os,download_count:0,new_download_count:0,hearing_impaired:false,hd:false,fps:0,votes:0,ratings:0,from_trusted:false,foreign_parts_only:false,upload_date:'1970-01-01T00:00:00Z',ai_translated:false,nb_cd:1,slug:'xunlei-'+id,machine_translated:false,release:label(x),comments:'迅雷字幕',legacy_subtitle_id:0,legacy_uploader_id:0,uploader:{uploader_id:0,name:'迅雷字幕',rank:''},feature_details:{feature_id:0,feature_type:'Movie',year:0,title:x.code,movie_name:x.code,imdb_id:0,tmdb_id:0},url:dl(id,x),related_links:[],files:[{file_id:Number(id),cd_number:1,file_name:filename(x)}]}};}
  function json(obj){return $done({status:'HTTP/1.1 200 OK',headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'},body:JSON.stringify(obj)});}
  function emptySearch(isOS,q){
    if(isOS)return json({total_pages:0,total_count:0,per_page:50,page:Math.max(1,num(param('page'))),data:[]});
    return json({status:0,sub:{action:'search',keyword:q,result:'succeed',subs:[]}});
  }
  function error(msg){return $done({status:'HTTP/1.1 502 Bad Gateway',headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'},body:msg});}
  async function file(x){
    const r=await $task.fetch({url:x.url,headers:{'User-Agent':UA,Accept:'text/plain,*/*'},opts:{redirection:true}});
    if(num(r.statusCode)!==200)throw Error('Download HTTP '+r.statusCode);
    const h=r.headers||{}, k=Object.keys(h).find(k=>k.toLowerCase()==='content-type'), type=String(k?h[k]:'');
    if(/text\/html|application\/(?:[^;]+\+)?json/i.test(type)||typeof r.body==='string'&&/^\s*(?:<!doctype\s+html|<html\b|\{)/i.test(r.body))throw Error('Unexpected file content');
    if(r.bodyBytes&&r.bodyBytes.byteLength>0)return {bodyBytes:r.bodyBytes};
    if(typeof r.body==='string'&&r.body.length)return {body:r.body};
    throw Error('Empty file');
  }
  async function deliver(c,id,x){
    let payload;try{payload=await file(x);}catch(e){
      console.log('[Subtitle V2] retry id='+id+' '+e.message);
      const t=identify(x.code);if(!t)throw e;
      const rows=await search(t);
      const same=rows.find(y=>y.url===x.url)||rows.find(y=>y.name===x.name&&y.ext===x.ext&&y.duration===x.duration);
      if(!same)throw Error('Candidate unavailable');
      x={...same,index:x.index};payload=await file(x);c[id]={...x,at:Date.now()};save(c);
    }
    console.log('[Subtitle V2] download OK id='+id);
    return $done({status:'HTTP/1.1 200 OK',headers:{'Content-Type':{srt:'text/plain',ass:'text/plain',ssa:'text/plain',vtt:'text/vtt'}[x.ext],'Content-Disposition':'attachment; filename="'+filename(x)+'"','Cache-Control':'no-store'},...payload});
  }
  const isOS=/^https:\/\/(?:vip-)?api\.opensubtitles\.com\//i.test(url);
  const isSearch=(/\/v1\/sub\/search(?:\?|$)/i.test(url)||isOS&&/\/api\/v1\/subtitles(?:\?|$)/i.test(url));
  try{
    if(isSearch){
      const q=param(isOS?'query':'q'),t=identify(q);if(!t){console.log('[Subtitle V2] keyword not recognized');return emptySearch(isOS,q);}
      console.log('[Subtitle V2] search '+t.code);
      if(isOS?Math.max(1,num(param('page')))>1:Math.max(0,num(param('pos')))>0)return emptySearch(isOS,q);
      const rows=await search(t);if(!rows.length){console.log('[Subtitle V2] no matching subtitles');return emptySearch(isOS,q);}
      const c=read(), entries=rows.map((x,i)=>{x.index=i+1;return {id:alloc(c,x),x};});save(c);
      console.log('[Subtitle V2] '+t.code+' matches='+entries.length);
      if(isOS){const page=Math.max(1,num(param('page')));return json({total_pages:1,total_count:entries.length,per_page:Math.max(50,entries.length),page,data:page===1?entries.map(e=>os(e.id,e.x)):[]});}
      const pos=Math.max(0,num(param('pos')));return json({status:0,sub:{action:'search',keyword:q,result:'succeed',subs:pos===0?entries.map(e=>assrt(e.id,e.x,false)):[]}});
    }
    const c=read(), match=url.match(/\/v1\/sub\/custom-download-v2\/(19\d{8})\/[^/?#]+(?:[?#]|$)/i);
    const id=match?match[1]:param(isOS?'file_id':'id'), x=c[id];
    if(!/^19\d{8}$/.test(id)||!x){console.log('[Subtitle V2] cache miss id='+id);return error('Subtitle expired; search again');}
    if(match)return await deliver(c,id,x);
    if(isOS&&/\/api\/v1\/download(?:\?|$)/i.test(url))return json({link:dl(id,x),file_name:filename(x),message:'Local subtitle adapter'});
    if(/\/v1\/sub\/detail(?:\?|$)/i.test(url)){console.log('[Subtitle V2] detail cache hit id='+id);return json({status:0,sub:{result:'succeed',action:'detail',subs:[assrt(id,x,true)]}});}
    return error('Unknown subtitle request');
  }catch(e){console.log('[Subtitle V2] '+String(e.message||e));return isSearch?emptySearch(isOS,param(isOS?'query':'q')):error('Subtitle request failed');}
})( $request, typeof $response === 'undefined' ? null : $response, $task, $prefs, $done, console );
