import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';

// Uses only an isolated Chrome QA profile. No real ads or platform storage.
const host = 'http://127.0.0.1:' + (process.argv[2] ?? '9224');
const origin = process.argv[3] ?? 'http://127.0.0.1:5173';
const missingClip = process.argv.find(arg => arg.startsWith('--missing='))?.split('=')[1];
const target = await (await fetch(host + '/json/new?about:blank', { method: 'PUT' })).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(resolve => { socket.onopen = resolve; });
let serial = 0;
const pending = new Map(), errors = [], checks = [];
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id) {
    const request = pending.get(message.id);
    pending.delete(message.id);
    message.error ? request.reject(Error(message.error.message)) : request.resolve(message.result);
  }
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
  if (message.method === 'Fetch.requestPaused') void send('Fetch.fulfillRequest', { requestId: message.params.requestId, responseCode: 404, body: '' });
  if (message.method === 'Network.responseReceived' && message.params.response.status >= 400 && !message.params.response.url.endsWith('/favicon.ico') && !message.params.response.url.includes(`/audio/${missingClip}.mp3`)) errors.push(message.params.response.url);
};
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    pending.set(++serial, { resolve, reject });
    socket.send(JSON.stringify({ id: serial, method, params }));
  });
}
async function js(expression) {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function wait(expression) {
  for (let n = 0; n < 300; n++) {
    if (await js(expression)) return;
    await sleep(50);
  }
  throw Error('Timed out: ' + expression);
}
async function click(selector) {
  const { x, y } = await js(`(() => {const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
}
async function load() {
  await send('Page.navigate', { url: origin });
  await wait('!!document.querySelector("#game canvas")');
  await js('(async()=>{const url=document.querySelector(\'script[src*="/src/main.ts"]\').src;window.dg=(await import(url)).game})()');
  await wait('!!dg.scene.getScenes(true)[0]?.ui');
  await js('window.scene=dg.scene.getScenes(true)[0];void 0');
}
async function draw(touch = false) {
  const r = await js('(() => {const r=dg.canvas.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()');
  const start = { x: r.x + 182 / 420 * r.w, y: r.y + 298 / 520 * r.h };
  const end = { x: r.x + 295 / 420 * r.w, y: start.y };
  if (touch) {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...start, id: 1 }] });
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...end, id: 1 }] });
  } else {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...start, button: 'left', buttons: 1, clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...end, button: 'left', buttons: 1 });
  }
  await wait('dg.sound.get("drawing").isPlaying');
  await sleep(240);
  assert.equal(await js('dg.sound.get("drawing").isPlaying'), false, 'Pencil stops when the pointer is stationary');
  if (touch) await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  else await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...end, button: 'left', buttons: 0, clickCount: 1 });
  await wait('scene.phase === "attack"');
}
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Storage.clearDataForOrigin', { origin, storageTypes: 'local_storage' });
  if (missingClip) await send('Fetch.enable', { patterns: [{ urlPattern: `*/audio/${missingClip}.mp3` }] });
  await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 830, deviceScaleFactor: 1, mobile: false });
  await load();
  if (missingClip) {
    await click('#welcome .primary');
    await draw();
    await wait('scene.drones.length > 0');
    await wait('scene.phase === "won"');
    assert.deepEqual(errors, []);
    console.log(`Game remains playable and a real attempt wins when ${missingClip}.mp3 fails to load`);
  } else {
  assert.equal(await js('document.querySelectorAll("#game canvas").length'), 1);
  assert.equal(await js('!!dg.sound.get("music")'), true, 'Game loads background music');
  assert.equal(await js('dg.sound.get("music").isPlaying'), false, 'No playback before Play');
  await click('#welcome .primary');
  await wait('dg.sound.get("music").isPlaying && dg.sound.context.state === "running"');
  await wait('dg.sound.get("music").volume > 0 && dg.sound.get("music").volume <= 0.15');
  const music = await js('({volume:dg.sound.get("music").volume,loop:dg.sound.get("music").loop})');
  assert.equal(music.loop, true);
  assert.ok(music.volume > 0 && music.volume <= 0.15);
  await js('window.looped=false;dg.sound.get("music").once("looped",()=>window.looped=true);dg.sound.get("music").setSeek(dg.sound.get("music").duration-0.1);void 0');
  await wait('window.looped');
  checks.push('Music starts after interaction, stays quiet and actually loops');

  await click('#sound-toggle');
  await wait('dg.sound.mute');
  assert.equal(await js('dg.sound.get("music").isPlaying'), false);
  await load();
  await click('#welcome .primary');
  await wait('dg.sound.mute');
  await click('#sound-toggle');
  await wait('dg.sound.get("music").isPlaying && !dg.sound.mute');
  checks.push('Mute button silences playback and preference survives reload');

  await js(`(async()=>{
    window.audioQA={};
    const platform={isPaused:false,isAudioEnabled:true,language:'ru',on:(event,fn)=>audioQA[event]=fn};
    const url=performance.getEntriesByType('resource').find(entry=>new URL(entry.name).pathname==='/src/rewarded.ts').name;
    (await import(url)).initializePlaygamaRewards({platform,EVENT_NAME:{PAUSE_STATE_CHANGED:'pause',AUDIO_STATE_CHANGED:'audio'},setGameLoadingProgress(){}});
    audioQA.audio(false);
  })()`);
  await wait('dg.sound.mute');
  await click('#sound-toggle');
  await click('#sound-toggle');
  assert.equal(await js('dg.sound.mute'), true, 'User cannot override platform mute');
  await js('audioQA.audio(true)');
  await wait('!dg.sound.mute && dg.sound.get("music").isPlaying');
  await js('audioQA.audio(false);audioQA.audio(true)');
  await wait('!dg.sound.mute && dg.sound.get("music").isPlaying');
  await js('audioQA.pause(true)');
  await wait('dg.sound.mute');
  await click('#sound-toggle');
  await js('audioQA.pause(false)');
  assert.equal(await js('dg.sound.mute'), true, 'Platform resume preserves user mute');
  await click('#sound-toggle');
  checks.push('Platform audio, platform pause and user mute remain independent');

  await js('window.audioPlays=[];for(const sound of dg.sound.getAll())sound.on("play",()=>audioPlays.push(sound.key));void 0');
  await draw();
  await wait('dg.sound.get("drone").isPlaying');
  assert.equal(await js('dg.sound.getAll("drone").length'), 1);
  assert.equal(await js('dg.sound.get("drawing").isPlaying'), false);
  await click('#levels-button');
  await wait('!dg.sound.get("drone").isPlaying && !dg.sound.get("music").isPlaying');
  await click('#level-menu .welcome-close');
  await wait('dg.sound.get("drone").isPlaying && dg.sound.get("music").isPlaying');
  checks.push('Mouse drawing, drone buzz and menu pause follow gameplay');

  await js('Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});document.dispatchEvent(new Event("visibilitychange"))');
  assert.equal(await js('dg.sound.get("music").isPlaying || dg.sound.get("drone").isPlaying'), false);
  await js('Object.defineProperty(document,"hidden",{configurable:true,get:()=>false});document.dispatchEvent(new Event("visibilitychange"))');
  await wait('dg.sound.get("music").isPlaying && dg.sound.get("drone").isPlaying');
  checks.push('Hidden page pauses audio; returning resumes it');

  await wait('audioPlays.includes("impact")');
  await wait('scene.phase === "won"');
  assert.equal(await js('dg.sound.get("drone").isPlaying'), false);
  assert.ok(await js('audioPlays.includes("launch") && audioPlays.includes("shield") && audioPlays.includes("won")'));
  checks.push('A real winning attempt plays shield, launch, impact and victory cues');
  // Emulate Web Audio's gain getter lag while the next scene is created.
  await js('Object.defineProperty(dg.sound,"mute",{configurable:true,get:()=>true});void 0');
  await click('#retry');
  await wait('dg.scene.getScenes(true)[0]?.phase === "ready"');
  await js('window.scene=dg.scene.getScenes(true)[0];for(const sound of dg.sound.getAll())sound.on("play",()=>audioPlays.push(sound.key));void 0');
  await js('delete dg.sound.mute');
  await wait('dg.sound.get("music").isPlaying');
  await wait('dg.sound.getAll("drone").length === 1');
  assert.equal(await js('dg.sound.getAll("music").length'), 1);
  assert.equal(await js('dg.sound.getAll("drone").length'), 1);
  checks.push('Restart keeps a single music track and cleans up old effects');

  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  await draw(true);
  await wait('dg.sound.get("drone").isPlaying');
  await js('scene.finish("lost","QA collision")');
  assert.equal(await js('dg.sound.get("drone").isPlaying'), false);
  assert.ok(await js('audioPlays.includes("explosion") && audioPlays.includes("lost")'));
  assert.equal(await js('document.querySelector("#sound-toggle").getBoundingClientRect().width >= 40'), true);
  checks.push('Touch drawing works; defeat stops the swarm and plays explosion and defeat cues');

  const localSave = await js('localStorage.getItem("draw-guard.progress.v1")');
  await js(`(async()=>{
    window.bridgeSave=JSON.parse(localStorage.getItem('draw-guard.progress.v1'));
    const url=performance.getEntriesByType('resource').find(entry=>new URL(entry.name).pathname==='/src/progress.ts').name;
    window.progressModule=await import(url);
    await progressModule.initializePlaygamaProgress({get:async()=>[bridgeSave],set:async(keys,values)=>{bridgeSave=structuredClone(values[0])}});
  })()`);
  await click('#sound-toggle');
  await wait('bridgeSave.audioMuted === true');
  await js('progressModule.initializePlaygamaProgress({get:async()=>[bridgeSave],set:async()=>{}})');
  assert.equal(await js('progressModule.readProgress().audioMuted'), true);
  assert.equal(await js('localStorage.getItem("draw-guard.progress.v1")'), localSave);
  checks.push('Audio preference is saved and restored through Bridge without localStorage writes');
  assert.deepEqual(errors, []);
  const report = { checks, errors, subjectiveListeningTested: false };
  await writeFile('docs/audio-verification.json', JSON.stringify(report, null, 2) + '\n');
  console.log(report);
  }
} catch (error) {
  console.log('Failure state:', await js('({phase:window.scene?.phase,elapsed:window.scene?.elapsed,muted:window.dg?.sound.mute,pointer:window.scene?.pointerId,stroke:window.scene?.stroke?.used,plays:window.audioPlays})').catch(() => undefined));
  console.log('Browser errors:', errors);
  throw error;
} finally {
  socket.close();
  await fetch(host + '/json/close/' + target.id);
}
