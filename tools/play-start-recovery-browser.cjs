const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const origin='https://chameleonjp-lab.github.io';
const begin=Date.parse('2026-12-06T14:59:59Z');
const id='93f1e99b-1546-4a6f-8870-001123456789';
const modernId='93f1e99b-1546-4a6f-8870-001123456790';
const root=resolve(__dirname,'..');
const dbName='chameleonjp-lab:pre-client-start-backup:v1:goriragouu';
async function main(){
 const engine=process.env.BROWSER_ENGINE==='webkit'?webkit:chromium;
 const browser=await (engine===webkit?webkit.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}));
 const context=await browser.newContext({serviceWorkers:'block'});
 const unexpected=[];
 try{
  const files=Object.fromEntries(await Promise.all(['play-start-handoff.js','play-start-backup.js','play-start-recovery.js'].map(async file=>[file,await readFile(resolve(root,'src',file),'utf8')])));
  const html=`<script type="module">
   import {createPlayStartHandoff} from "/src/play-start-handoff.js";
   window.calls=[];window.confirmed=[];window.loads=0;window.events={timers:0};window.backupRetryCallbacks=[];window.storageRetryCallbacks=[];
   window.handoff=createPlayStartHandoff({
    get localStorage(){if(window.denied)throw new DOMException('fixture denies storage','SecurityError');return window.localStorage;},
    get indexedDB(){
      if(window.failFactory)throw new DOMException('fixture temporarily denies factory','SecurityError');
      return {open(...args){
      if(args[0]===${JSON.stringify(dbName)}&&window.failBackupScan>0){
        throw new DOMException("fixture temporarily blocks a backup read","InvalidStateError");
      }
      return indexedDB.open(...args);
    }};},crypto,navigator:{locks:window.navigator.locks,get onLine(){return !window.offline;}},document,
    addEventListener:window.addEventListener.bind(window),dispatchEvent:window.dispatchEvent.bind(window),
    clearTimeout(){},setTimeout(fn,ms){
      window.events.timers++;
      if(ms<15000)window.storageRetryCallbacks.push({fn,ms});
      if(window.captureReadTimers)window.backupRetryCallbacks.push({fn,ms});
      return 1;
    },
   },{enabled:true,now:()=>window.clock,
      load:async()=>{
       window.loads++;
       if(window.waitLoad)await new Promise(resolve=>window.resumeLoad=resolve);
       if(window.flaky && window.loads===1) throw new Error("Fixture first import stalled");
       const recordPlayStart=(slug,options)=>{
        const receipt={slug,options};window.calls.push(receipt);
        if(options.id===window.heldId){
         if(window.finishAck) return false;
         return new Promise(resolve=>window.finishAck=resolve);
        }
        if(options.id===window.deferId)throw Error('isolated receipt failure');
        if(!window.acknowledge)return false;
        window.confirmed.push(receipt);return true;
       };
       if(window.modern)recordPlayStart.durable=async (slug,options)=>{
         window.calls.push({slug,options});
         const committed=await new Promise(resolve=>window.finishSharedSave=resolve);
         if(committed)window.confirmed.push({slug,options});
         return committed;
       };
       return {PLAY_START_DURABLE_HANDOFF:1,recordPlayStart};
      }
   });
   </script>`;
  await context.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin===origin){
    if(u.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:html});
    if(u.pathname.startsWith('/src/')&&files[u.pathname.slice(5)])
      return route.fulfill({contentType:'text/javascript',body:files[u.pathname.slice(5)]});
    if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
   }
   unexpected.push(u.href);return route.abort();
  });
  await context.addInitScript(({begin})=>{
   const p=new URLSearchParams(location.search);
   window.denied=p.has('denied');
   window.offline=p.has('offline');
   window.failFactory=p.has('failFactory');
   window.acknowledge=!p.has('later');
   window.modern=p.has('modern');
   window.flaky=p.has('flaky');
   window.waitLoad=p.has('waitLoad');
   window.captureReadTimers=p.has('failBackupScan');
   window.failBackupScan=window.captureReadTimers?1:0;
   window.clock=begin+(p.has('later')?120000:0);
  },{begin});
  async function open(query,settle=true){const page=await context.newPage();await page.goto(origin+'/fixture?'+query);await page.waitForFunction(()=>window.handoff);if(settle)await page.evaluate(()=>window.handoff.flush());return page;}
  const empty=await open('denied');
  assert.deepEqual(await empty.evaluate(()=>({calls,loads})),{calls:[],loads:0});
  await empty.close();

  const readId='93f1e99b-1546-4a6f-8870-001123456797';
  const beforeRead=await open('denied&offline');
  await beforeRead.evaluate(async id=>{handoff.record(id);await handoff.flush();},readId);
  await beforeRead.close();
  const readRetry=await open('denied&modern&failBackupScan',false);
  await readRetry.waitForFunction(()=>window.backupRetryCallbacks.length===1);
  assert.deepEqual(await readRetry.evaluate(()=>({loads,calls,delays:backupRetryCallbacks.map(t=>t.ms)})),
    {loads:0,calls:[],delays:[15_000]});
  await readRetry.evaluate(()=>{const timer=backupRetryCallbacks.shift();window.clock+=timer.ms;window.failBackupScan=0;void timer.fn();});
  await readRetry.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await readRetry.evaluate(async()=>{finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await readRetry.evaluate(()=>confirmed),
    [{slug:'goriragouu',options:{id:readId,mode:'default',startedAt:begin}}]);
  await readRetry.close();

  const limitId='93f1e99b-1546-4a6f-8870-001123456798';
  const beforeLimit=await open('denied&offline');
  await beforeLimit.evaluate(async id=>{handoff.record(id);await handoff.flush();},limitId);
  await beforeLimit.close();
  const exhausted=await open('denied&modern&failBackupScan',false);
  for(const ms of [15_000,30_000,60_000]){
    await exhausted.waitForFunction(()=>window.backupRetryCallbacks.length===1);
    assert.deepEqual(await exhausted.evaluate(()=>backupRetryCallbacks.map(t=>t.ms)),[ms]);
    await exhausted.evaluate(async()=>{
      const timer=backupRetryCallbacks.shift();window.clock+=timer.ms;void timer.fn();
      await handoff.flush(); // join the IndexedDB attempt before checking the next delay
    });
  }
  assert.deepEqual(await exhausted.evaluate(()=>({loads,calls,delays:backupRetryCallbacks.map(t=>t.ms)})),
    {loads:0,calls:[],delays:[]});
  await exhausted.close();
  const laterRead=await open('denied&modern',false);
  await laterRead.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await laterRead.evaluate(async()=>{finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await laterRead.evaluate(()=>confirmed),
    [{slug:'goriragouu',options:{id:limitId,mode:'default',startedAt:begin}}]);
  await laterRead.close();

  const ambiguousId='93f1e99b-1546-4a6f-8870-001123456799';
  const localKey='goriragouu:play-start-handoff:v1:'+ambiguousId;
  const sourceAmbiguous=await open('denied&offline');
  await sourceAmbiguous.evaluate(async ({id,key,begin})=>{
    handoff.record(id);await handoff.flush();
    localStorage.setItem(key,JSON.stringify({startedAt:begin+2000,legacyAttempted:false}));
  },{id:ambiguousId,key:localKey,begin});
  const ambiguous=await open('failBackupScan');
  assert.deepEqual(await ambiguous.evaluate(()=>({loads,calls,delays:backupRetryCallbacks.map(t=>t.ms)})),
    {loads:0,calls:[],delays:[15_000]},'do not offer the local copy when the backup is unreadable');
  await ambiguous.evaluate(()=>{const timer=backupRetryCallbacks.shift();window.clock+=timer.ms;window.failBackupScan=0;void timer.fn();});
  await ambiguous.evaluate(()=>handoff.flush());
  assert.deepEqual(await ambiguous.evaluate(()=>calls),[],'both copies conflict even after read recovery');
  assert.equal(await ambiguous.evaluate(key=>JSON.parse(localStorage.getItem(key)).startedAt,localKey),begin+2000);
  // Remove the conflicting value only in this isolated browser fixture; the
  // separate real receipt must still be available after reopening.
  await sourceAmbiguous.evaluate(key=>localStorage.removeItem(key),localKey);
  await sourceAmbiguous.close();await ambiguous.close();
  const preserved=await open('denied&modern',false);
  await preserved.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await preserved.evaluate(async()=>{finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await preserved.evaluate(()=>confirmed),
    [{slug:'goriragouu',options:{id:ambiguousId,mode:'default',startedAt:begin}}]);
  await preserved.close();

  const first=await open('denied&offline');
  await first.evaluate(async id=>{handoff.record(id);await handoff.flush();},id);
  assert.deepEqual(await first.evaluate(()=>({calls,loads})),{calls:[],loads:0});
  await first.close();

  const resumed=await open('denied&later');
  const stored=page=>page.evaluate(async name=>{
   const req=indexedDB.open(name);
   const db=await new Promise((r,j)=>{req.onsuccess=()=>r(req.result);req.onerror=()=>j(req.error);});
   try{
    const q=db.transaction('receipts','readonly').objectStore('receipts').getAll();
    return await new Promise((r,j)=>{q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error);});
   }finally{db.close();}
  },dbName);
  assert.deepEqual((await stored(resumed)).map(JSON.parse),[{startedAt:begin,legacyAttempted:false}]);
  assert.deepEqual(await resumed.evaluate(()=>({calls,timers:events.timers})),{calls:[],timers:0});
  await resumed.evaluate(async()=>{
     window.denied=false;
     window.dispatchEvent(new Event('online'));
     await handoff.flush();
  });
  const receipt={slug:'goriragouu',options:{id,mode:'default',startedAt:begin}};
  assert.deepEqual(await resumed.evaluate(()=>({calls,confirmed})),{calls:[receipt],confirmed:[]});
  assert.equal((await stored(resumed)).length,1,'no durable acknowledgment means backup stays');
  await resumed.evaluate(async()=>{
    window.acknowledge=true;
    await handoff.flush(); // immediate retry must respect backoff
  });
  assert.equal(await resumed.evaluate(()=>calls.length),1);
  await resumed.evaluate(async()=>{window.clock+=61_000;await handoff.flush();});
  assert.deepEqual(await resumed.evaluate(()=>({calls,confirmed})),{calls:[receipt,receipt],confirmed:[receipt]});
  assert.equal((await stored(resumed)).length,0);
  await resumed.close();
  const cleared=await open('later');
  assert.deepEqual(await cleared.evaluate(()=>({calls,loads})),{calls:[],loads:0});
  await cleared.close();
  const restricted=await open('denied&offline');
  await restricted.evaluate(async id=>{handoff.record(id);await handoff.flush();},modernId);
  await restricted.close();
  const modern=await open('denied&later&modern',false);
  await modern.waitForFunction(()=>typeof window.finishSharedSave==='function');
  assert.equal((await stored(modern)).length,1,'the sender must preserve its copy while the shared write is pending');
  const modernReceipt={slug:'goriragouu',options:{id:modernId,mode:'default',startedAt:begin}};
  await modern.evaluate(async()=>{window.finishSharedSave(false);await handoff.flush();});
  assert.equal((await stored(modern)).length,1,'a shared write failure does not acknowledge or remove the original');
  assert.ok(await modern.evaluate(()=>events.timers>0),'a known durable API should arm a bounded retry even with localStorage denied');
  await modern.evaluate(()=>{window.clock+=61_000;void handoff.flush();});
  await modern.waitForFunction(()=>calls.length===2);
  await modern.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await modern.evaluate(()=>({calls,confirmed,denied})),{calls:[modernReceipt,modernReceipt],confirmed:[modernReceipt],denied:true});
  assert.equal((await stored(modern)).length,0,'a committed shared write permits removing only the old copy');
  await modern.close();
  const flakyId='93f1e99b-1546-4a6f-8870-001123456791';
  const seeded=await open('denied&offline');
  await seeded.evaluate(async id=>{handoff.record(id);await handoff.flush();},flakyId);
  await seeded.close();
  const flaky=await open('denied&later&modern&flaky');
  assert.deepEqual(await flaky.evaluate(()=>({loads,calls})),{loads:1,calls:[]});
  // Import failure schedules a retry asynchronously. Observe that transition
  // before reading counters, without advancing the fixture's retry clock.
  await flaky.waitForFunction(()=>events.timers>0,undefined,{polling:25,timeout:5000});
  assert.ok(await flaky.evaluate(()=>events.timers>0),'a failed first import must schedule a retry before capability is known');
  assert.equal((await stored(flaky)).length,1);
  await flaky.evaluate(async()=>{await handoff.flush();});
  assert.equal(await flaky.evaluate(()=>loads),1,'retry backoff stays in effect');
  await flaky.evaluate(()=>{window.clock+=61_000;void handoff.flush();});
  await flaky.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await flaky.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await flaky.evaluate(()=>confirmed),[{slug:'goriragouu',options:{id:flakyId,mode:'default',startedAt:begin}}]);
  assert.equal((await stored(flaky)).length,0);
  // The game backup is now empty. The next home must still wake the
  // shared sender using its own pending outbox marker, not a new play.
  await flaky.evaluate(async()=>{
    async function seed(name,store,entry,keyPath){
      const req=indexedDB.open(name,1);
      req.onupgradeneeded=()=>req.result.createObjectStore(store,{keyPath});
      const db=await new Promise((r,j)=>{req.onsuccess=()=>r(req.result);req.onerror=()=>j(req.error);});
      try{
        const tx=db.transaction(store,'readwrite');
        const done=new Promise((r,j)=>{tx.oncomplete=r;tx.onabort=()=>j(tx.error);});
        tx.objectStore(store).put(entry);await done;
      }finally{db.close();}
    }
    await seed('chameleonjp-lab-play-start-fallback-v1','receipts',{id:'batch-used',used:true},'id');
    await seed('chameleonjp-lab-play-start-batch-v2','buckets',{key:'fixture-pending',total:1,ack:0},'key');
  });
  await flaky.close();
  const markerOnly=await open('denied&later&modern');
  assert.deepEqual(await markerOnly.evaluate(()=>({loads,calls,denied})),{loads:1,calls:[],denied:true});
  await markerOnly.close();
  const stalled=await open('offline');
  const older='93f1e99b-1546-4a6f-8870-001123456792';
  const later='93f1e99b-1546-4a6f-8870-001123456793';
  const prefix='goriragouu:play-start-handoff:v1:';
  await stalled.evaluate(async ({older,later})=>{
   window.deferId=older;
   handoff.record(older);
   window.clock+=1000;
   handoff.record(later);
   window.offline=false;
   await handoff.flush();
  },{older,later});
  const read=await stalled.evaluate(({older,later,prefix})=>({confirmed,old:JSON.parse(localStorage.getItem(prefix+older))?.startedAt,next:localStorage.getItem(prefix+later)}),{older,later,prefix});
  assert.deepEqual(read,{confirmed:[{slug:'goriragouu',options:{id:later,mode:'default',startedAt:begin+1000}}],old:begin,next:null});
  await stalled.close();
  const a=await open('offline');
  const tab=await open('offline');
  const held='93f1e99b-1546-4a6f-8870-001123456794';
  await a.evaluate(held=>{
   window.heldId=held;handoff.record(held);
   window.offline=false;void handoff.flush();
  },held);
  await a.waitForFunction(()=>typeof window.finishAck==='function');
  await tab.evaluate(({prefix,held,begin})=>{
   localStorage.setItem(prefix+held,JSON.stringify({startedAt:begin,legacyAttempted:true}));
  },{prefix,held,begin});
  // The acknowledging tab must see the other tab's update before ACK.
  // WebKit propagates localStorage across processes asynchronously.
  await a.waitForFunction(({key,value})=>localStorage.getItem(key)===value,
   {key:prefix+held,value:JSON.stringify({startedAt:begin,legacyAttempted:true})},
   {polling:25,timeout:5000});
  await a.evaluate(async()=>{finishAck(true);await handoff.flush();});
  const changed=await tab.evaluate(({prefix,held})=>JSON.parse(localStorage.getItem(prefix+held)),{prefix,held});
  assert.deepEqual(changed,{startedAt:begin,legacyAttempted:true});
  await a.close();await tab.close();
  const pendingId='93f1e99b-1546-4a6f-8870-001123456795';
  const seed=await open('offline&denied');
  await seed.evaluate(async id=>{handoff.record(id);await handoff.flush();},pendingId);
  assert.equal((await stored(seed)).length,1);
  await seed.close();
  const slow=await open('denied&modern&waitLoad',false);
  await slow.waitForFunction(()=>typeof window.resumeLoad==='function');
  const fast=await open('denied&modern',false);
  await fast.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await fast.evaluate(async()=>{finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await fast.evaluate(()=>confirmed),[{slug:'goriragouu',options:{id:pendingId,mode:'default',startedAt:begin}}]);
  assert.equal((await stored(fast)).length,0);
  await slow.evaluate(async()=>{
   resumeLoad();
   // If the old tab attempts a second durable write, finish it so the test
   // fails on the duplicate assertion, not on a timeout.
   const stop=setInterval(()=>window.finishSharedSave?.(true),10);
   try{await handoff.flush();}finally{clearInterval(stop);}
  });
  assert.deepEqual(await slow.evaluate(()=>calls),[],'stale IndexedDB snapshots must not hand off a receipt a second time');
  await fast.close();await slow.close();

  const changedId='93f1e99b-1546-4a6f-8870-001123456796';
  const source=await open('offline&denied');
  await source.evaluate(async id=>{handoff.record(id);await handoff.flush();},changedId);
  const awaiting=await open('denied&modern&waitLoad',false);
  await awaiting.waitForFunction(()=>typeof window.resumeLoad==='function');
  const replacement={startedAt:begin+1000,legacyAttempted:true};
  await source.evaluate(async ({name,id,replacement})=>{
    const req=indexedDB.open(name);
    const db=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    try{
      const tx=db.transaction('receipts','readwrite');
      const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});
      tx.objectStore('receipts').put(JSON.stringify(replacement),id);
      await done;
    }finally{db.close();}
  },{name:dbName,id:changedId,replacement});
  await awaiting.evaluate(async()=>{
   resumeLoad();
   const stop=setInterval(()=>window.finishSharedSave?.(true),10);
   try{await handoff.flush();}finally{clearInterval(stop);}
  });
  assert.deepEqual(await awaiting.evaluate(()=>calls),[],'a changed receipt must not be sent using an older identity');
  assert.deepEqual((await stored(source)).map(JSON.parse),[replacement],'do not erase the changed receipt');
  await source.close();await awaiting.close();

  for(const side of ['local','backup']){
   const id=side==='local'?'f7be0377-8ef0-4ef0-af00-cd5556cfce72':'7d06d34f-6efc-401e-83e2-453a8efc72f1';
   const tab=await open('offline&denied&failFactory');
   await tab.evaluate(async id=>{handoff.record(id);await handoff.flush();},id);
   await tab.waitForFunction(()=>storageRetryCallbacks.length===1);
   await tab.evaluate(async side=>{
    if(side==='local')window.denied=false;
    else window.failFactory=false;
    window.clock+=30000;
    const retry=storageRetryCallbacks.shift();
    await retry.fn();
   },side);
   if(side==='backup'){
    // The timer is fire-and-forget; observe the transaction rather than
    // closing mid-write or calling flush yourself to make the test pass.
    await tab.waitForFunction(async ({id,dbName})=>{
     const req=indexedDB.open(dbName);
     const db=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
     try {
      const read=db.transaction('receipts').objectStore('receipts').get(id);
      return await new Promise((resolve,reject)=>{read.onsuccess=()=>resolve(typeof read.result==='string');read.onerror=()=>reject(read.error);});
     }finally{db.close();}
    },{id,dbName},{polling:50,timeout:5000});
   }
   assert.equal(await tab.evaluate(()=>loads),0);
   await tab.close();
   const reopened=await open('offline');
   const row=await reopened.evaluate(async ({id,side,dbName})=>{
    if(side==='local')return JSON.parse(localStorage.getItem('goriragouu:play-start-handoff:v1:'+id));
    const req=indexedDB.open(dbName);
    const db=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    try {
     const read=db.transaction('receipts').objectStore('receipts').get(id);
     const raw=await new Promise((resolve,reject)=>{read.onsuccess=()=>resolve(read.result);read.onerror=()=>reject(read.error);});
     return raw ? JSON.parse(raw) : null;
    }finally{db.close();}
   },{id,side,dbName});
   assert.deepEqual(row,{startedAt:begin,legacyAttempted:false},'only '+side+' becomes writable, original identity and day survive close');
   assert.equal(await reopened.evaluate(()=>loads),0);
   await reopened.close();
  }
  const collision=await open('offline&denied&failFactory');
  const collisionId='db513833-ae0f-4fcc-a037-a67aec55658d';
  await collision.evaluate(async id=>{handoff.record(id);await handoff.flush();},collisionId);
  await collision.waitForFunction(()=>storageRetryCallbacks.length===1);
  const left=await collision.evaluate(({id,begin})=>{
   window.denied=false;window.clock+=30000;
   const key='goriragouu:play-start-handoff:v1:'+id;
   const older={startedAt:begin-60_000,legacyAttempted:true};
   localStorage.setItem(key,JSON.stringify(older));
   storageRetryCallbacks.shift().fn();
   return {raw:JSON.parse(localStorage.getItem(key)),loads};
  },{id:collisionId,begin});
  assert.deepEqual(left,{raw:{startedAt:begin-60_000,legacyAttempted:true},loads:0});
  await collision.close();
  assert.deepEqual(unexpected,[]);
  console.log('PASS '+(engine===webkit?'WebKit':'Chromium')+': original play receipt survives offline/denied tab close, sends once after durable handoff is possible, no external traffic.');
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
