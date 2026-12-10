/// <reference lib="webworker" />
import {pipeline, env} from '@huggingface/transformers';
import {francAll} from 'franc-all';
import {codes, languages, MODEL, MODEL_REVISION} from './languages';
export const SEGMENTATION_VERSION='sentence-intl-v2';
const scope = self as unknown as DedicatedWorkerGlobalScope;
env.backends.onnx.wasm!.numThreads = 1;
env.allowLocalModels = false;
env.useBrowserCache = true;
let translator: any;
let engine = '';
const send = (id:string,type:string, data:Record<string,unknown>) => scope.postMessage({id,type,...data});

// Keep separators as independent immutable records, including SRT cue metadata.
export function structuralParts(text:string): string[] {
  return text.split(/(\r?\n|^\d+\s*$|^\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->[^\r\n]*$)/m).filter(Boolean);
}
function immutable(s:string) { return /^\s*$/.test(s) || /^\d+\s*$/.test(s) || /^\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->/.test(s); }
// Byte-bound online requests without splitting codepoints or losing structural separators.
export function onlineParts(text:string):string[]{
  const result:string[]=[];const encoder=new TextEncoder();
  for(const part of structuralParts(text)){
    if(immutable(part)){result.push(part);continue;}
    let chunk='',bytes=0;
    for(const word of part.match(/\s+|\S+/gu)||[]){
      if(bytes+encoder.encode(word).length<=450){chunk+=word;bytes+=encoder.encode(word).length;continue;}
      if(chunk){result.push(chunk);chunk='';bytes=0;}
      for(const char of word){const size=encoder.encode(char).length;if(bytes+size>450){result.push(chunk);chunk='';bytes=0;}chunk+=char;bytes+=size;}
    }
    if(chunk)result.push(chunk);
  }
  return result;
}
export function sentences(text:string,locale='en'):string[]{
  if(!('Segmenter' in Intl))return [text]; // Token-bound fallback preserves decimals/abbreviations verbatim.
  const pieces=Array.from(new Intl.Segmenter(locale,{granularity:'sentence'}).segment(text),s=>s.segment);
  const result:string[]=[];
  for(const piece of pieces){
    const last=result.at(-1)||'';
    if(/(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc)|\b[A-Z])\.\s*$/u.test(last))result[result.length-1]+=piece;
    else result.push(piece);
  }
  return result;
}
async function load(id:string,forceWasm=false) {
  if(translator) return translator;
  const progress_callback = (p:any) => send(id,'load',{status:p.status,file:p.file,progress:p.progress,loaded:p.loaded,total:p.total});
  const failures:string[]=[];
  // Transformers.js caches its first ONNX session promise, including rejection.
  // Probe an adapter before creating any session so unavailable GPU cannot poison WASM.
  let gpuAvailable=false;
  try { const gpu=(navigator as any).gpu; gpuAvailable=!forceWasm&&!!(gpu&&await gpu.requestAdapter()); } catch { /* WASM remains available */ }
  if(!gpuAvailable)send(id,'load',{status:'fallback',message:'No WebGPU adapter; using WASM.'});
  for(const device of (gpuAvailable ? ['webgpu','wasm'] : ['wasm']) as ('webgpu'|'wasm')[]) {
    try {
      translator = await pipeline('translation',MODEL,{device,dtype:'q8',revision:MODEL_REVISION,progress_callback});
      engine=`NLLB-200 · ${device} q8`; return translator;
    } catch(e) {
      failures.push(`${device}: ${String(e)}`); send(id,'load',{status:'fallback',message:failures.at(-1)});
      if(device==='webgpu')throw new Error('RESTART_WASM: '+failures.join('\n'));
    }
  }
  throw new Error(failures.join('\n'));
}
async function bounded(text:string, tokenizer:any): Promise<string[]> {
  // Never silently truncate. Split recursively by Unicode codepoints when needed.
  if(tokenizer(text).input_ids.size <= 96) return [text];
  const chars=Array.from(text); let midpoint=Math.floor(chars.length/2);
  const left=chars.slice(0,midpoint).join(''); const boundary=Math.max(left.lastIndexOf('. '),left.lastIndexOf(' '));
  if(boundary>left.length/2) midpoint=Array.from(left.slice(0,boundary+1)).length;
  if(midpoint<1) throw new Error('Cannot fit a source unit into the model context.');
  return [...await bounded(chars.slice(0,midpoint).join(''),tokenizer), ...await bounded(chars.slice(midpoint).join(''),tokenizer)];
}
function extract(text:string,length:string):string {
  const sentences=text.match(/[^.!?。！？\n]+[.!?。！？]*\s*/gu) || [text];
  const count=length==='short'?3:length==='long'?10:6;
  const frequencies=new Map<string,number>();
  const words=(s:string)=>s.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[];
  sentences.forEach(s=>new Set(words(s)).forEach(w=>frequencies.set(w,(frequencies.get(w)||0)+1)));
  // Sparse frequency centrality avoids a quadratic sentence graph for long files.
  return sentences.map((s,index)=>({s,index,score:words(s).reduce((a,w)=>a+Math.log(1+(frequencies.get(w)||0)),0)/Math.sqrt(Math.max(words(s).length,1))})).sort((a,b)=>b.score-a.score).slice(0,count).sort((a,b)=>a.index-b.index).map(x=>x.s.trim()).join(' ');
}
scope.onmessage=async ({data:m})=>{
  try {
    if(m.type==='chunks'){send(m.id,'chunks',{parts:onlineParts(m.text)});return;}
    if(m.type==='prepare'){await load(m.id,m.device==='wasm');send(m.id,'prepared',{engine});return;}
    if(m.type==='summary'){ send(m.id,'summary',{text:extract(m.text,m.length)}); return; }
    if(m.type==='detect'){
      const ranked=francAll(m.text,{only:[...new Set(codes.map(c=>c.split('_')[0]))]});
      const iso=ranked[0]?.[0]; const matches=codes.filter(c=>c.startsWith(`${iso}_`));
      const code=matches.find(c=>c.endsWith(/\p{Script=Arabic}/u.test(m.text)?'Arab':/\p{Script=Cyrillic}/u.test(m.text)?'Cyrl':'Latn')) || matches[0];
      send(m.id,'detected',{code:code||null,uncertain:m.text.trim().length<40||matches.length!==1||!code,method:'franc ranking (not calibrated confidence)'});return;
    }
    if(m.type!=='translate')throw new Error('Unknown worker action');
    if(!codes.includes(m.source)||!codes.includes(m.target))throw new Error('Unsupported model language code');
    const pipe=await load(m.id,m.device==='wasm'); const parts:string[]=[];
    for(const p of structuralParts(m.text)) {
      if(immutable(p)){parts.push(p);continue;}
      for(const sentence of sentences(p,languages.find(l=>l.code===m.source)?.tag))parts.push(...await bounded(sentence,pipe.tokenizer));
    }
    const result:string[]=[]; const memo=new Map<string,string>();let inferred=0,reused=0;
    for(let i=0;i<parts.length;i++) {
      let text=m.completed?.[i];
      if(text===undefined){
        if(immutable(parts[i])||m.source===m.target)text=parts[i];
        else if(memo.has(parts[i])){text=memo.get(parts[i]);reused++;}
        else {
          const leading=parts[i].match(/^\s*/)?.[0]||''; const trailing=parts[i].match(/\s*$/)?.[0]||'';
          const output=await pipe(parts[i].trim(),{src_lang:m.source,tgt_lang:m.target,max_new_tokens:512});
          text=leading+output[0].translation_text.trim()+trailing;
          inferred++;if(memo.size>=256)memo.delete(memo.keys().next().value!);memo.set(parts[i],text);
          // Token-bound chunks without whitespace (e.g. CJK) keep their original join.
        }
      }
      result.push(text);send(m.id,'segment',{index:i,source:parts[i],text,total:parts.length,engine});
    }
    send(m.id,'done',{text:result.join(''),engine,total:parts.length,inferred,reused,segmentationVersion:SEGMENTATION_VERSION});
  }catch(e){const message=e instanceof Error?e.message:String(e);send(m.id,message.startsWith('RESTART_WASM:')?'retry-wasm':'error',{message});}
};
