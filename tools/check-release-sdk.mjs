import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";

// Run only against an isolated QA Chrome profile. This supplies a mock SDK,
// never an actual advertisement.
const host = "http://127.0.0.1:" + (process.argv[2] ?? "9223");
const origin = (process.argv[3] ?? "http://127.0.0.1:5174").replace(/\/+$/, "");
const target = await (await fetch(host + "/json/new?about:blank", { method: "PUT" })).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(resolve => { socket.onopen = resolve; });
let serial = 0;
const pending = new Map();
const errors = [];
const mock = `window.sdkChecks={ready:0,language:0};
window.YaGames={init:async()=>{
  await new Promise(r=>setTimeout(r,900));
  return {
    environment:{i18n:{get lang(){sdkChecks.language++;return "en"}}},
    features:{LoadingAPI:{ready(){
      sdkChecks.ready++;
      sdkChecks.domReady=!!document.querySelector("#game canvas")&&document.querySelectorAll(".level-choice").length===100;
    }}},
    adv:{showRewardedVideo({callbacks}){window.adCallbacks=callbacks}}
  };
}};`;
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    pending.set(++serial, { resolve, reject });
    socket.send(JSON.stringify({ id: serial, method, params }));
  });
}
socket.onmessage = ({data}) => {
  const message = JSON.parse(data);
  if (message.id) {
    const promise = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) promise.reject(Error(message.error.message));
    else promise.resolve(message.result);
  }
  if (message.method === "Fetch.requestPaused") {
    void send("Fetch.fulfillRequest", { requestId: message.params.requestId, responseCode: 200,
      responseHeaders: [{name:"Content-Type",value:"application/javascript"}], body: Buffer.from(mock).toString("base64") });
  }
  if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.text);
};
async function js(expression) {
  const reply = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
  return reply.result.value;
}
async function waitFor(expression) {
  for (let attempt = 0; attempt < 400; attempt++) {
    if (await js(expression)) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw Error("Timeout " + expression);
}
const checks = [];
try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Fetch.enable", {patterns:[{urlPattern:"*/sdk.js"}]});
  await send("Page.navigate", {url:origin + "/"});
  await waitFor('window.sdkChecks?.ready===1');
  assert.deepEqual(await js("sdkChecks"), {ready:1,language:1,domReady:true});
  assert.equal(await js("document.documentElement.lang"), "ru");
  assert.equal(await js("document.title"), "Спаси робота");
  checks.push("production /sdk.js loader, delayed init, Game Ready exactly once after scene, language fallback");
  await js('localStorage.removeItem("draw-guard.progress.v1");document.querySelector("#welcome").close();document.querySelector("#open-shop").click()');
  assert.equal(await js('document.querySelector("#shop-coins").textContent'), "0");
  await waitFor('!document.querySelector("#shop-reward").disabled');
  await js('document.querySelector("#shop-reward").click()');
  await waitFor("!!window.adCallbacks");
  await js("adCallbacks.onOpen();adCallbacks.onRewarded();adCallbacks.onRewarded();adCallbacks.onClose()");
  await waitFor('document.querySelector("#shop-coins").textContent==="50"');
  assert.equal(await js('document.querySelector("#shop-reward").disabled'), true);
  checks.push("fresh balance zero; duplicate onRewarded grants exactly 50; cooldown active");
  await send("Page.navigate", {url:origin + "/?sdk-reload=1"});
  await waitFor("window.sdkChecks?.ready===1");
  await js('document.querySelector("#welcome").close();document.querySelector("#open-shop").click()');
  assert.equal(await js('document.querySelector("#shop-coins").textContent'), "50");
  assert.equal(await js('document.querySelector("#shop-reward").disabled'), true);
  checks.push("balance and cooldown survive reload");
  for (const result of ["closed", "error"]) {
    await js('(()=>{const s=JSON.parse(localStorage.getItem("draw-guard.progress.v1"));delete s.adReward;localStorage.setItem("draw-guard.progress.v1",JSON.stringify(s));window.adCallbacks=undefined})()');
    await waitFor('!document.querySelector("#shop-reward").disabled');
    await js('document.querySelector("#shop-reward").click()');
    await waitFor("!!window.adCallbacks");
    await js(result === "closed" ? 'adCallbacks.onClose();adCallbacks.onRewarded()' : 'adCallbacks.onError("mock unavailable")');
    await waitFor('!document.querySelector("#shop-reward").disabled');
    assert.equal(await js('JSON.parse(localStorage.getItem("draw-guard.progress.v1")).coins'), 50);
    checks.push(result + " grants no reward");
  }
  await js('(()=>{const s=JSON.parse(localStorage.getItem("draw-guard.progress.v1"));s.cleared=["workshop"];localStorage.setItem("draw-guard.progress.v1",JSON.stringify(s));document.querySelector("#shop-menu .welcome-close").click();document.querySelector("#levels-button").click();document.querySelectorAll(".level-choice")[1].click()})()');
  await waitFor('document.querySelector("#level-number").textContent==="2"');
  assert.equal(await js("sdkChecks.ready"), 1);
  checks.push("scene change never resends Game Ready");
  assert.deepEqual(errors, []);
  const report = {checks, errors, realYandexAdTested:false};
  await writeFile("docs/release-sdk-verification.json", JSON.stringify(report,null,2) + "\n");
  console.log(report);
} finally {
  socket.close();
  await fetch(host + "/json/close/" + target.id);
}
