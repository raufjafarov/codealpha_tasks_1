import {chromium} from '@playwright/test';
import {writeFileSync} from 'node:fs';
const browser=await chromium.launch();
const evidence=[];
for(const [name,text] of [['word','train'],['sentence','The train arrives at the station every morning.'],['2000 words',Array(200).fill('The train arrives at the station every morning on time.').join(' ')]]){
 const page=await browser.newPage(); const logs=[];
 page.on('console',m=>logs.push('console '+m.type()+': '+m.text()));
 page.on('pageerror',e=>logs.push('pageerror: '+e.message));
 page.on('request',r=>{if(/huggingface|mymemory/.test(r.url()))logs.push('request: '+r.url());});
 page.on('requestfailed',r=>logs.push('requestfailed: '+r.url()+' '+r.failure()?.errorText));
 page.on('worker',w=>{logs.push('worker: '+w.url());w.on('close',()=>logs.push('worker closed'));});
 await page.goto('http://127.0.0.1:4174/CodeAlpha_LanguageTranslator/');
 await page.evaluate(()=>{const W=Worker;globalThis.Worker=class extends W{constructor(...args){super(...args);this.addEventListener('error',e=>console.error('worker error: '+e.message));this.addEventListener('message',e=>console.log('worker message: '+JSON.stringify(e.data)));}};});
 await page.locator('#source').selectOption('auto');await page.locator('#target').selectOption('tur_Latn');await page.locator('#engine').selectOption('local');
 await page.locator('#input').fill(text);await page.waitForTimeout(900);
 logs.push('after typing: '+await page.locator('#status').innerText());
 await page.locator('#translate').click();await page.waitForTimeout(5000);
 evidence.push({name,words:text.split(/\s+/).length,status:await page.locator('#status').innerText(),output:await page.locator('#output').inputValue(),logs});
 await page.close();
}
// Keep first/last byte events per file, all errors, URLs and pipeline transitions.
for(const entry of evidence){const seen=new Map();entry.logs=entry.logs.filter(line=>{
 if(!line.includes('"status":"progress"'))return true;
 const d=JSON.parse(line.slice(line.indexOf('{'))),key=d.file;
 if(!seen.has(key)){seen.set(key,line);return true;}seen.set(key,line);return false;
});entry.logs.push(...seen.values());}
writeFileSync('artifacts/bug-reproduction.json',JSON.stringify(evidence,null,2));
console.log(evidence.map(({logs,...entry})=>({...entry,logCount:logs.length})));await browser.close();
