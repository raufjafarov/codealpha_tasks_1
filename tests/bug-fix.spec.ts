import {test,expect,Page} from '@playwright/test';
import {writeFileSync} from 'node:fs';

const api='https://api.mymemory.translated.net/**';
const sentence='The train arrives at the station every morning on time.';
const longText=Array(200).fill(sentence).join(' '); // exactly 2,000 words
const input=(page:Page)=>page.locator('#input');
async function click(page:Page){await page.getByRole('button',{name:'Translate',exact:true}).click();}
test.beforeEach(async({page,context})=>{
  await page.addInitScript(()=>Object.defineProperty(globalThis,'Translator',{value:undefined,configurable:true}));
  // Actual worker fetches fail; the app must still translate using the next provider.
  await context.route('https://huggingface.co/**',r=>r.abort('failed'));
  await page.goto('./');
  await page.locator('#target').selectOption('tur_Latn');
});

for(const [name,text] of [['short word','train'],['sentence',sentence],['2000 words',longText]]){
  test('click Translate: '+name,async({page})=>{
    const requests:string[]=[];const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(api,r=>{const u=new URL(r.request().url()),q=u.searchParams.get('q')!;
      expect(u.searchParams.get('langpair')).toBe('en|tr');expect(Buffer.byteLength(q)).toBeLessThanOrEqual(450);
      requests.push(q);return r.fulfill({json:{responseStatus:200,responseData:{translatedText:'Çeviri '+q}}});});
    await input(page).fill(text);await click(page);
    await expect(page.locator('#status')).toContainText('MyMemory · online translation');
    await expect(page.locator('#output')).not.toHaveValue('');
    await expect(input(page)).toHaveValue(text);
    const originals=await page.evaluate(async()=>{
      const d=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('parallel-pages',1);r.onsuccess=()=>resolve(r.result);});
      return new Promise<any>(resolve=>{const t=d.transaction('records');const r=t.objectStore('records').get('checkpoint');r.onsuccess=()=>resolve(r.result);});
    });
    expect(Object.keys(originals.completed).length).toBeGreaterThan(0);
    if(name==='2000 words'){
      expect(text.split(/\s+/)).toHaveLength(2000);
      await page.locator('#alignment').evaluate((e:HTMLDetailsElement)=>e.open=true);
      const segments:string[]=[];
      do{segments.push(...await page.locator('#pairs .pair p:first-child').allTextContents());
        if(segments.join('').length>=text.length)break;await page.locator('#nextPairs').click();
      }while(segments.length<2000);
      expect(segments.join('')).toBe(text);
    }
    expect(errors).toEqual([]);expect(requests.length).toBeGreaterThan(0);
    await page.screenshot({path:`artifacts/bug-fixture-${name.replaceAll(' ','-')}.png`,fullPage:true});
  });
}

test('uncertain auto detection never blocks, manual override preserves input',async({page})=>{
  await page.route(api,r=>r.fulfill({json:{responseStatus:200,responseData:{translatedText:'tren'}}}));
  await page.locator('#source').selectOption('auto');await input(page).fill('train');await click(page);
  await expect(page.locator('#detected')).toContainText('Detected: English (Latn) (uncertain)');
  await expect(page.locator('#output')).toHaveValue('tren');
  await page.locator('#source').selectOption('eng_Latn');await expect(input(page)).toHaveValue('train');
  await expect(page.locator('#source')).toHaveValue('eng_Latn');
});

test('live debounce cancels previous fetch, toggle disables scheduling',async({page})=>{
  const calls:string[]=[];
  await page.route(api,async r=>{
    const q=new URL(r.request().url()).searchParams.get('q')!;calls.push(q);
    if(q==='first')await new Promise(resolve=>setTimeout(resolve,1800));
    await r.fulfill({json:{responseStatus:200,responseData:{translatedText:q==='first'?'stale':'ikinci'}}}).catch(()=>{});
  });
  await input(page).fill('first');await expect.poll(()=>calls.length).toBe(1);
  await input(page).fill('second');await page.waitForTimeout(200);expect(calls).toHaveLength(1);
  await expect(page.locator('#output')).toHaveValue('ikinci');
  await page.waitForTimeout(1900);await expect(page.locator('#output')).toHaveValue('ikinci');
  await page.locator('#live').uncheck();await input(page).fill('third');await page.waitForTimeout(850);expect(calls).toHaveLength(2);
});

test('long live preview is explicit; button processes every chunk',async({page})=>{
  const queries:string[]=[];
  await page.route(api,r=>{queries.push(new URL(r.request().url()).searchParams.get('q')!);return r.fulfill({json:{responseStatus:200,responseData:{translatedText:'translated'}}});});
  await input(page).fill('First paragraph.\n\n'+longText);
  await expect(page.locator('#status')).toContainText('Live preview only');expect(queries).toEqual(['First paragraph.']);
  await click(page);await expect(page.locator('#status')).toContainText('MyMemory · online translation');
  expect(queries.length).toBeGreaterThan(2);await expect(input(page)).toHaveValue('First paragraph.\n\n'+longText);
});

test('model network failure falls back, errors offer retry',async({page})=>{
  await page.route(api,r=>r.abort('failed'));
  await input(page).fill('train');await click(page);
  await expect(page.locator('#modelStatus')).toContainText('NLLB unavailable');
  await expect(page.locator('#status')).toContainText('Translation failed');await expect(page.locator('#retry')).toBeVisible();
  await page.unroute(api);await page.route(api,r=>r.fulfill({json:{responseStatus:200,responseData:{translatedText:'tren'}}}));
  await page.locator('#retry').click();await expect(page.locator('#output')).toHaveValue('tren');
  await expect(page.locator('#status')).toContainText('MyMemory');
  await page.screenshot({path:'artifacts/bug-fixture-fallback.png',fullPage:true});
});

test('Cancel and Resume skip completed online chunks and ignore late results',async({page})=>{
  await page.locator('#engine').selectOption('api');await page.locator('#live').uncheck();
  const queries:string[]=[];let hold=true;
  await page.route(api,async r=>{
    const q=new URL(r.request().url()).searchParams.get('q')!;queries.push(q);
    if(q==='Second paragraph.'&&hold)await new Promise(resolve=>setTimeout(resolve,1500));
    await r.fulfill({json:{responseStatus:200,responseData:{translatedText:q==='First paragraph.'?'Birinci.':'İkinci.'}}}).catch(()=>{});
  });
  await input(page).fill('First paragraph.\n\nSecond paragraph.');await click(page);
  await expect.poll(()=>queries.length).toBe(2);await page.locator('#cancel').click();
  await expect(page.locator('#status')).toContainText('Cancelled');await page.waitForTimeout(1600);
  await expect(page.locator('#output')).toHaveValue('Birinci.\n\n');hold=false;
  await page.locator('#resume').click();await expect(page.locator('#output')).toHaveValue('Birinci.\n\nİkinci.');
  expect(queries.filter(q=>q==='First paragraph.')).toHaveLength(1);
  await page.screenshot({path:'artifacts/bug-fixture-resumed.png',fullPage:true});
});

test('ten language mappings use API codes, never NLLB codes',async({page})=>{
  await page.locator('#live').uncheck();await page.locator('#engine').selectOption('api');
  const mappings=[['eng_Latn','en'],['azj_Latn','az'],['tur_Latn','tr'],['rus_Cyrl','ru'],['spa_Latn','es'],['fra_Latn','fr'],['deu_Latn','de'],['arb_Arab','ar'],['zho_Hans','zh-CN'],['jpn_Jpan','ja']];
  let expected='',target='';let count=0;await page.route(api,r=>{count++;expect(new URL(r.request().url()).searchParams.get('langpair')).toBe(expected+'|'+target);return r.fulfill({json:{responseStatus:200,responseData:{translatedText:'verified fixture'}}});});
  for(const [code,api] of mappings){expected=api;target=api==='en'?'tr':'en';await page.locator('#target').selectOption(api==='en'?'tur_Latn':'eng_Latn');await page.locator('#source').selectOption(code);await input(page).fill('Example');await click(page);await expect(page.locator('#status')).toContainText('MyMemory · online translation');}
  expect(count).toBe(10);
});

test('Unicode and SRT chunks preserve codepoints, paragraphs and timestamps',async({page})=>{
  await page.locator('#live').uncheck();await page.locator('#engine').selectOption('api');
  const queries:string[]=[];await page.route(api,r=>{const q=new URL(r.request().url()).searchParams.get('q')!;expect(Buffer.byteLength(q)).toBeLessThanOrEqual(450);expect(q).not.toContain('�');queries.push(q);return r.fulfill({json:{responseStatus:200,responseData:{translatedText:q}}});});
  const text='1\r\n00:00:01,000 --> 00:00:02,000\r\n'+('界😀'.repeat(200))+'\n\nSecond paragraph.';
  await input(page).fill(text);await click(page);await expect(page.locator('#status')).toContainText('MyMemory · online translation');
  await expect(page.locator('#output')).toHaveValue(text.replaceAll('\r\n','\n'));expect(queries.every(q=>!q.includes('-->'))).toBe(true);
});

test('real API HTTP CORS and engine evidence (no response fixtures)',async({page})=>{
  await page.locator('#source').selectOption('auto');await input(page).fill('train');await click(page);
  await expect(page.locator('#status')).toContainText('MyMemory · online translation',{timeout:25000});
  await expect(page.locator('#output')).not.toHaveValue('');
  const evidence=await page.evaluate(async()=>{
    const codes=['en-Latn|tr-Latn','en|tr','en|zh-CN'];const probes=[];
    for(const langpair of codes){try{const r=await fetch('https://api.mymemory.translated.net/get?'+new URLSearchParams({q:'train',langpair}),{signal:AbortSignal.timeout(15000)});probes.push({langpair,http:r.status,body:await r.json()});}catch(e){probes.push({langpair,error:String(e)});}}
    return {url:location.href,status:document.getElementById('status')?.textContent,output:(document.getElementById('output') as HTMLTextAreaElement).value,probes};
  });
  writeFileSync('artifacts/bug-real-api.json',JSON.stringify(evidence,null,2));
  await page.screenshot({path:'artifacts/bug-real-api.png',fullPage:true});
  await page.locator('#source').selectOption('eng_Latn');
  for(const [name,text] of [['sentence',sentence],['2000-words',longText]]){
    await input(page).fill(text);await click(page);
    await expect(page.locator('#status')).toContainText('MyMemory · online translation',{timeout:25000});
    await expect(page.locator('#output')).not.toHaveValue('');await expect(input(page)).toHaveValue(text);
    evidence.probes.push({langpair:'en|tr',http:200,body:{case:name,sourceWords:text.split(/\s+/).length,output:await page.locator('#output').inputValue()}});
    await page.screenshot({path:`artifacts/bug-real-${name}.png`,fullPage:true});
  }
  writeFileSync('artifacts/bug-real-api.json',JSON.stringify(evidence,null,2));
});

test('model progress, download cancel/retry, fresh WASM worker and ready preference',async({page})=>{
  await page.addInitScript(()=>{
    const Native=Worker;let attempt=0;
    class ModelFixture extends Native{
      stopped=false;
      postMessage(data:any){
        const send=(payload:any)=>{if(!this.stopped)this.onmessage?.(new MessageEvent('message',{data:{id:data.id,...payload}}));};
        if(data.type==='prepare'){
          attempt++;
          if(attempt===1){setTimeout(()=>send({type:'load',file:'fixture.onnx',loaded:5e6,total:10e6,progress:50}),10);return;}
          if(!data.device){setTimeout(()=>send({type:'retry-wasm',message:'RESTART_WASM: fixture GPU failure'}),10);return;}
          setTimeout(()=>send({type:'prepared',engine:'NLLB fixture WASM'}),10);return;
        }
        if(data.type==='translate'){setTimeout(()=>send({type:'done',engine:'NLLB fixture WASM',text:'Yerel çeviri'}),10);return;}
        super.postMessage(data);
      }
      terminate(){this.stopped=true;super.terminate();}
    }
    Object.defineProperty(globalThis,'Worker',{value:ModelFixture});
  });
  await page.reload();await page.locator('#target').selectOption('tur_Latn');
  await page.route(api,r=>r.fulfill({json:{responseStatus:200,responseData:{translatedText:'tren'}}}));
  await input(page).fill('train');await click(page);await expect(page.locator('#output')).toHaveValue('tren');
  await expect(page.locator('#modelStatus')).toContainText('5.0 / 10.0 MB · 50.0%');
  await page.locator('#cancelModel').click();await expect(page.locator('#modelStatus')).toContainText('cancelled');
  await page.locator('#retryModel').click();await expect(page.locator('#modelStatus')).toContainText('NLLB ready');
  await click(page);await expect(page.locator('#status')).toContainText('NLLB fixture WASM');
  await expect(page.locator('#output')).toHaveValue('Yerel çeviri');
});

test('available browser Translator is preferred to online fallback',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(globalThis,'Translator',{configurable:true,value:{availability:async()=> 'available',create:async()=>({translate:async()=> 'Tarayıcı çevirisi',destroy(){}})}}));
  await page.reload();await page.locator('#target').selectOption('tur_Latn');
  let apiCalls=0;await page.route(api,r=>{apiCalls++;return r.abort();});
  await input(page).fill('train');await click(page);
  await expect(page.locator('#output')).toHaveValue('Tarayıcı çevirisi');await expect(page.locator('#status')).toContainText('Browser Translator');expect(apiCalls).toBe(0);
});

test('worker module failure is visible and recoverable',async({page,context})=>{
  await context.route('**/assets/worker-*.js',r=>r.abort('failed'));
  await page.route(api,r=>r.fulfill({json:{responseStatus:200,responseData:{translatedText:'tren'}}}));
  await input(page).fill('train');await click(page);
  await expect(page.locator('#status')).toContainText('Translation worker failed');await expect(page.locator('#retry')).toBeVisible();
  await context.unroute('**/assets/worker-*.js');await page.locator('#retry').click();
  await expect(page.locator('#output')).toHaveValue('tren');
});

test('rapid local edits cancel inference without cancelling the replacement job',async({page})=>{
  await page.addInitScript(()=>{
    const Native=Worker;
    class LocalFixture extends Native{
      stopped=false;
      postMessage(data:any){
        const send=(payload:any)=>{if(!this.stopped)this.onmessage?.(new MessageEvent('message',{data:{id:data.id,...payload}}));};
        if(data.type==='prepare'){setTimeout(()=>send({type:'prepared'}),5);return;}
        if(data.type==='translate'){setTimeout(()=>send({type:'done',engine:'NLLB fixture',text:data.text==='first'?'stale':'güncel'}),data.text==='first'?1200:5);return;}
        super.postMessage(data);
      }
      terminate(){this.stopped=true;super.terminate();}
    }
    Object.defineProperty(globalThis,'Worker',{value:LocalFixture});
  });
  await page.reload();await page.locator('#live').uncheck();await page.locator('#engine').selectOption('local');
  await input(page).fill('first');await click(page);await expect(page.locator('#modelStatus')).toContainText('NLLB ready');
  await input(page).fill('second');await click(page);await expect(page.locator('#output')).toHaveValue('güncel');
  await page.waitForTimeout(1300);await expect(page.locator('#output')).toHaveValue('güncel');
});
