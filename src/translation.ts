import {languages} from './languages';

type Message = Record<string, any>;
type Hooks = {
  status:(text:string)=>void;
  detected:(code:string,uncertain:boolean)=>void;
  model:(text:string,loading:boolean)=>void;
  segment:(index:number,source:string,text:string,total:number,engine:string)=>void;
  provider:(engine:string)=>void;
};
export type Request = {text:string,source:string,target:string,engine:string,completed:Record<number,string>,provider?:string};
const cancelled=()=>new DOMException('Cancelled','AbortError');
export const apiCode=(code:string)=>languages.find(l=>l.code===code)?.api||'';
function bounded<T>(promise:Promise<T>,signal:AbortSignal,ms=10000):Promise<T>{
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const clean=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);};
    const abort=()=>{clean();reject(cancelled());};
    const timer=setTimeout(()=>{clean();reject(Error('Browser AI timed out.'));},ms);
    signal.addEventListener('abort',abort,{once:true});
    promise.then(value=>{clean();resolve(value);},e=>{clean();reject(e);});
  });
}

// One RPC per worker at a time. Errors and timeouts reject instead of leaving buttons stuck.
class Bridge {
  worker=new Worker(new URL('./worker.ts',import.meta.url),{type:'module'});
  reject:((reason:Error)=>void)|undefined;
  async call(payload:Message,signal:AbortSignal,event:(d:Message)=>void=()=>{},timeout=90000):Promise<Message>{
    signal.throwIfAborted();
    return new Promise((resolve,reject)=>{
      let timer:ReturnType<typeof setTimeout>;
      const clean=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);this.reject=undefined;};
      const fail=(e:Error)=>{clean();reject(e);};
      const abort=()=>{this.worker.terminate();fail(cancelled());};
      const reset=()=>{clearTimeout(timer);timer=setTimeout(()=>fail(Error('Worker stalled. Retry or choose Auto for online fallback.')),timeout);};
      this.reject=fail;signal.addEventListener('abort',abort,{once:true});reset();
      this.worker.onerror=e=>fail(Error('Translation worker failed: '+e.message));
      this.worker.onmessageerror=()=>fail(Error('Translation worker sent an unreadable response.'));
      this.worker.onmessage=({data:d})=>{
        if(d.id!==payload.id)return;reset();event(d);
        if(d.type==='error'||d.type==='retry-wasm')fail(Error(d.message));
        else if(['done','prepared','detected','chunks'].includes(d.type)){clean();resolve(d);}
      };
      try{this.worker.postMessage(payload);}catch(e){fail(e as Error);}
    });
  }
  close(){this.worker.terminate();this.reject?.(cancelled());}
}

export class Translation {
  private sequence=0;
  private request?:AbortController;
  private modelWorker?:Bridge;
  private modelAbort?:AbortController;
  private loading?:Promise<void>;
  private ready=false;
  private paused=false;
  private local?:Bridge;
  constructor(private hooks:Hooks){}
  cancel(){
    this.request?.abort();
    if(this.local){
      const bridge=this.local;this.local=undefined;
      if(this.modelWorker===bridge){this.ready=false;this.modelWorker=undefined;}
      bridge.close();
    }
  }
  cancelModel(){this.paused=true;this.modelAbort?.abort();this.modelWorker?.close();this.modelWorker=undefined;this.ready=false;this.hooks.model('Model download cancelled. Completed cached files are retained; Retry model resumes loading.',false);}
  async prepare(force=false):Promise<void>{
    if(this.ready)return;
    if(this.loading)return this.loading;
    if(this.paused&&!force)return;
    this.paused=false;
    const controller=this.modelAbort=new AbortController();
    const files=new Map<string,{loaded:number,total:number}>();
    const attempt=async(wasm=false)=>{
      this.modelWorker?.close();const bridge=this.modelWorker=new Bridge();
      this.hooks.model('Loading NLLB · checking cache / download sizes…',true);
      await bridge.call({id:++this.sequence,type:'prepare',device:wasm?'wasm':undefined},controller.signal,d=>{
        if(d.type!=='load')return;
        if(d.file&&Number.isFinite(d.loaded)&&d.total>0)files.set(d.file,{loaded:d.loaded,total:d.total});
        const values=[...files.values()],loaded=values.reduce((n,f)=>n+f.loaded,0),total=values.reduce((n,f)=>n+f.total,0);
        this.hooks.model(total?`NLLB download/cache: ${(loaded/1e6).toFixed(1)} / ${(total/1e6).toFixed(1)} MB · ${(100*loaded/total).toFixed(1)}% (reported files); ${d.file||d.message||'initializing'}`:`NLLB: ${d.message||d.file||'initializing cached files'} (size not reported)`,true);
      });
    };
    this.loading=(async()=>{
      try{
        try{await attempt();}catch(e){if(String(e).includes('RESTART_WASM'))await attempt(true);else throw e;}
        this.ready=true;this.hooks.model('NLLB ready · on-device; downloaded files use browser cache when storage permits.',false);
      }catch(e){this.ready=false;this.paused=true;this.modelWorker?.close();this.modelWorker=undefined;if(!controller.signal.aborted)this.hooks.model('NLLB unavailable: '+(e as Error).message+' Auto can still use fallback. Retry model.',false);}
      finally{this.loading=undefined;}
    })();
    return this.loading;
  }
  async translate(request:Request):Promise<{text:string,engine:string,source:string}>{
    this.cancel();const controller=this.request=new AbortController(),signal=controller.signal;
    const temporary=new Set<Bridge>();
    const rpc=async(payload:Message)=>{
      const b=new Bridge();temporary.add(b);
      try{return await b.call({id:++this.sequence,...payload},signal,()=>{},15000);}finally{b.close();temporary.delete(b);}
    };
    let code=request.source;
    try{
      this.hooks.status('Translating…');
      if(code==='auto'){
        // Detection is advisory. Short ambiguous text defaults to English when no ranking exists.
        let detected:Message;
        try{detected=await rpc({type:'detect',text:request.text.slice(0,4000)});}catch(e){signal.throwIfAborted();detected={code:null,uncertain:true};}
        const D=(globalThis as any).LanguageDetector;
        if(D){
          try{
            if(await bounded(D.availability(),signal,2000)==='available'){
              const creating=D.create({signal});creating.then((d:any)=>{if(signal.aborted)d.destroy();}).catch(()=>{});
              let detector:any;
              try{detector=await bounded(creating,signal,2000);}catch(e){creating.then((d:any)=>d.destroy()).catch(()=>{});throw e;}
              try{
                const ranked:any=await bounded(detector.detect(request.text.slice(0,4000)),signal,2000);
                const match=languages.find(l=>l.tag===ranked[0]?.detectedLanguage)||languages.find(l=>l.tag.split('-')[0]===ranked[0]?.detectedLanguage);
                if(match)detected={code:match.code,uncertain:ranked[0].confidence<0.8||request.text.length<40};
              }finally{detector.destroy();}
            }
          }catch{signal.throwIfAborted();}
        }
        const scriptGuess=/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(request.text)?'jpn_Jpan':/\p{Script=Han}/u.test(request.text)?'zho_Hans':/\p{Script=Arabic}/u.test(request.text)?'arb_Arab':/\p{Script=Cyrillic}/u.test(request.text)?'rus_Cyrl':'eng_Latn';
        code=detected.code||scriptGuess;this.hooks.detected(code,!!detected.uncertain||!detected.code);
      }
      signal.throwIfAborted();
      if(request.engine==='auto')void this.prepare();
      if(request.engine==='local'||(request.engine==='auto'&&this.ready)){
        if(!this.ready)await this.prepare(true);
        signal.throwIfAborted();
        if(this.ready&&this.modelWorker){
          const bridge=this.modelWorker;this.local=bridge;
          try{
            this.hooks.provider('NLLB');
            const d=await bridge.call({id:++this.sequence,type:'translate',text:request.text,source:code,target:request.target,completed:request.provider?.startsWith('NLLB')?request.completed:{}},signal,d=>{
              if(d.type==='segment')this.hooks.segment(d.index,d.source,d.text,d.total,d.engine);
            });
            if(typeof d.text!=='string'||!d.text.trim())throw Error('The on-device model returned no translation.');
            return {text:d.text,engine:d.engine,source:code};
          }catch(e){if(this.modelWorker===bridge){this.ready=false;this.modelWorker=undefined;}bridge.close();signal.throwIfAborted();if(request.engine==='local')throw e;}
          finally{if(this.local===bridge)this.local=undefined;}
        }else if(request.engine==='local')throw Error('On-device model is not ready. Retry model or choose Auto for online fallback.');
      }
      if(request.engine==='browser'||request.engine==='auto'){
        try{
          const T=(globalThis as any).Translator;
          if(!T)throw Error('Browser Translator unavailable.');
          const options={sourceLanguage:apiCode(code),targetLanguage:apiCode(request.target)};
          const availability=await bounded(T.availability(options),signal);
          if(availability==='unavailable'||(request.engine==='auto'&&availability!=='available'))throw Error('Browser language pack is not ready.');
          signal.throwIfAborted();
          const creating=T.create({...options,signal});
          creating.then((t:any)=>{if(signal.aborted)t.destroy();}).catch(()=>{});
          let t:any;
          try{t=await bounded(creating,signal);}catch(e){creating.then((value:any)=>value.destroy()).catch(()=>{});throw e;}
          try{const text=await bounded<string>(t.translate(request.text,{signal}),signal);signal.throwIfAborted();if(typeof text!=='string'||!text.trim())throw Error('Browser Translator returned no translation.');return {text,engine:'Browser Translator · on-device',source:code};}finally{t.destroy();}
        }catch(e){signal.throwIfAborted();if(request.engine==='browser')throw e;}
      }
      if(!navigator.onLine)throw Error('Online fallback unavailable offline. Download the on-device model when connected, then retry.');
      const chunks=(await rpc({type:'chunks',text:request.text})).parts as string[];
      this.hooks.provider('MyMemory');
      const result:string[]=[],memo=new Map<string,string>();
      for(let i=0;i<chunks.length;i++){
        signal.throwIfAborted();const part=chunks[i];let text=request.provider?.startsWith('MyMemory')?request.completed[i]:undefined;
        if(text===undefined){
          if(!part.trim()||/^\d+\s*$/.test(part)||/^\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->/.test(part)||code===request.target)text=part;
          else if(memo.has(part))text=memo.get(part)!;
          else{
            const leading=part.match(/^\s*/u)?.[0]||'',trailing=part.match(/\s*$/u)?.[0]||'';
            const response=await fetch('https://api.mymemory.translated.net/get?'+new URLSearchParams({q:part.trim(),langpair:`${apiCode(code)}|${apiCode(request.target)}`}),{signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
            if(!response.ok)throw Error(`MyMemory HTTP ${response.status}. Retry when the service is available.`);
            const d=await response.json();signal.throwIfAborted();
            if(+d.responseStatus!==200)throw Error(d.responseDetails||'MyMemory quota or language error.');
            if(typeof d.responseData?.translatedText!=='string'||!d.responseData.translatedText.trim())throw Error('MyMemory returned no translation.');
            // API text sometimes contains HTML entities. Decode without interpreting markup.
            const decoder=document.createElement('textarea');decoder.innerHTML=d.responseData.translatedText.replace(/</g,'&lt;');
            text=leading+decoder.value.trim()+trailing;memo.set(part,text);
          }
        }
        result.push(text);this.hooks.segment(i,part,text,chunks.length,'MyMemory · online');
      }
      return {text:result.join(''),engine:'MyMemory · online translation',source:code};
    }finally{for(const b of temporary)b.close();if(controller===this.request)this.request=undefined;}
  }
}
