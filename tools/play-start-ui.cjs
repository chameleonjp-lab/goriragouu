const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {resolve,extname,basename}=require('node:path');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.BROWSER_ENGINE||'chromium';
const root=resolve(__dirname,'..');
const official='https://chameleonjp-lab.github.io/goriragouu/';
const gameUrl=official+'?device=sp&quality=low';
const mime={'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.jpg':'image/jpeg','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
async function until(check,message){for(let i=0;i<240;i++){const v=await check();if(v)return v;await new Promise(r=>setTimeout(r,25));}assert.fail(message);}
(async()=>{
 const browser=await {chromium,webkit}[engine].launch(engine==='chromium'?{
  ...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']
 }:{});
 try{
  const ctx=await browser.newContext({viewport:{width:402,height:874},locale:'en-US',serviceWorkers:'block'});
  const receipts=[],blocked=[];
  await ctx.addInitScript(()=>{window.open=()=>null;});
  await ctx.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin==='https://chameleonjp-lab.github.io'&&u.pathname==='/chameleonjp_lab/play-start.js'){
    return r.fulfill({contentType:'text/javascript',body:`
      export const PLAY_START_DURABLE_HANDOFF=1;
      export async function recordPlayStart(slug,options){
        await fetch('/goriragouu/_fixture_start',{method:'POST',body:JSON.stringify({slug,options})});return true;
      }
      recordPlayStart.batchOnlyProtocol=1;
      recordPlayStart.durable=recordPlayStart;
    `});
   }
   if(u.href.startsWith(official)){
    const tail=decodeURIComponent(u.pathname.slice('/goriragouu/'.length))||'index.html';
    if(tail==='_fixture_start'){receipts.push(r.request().postDataJSON());return r.fulfill({json:true});}
    if(tail==='_fixture_rank.js')return r.fulfill({contentType:'text/javascript',body:'export function createClient(){return {rpc(){return {abortSignal:async()=>({data:[],error:null})}}}}'});
    const f=tail.startsWith('_fixture_three/')?resolve(root,'node_modules/three/build',basename(tail)):resolve(root,tail);
    if(!f.startsWith(root+'/'))return r.abort();
    let body;
    try{body=await readFile(f);}catch{return r.fulfill({status:404});}
    if(tail==='src/game.js')body=body.toString()
      .replace('https://cdn.jsdelivr.net/npm/three@0.185.1/build/three.module.min.js','/goriragouu/_fixture_three/three.module.min.js')
      .replace('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.110.9/+esm','/goriragouu/_fixture_rank.js')
      .replace('  new GorillaRainGame();','  window.__testGame = new GorillaRainGame();');
    return r.fulfill({body,contentType:mime[extname(f)]||'application/octet-stream'});
   }
   blocked.push(u.hostname); return r.abort();
  });
  const opened=async()=>{const p=await ctx.newPage();
   await p.goto(gameUrl);
   await until(()=>p.evaluate(()=>window.__GORILLA_RAIN_READY__===true),'game must initialize');
   await p.evaluate(()=>{
    const handoff=window.__testGame.startHandoff, original=handoff.record.bind(handoff);
    window.fixtureStartCalls=[];
    handoff.record=(...args)=>{window.fixtureStartCalls.push(args);return original(...args);};
   });
   return p;
  };
  const early=await opened();assert.equal(receipts.length,0);
  await early.locator('#start-button').click();
  await early.locator('#pause-button').click();
  await until(()=>early.evaluate(()=>window.__testGame.mode==='paused'),'countdown was not paused');
  assert.equal(await early.evaluate(()=>window.fixtureStartCalls.length),0,'paused countdown must not call the start hook');
  assert.equal(receipts.length,0,'pausing the countdown does not record a start');
  await early.close();
  const ids=[];
  for(const name of ['', 'Fixture']) {
   const p=await opened();
   await p.locator('#player-name-input').fill(name);
   await p.locator('#start-button').click();
   const wanted=receipts.length+1;
   await until(()=>p.evaluate(()=>window.__testGame.mode==='playing'),'real play must begin');
   await until(()=>receipts.length===wanted,'real play must produce one start');
   assert.equal(await p.evaluate(()=>window.fixtureStartCalls.length),1,'first real play must invoke start once');
   const id=receipts.at(-1).options.id;
   assert.equal(receipts.at(-1).slug,'goriragouu');
   assert.match(id,/^[0-9a-f-]{36}$/);
   if(name)assert.equal(id,await p.evaluate(()=>window.__testGame.scorePlay.id));
   ids.push(id);
   await p.locator('#pause-button').click();
   await until(()=>p.evaluate(()=>window.__testGame.mode==='paused'),'battle pause did not take effect');
   await p.locator('#resume-button').click();
   await until(()=>p.evaluate(()=>window.__testGame.mode==='playing'),'battle did not resume');
   assert.equal(await p.evaluate(()=>window.fixtureStartCalls.length),1,'resume must not call the start hook again');
   assert.equal(receipts.length,wanted,'resuming a started battle must not issue a second start');
   await p.close();
  }
  assert.equal(new Set(ids).size,2);
  assert.deepEqual(receipts.map(x=>x.options.id),ids);
  assert.ok(!blocked.some(x=>x.endsWith('.supabase.co')),'must never request production Supabase');
  console.log(engine+': abandoned countdown 0, two actual starts 2 with matching distinct IDs, no production Supabase traffic');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
