
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

// A separate Chrome test profile with remote debugging enabled is required.
// Its local save is used to exercise rewards and persistence.
const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port <= 0) throw Error("Pass the DevTools port of an isolated local Chrome test profile.");
const origin = process.env.DRAWGUARD_GAME_URL ?? "http://127.0.0.1:5173";
const directory = process.env.DRAWGUARD_QA_DIR ?? join(tmpdir(), "drawguard-browser-proof");
await mkdir(directory, { recursive: true });
const solutions = JSON.parse(await readFile(new URL("../docs/campaign-solutions.json", import.meta.url), "utf8"));
const target = await (await fetch("http://127.0.0.1:" + port + "/json/new?about:blank", { method: "PUT" })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
const pending = new Map(), errors = [], results = [];
let serial = 0;
function send(method, params = {}) {
  const id = ++serial;
  return new Promise((ok, fail) => {
    pending.set(id, { ok, fail });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id && pending.has(m.id)) {
    const { ok, fail } = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) fail(Error(m.error.message)); else ok(m.result);
  }
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map(a => a.value ?? a.description).join(" "));
  if (m.method === "Network.responseReceived" && m.params.response.status >= 400 && !m.params.response.url.endsWith("/favicon.ico")) errors.push(m.params.response.url + " " + m.params.response.status);
};
async function js(expression) {
  const reply = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
  return reply.result.value;
}
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
async function waitFor(expression) {
  for (let n = 0; n < 360; n++) { if (await js(expression)) return; await sleep(50); }
  throw Error("Timed out waiting for " + expression);
}
const sceneExpr = 'dg.scene.getScenes(true)[0]';
async function selectLevel(n) {
  await js('document.querySelector("#levels-button").click();document.querySelectorAll(".level-choice")['+(n-1)+'].click()');
  await waitFor(sceneExpr+'.levelIndex === '+(n-1)+' && '+sceneExpr+'.phase === "ready" && !document.querySelector("#level-menu").open');
}
async function draw(path, touch) {
  const box = await js('(() => {const r=dg.canvas.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()');
  const pos = ([x,y]) => ({ x: box[0] + x * box[2] / 420, y: box[1] + y * box[3] / 520 });
  for (const [i, coordinates] of path.entries()) {
    const p = pos(coordinates);
    if (touch) await send("Input.dispatchTouchEvent", { type: i ? "touchMove" : "touchStart", touchPoints: [{...p, id: 1, radiusX: 3, radiusY: 3}] });
    else await send("Input.dispatchMouseEvent", { type: i ? "mouseMoved" : "mousePressed", ...p, button: "left", buttons: 1, clickCount: i ? 0 : 1 });
  }
  if (touch) await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  else await send("Input.dispatchMouseEvent", {type:"mouseReleased", ...pos(path.at(-1)), button:"left", buttons:0, clickCount:1});
}
async function advance(ms) {
  return js('(() => {const s='+sceneExpr+';for(let i=0;i<'+Math.ceil(ms/50)+' && s.phase==="attack";i++){s.update(performance.now(),50)}return s.phase})()');
}
async function viewport(touch) {
  await send("Emulation.setDeviceMetricsOverride", {width:touch?390:1080,height:touch?844:830,deviceScaleFactor:1,mobile:touch});
  await send("Emulation.setTouchEmulationEnabled", {enabled:touch,maxTouchPoints:5});
}
async function screenshotBoard(n, title) {
  await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  await js('(() => {const col='+(n-1)%5+',row='+Math.floor(((n-1)%10)/5)+';if('+((n-1)%10===0)+' || !window.board){window.board=document.createElement("canvas");board.width=1000;board.height=556;const g=board.getContext("2d");g.fillStyle="#18373b";g.fillRect(0,0,1000,556)}const g=board.getContext("2d");g.drawImage(dg.canvas,col*200+3,row*278+3,194,240);g.fillStyle="#f9f3dc";g.font="bold 12px system-ui";g.fillText('+JSON.stringify(n+" · "+title)+',col*200+5,row*278+264,191)})()');
  if(n%10===0) {
    const data = await js('board.toDataURL("image/jpeg",0.84).split(",")[1]');
    await writeFile(join(directory,"sector-"+n+".jpg"),Buffer.from(data,"base64"));
  }
}
try {
  await Promise.all([send("Page.enable"),send("Runtime.enable"),send("Network.enable")]);
  if (process.argv.includes("--unlock-all")) {
    await send("Page.addScriptToEvaluateOnNewDocument", {source:
      `const saved=JSON.parse(localStorage.getItem("draw-guard.progress.v1")||"null");
      localStorage.setItem("draw-guard.progress.v1",JSON.stringify({...saved,coins:saved?.coins??0,cleared:${JSON.stringify(Object.keys(solutions))}}));`});
  }
  await viewport(false);
  await send("Page.navigate",{url:origin+"/?level=21"});
  await waitFor('document.querySelector("#welcome[open]") && document.querySelector("#game canvas") && document.querySelectorAll(".level-choice").length===100');
  await js('(async()=>{const url=document.querySelector(\'script[src*="/src/main.ts"]\').src;window.dg=(await import(url)).game;document.querySelector("#welcome").close()})()');
  await waitFor(sceneExpr+'?.levelIndex === 20');
  const catalog = await js('Array.from(document.querySelectorAll(".level-choice strong"), b=>b.textContent)');
  const start = Number(process.argv[3]??21), end = Number(process.argv[4]??100);
  for (let n=start;n<=end;n++) {
    const touch = n%2===0;
    await viewport(touch);
    await selectLevel(n);
    const id=await js(sceneExpr+'.level.id');
    const within=await js('(() => {const c=dg.canvas.getBoundingClientRect();return c.left>=-1&&c.right<=innerWidth+1&&c.top>=-1&&c.bottom<=innerHeight+1})()');
    await screenshotBoard(n,catalog[n-1]);
    if (process.argv.includes("--locations") && n % 10 === 1) {
      const theme = await js('document.querySelector("#game-shell").dataset.location');
      await js('(() => {if(!window.locationBoard){window.locationBoard=document.createElement("canvas");locationBoard.width=1100;locationBoard.height=600;const g=locationBoard.getContext("2d");g.fillStyle="#18373b";g.fillRect(0,0,1100,600)}const i=' + Math.floor((n-1)/10) + ',x=(i%5)*220,y=Math.floor(i/5)*300,g=locationBoard.getContext("2d");g.drawImage(dg.canvas,x+5,y+5,210,260);g.fillStyle="#fff7de";g.font="bold 14px system-ui";g.fillText('+JSON.stringify(n+"–"+(n+9)+" · "+theme)+',x+8,y+285,204)})()');
    }
    if (n === start) {
      const shot = await send("Page.captureScreenshot", {format:"png"});
      await writeFile(join(directory, "gameplay-" + n + ".png"), Buffer.from(shot.data,"base64"));
    }
    await draw(solutions[id],touch);
    const phase = await advance(10400);
    const detail=await js('document.querySelector("#result-detail").textContent');
    results.push({n,id,input:touch?"touch":"mouse",phase,detail,canvasFits:within});
    if(n%10===0) console.log(n,phase,within);
  }
  if (process.argv.includes("--locations")) {
    const data = await js('locationBoard.toDataURL("image/jpeg",0.9).split(",")[1]');
    await writeFile(join(directory,"all-locations.jpg"),Buffer.from(data,"base64"));
  }
  await selectLevel(21);
  await draw([[22,48],[50,48]],false);
  const failure = await advance(10400);
  await js('document.querySelector("#retry").click()');
  await waitFor(sceneExpr+'.levelIndex===20 && '+sceneExpr+'.phase==="ready"');
  await draw(solutions["station-21"],false);
  await advance(10400);
  await waitFor(sceneExpr+'.phase==="won"');
  await js('document.querySelector("#next-level").click()');
  await waitFor(sceneExpr+'.levelIndex===21 && '+sceneExpr+'.phase==="ready"');
  await send("Page.reload");
  await waitFor('document.querySelector("#welcome[open]") && document.querySelectorAll(".level-choice").length===100');
  await js('document.querySelector("#welcome").close();document.querySelector("#levels-button").click()');
  const saved=await js('Array.from(document.querySelectorAll(".level-cleared:not([hidden])"), n=>n.dataset.levelId)');
  const report={browser:(await send("Browser.getVersion")).product,results,errors,failure,retry:true,next:true,persistence:saved.includes("station-21"),saved: saved.length};
  await writeFile(join(directory,"browser.json"),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify({won:results.filter(r=>r.phase==="won").length,failed:results.filter(r=>r.phase!=="won"||!r.canvasFits).map(r=>[r.n,r.phase,r.detail,r.canvasFits]),errors,persistence:report.persistence,failure}));
  if(errors.length||failure!=="lost"||!report.persistence||results.some(r=>r.phase!=="won"||!r.canvasFits)) process.exitCode=1;
} finally {ws.close();}
