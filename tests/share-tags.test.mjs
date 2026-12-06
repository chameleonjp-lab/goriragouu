import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateScore,formatScore} from '../src/rules.js';
import {prepareGorillaResultImage,shareGorillaResultImage} from '../src/result-image.js';

const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
const url='https://chameleonjp-lab.github.io/goriragouu/';
const ids=['ja','en','es','pt-BR','zh-Hans','fr','de','ko','ru','it','zh-Hant','id','tr','vi','th'];
const methods=['  async shareGame(','  prepareResultShare(','  async shareContent('].map(signature=>{
 const start=source.indexOf(signature);assert.ok(start>=0);
 const end=source.indexOf('\n  }',start)+4;return source.slice(start,end);
}).join('\n');

for(const id of ids)test(`${id}: real home/result share methods retain result, URL and two official tags`,async()=>{
 const dictionary=JSON.parse(readFileSync(new URL(`../src/locales/${id}.json`,import.meta.url),'utf8'));
 const t=(key,params={})=>dictionary[key].replace(/\{(\w+)\}/g,(_,name)=>String(params[name]??`{${name}}`));
 const intents=[];
 const window={open:href=>{intents.push(new URL(href));return {opener:null}}};
 const fields={};
 const stub={
  textContent:'',querySelector:()=>({...stub}),removeAttribute(){},click(){},
 };
 const elements=new Map();
 const byId=key=>{if(!elements.has(key))elements.set(key,{...stub});return elements.get(key)};
 const document={
  // A failed browser canvas still offers the exact real X text fallback.
  getElementById:byId,
  querySelector:()=>stub,querySelectorAll:()=>[],createElement:()=>({getContext:()=>null}),
 };
 const oldDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
 const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
 const ui={homeShareButton:{},resultTitle:byId('result-title'),resultTime:byId('result-time'),resultBananas:byId('result-bananas'),resultScore:byId('result-score')};
 const Share=Function('t','GAME_URL','window','ui','prepareGorillaResultImage','getLanguage',`return class {
  ${methods}
  captureResultGorilla(){return null;}
 }`)(t,url,window,ui,prepareGorillaResultImage,()=>id);
 try {
  Object.defineProperty(globalThis,'document',{value:document,configurable:true});
  Object.defineProperty(globalThis,'window',{value:window,configurable:true});
  const game=new Share();await game.shareGame();
  for(const cleared of [false,true])for(const [seconds,bananas] of [[60,0],[65,10],[120,120]]){
   game.lastCleared=cleared;
   ui.resultTitle.textContent=t(cleared?'clearTitle':'caughtTitle');
   ui.resultTime.textContent=seconds.toFixed(1);
   ui.resultBananas.textContent=String(bananas);
   ui.resultScore.textContent=formatScore(calculateScore(seconds,bananas));
   game.prepareResultShare();shareGorillaResultImage();
   assert.ok(intents.at(-1).searchParams.get('text').includes(ui.resultScore.textContent));
   assert.ok(intents.at(-1).searchParams.get('text').includes(ui.resultTitle.textContent));
  }
  assert.equal(intents.length,7);
  for(const intent of intents){
   assert.equal(intent.origin,'https://x.com');assert.equal(intent.pathname,'/intent/tweet');
   const text=intent.searchParams.get('text');assert.ok(text.includes(url));
   assert.equal(text.split('#ゴリラ豪雨').length,2);assert.equal(text.split('#ゲーム制作').length,2);
   const weight=[...text.replaceAll(url,'x'.repeat(23))].reduce((n,c)=>n+(c.codePointAt(0)>0x10ff?2:1),0);
   assert.ok(weight<=280,`${id}: ${weight}`);
  }
 } finally {
  if(oldDocument)Object.defineProperty(globalThis,'document',oldDocument);else delete globalThis.document;
  if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else delete globalThis.window;
 }
});
