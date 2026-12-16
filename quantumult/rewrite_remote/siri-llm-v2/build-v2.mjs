// Reproduce V2 from the pinned V1 bundle files (Node.js 22+).
// Run from this directory: node build-v2.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { applyIOS } from "./ios-style.mjs";
const here=dirname(fileURLToPath(import.meta.url));
function v2GeminiRequest(cfg,system,messages,maxTokens,tools){
  const headers={"Content-Type":"application/json",Accept:"application/json","User-Agent":cfg.userAgent||"SiriLLM/2.0 (Quantumult X)", "x-goog-api-key":cfg.key};
  for(const [key,value] of Object.entries(cfg.headers??{})){for(const name of Object.keys(headers))if(name.toLowerCase()===key.toLowerCase())delete headers[name];headers[key]=value;}
  const body={systemInstruction:{parts:[{text:system}]},contents:messages.map(message=>({role:message.role==="assistant"?"model":"user",parts:message.parts.map(part=>part.type==="text"?{text:part.text}:{inlineData:{mimeType:part.mime,data:part.data}})}))};
  if(maxTokens)body.generationConfig={maxOutputTokens:maxTokens};
  if(tools?.length)body.tools=[{functionDeclarations:tools.map(({name,description,parameters})=>({name,description,parameters}))}];
  return {url:"https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(cfg.model.replace(/^models\//,""))+":generateContent",headers,body:JSON.stringify(body)};
}
function v2GeminiReply(json,UpstreamError){
  const blocked=json.promptFeedback?.blockReason;
  if(blocked)throw new UpstreamError("Gemini 拦截了请求："+blocked);
  const candidate=json.candidates?.[0];
  const parts=(candidate?.content?.parts??[]).filter(part=>!part.thought);
  const text=parts.filter(part=>typeof part.text==="string").map(part=>part.text).join("");
  const toolCalls=parts.filter(part=>part.functionCall?.name).map(part=>({name:part.functionCall.name,arguments:part.functionCall.args??{}}));
  if(!text.trim()&&!toolCalls.length)throw new UpstreamError("Gemini 未返回有效内容："+(candidate?.finishReason??"无候选回答"));
  return {text,toolCalls};
}
function patchBundle(code,name){
  const ids=name==="SiriLLM.request.js"?{build:"function an(e,t,o,{maxTokens:n=e.maxTokens,tools:r}={}){",tools:"r",log:"$",parse:"function mt(e){",error:"g"}:{build:"function Sa(e,t,o,{maxTokens:n=e.maxTokens,tools:a}={}){",tools:"a",log:"de",parse:"function Ur(e){",error:"A"};
  function once(old,value){if(code.split(old).length!==2)throw Error("Unexpected anchor: "+old);code=code.replace(old,()=>value);}
  once(ids.build,v2GeminiRequest.toString()+"\n"+v2GeminiReply.toString()+"\n"+ids.build+'if(e.provider==="gemini"){'+ids.log+'.debug("Gemini native generateContent");return v2GeminiRequest(e,t,o,n,'+ids.tools+');}');
  once(ids.parse,ids.parse+"if(Array.isArray(e.candidates)||e.promptFeedback)return v2GeminiReply(e,"+ids.error+");");
  return code;
}
mkdirSync(join(here,"dist"),{recursive:true});
for(const name of ["SiriLLM.request.js","SiriLLM.web.js","SiriLLM.account.js","SiriLLM.image.js"]){
 const source=readFileSync(join(here,"../siri-llm/dist",name),"utf8");
 let output=/request\.js$|web\.js$/.test(name)?patchBundle(source,name):source;
 if(name==="SiriLLM.web.js")output=applyIOS(output);
 new Function(output);
 writeFileSync(join(here,"dist",name),output);
}
