import '@fontsource/newsreader/400.css';
import '@fontsource/manrope/400.css';
import './style.css';
import {languages} from './languages';
import {Translation} from './translation';
const $ = <T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
document.querySelector('#app')!.innerHTML=`
<header><div class="brand">Parallel Pages<span>LANGUAGE TRANSLATOR / CODEALPHA</span></div><button id="theme" aria-label="Light / dark theme">Light / dark</button></header>
<main><div class="intro"><p class="eyebrow">A WORKBENCH FOR WORDS</p><h1>Across languages.<br>Alongside your meaning.</h1><p>Two pages. One conversation. Translate, listen and explore.</p></div>
<section aria-label="Translation workspace"><div class="masthead"><div><label for="search">Find a language</label><input id="search" type="search" placeholder="Search name or code"></div><div><label for="source">Source language</label><select id="source"></select></div><button id="swap" aria-label="Swap languages">⇄</button><div><label for="target">Target language</label><select id="target"></select></div></div>
<div class="spread"><article><div class="pagehead"><label for="input">Source text</label><button id="listenIn">Listen to source</button></div><textarea id="input" dir="auto" placeholder="Write, paste or drop a .txt, .md or .srt file…" spellcheck="false"></textarea><div class="pagefoot"><span id="count">0 words</span><label class="file">Open file<input id="file" type="file" accept=".txt,.md,.srt"></label></div></article><article><div class="pagehead"><label for="output">Translation</label><button id="listenOut">Listen to translation</button></div><textarea id="output" dir="auto" placeholder="Your translation will appear here…"></textarea><div class="pagefoot"><button id="copy">Copy</button><button id="download">Download .txt</button></div></article></div>
<div class="controls"><label>Engine<select id="engine"><option value="auto">Auto · on-device first</option><option value="local">On-device only</option><option value="api">MyMemory · short text online</option><option value="browser">Browser Translator</option></select></label><button class="primary" id="translate">Translate</button><button id="cancel" disabled>Cancel</button><button id="resume">Resume</button><button id="stop">Stop speech</button><label>Speech speed<input id="speed" type="range" min="0.5" max="2" step="0.1" value="1"></label></div>
<label><input id="live" type="checkbox" checked> Live translate</label><p id="detected"></p><p id="modelStatus" class="notice">NLLB not loaded. Auto uses a fallback while the model loads.</p><button id="cancelModel" hidden>Cancel model download</button><button id="retryModel">Retry model</button>
<p class="notice">Experimental noncommercial NLLB model: about 895 MB on first use. Auto may send text to MyMemory while the model loads (450-byte chunks; daily quota applies). Long live previews use the first paragraph/chunk; Translate processes all text. Names and meaning need review.</p><progress id="progress" max="100" value="0" aria-label="Translation progress"></progress><p id="status" role="status" aria-live="polite">Ready. Select a source language or use automatic detection.</p><button id="retry" hidden>Retry translation</button></section>
<details id="alignment"><summary>Aligned translation segments</summary><p>Chunk correspondence, not exact word alignment. Editing either page may invalidate these pairs.</p><div id="pairs"></div><button id="previousPairs">Previous segments</button><button id="nextPairs">Next segments</button></details><section class="tools" aria-label="Text tools"><div><h2>Keep the essence</h2><label>Summary language<select id="summaryLanguage"><option value="source">Source</option><option value="target">Target</option></select></label><label>Length<select id="length"><option>short</option><option>medium</option><option>long</option></select></label><button id="summarize">Summarize</button><p id="summary" dir="auto"></p></div><div><h2>A closer look</h2><p>Select a word in either page, then explore its definition and synonyms.</p><button id="explore">Explore selected word</button><button id="undo">Undo replacement</button></div><div><h2>Previous pages</h2><button id="history">Show history</button><button id="clearHistory">Clear history</button><ul id="historyList"></ul></div></section>
<footer>Local models work offline after complete caching. Voice and dictionary availability vary. Ctrl/⌘ + Enter translates; Escape cancels. Markdown is treated as plain text.</footer></main>
<dialog id="dictionary"><button id="close">Close dictionary</button><h2 id="word"></h2><p id="definition"></p><div id="synonyms"></div><button id="speakWord">Listen to word</button><p>English data: dictionaryapi.dev. Other languages may have no data.</p></dialog>`;
const input=$<HTMLTextAreaElement>('input'),output=$<HTMLTextAreaElement>('output'),source=$<HTMLSelectElement>('source'),target=$<HTMLSelectElement>('target'),engine=$<HTMLSelectElement>('engine');
function fill(q=''){for(const select of [source,target]){const previous=select.value;select.replaceChildren();if(select===source)select.add(new Option('Auto-detect (may be uncertain)','auto'));for(const l of languages.filter(l=>`${l.name} ${l.native} ${l.code}`.toLowerCase().includes(q.toLowerCase())))select.add(new Option(`${l.name} · ${l.native}`,l.code));if([...select.options].some(o=>o.value===previous))select.value=previous;}}
fill();source.value='eng_Latn';target.value='spa_Latn';$('search').oninput=e=>fill((e.target as HTMLInputElement).value);
const status=(s:string)=>{$('status').textContent=s;}; let worker:Worker|undefined,job=0,completed:Record<number,string>={},savedKey='',busy=false;let pending:((text:string)=>void)|undefined;let summaryJob=false;let activePayload:any;let loadTimer:ReturnType<typeof setTimeout>|undefined;function postTranslation(payload:any){activePayload=payload;worker!.postMessage(payload);}let pairs:{source:string,text:string}[]=[];let pairPage=0;function renderPairs(){const host=$('pairs');host.replaceChildren();pairs.slice(pairPage*20,pairPage*20+20).forEach((p,i)=>{const row=document.createElement('div');row.className='pair';row.tabIndex=0;row.setAttribute('aria-label','Aligned segment '+(pairPage*20+i+1));for(const text of [p.source,p.text]){const el=document.createElement('p');el.dir='auto';el.textContent=text;row.append(el);}host.append(row);});} $('previousPairs').onclick=()=>{pairPage=Math.max(0,pairPage-1);renderPairs();};$('nextPairs').onclick=()=>{pairPage=Math.min(Math.max(0,Math.ceil(pairs.length/20)-1),pairPage+1);renderPairs();};
function spawn(){worker?.terminate();worker=new Worker(new URL('./worker.ts',import.meta.url),{type:'module'});worker.onmessage=async({data:d})=>{if(d.id!==job)return;if(d.type==='retry-wasm'){const payload={...activePayload,device:'wasm',completed:summaryJob?{}:completed};spawn();postTranslation(payload);return;}if(d.type==='load'){clearTimeout(loadTimer);loadTimer=setTimeout(()=>{worker?.terminate();if(engine.value==='auto'&&!summaryJob)finish('Summary model download stalled. Retry.');else finish('Model download stalled. Retry when the connection improves.');},90000);}if(d.type==='segment'||d.type==='done'||d.type==='error')clearTimeout(loadTimer);if(d.type==='load')status(`Downloading/loading NLLB: ${d.file||''} ${d.progress?Math.round(d.progress)+'%':''}`);if(d.type==='segment'&&summaryJob){status('Translating summary…');}if(d.type==='segment'&&!summaryJob){completed[d.index]=d.text;pairs[d.index]={source:d.source,text:d.text};if(d.index<20)renderPairs();output.value=Object.keys(completed).sort((a,b)=>+a-+b).map(k=>completed[+k]).join('');$<HTMLProgressElement>('progress').value=100*Object.keys(completed).length/d.total;status(`${d.engine}: ${Object.keys(completed).length}/${d.total} segments`);await store('checkpoint',{key:savedKey,completed});}if(d.type==='done'){if(summaryJob){$('summary').textContent='Translated extractive summary: '+d.text;summaryJob=false;finish(d.engine+' · summary');}else{output.value=d.text;finish(d.engine);} }if(d.type==='summary'){if(pending){const p=pending;pending=undefined;p(d.text);}else $('summary').textContent='Extractive summary: '+d.text;}if(d.type==='error'){if(engine.value==='auto'&&!summaryJob)finish(d.message);else finish(d.message);}};}
function finish(message:string){clearTimeout(loadTimer);busy=false;$<HTMLButtonElement>('cancel').disabled=true;$<HTMLButtonElement>('translate').disabled=false;status(message);if(output.value)store('history:'+Date.now(),{text:input.value,result:output.value,source:source.value,target:target.value});}
async function db(){return new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('parallel-pages',1);r.onupgradeneeded=()=>r.result.createObjectStore('records');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function store(key:string,value:unknown){try{const d=await db();const t=d.transaction('records','readwrite');t.objectStore('records').put(value,key);t.oncomplete=()=>d.close();}catch{status('Storage unavailable; this job cannot be resumed after reload.');}}
async function records(){const d=await db();return new Promise<{keys:IDBValidKey[],values:any[]}>((resolve,reject)=>{const t=d.transaction('records');const s=t.objectStore('records'),k=s.getAllKeys(),v=s.getAll();t.oncomplete=()=>{d.close();resolve({keys:k.result,values:v.result});};t.onerror=()=>reject(t.error);});}
const lang=(code:string)=>languages.find(l=>l.code===code)?.tag||'';
let liveTimer:ReturnType<typeof setTimeout>|undefined,runVersion=0,preview=false,checkpointProvider='';
const translator=new Translation({
  status,
  provider:()=>{completed={};pairs=[];pairPage=0;renderPairs();output.value='';},
  detected:(code,uncertain)=>{$('detected').textContent='Detected: '+(languages.find(l=>l.code===code)?.name||code)+(uncertain?' (uncertain)':'');},
  model:(text,loading)=>{$('modelStatus').textContent=text;$('cancelModel').hidden=!loading;},
  segment:(index,original,text,total,provider)=>{
    completed[index]=text;pairs[index]={source:original,text};if(index<20)renderPairs();
    output.value=Object.keys(completed).sort((a,b)=>+a-+b).map(k=>completed[+k]).join('');
    $<HTMLProgressElement>('progress').value=100*Object.keys(completed).length/total;
    status(provider+': '+Object.keys(completed).length+'/'+total+' segments'+(preview?' · Live preview; Translate for full text.':''));
    if(!preview)void store('checkpoint',{key:savedKey,completed,provider});
  }
});
$('cancelModel').onclick=()=>translator.cancelModel();$('retryModel').onclick=()=>{void translator.prepare(true);};
async function run(live=false,resume=false){
  clearTimeout(liveTimer);const version=++runVersion;translator.cancel();
  preview=live&&input.value.length>1500;
  if(!input.value.trim()){busy=false;finish('Enter text to translate.');return;}
  const text=preview?Array.from(input.value.split(/\r?\n/)[0]).slice(0,600).join(''):input.value;
  busy=true;$<HTMLButtonElement>('translate').disabled=false;$<HTMLButtonElement>('cancel').disabled=false;
  $('retry').hidden=true;$('detected').textContent='';$<HTMLProgressElement>('progress').value=0;
  if(!resume){completed={};pairs=[];pairPage=0;renderPairs();output.value='';}
  summaryJob=false;
  savedKey=JSON.stringify([input.value,source.value,target.value,'fallback-v3',engine.value]);
  try{
    const result=await translator.translate({text,source:source.value,target:target.value,engine:engine.value,completed:{...completed},provider:resume?checkpointProvider:undefined});
    if(version!==runVersion)return;
    output.value=result.text;finish(result.engine+(preview?' · Live preview only; press Translate for the full text.':''));
  }catch(e){
    if(version!==runVersion)return;
    if((e as Error).name==='AbortError'){finish('Cancelled. Resume restarts the incomplete segment.');return;}
    const error=e as Error;
    const message=error.name==='TimeoutError'?'The translation service took too long. Please retry.':error.name==='TypeError'&&/fetch|network/i.test(error.message)?'Could not reach the translation service. Check your connection, then retry.':error.message;
    finish('Translation failed: '+message);$('retry').hidden=false;
  }
}
$('translate').onclick=()=>{void run();};$('retry').onclick=()=>{void run();};
function cancel(){clearTimeout(liveTimer);runVersion++;translator.cancel();job++;worker?.terminate();worker=undefined;finish('Cancelled. Resume restarts the incomplete segment.');}
$('cancel').onclick=cancel;
$('resume').onclick=async()=>{
  try{
    const r=await records(),c=r.values[r.keys.indexOf('checkpoint')];
    const key=JSON.stringify([input.value,source.value,target.value,'fallback-v3',engine.value]);
    completed=c?.key===key?c.completed:{};checkpointProvider=c?.key===key?c.provider:'';await run(false,true);
  }catch(e){finish('Checkpoint unavailable: '+(e as Error).message);$('retry').hidden=false;}
};
function schedule(){
  clearTimeout(liveTimer);if(busy)cancel();
  if($<HTMLInputElement>('live').checked&&input.value.trim())liveTimer=setTimeout(()=>{void run(true);},600);
}
$('live').onchange=()=>{clearTimeout(liveTimer);if($<HTMLInputElement>('live').checked)schedule();};
source.onchange=target.onchange=engine.onchange=()=>schedule();
$('swap').onclick=()=>{if(busy)return;if(source.value==='auto'){status('Choose a source language before swapping.');return;}[source.value,target.value]=[target.value,source.value];[input.value,output.value]=[output.value,input.value];};
input.oninput=()=>{schedule();$('count').textContent=`${input.value.trim().split(/\s+/u).filter(Boolean).length} words`;};
$('theme').onclick=()=>{document.documentElement.classList.toggle('dark');};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(output.value);status('Translation copied.');}catch{output.select();status('Copy unavailable. Press Ctrl/⌘ + C to copy selected text.');}};
$('download').onclick=()=>{const url=URL.createObjectURL(new Blob([output.value],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='translation.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
async function open(file?:File){if(!file)return;if(!/\.(txt|md|srt)$/i.test(file.name)){status('Open a .txt, .md or .srt file.');return;}input.value=await file.text();input.dispatchEvent(new Event('input'));}
$('file').onchange=e=>open((e.target as HTMLInputElement).files?.[0]);input.ondragover=e=>e.preventDefault();input.ondrop=e=>{e.preventDefault();open(e.dataTransfer?.files[0]);};
let voices:SpeechSynthesisVoice[]=[];const refresh=()=>{voices=speechSynthesis.getVoices();};if('speechSynthesis'in window){refresh();speechSynthesis.onvoiceschanged=refresh;}
function speak(text:string,code:string){if(!('speechSynthesis'in window)){status('Speech is unavailable.');return;}const voice=voices.find(v=>v.lang.toLowerCase().split('-')[0]===lang(code).split('-')[0]);if(!voice){status('No voice available for this language on this device.');return;}speechSynthesis.cancel();if(!navigator.onLine&&!voice.localService){status('This voice requires an online service.');return;}for(const part of text.match(/[^.!?\n]+[.!?\n]*/gu)||[]){const u=new SpeechSynthesisUtterance(part);u.voice=voice;u.rate=+$<HTMLInputElement>('speed').value;u.onerror=()=>status('Speech failed or was interrupted.');speechSynthesis.speak(u);}status(`Voice: ${voice.name} (${voice.localService?'local':'online'})`);}
$('listenIn').onclick=()=>speak(input.value,source.value);$('listenOut').onclick=()=>speak(output.value,target.value);$('stop').onclick=()=>speechSynthesis.cancel();
$('summarize').onclick=async()=>{if(busy){status('Cancel translation before summarizing.');return;}const S=(globalThis as any).Summarizer;if(S&&input.value.trim()&&source.value!=='auto'&&$<HTMLSelectElement>('summaryLanguage').value==='source'){try{const options={type:'key-points',format:'plain-text',length:$<HTMLSelectElement>('length').value,expectedInputLanguages:[lang(source.value)],outputLanguage:lang(source.value)};if(await S.availability(options)!=='unavailable'){const summarizer=await S.create(options);const result=await summarizer.summarize(input.value);summarizer.destroy();if(/model not available|not supported|unavailable/i.test(result))throw Error('Browser summary model unavailable');$('summary').textContent='Browser AI summary: '+result;return;}}catch{status('Browser summary unavailable; using extractive summary.');}}job++;spawn();if($<HTMLSelectElement>('summaryLanguage').value==='target'){pending=text=>{if(source.value==='auto'){status('Select a source language for target summary.');return;}summaryJob=true;busy=true;worker!.postMessage({id:job,type:'translate',text,source:source.value,target:target.value});status('Translating summary…');};}worker!.postMessage({id:job,type:'summary',text:input.value,length:$<HTMLSelectElement>('length').value});};
let selection={element:input,start:0,end:0,text:'',word:''},undo:()=>void=()=>{};for(const el of [input,output])el.onselect=()=>{selection={element:el,start:el.selectionStart,end:el.selectionEnd,text:el.value,word:el.value.slice(el.selectionStart,el.selectionEnd)};};
$('explore').onclick=async()=>{const s=selection;if(!s.word.trim()||/\s/.test(s.word.trim())){status('Select one word first.');return;}const dialog=$<HTMLDialogElement>('dictionary');$('word').textContent=s.word;$('definition').textContent='Loading…';$('synonyms').replaceChildren();dialog.showModal();if(!lang(s.element===input?source.value:target.value).startsWith('en')){$('definition').textContent='No verified dictionary data for this language.';return;}try{const r=await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(s.word.trim()),{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('No dictionary entry available.');const data=await r.json();if(selection.element!==s.element||selection.start!==s.start||selection.end!==s.end||s.element.value!==s.text)return;const meanings=data[0].meanings;$('definition').textContent=meanings.map((m:any)=>`${m.partOfSpeech}: ${m.definitions[0]?.definition||''} ${m.definitions[0]?.example||''}`).join('\n');for(const word of [...new Set<string>(meanings.flatMap((m:any)=>[...(m.synonyms||[]),...m.definitions.flatMap((d:any)=>d.synonyms||[])]))].slice(0,20)){const b=document.createElement('button');b.textContent=word;b.title=`Replace ${s.word} with ${word}`;b.onclick=()=>{if(s.element.value!==s.text){status('Text changed; select the word again.');return;}undo=()=>{s.element.value=s.text;};s.element.setRangeText(word,s.start,s.end,'select');dialog.close();};$('synonyms').append(b);}}catch(e){$('definition').textContent=(e as Error).message;}};
$('undo').onclick=()=>undo();$('speakWord').onclick=()=>speak(selection.word,selection.element===input?source.value:target.value);$('close').onclick=()=>$<HTMLDialogElement>('dictionary').close();
$('history').onclick=async()=>{try{const r=await records();$('historyList').replaceChildren();r.keys.forEach((k,i)=>{if(!String(k).startsWith('history:'))return;const b=document.createElement('button');b.textContent=r.values[i].text.slice(0,60);b.onclick=()=>{input.value=r.values[i].text;output.value=r.values[i].result;source.value=r.values[i].source;target.value=r.values[i].target;};const li=document.createElement('li');li.append(b);$('historyList').prepend(li);});}catch{status('History storage unavailable.');}};
$('clearHistory').onclick=async()=>{const d=await db();d.transaction('records','readwrite').objectStore('records').clear();$('historyList').replaceChildren();status('History and checkpoint cleared.');};
document.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter')$('translate').click();if(e.key==='Escape'&&busy)cancel();};
if('serviceWorker'in navigator)navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js').catch(()=>status('Offline app cache unavailable.'));


