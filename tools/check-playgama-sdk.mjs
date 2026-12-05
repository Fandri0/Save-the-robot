import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';

// Isolated QA browser only. This replaces SDK, never requests real ads.
const host = 'http://127.0.0.1:' + (process.argv[2] ?? '9223');
const origin = process.argv[3] ?? 'http://127.0.0.1:5181';
const target = await (await fetch(host + '/json/new?about:blank', {method:'PUT'})).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => { socket.onopen = r; });
let serial = 0;
const pending = new Map(), errors = [], checks = [];
const mock = `
window.sdkChecks={ready:0,loads:[],writes:0,events:{},storageBeforeCanvas:false,initBeforeCanvas:false};
const c=window.sdkChecks;
const events=()=>({on(e,f){(c.events[e]??=[]).push(f)},off(e,f){c.events[e]=(c.events[e]??[]).filter(x=>x!==f)}});
window.emitSdk=(e,v)=>(c.events[e]??[]).slice().forEach(f=>f(v));
const names={PAUSE_STATE_CHANGED:'pause',AUDIO_STATE_CHANGED:'audio',REWARDED_STATE_CHANGED:'reward',INTERSTITIAL_STATE_CHANGED:'interstitial'};
const states={LOADING:'loading',OPENED:'opened',CLOSED:'closed',REWARDED:'rewarded',FAILED:'failed'};
window.bridge={
 EVENT_NAME:names,REWARDED_STATE:states,INTERSTITIAL_STATE:states,
 PLATFORM_ID:{STANDALONE:'standalone',MOCK:'mock',QA_TOOL:'qa_tool'},PLATFORM_MESSAGE:{GAME_READY:'game_ready'},
 async initialize(){c.initBeforeCanvas=!document.querySelector('#game canvas');if(location.search.includes('fail=init'))throw Error('QA initialization failure');await new Promise(r=>setTimeout(r,200))},
 setGameLoadingProgress(p){c.loads.push(p)},
 platform:{...events(),id:'playgama',language:new URLSearchParams(location.search).get('lang') ?? 'en',isPaused:false,isAudioEnabled:true,
 async sendMessage(m){if(m==='game_ready'){c.ready++;c.readyCanvas=!!document.querySelector('#game canvas')}}},
 storage:{async get(){c.storageBeforeCanvas=!document.querySelector('#game canvas');if(location.search.includes('fail=storage'))throw Error('QA storage failure');return [JSON.parse(sessionStorage.getItem('qa-save')??'null')]},
 async set(k,v){c.writes++;sessionStorage.setItem('qa-save',JSON.stringify(v[0]))}},
 advertisement:{...events(),isRewardedSupported:true,isInterstitialSupported:true,
 showRewarded(p){c.rewardPlacement=p;c.rewardCalls=(c.rewardCalls??0)+1},
 showInterstitial(p){c.interstitialPlacement=p;this.interstitialState='loading';emitSdk('interstitial','loading');setTimeout(()=>{this.interstitialState='closed';emitSdk('interstitial','closed')},100)}}
};`;
function send(method, params={}) { return new Promise((resolve,reject)=>{pending.set(++serial,{resolve,reject});socket.send(JSON.stringify({id:serial,method,params}))}); }
socket.onmessage=({data})=>{
 const m=JSON.parse(data);
 if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}
 if(m.method==='Fetch.requestPaused') void send('Fetch.fulfillRequest',{requestId:m.params.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/javascript'}],body:Buffer.from(mock).toString('base64')});
 if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
};
async function js(expression){const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
async function wait(expression){for(let i=0;i<600;i++){if(await js(expression))return;await new Promise(r=>setTimeout(r,50))}throw Error('Timeout '+expression)}
try {
 await send('Page.enable');await send('Runtime.enable');
 await send('Fetch.enable',{patterns:[{urlPattern:'*/playgama-bridge.js'}]});
 await send('Page.navigate',{url:origin});
 await wait('window.sdkChecks?.ready===1');
 console.log('Startup:',await js('sdkChecks'));
 assert.equal(await js('sdkChecks.initBeforeCanvas&&sdkChecks.storageBeforeCanvas&&sdkChecks.readyCanvas'),true);
 assert.equal(await js('document.documentElement.lang'),'en');
 assert.equal(await js('document.title'),'Save the Robot');
 assert.equal(await js('document.querySelector("#game-shell").hidden'),false,'Game shell is visible after Bridge startup');
 assert.equal(await js('document.querySelector("#status b").textContent'),'Draw a shield');
 for (const [requested, expected] of [['ru', 'ru'], ['es', 'en']]) {
   await send('Page.navigate',{url:origin+'/?lang='+requested});
   await wait('window.sdkChecks?.ready===1');
   assert.equal(await js('document.documentElement.lang'),expected);
   assert.equal(await js('document.querySelector("#welcome-title").textContent'),expected==='ru'?'Спаси робота':'Save the Robot');
 }
 assert.deepEqual(await js('[sdkChecks.loads[0],sdkChecks.loads.at(-1)]'),[0,100]);
 checks.push('SDK initialization and batch save restore before canvas; loading 0→100 and Game Ready once');
 await js('document.querySelector("#welcome").close();document.querySelector("#open-shop").click()');
 await wait('!document.querySelector("#shop-reward").disabled');
 assert.equal(await js('document.querySelector("#shop-coins").textContent'),'0');
 await js('document.querySelector("#shop-reward").click()');
 await wait('sdkChecks.rewardCalls===1');
 assert.equal(await js('sdkChecks.rewardPlacement'),'shop_coins');
 await js('emitSdk("reward","opened");emitSdk("reward","rewarded");emitSdk("reward","rewarded");emitSdk("reward","closed")');
 await wait('document.querySelector("#shop-coins").textContent==="50"');
 await wait('sdkChecks.writes===1');
 assert.equal(await js('document.querySelector("#shop-reward").disabled'),true);
 checks.push('Rewarded duplicate event grants 50 exactly once, saved through Bridge, 120s cooldown');
 await send('Page.navigate',{url:origin+'/?reload=1'});
 await wait('window.sdkChecks?.ready===1');
 await js('document.querySelector("#welcome").close();document.querySelector("#open-shop").click()');
 assert.equal(await js('document.querySelector("#shop-coins").textContent'),'50');
 assert.equal(await js('document.querySelector("#shop-reward").disabled'),true);
 checks.push('Bridge balance and cooldown restored after reload');
 for(const state of ['closed','failed']) {
   await js('(()=>{const s=JSON.parse(sessionStorage.getItem("qa-save"));delete s.adReward;sessionStorage.setItem("qa-save",JSON.stringify(s))})()');
   await send('Page.navigate',{url:origin+'/?state='+state});await wait('window.sdkChecks?.ready===1');
   await js('document.querySelector("#welcome").close();document.querySelector("#open-shop").click()');
   await wait('!document.querySelector("#shop-reward").disabled');
   await js('document.querySelector("#shop-reward").click()');await wait('sdkChecks.rewardCalls===1');
   await js('emitSdk("reward",'+JSON.stringify(state)+');emitSdk("reward","rewarded")');
   await wait('!document.querySelector("#shop-reward").disabled');
   assert.equal(await js('document.querySelector("#shop-coins").textContent'),'50');
   checks.push(state+' and late reward event grant nothing');
 }
 const soundEvents=await js('(async()=>{const {game}=await import(performance.getEntriesByType("resource").find(e=>new URL(e.name).pathname==="/src/main.ts").name);const events=[];game.sound.on("mute",(_,value)=>events.push(value));emitSdk("audio",false);emitSdk("audio",true);return events})()');
 assert.deepEqual(soundEvents,[true,false]);
 const audioCheck=await js('(async()=>{const r=await import(performance.getEntriesByType("resource").find(e=>new URL(e.name).pathname==="/src/rewarded.ts").name);let mute=false;r.setRewardPauseHandler(v=>mute=v);emitSdk("pause",true);const a=r.isAdActive();emitSdk("audio",false);emitSdk("pause",false);const b=r.isAdActive();const muted=mute;emitSdk("audio",true);return {a,b,muted,after:mute}})()');
 console.log('Audio:',audioCheck);
 assert.deepEqual(audioCheck,{a:true,b:false,muted:true,after:false});
 checks.push('Platform pause and audio reasons remain independent');
 await js('(async()=>{const r=await import(performance.getEntriesByType("resource").find(e=>new URL(e.name).pathname==="/src/rewarded.ts").name);await r.watchLevelTransition()})()');
 assert.equal(await js('sdkChecks.interstitialPlacement'),'level_transition');
 checks.push('Interstitial request closes and returns control');
 await js('bridge.platform.id="mock"');
 assert.equal(await js('(async()=>{const r=await import(performance.getEntriesByType("resource").find(e=>new URL(e.name).pathname==="/src/rewarded.ts").name);return r.rewardStatus().available})()'),false);
 checks.push('Local mock platform cannot grant real currency');
 for(const fault of ['init','storage']){
   await send('Page.navigate',{url:origin+'/?fail='+fault});
   await wait('document.querySelector("#playgama-start-error")?.open');
   assert.equal(await js('!!document.querySelector("#game canvas")'),false);
   assert.equal(await js('!!document.querySelector("#playgama-start-retry")'),true);
   checks.push(fault+' failure offers retry before game starts');
 }
 assert.deepEqual(errors,[]);
 const report={checks,errors,realPlaygamaAdTested:false};
 await writeFile('docs/playgama-sdk-verification.json',JSON.stringify(report,null,2)+'\n');console.log(report);
} finally {socket.close();await fetch(host+'/json/close/'+target.id)}

