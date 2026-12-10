import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// These legacy tools tests opt out of automatic translation; live behavior has its own suite.
test.beforeEach(async({page})=>{
  await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
    const live=document.getElementById('live') as HTMLInputElement|null;if(live)live.checked=false;
  }));
});

test('readable shell and narrow viewport', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByLabel('Source text', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Translation', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Translate', exact: true })).toBeVisible();
  await page.screenshot({ path: 'artifacts/desktop.png', fullPage: true });
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'artifacts/mobile.png', fullPage: true });
});

test('accessibility automated rules', async ({ page }) => {
  await page.goto('./');
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations).toEqual([]);
});

test('long input remains editable without truncation', async ({ page }) => {
  await page.goto('./');
  const text = 'A careful translator preserves meaning and keeps every paragraph intact. '.repeat(2100);
  expect(text.trim().split(/\s+/).length).toBeGreaterThan(20_000);
  const source = page.getByLabel('Source text', { exact: true });
  await source.fill(text);
  await expect(source).toHaveValue(text);
  await source.press('End');
  await source.press('!');
  expect((await source.inputValue()).length).toBe(text.length + 1);
});

test('demo records real API translation and tools', async ({ page },testInfo) => {
  await page.addInitScript(()=>Object.defineProperty(globalThis,'Summarizer',{value:undefined,configurable:true}));
  await page.goto('./');
  await page.getByLabel('Source text', { exact: true }).fill('Language brings people together. A careful translation preserves meaning.');
  await page.locator('#engine').selectOption('api');
  await page.getByRole('button',{name:'Translate',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('MyMemory');
  await expect(page.locator('#output')).not.toHaveValue('');
  await page.getByRole('button',{name:'Summarize',exact:true}).click();
  await expect(page.locator('#summary')).toContainText('Extractive summary:');
  await page.locator('#input').evaluate((el:HTMLTextAreaElement)=>{el.focus();el.setSelectionRange(0,8);el.dispatchEvent(new Event('select'));});
  await page.getByRole('button',{name:'Explore selected word',exact:true}).click();
  await expect(page.locator('#definition')).not.toContainText('Loading');
  await page.screenshot({path:'artifacts/dictionary.png',fullPage:true});
  await page.getByRole('button',{name:'Close dictionary',exact:true}).click();
  await page.screenshot({ path: 'artifacts/demo-start.png', fullPage: true });
  const video=page.video();
  await page.close();
  await video?.saveAs('artifacts/demo.webm');
});

test('API result, copy, download, swap and history', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.route('https://api.mymemory.translated.net/**', route => route.fulfill({ json: { responseStatus: 200, responseData: { translatedText: 'Hola mundo.' } } }));
  await page.goto('./');
  await page.getByLabel('Source text', { exact: true }).fill('Hello world.');
  await page.locator('#engine').selectOption('api');
  await page.getByRole('button', { name: 'Translate', exact: true }).click();
  await expect(page.getByLabel('Translation', { exact: true })).toHaveValue('Hola mundo.');
  await expect(page.getByRole('status')).toContainText('MyMemory');
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('copied');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download .txt', exact: true }).click();
  expect((await download).suggestedFilename()).toBe('translation.txt');
  await page.getByRole('button', { name: 'Show history', exact: true }).click();
  await expect(page.locator('#historyList button')).toHaveCount(1);
  await page.getByRole('button', { name: 'Swap languages', exact: true }).click();
  await expect(page.getByLabel('Source text', { exact: true })).toHaveValue('Hola mundo.');
  await page.getByRole('button', { name: 'Clear history', exact: true }).click();
  await expect(page.locator('#historyList button')).toHaveCount(0);
});

test('API quota errors stay visible for short and Unicode chunked input', async ({ page }) => {
  await page.route('https://api.mymemory.translated.net/**', route => route.fulfill({ json: { responseStatus: 429, responseDetails: 'Daily quota reached' } }));
  await page.goto('./');
  await page.locator('#engine').selectOption('api');
  await page.getByLabel('Source text', { exact: true }).fill('Hello');
  await page.getByRole('button', { name: 'Translate', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Daily quota reached');
  await page.getByLabel('Source text', { exact: true }).fill('界'.repeat(170));
  await page.getByRole('button', { name: 'Translate', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Daily quota reached');
  await expect(page.locator('#retry')).toBeVisible();
});

test('summary is extractive and file import preserves Unicode', async ({ page }) => {
  await page.addInitScript(()=>Object.defineProperty(globalThis,'Summarizer',{value:undefined,configurable:true}));
  await page.goto('./');
  const text='Translation connects people. Careful writing preserves meaning. Clear language helps everyone.';
  await page.locator('#file').setInputFiles({name:'words.txt', mimeType:'text/plain', buffer:Buffer.from(text)});
  await expect(page.getByLabel('Source text', { exact: true })).toHaveValue(text);
  await page.getByRole('button', {name:'Summarize', exact:true}).click();
  await expect(page.locator('#summary')).toContainText('Extractive summary:');
  await expect(page.locator('#summary')).toContainText('Translation connects people.');
});

test('dictionary replacement and undo use exact selection', async ({page})=>{
  await page.route('https://api.dictionaryapi.dev/**', route=>route.fulfill({json:[{meanings:[{partOfSpeech:'adjective',synonyms:['glad'],definitions:[{definition:'Feeling pleasure.',example:'A happy person.'}]}]}]}));
  await page.goto('./');
  await page.getByLabel('Source text',{exact:true}).fill('happy day');
  await page.locator('#input').evaluate((el:HTMLTextAreaElement)=>{el.focus();el.setSelectionRange(0,5);el.dispatchEvent(new Event('select'));});
  await page.getByRole('button',{name:'Explore selected word',exact:true}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#definition')).toContainText('Feeling pleasure.');
  await page.getByRole('button',{name:'glad',exact:true}).click();
  await expect(page.getByLabel('Source text',{exact:true})).toHaveValue('glad day');
  await page.getByRole('button',{name:'Undo replacement',exact:true}).click();
  await expect(page.getByLabel('Source text',{exact:true})).toHaveValue('happy day');
});

test('live API and dictionary CORS from app origin',async({page},testInfo)=>{
  await page.goto('./');
  const result=await page.evaluate(async()=>{
    const results:Record<string,unknown>={};
    for(const [name,url] of Object.entries({translation:'https://api.mymemory.translated.net/get?q=Hello%20world&langpair=en%7Ces',dictionary:'https://api.dictionaryapi.dev/api/v2/entries/en/hello'})){
      try{const r=await fetch(url,{signal:AbortSignal.timeout(20000)});results[name]={status:r.status,data:await r.json()};}catch(e){results[name]={error:String(e)};}
    }
    return results;
  });
  await testInfo.attach('live-cors-results',{body:JSON.stringify(result,null,2),contentType:'application/json'});
  expect((result.translation as any).status).toBe(200);
  expect((result.dictionary as any).status).toBe(200);
});

test('theme, search, speech missing voice and cancel shortcut',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(speechSynthesis,'getVoices',{value:()=>[]});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('./');
  await page.getByRole('button',{name:'Light / dark theme'}).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByLabel('Find a language').fill('English');
  expect(await page.locator('#target option').count()).toBeLessThan(10);
  await page.getByLabel('Find a language').fill('');
  await page.getByLabel('Source text',{exact:true}).fill('Hello world.');
  await page.getByRole('button',{name:'Listen to source',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('No voice available');
  await page.route('https://api.mymemory.translated.net/**',async route=>{await new Promise(r=>setTimeout(r,1500));await route.fulfill({json:{responseStatus:200,responseData:{translatedText:'late result'}}});});
  await page.locator('#engine').selectOption('api');
  await page.getByRole('button',{name:'Translate',exact:true}).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('status')).toContainText('Cancelled');
  await page.waitForTimeout(1800);
  await expect(page.getByLabel('Translation',{exact:true})).toHaveValue('');
});

test('live Pages smoke',async({page})=>{
  await page.goto('https://raufjafarov.github.io/CodeAlpha_LanguageTranslator/');
  await expect(page.getByLabel('Source text',{exact:true})).toBeVisible();
  await page.locator('#engine').selectOption('api');
  await page.getByLabel('Source text',{exact:true}).fill('Hello world.');
  await page.getByRole('button',{name:'Translate',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('MyMemory');
  await expect(page.getByLabel('Translation',{exact:true})).not.toHaveValue('');
  await page.screenshot({path:'artifacts/live-pages.png',fullPage:true});
});

test('warm offline shell and extractive summary',async({page,context})=>{
  await page.addInitScript(()=>Object.defineProperty(globalThis,'Summarizer',{value:undefined,configurable:true}));
  await page.goto('./');
  await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  const text='Language connects communities. Clear writing helps readers. Every sentence deserves care.';
  await page.locator('#input').fill(text);
  await page.getByRole('button',{name:'Summarize',exact:true}).click();
  await expect(page.locator('#summary')).toContainText('Extractive summary:');
  // The summary worker is now warm; this deliberately does not cache NLLB model weights.
  await page.waitForTimeout(1000);
  const cached=await page.evaluate(async()=>{const cache=await caches.open('parallel-pages-v1');return (await cache.keys()).map(r=>r.url);});
  expect(cached.some(u=>/assets\/index-.*\.js/.test(u))).toBe(true);
  expect(cached.some(u=>/assets\/worker-.*\.js/.test(u))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByLabel('Source text',{exact:true})).toBeVisible();
  await page.locator('#input').fill(text);
  await page.getByRole('button',{name:'Summarize',exact:true}).click();
  await expect(page.locator('#summary')).toContainText('Extractive summary:');
  await page.screenshot({path:'artifacts/offline.png',fullPage:true});
});

test('resume passes matching checkpoint to worker fixture',async({page})=>{
  await page.addInitScript(()=>{
    class WorkerFixture extends EventTarget{
      onmessage:((e:{data:any})=>void)|null=null;
      terminate(){}
      postMessage(data:any){
        (globalThis as any).__resumeMessage=data;
        setTimeout(()=>this.onmessage?.({data:{id:data.id,type:data.type==='prepare'?'prepared':'done',engine:'NLLB Worker fixture',text:Object.values(data.completed||{}).join('')+'rest'}}),0);
      }
    }
    Object.defineProperty(globalThis,'Worker',{value:WorkerFixture});
  });
  await page.goto('./');
  await page.locator('#engine').selectOption('local');
  await page.locator('#input').fill('Hello world.');
  await page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('parallel-pages',1);r.onupgradeneeded=()=>r.result.createObjectStore('records');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    await new Promise<void>((resolve,reject)=>{const tx=db.transaction('records','readwrite');tx.objectStore('records').put({key:JSON.stringify(['Hello world.','eng_Latn','spa_Latn','fallback-v3','local']),completed:{0:'saved '},provider:'NLLB'},'checkpoint');tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});
    db.close();
  });
  await page.getByRole('button',{name:'Resume',exact:true}).click();
  await expect(page.locator('#output')).toHaveValue('saved rest');
  expect(await page.evaluate(()=>(globalThis as any).__resumeMessage.completed)).toEqual({0:'saved '});
});

