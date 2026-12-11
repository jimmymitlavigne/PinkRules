/* V3 Emby PlaybackInfo metadata observer. Never modifies response or saves credentials. */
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
function codeOf(s) {
  const fc = s.match(/^FC2[-_ ]*(?:PPV[-_ ]*)?(\d{5,8})(?!\d)/i);
  if (fc) return 'FC2-PPV-' + fc[1];
  const m = s.match(/^([a-z]{2,8})[-_](\d{2,6})(?!\d)/i);
  if (!m) return '';
  if (/^(?:hd|fhd|uhd|sd|avc|hevc|aac|web|rip|part|cd|disc|dvd|fps|bit|chs|cht|srt|ass|ssa|vtt|hhd|ppv)$/i.test(m[1])) return '';
  return m[1].toUpperCase() + '-' + String(Number(m[2])).padStart(3, '0');
}
function capture(){
  const body=JSON.parse($response.body);
  const sources=Array.isArray(body.MediaSources)?body.MediaSources:[];
  if(!sources.length)return;
  const requestUrl=String($request.url||'');
  const itemMatch=requestUrl.match(/\/Items\/([^/?#]+)\/PlaybackInfo(?:\?|$)/i);
  if(!itemMatch)return;
  const itemId=itemMatch[1];
  const idMatch=requestUrl.match(/[?&]MediaSourceId=([^&#]*)/i);
  let selectedId='';
  try{selectedId=idMatch?decodeURIComponent(idMatch[1].replace(/\+/g,' ')):'';}catch(_){return;}
  const parsed=sources.map(x=>{
    if(!x||typeof x!=='object')return null;
    const name=String(x.Path||'').split(/[\\/]/).pop();
    const code=codeOf(name);
    const ticks=Number(x.RunTimeTicks),ms=ticks/10000;
    const id=String(x.Id||'');
    if(!code||!id||x.IsInfiniteStream||!Number.isFinite(ms)||ms<=0||ms>86400000)return null;
    return {code:code,ms:ms,id:id};
  });
  const cache=runtimeRead(), now=Date.now();
  const selected=selectedId?parsed.filter(x=>x&&x.id===selectedId):parsed.filter(Boolean);
  const allCodes=[...new Set(parsed.filter(Boolean).map(x=>x.code))];
  function get(code){if(!cache[code])cache[code]={sources:{}};return cache[code];}
  if((selectedId&&selected.length!==1)||(!selectedId&&(selected.length!==sources.length||new Set(selected.map(x=>x.code)).size!==1||new Set(selected.map(x=>x.ms)).size!==1))){
    for(const code of allCodes)get(code).ambiguousAt=now;
  }else{
    for(const x of selected){
      const rec=get(x.code);
      // A response with an explicitly requested source is usable, but multiple recent versions
      // with differing runtimes remain ambiguous and trigger a safe V2 fallback.
      const sourceKey=JSON.stringify([itemId,x.id]);
      rec.sources[sourceKey]={ms:x.ms,at:now};
      console.log('[Subtitle V3 runtime] '+x.code+' '+x.ms+'ms');
    }
  }
  $prefs.setValueForKey(JSON.stringify(cache),RUNTIME_CACHE);
}
try{capture();}catch(_){console.log('[Subtitle V3 runtime] metadata unavailable');}
$done({});
