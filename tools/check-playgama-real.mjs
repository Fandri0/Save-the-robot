import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
const host='http://127.0.0.1:9223';
const target=await(await fetch(host+'/json/new?about:blank',{method:'PUT'})).json();
const socket=new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r=>{socket.onopen=r});
let id=0;const pending=new Map(),errors=[];
function send(method,params={}){return new Promise((resolve,reject)=>{pending.set(++id,{resolve,reject});socket.send(JSON.stringify({id,method,params}))})}
socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text)};
async function js(expression){const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value}
try{
 await send('Page.enable');await send('Runtime.enable');
 await send('Page.navigate',{url:'http://127.0.0.1:5182/'});
 let ready=false;
 for(let i=0;i<500;i++){ready=await js('!!window.bridge?.isInitialized&&!!document.querySelector("#game canvas")&&document.querySelectorAll(".level-choice").length===100');if(ready)break;await new Promise(r=>setTimeout(r,50))}
 assert.equal(ready,true,'production Bridge and game startup');
 await js('document.querySelector("#welcome").close();document.querySelector("#open-shop").click()');
 const status=await js('({platform:bridge.platform.id,version:bridge.version,rewardHidden:document.querySelector(".shop-rewards").hidden,coins:document.querySelector("#shop-coins").textContent})');
 assert.ok(['mock','standalone'].includes(status.platform));assert.equal(status.rewardHidden,true);
 await js('document.querySelector("#shop-menu").close()');
 await new Promise(r=>setTimeout(r,1500));
 await mkdir('artwork/playgama-qa',{recursive:true});
 const screenshot=await send('Page.captureScreenshot',{format:'png'});
 await writeFile('artwork/playgama-qa/production-start.png',Buffer.from(screenshot.data,'base64'));
 assert.deepEqual(errors,[]);
 const report={...status,errors,realBridgeTested:true,realAdTested:false};
 await writeFile('docs/playgama-production-verification.json',JSON.stringify(report,null,2)+'\n');console.log(report);
}finally{socket.close();await fetch(host+'/json/close/'+target.id)}
