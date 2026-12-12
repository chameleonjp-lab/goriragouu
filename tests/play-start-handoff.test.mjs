import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createPlayStartHandoff } from '../src/play-start-handoff.js';
const gameSource = await readFile(new URL('../src/game.js', import.meta.url), 'utf8');
const uid = n => '93f1e99b-1546-4a6f-8870-'+String(n).padStart(12,'0');
const date = Date.parse('2026-12-06T14:59:59Z');

function compileGame(source, handoff, legacy) {
  // Run the actual class methods, not a second implementation of their logic.
  // The original dynamic import alone is replaced by a mock, never sent.
  source = source.replace(
    'void import(/* @vite-ignore */ "https://chameleonjp-lab.github.io/chameleonjp_lab/play-start.js").then(module => module.recordPlayStart("goriragouu")).catch(() => {});',
    'legacy("goriragouu");',
  );
  function pair(start, end) {
    const lo=source.indexOf('  '+start+'('), hi=source.indexOf('  '+end+'(',lo+1);
    assert.ok(lo>=0&&hi>lo);
    return source.slice(lo,hi);
  }
  const ui=new Proxy({}, {get:(obj, key)=>obj[key]??={classList:{add(){},remove(){}}, focus(){}}});
  const env={hidden:false,body:{classList:{add(){},remove(){}}}};
  const Game = Function('ui','document','window','setText','t','SeededRandom','CLIENT_VERSION','legacy',
    'return class Game {\n'+pair('startNewGame','showScreen')+pair('pauseGame','frame')+'}')(
    ui,env,{requestAnimationFrame:f=>f(),clearTimeout(){}},()=>{},s=>s,class {},'fixture',legacy);
  let i=10;
  const game=Object.assign(new Game(),{
    startHandoff:handoff,mode:'home',gameElapsed:0,pendingPlayStart:false,hasFixedSeed:true,seed:1,
    bananaField:{},scoreSubmissionRunId:0,controls:{reset(){}},sound:{countdown(){}},showToast(){},
    scoreQueue:{capture(name, version){return name?{id:uid(++i),name,version}:null}},
    setLabNavigationLocked(){},setRankingStatus(){},prepareResultRanking(){},resetGameState(){this.gameElapsed=0;},showScreen(){},
  });
  return {game,env};
}
function scenario(game,env){
  game.startNewGame();
  game.updateCountdown(0.2);
  // Background during initial countdown: still zero until first gameplay.
  game.pauseGame();
  game.resumeGame();
  game.updateCountdown(4);
  game.gameElapsed=1;
  game.pauseGame();
  game.resumeGame();
  game.updateCountdown(2);
  game.handleWebGLContextLost({preventDefault(){}});
  game.handleWebGLContextRestored();
  game.updateCountdown(2);
  env.hidden=true;
  game.handleWebGLContextLost({preventDefault(){}});
  game.handleWebGLContextRestored();
  assert.equal(game.mode,'paused');
  env.hidden=false;
  game.resumeGame();
  game.updateCountdown(2);
}
test('isolated actual gameplay methods: pause, foreground/hidden WebGL recovery, replay',async()=>{
  const starts=[];
  const loaded=process.env.ORIGINAL_GAME ? await readFile(process.env.ORIGINAL_GAME,'utf8') : null;
  if(loaded) {
    const calls=[], baseline=compileGame(loaded,null,slug=>calls.push(slug));
    scenario(baseline.game,baseline.env);
    assert.deepEqual(calls,Array(4).fill('goriragouu'));
  }
  const {game,env}=compileGame(gameSource,{record:id=>starts.push(id)},()=>assert.fail('unexpected old trigger'));
  game.displayName='named player';
  game.startNewGame();
  assert.deepEqual(starts,[],'click alone must not count');
  game.mode='home'; // user leaves the first countdown
  scenario(game,env);
  const named=game.scorePlay.id;
  assert.deepEqual(starts,[named],'the existing score receipt is not re-identified');
  game.displayName='';
  game.startNewGame();
  game.handleWebGLContextLost({preventDefault(){}});
  game.handleWebGLContextRestored();
  assert.deepEqual(starts,[named], 'WebGL restore before gameplay is not a start');
  game.updateCountdown(4);
  assert.deepEqual(starts,[named,undefined], 'new anonymous run counts once, despite restoration during countdown');
});
test('durable outbox across import failure, old undefined reply, reload, date boundary and new guest',async()=>{
  let now=date,counter=32;
  const data=new Map();
  const storage={
    get length(){return data.size},key:index=>[...data.keys()][index]??null,
    getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key),
  };
  const makeWin=()=>Object.assign(new EventTarget(),{
    localStorage:storage,navigator:{onLine:true},crypto:{randomUUID:()=>uid(++counter)},setTimeout(){return 1},clearTimeout(){},
  });
  const attempts=[],calls=[];
  const first=makeWin();
  const original = createPlayStartHandoff(first,{enabled:true,now:()=>now,load:async n=>{
    attempts.push(n);
    if(n===0)throw new Error('offline module');
    return {recordPlayStart:(slug,options)=>{calls.push({slug,options});}};
  }});
  original.record(uid(1));
  await original.flush();
  assert.deepEqual(attempts,[0]);
  assert.deepEqual([...data.values()].map(JSON.parse),[{startedAt:date,legacyAttempted:false}]);
  now+=31_000;
  await original.flush();
  assert.deepEqual(attempts,[0,1],'stuck module maps must get a distinct retry URL');
  assert.equal(calls.length,1);
  assert.equal(data.size,1,'undefined from older module is not a durable receipt');
  now+=61_000;
  await original.flush();
  assert.deepEqual(attempts,[0,1,2]);
  assert.equal(calls.length,1,'old API never called again for this UUID');
  const legacyTab=makeWin();
  const stillOld=createPlayStartHandoff(legacyTab,{enabled:true,now:()=>now,load:async()=>({
    recordPlayStart:(_slug,_options)=>assert.fail('reload must not re-call old runtime for this UUID'),
  })});
  await stillOld.flush();
  const fresh=makeWin();
  fresh.navigator.onLine=false;
  const restored=createPlayStartHandoff(fresh,{enabled:true,now:()=>now,load:async()=>({
    PLAY_START_DURABLE_HANDOFF:1,
    recordPlayStart:(slug,options)=>{calls.push({slug,options});return true;}
  })});
  restored.record();
  assert.equal(data.size,2);
  fresh.navigator.onLine=true;
  fresh.dispatchEvent(new Event('online'));
  await restored.flush();
  assert.deepEqual(calls,[
    {slug:'goriragouu',options:{id:uid(1),mode:'default',startedAt:date}},
    {slug:'goriragouu',options:{id:uid(1),mode:'default',startedAt:date,legacyOwned:true}},
    {slug:'goriragouu',options:{id:uid(33),mode:'default',startedAt:date+92_000}},
  ]);
  assert.equal(data.size,0);
});
test('storage quota failure and stalled import do not block game start or enter a fast loop',async()=>{
  const now=()=>date;
  let failImport;
  const delays=[];
  let requests=0, uuidCounter=71;
  const styles=new EventTarget();
  const storage={length:0,key(){},getItem(){return null;},setItem(){throw new Error('quota');},removeItem(){}};
  const win=Object.assign(styles,{
    localStorage:storage,navigator:{onLine:true},crypto:{randomUUID:()=>uid(++uuidCounter)},
    setTimeout(callback,delay){assert.ok(delay>=1000);delays.push(delay);return delays.length;},clearTimeout(){},
  });
  const records=createPlayStartHandoff(win,{enabled:true,now,load:()=>{
    requests++;
    return new Promise((_,reject)=>{failImport=reject;});
  }});
  const {game}=compileGame(gameSource,records,()=>assert.fail('unexpected old trigger'));
  for(let i=0;i<4;i++){
    game.startNewGame();
    game.updateCountdown(4);
    assert.equal(game.mode,'playing');
  }
  assert.equal(requests,1);
  assert.equal(uuidCounter,75);
  failImport(new Error('unavailable'));
  await records.flush();
  assert.equal(requests,1);
  // Four starts share one local-storage retry and one network retry;
  // neither may create a new timer per start or bypass the send backoff.
  assert.deepEqual(delays,[1000,30000]);
});
test('legacy ownership is written and verified before invoking the old API',async()=>{
  let attempts=0;
  const data=new Map();
  let quota=false;
  const storage={
    get length(){return data.size},key:index=>[...data.keys()][index]??null,
    getItem:key=>data.get(key)??null,setItem:(key,value)=>{if(quota) throw new Error('quota');data.set(key,value);},
  };
  const held=new Set();
  const locks={request:async (name,options,fn)=>{
    if(held.has(name)) return fn(null);
    held.add(name);try{return await fn({name});}finally{held.delete(name);}
  }};
  const makeWin=()=>Object.assign(new EventTarget(),{
    localStorage:storage,navigator:{onLine:true,locks},crypto:{randomUUID:()=>uid(61)},setTimeout(){},clearTimeout(){},
  });
  const options={
    enabled:true,now:()=>date,
    load:async()=>({PLAY_START_LEGACY_UUID:1,recordPlayStart:(_slug)=>{
      attempts++;
      assert.equal(JSON.parse([...data.values()][0]).legacyAttempted,true);
    }}),
  };
  const a=createPlayStartHandoff(makeWin(),options);
  quota=true;
  a.record(uid(61));
  await a.flush();
  assert.equal(attempts,0,'no legacy side effect without a durable routing decision');
  quota=false;
  const b=createPlayStartHandoff(makeWin(),options);
  b.record(uid(61));
  const c=createPlayStartHandoff(makeWin(),options);
  await Promise.all([b.flush(),c.flush()]);
  assert.equal(attempts,1,'shared lock and persisted marker limit old invocations across tabs');
  assert.equal(data.size,1,'legacy API does not acknowledge durability');
});


test('unrecognized one-argument module cannot create an independent server UUID',async()=>{
  const storage=new Map();
  let clock=date, legacyCalls=0;
  const durableCalls=[];
  const win=Object.assign(new EventTarget(),{
    navigator:{onLine:true},crypto:{randomUUID:()=>uid(81)},
    localStorage:{
      get length(){return storage.size},key:i=>[...storage.keys()][i]??null,
      setItem:(key,value)=>storage.set(key,value),getItem:key=>storage.get(key)??null,
      removeItem:key=>storage.delete(key),
    },
    setTimeout(){},clearTimeout(){},
  });
  const queue=createPlayStartHandoff(win,{enabled:true,now:()=>clock,load:async attempt=>attempt===0
    ? {recordPlayStart(_slug){legacyCalls++;}}
    : {PLAY_START_DURABLE_HANDOFF:1,recordPlayStart(slug,options){durableCalls.push({slug,options});return true;}}});
  queue.record();
  await queue.flush();
  assert.equal(legacyCalls,0);
  assert.deepEqual([...storage.values()].map(JSON.parse),[{startedAt:date,legacyAttempted:false}]);
  clock+=31_000;
  await queue.flush();
  assert.deepEqual(durableCalls,[{slug:'goriragouu',options:{id:uid(81),mode:'default',startedAt:date}}]);
  assert.equal(storage.size,0);
});
