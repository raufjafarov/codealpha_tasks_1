import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
const base=process.env.APP_URL||'http://127.0.0.1:5175/CodeAlpha_LanguageTranslator/';
const local=process.env.MODEL_LOCAL==='1';
const report={date:new Date().toISOString(),model:'Xenova/nllb-200-distilled-600M',revision:'261c31d1a5732c67cdd16d80e8d6088507c7ccea',events:[],errors:[]};
const browser=await chromium.launch({headless:true});
report.browser=browser.version(); report.os=`${os.platform()} ${os.release()} ${os.arch()}`;report.cpu=os.cpus()[0].model;
const page=await browser.newPage();
// Isolate the worker benchmark from dev-server HMR and app edits.
await page.route('**/@vite/client',route=>route.fulfill({body:'export function createHotContext(){return {accept(){},dispose(){},prune(){},invalidate(){}}} export function injectQuery(url,q){return url+(url.includes("?")?"&":"?")+q} export function updateStyle(){} export function removeStyle(){}',contentType:'application/javascript'}));
await page.route('**/src/main.ts*',route=>route.fulfill({body:'',contentType:'application/javascript'}));
page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
page.on('requestfailed',r=>report.errors.push(`${r.url()}: ${r.failure()?.errorText}`));
page.on('crash',()=>{report.errors.push('PAGE_CRASH');fs.writeFileSync('artifacts/engine-evidence.json',JSON.stringify(report,null,2));});
await page.goto(base);
report.transport=local?'Pinned model files streamed from artifacts/model via local Vite; real inference, remote browser download not tested.':'Default upstream pinned Hugging Face revision';
await page.exposeFunction('engineEvent',event=>{
 if(event.type==='load'&&event.status==='progress')return;
 report.events.push({...event,at:new Date().toISOString()});
 fs.writeFileSync('artifacts/engine-evidence.json',JSON.stringify(report,null,2));
 if(event.type!=='segment'||event.index%500===0)console.log(JSON.stringify({...event,text:event.text?.slice(0,120)}).slice(0,400));
});
await page.evaluate(async({base,local})=>{
 const code=await (await fetch(new URL('src/worker.ts',base))).text();
 const absolute=code.replaceAll('from "/',`from "${new URL(base).origin}/`);
 const patched=local?absolute.replace('env.backends.onnx',`env.remoteHost='${base}'; env.remotePathTemplate='artifacts/model/'; env.backends.onnx`):absolute;
 const inner=URL.createObjectURL(new Blob([patched],{type:'text/javascript'}));
 const wrapper=`const queued=[];self.onmessage=e=>queued.push(e);import(${JSON.stringify(inner)}).then(()=>{for(const e of queued)self.onmessage(e)}).catch(e=>self.postMessage({type:'workerError',message:String(e),stack:e.stack}));`;
 const w=new Worker(URL.createObjectURL(new Blob([wrapper],{type:'text/javascript'})),{type:'module'});
 window.engineWorker=w;
 w.onmessage=({data})=>window.engineEvent(data);
 w.onerror=e=>window.engineEvent({type:'workerError',message:e.message});
 w.postMessage({id:'summary',type:'summary',text:'Cats are friendly animals. Cats enjoy warm places. Some cats like fish. Warm places make cats comfortable. Fish can provide nutrition.',length:'short'});
 w.postMessage({id:'detect',type:'detect',text:'This is an English language paragraph that contains enough words for a reliable language identification test.'});
 w.postMessage({id:'real',type:'translate',text:'Hello world. The train leaves at 12:30.\n\nMy name is Alex.',source:'eng_Latn',target:'spa_Latn'});
},{base,local});
const deadline=Date.now()+10*60*1000;
while(Date.now()<deadline && !report.events.some(e=>e.id==='real'&&(e.type==='done'||e.type==='error'))){await page.waitForTimeout(1000);}
const success=report.events.some(e=>e.id==='real'&&e.type==='done');
if(success){
 const fixture=Array(182).fill(Array(10).fill('The friendly cat sleeps beside the warm window in our house.').join(' ')).join('\n\n');
 report.long={words:fixture.trim().split(/\s+/u).length,paragraphs:182,start:new Date().toISOString(),status:'running'};
 await page.evaluate(()=>window.engineWorker.postMessage({id:'long',type:'translate',text:Array(182).fill(Array(10).fill('The friendly cat sleeps beside the warm window in our house.').join(' ')).join('\n\n'),source:'eng_Latn',target:'spa_Latn'}));
 const end=Date.now()+30*60*1000;
 while(Date.now()<end&&!report.events.some(e=>e.id==='long'&&(e.type==='done'||e.type==='error'))){await page.waitForTimeout(1000);}
 report.long.end=new Date().toISOString();report.long.status=report.events.some(e=>e.id==='long'&&e.type==='done')?'pass':'incomplete';
}else report.long={status:'blocked',reason:'Real short inference did not succeed'};
const resumeParts=Object.fromEntries(report.events.filter(e=>e.id==='real'&&e.type==='segment'&&e.index<2).map(e=>[e.index,e.text]));
if(success){
 await page.evaluate(completed=>window.engineWorker.postMessage({id:'resume',type:'translate',text:'Hello world. The train leaves at 12:30.\n\nMy name is Alex.',source:'eng_Latn',target:'spa_Latn',completed}),resumeParts);
 const until=Date.now()+120000;while(Date.now()<until&&!report.events.some(e=>e.id==='resume'&&e.type==='done'))await page.waitForTimeout(500);
}
report.memory=await page.evaluate(()=>{const m=performance.memory;return m?{usedJSHeapSize:m.usedJSHeapSize,totalJSHeapSize:m.totalJSHeapSize,jsHeapSizeLimit:m.jsHeapSizeLimit}:null;});
report.resume=report.events.find(e=>e.id==='resume'&&e.type==='done')?.text===report.events.find(e=>e.id==='real'&&e.type==='done')?.text;
report.finished=new Date().toISOString();
const done=report.events.find(e=>e.id==='long'&&e.type==='done');
const benchmark={...report.long,finished:report.finished,model:report.model,revision:report.revision,backend:'wasm q8',browser:report.browser,os:report.os,cpu:report.cpu,transport:report.transport,inferred:done?.inferred,reused:done?.reused,segments:done?.total,elapsedSeconds:report.long?.end?(Date.parse(report.long.end)-Date.parse(report.long.start))/1000:null,outputWords:done?.text.trim().split(/\s+/u).length,outputParagraphs:done?.text.split('\n\n').length,memory:'JS heap and total WASM/GPU peak memory not instrumented; unavailable.',limitation:'Repeated fixture with bounded exact-segment memoization; not representative unique-document throughput.',errors:report.errors};
benchmark.memory={sample:report.memory,method:'Chromium performance.memory after run; JS heap only, not total WASM/GPU memory or a peak.'};benchmark.resumeExactMatch=report.resume;
const segments=report.events.filter(e=>e.id==='long'&&e.type==='segment');
benchmark.segmentationVersion=done?.segmentationVersion;
benchmark.integrity={uniqueSegmentIds:new Set(segments.map(e=>e.index)).size===done?.total,sourceWordCount:segments.map(e=>e.source).join('').trim().split(/\s+/u).length,paragraphsPreserved:done?.text.split('\n\n').length===182};
fs.writeFileSync('artifacts/benchmark.json',JSON.stringify(benchmark,null,2));
fs.writeFileSync('artifacts/engine-evidence.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({finished:report.finished,success,long:report.long,errors:report.errors}));
await browser.close();


