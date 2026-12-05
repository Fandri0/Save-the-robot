import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
const host='http://127.0.0.1:'+(process.argv[2]??'9223');
const origin=process.argv[3]??'http://127.0.0.1:5182';
const target=await(await fetch(host+'/json/new?about:blank',{method:'PUT'})).json();
const socket=new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r=>{socket.onopen=r});
let id=0;const pending=new Map(),errors=[];
function send(method,params={}){return new Promise((resolve,reject)=>{pending.set(++id,{resolve,reject});socket.send(JSON.stringify({id,method,params}))})}
socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text)};
async function js(expression){const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value}
try{
 await send('Page.enable');await send('Runtime.enable');
 await send('Page.navigate',{url:origin+'/'});
 let ready=false;
 for(let i=0;i<500;i++){ready=await js('!!window.bridge?.isInitialized&&!!document.querySelector("#game canvas")&&document.querySelectorAll(".level-choice").length===100');if(ready)break;await new Promise(r=>setTimeout(r,50))}
 assert.equal(ready,true,'production Bridge and game startup');
 assert.equal(await js('document.querySelector("#game-shell").hidden'),false);
 const platformLanguage=await js('bridge.platform.language');
 const expectedLanguage=platformLanguage?.trim().toLowerCase().split(/[-_]/)[0]==='ru'?'ru':'en';
 assert.equal(await js('document.querySelector(".brand-text").textContent'),expectedLanguage==='ru'?'Спаси робота':'Save the Robot');
 assert.equal(await js('document.documentElement.lang'),expectedLanguage);
 await js('document.querySelector("#welcome").close();document.querySelector("#open-shop").click()');
 const status=await js('({platform:bridge.platform.id,version:bridge.version,rewardHidden:document.querySelector(".shop-rewards").hidden,coins:document.querySelector("#shop-coins").textContent})');
 assert.ok(['mock','standalone'].includes(status.platform));assert.equal(status.rewardHidden,true);
 await js('document.querySelector("#shop-menu").close()');
 await new Promise(r=>setTimeout(r,1500));
 await mkdir('artwork/playgama-qa',{recursive:true});
 const screenshot=await send('Page.captureScreenshot',{format:'png'});
 await writeFile('artwork/playgama-qa/production-start.png',Buffer.from(screenshot.data,'base64'));
 assert.deepEqual(errors,[]);
 const layouts=[];
 for(const [width,height] of [[1080,830],[390,844],[844,390],[600,600],[320,568]]) {
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
  await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  await new Promise(r=>setTimeout(r,150));
  const layout=await js('(()=>{const c=document.querySelector("#game canvas").getBoundingClientRect();const buttons=[...document.querySelectorAll(".controls button:not([hidden])")].map(b=>{const r=b.getBoundingClientRect();return {id:b.id,left:r.left,right:r.right,top:r.top,bottom:r.bottom}});return {width:innerWidth,height:innerHeight,canvasFits:c.left>=-1&&c.right<=innerWidth+1&&c.top>=-1&&c.bottom<=innerHeight+1,buttonsFit:buttons.every(r=>r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1),scrolls:document.documentElement.scrollHeight>innerHeight+1||document.documentElement.scrollWidth>innerWidth+1}})()');
  layouts.push(layout);
  assert.equal(layout.canvasFits&&layout.buttonsFit&&!layout.scrolls,true,JSON.stringify(layout));
  const shot=await send('Page.captureScreenshot',{format:'png'});
  await writeFile('artwork/playgama-qa/production-'+width+'x'+height+'.png',Buffer.from(shot.data,'base64'));
 }
 const report={...status,layouts,errors,realBridgeTested:true,realAdTested:false};
 await writeFile('docs/playgama-production-verification.json',JSON.stringify(report,null,2)+'\n');console.log(report);
}finally{socket.close();await fetch(host+'/json/close/'+target.id)}
