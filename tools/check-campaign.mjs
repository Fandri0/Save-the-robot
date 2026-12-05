import { rolldown } from "rolldown";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import fs from "node:fs/promises";

const require = createRequire(import.meta.url);
const Matter = require(resolve("node_modules/phaser/src/physics/matter-js/CustomMain.js"));
const stubs = {
  "pencil-cursor": `export const pencilCursor = () => "default";`,
  rewarded: `export const isAdActive = () => false; export const markGameReady = () => {}; export const reportGameLoading = () => {};`,
  phaser: `export default {
    Scene: class {},
    Scenes: { Events: { SHUTDOWN: "shutdown" } },
    Math: { Clamp: (n, min, max) => Math.max(min, Math.min(max, n)),
      Angle: { RotateTo: (_from, to) => to } }
  };`,
  art: `const noop = () => {};
    export const RENDER_SCALE = 3;
    export { noop as applyRobotSkin, noop as drawBench, noop as drawCoolant, noop as drawDrone,
      noop as drawEnergyPit, noop as drawGuide, noop as drawLauncher, noop as drawLoad, noop as drawStroke, noop as drawWind };`,
  locations: `export function locationForLevel() { return { id: "test", backgroundColor: "#fff" }; }
    export const locations=[];`,
  progress: `export const readProgress = () => ({ equipped: {} }); export const recordWin = () => 0;
    export const isLevelUnlocked = () => true; export const unlockedLevelCount = () => 100;`,
  skins: `export const robotSkins = [{}], droneSkins = [{}], lineSkins = [{ effect: "none" }];
    export const robotTextureKey = () => "robot";`,
  ui: `export class GameUI { updateInk() {} updateClock() {} setMission() {} bindControls() {} showPhase(phase, detail) { this.detail=detail; } }`,
};
const baseline = process.argv.includes("--baseline");
const probe = baseline || process.argv.includes("--probe");
const dense = process.argv.includes("--dense");
const filter = process.argv.find((arg) => /^\d+[\d,-]*$/.test(arg));
const outputFile = process.argv.find((arg) => arg.startsWith("--output="))?.slice("--output=".length);
const previousFile = process.argv.find((arg) => arg.startsWith("--previous="))?.slice("--previous=".length);
const previousSolutions = previousFile ? JSON.parse(await fs.readFile(resolve(previousFile), "utf8")) : null;
const ranges = filter?.split(",").map((range) => range.split("-").map(Number));
const included = (number) => !ranges || ranges.some(([first, last = first]) => number >= first && number <= last);
const solutionsFile = new URL("../docs/campaign-solutions.json", import.meta.url);
const fixtures = baseline ? {} : JSON.parse(await fs.readFile(solutionsFile, "utf8"));
const bundle = await rolldown({
  input: "drawguard-test-entry",
  transform: { define: { "import.meta.env.DEV": "false" } },
  logLevel: "silent",
  plugins: [{
    name: "drawguard-test",
    resolveId(source) {
      if (source === "drawguard-test-entry") return "\0entry";
      const id = source.replace(/^\.\//, "");
      if (Object.hasOwn(stubs, id)) return "\0stub-" + id;
    },
    load(id) {
      if (id === "\0entry") {
        return `export { LabScene } from ${JSON.stringify(resolve("src/scene.ts").replaceAll("\\", "/"))};
        export { drawingObstacles, canStartStroke, Stroke } from ${JSON.stringify(resolve("src/physics.ts").replaceAll("\\", "/"))};
        export { levels, WIDTH, HEIGHT, ROUND_MS, DRONE_RADIUS, MAX_INK, launchDirection, robotStarts } from ${JSON.stringify(resolve("src/level.ts").replaceAll("\\", "/"))};`;
      }
      return stubs[id.replace(/^\0stub-/, "")];
    },
  }],
});
const { output } = await bundle.generate({ format: "esm" });
await bundle.close();
const { LabScene, levels, WIDTH, HEIGHT, ROUND_MS, DRONE_RADIUS, MAX_INK, launchDirection, robotStarts, drawingObstacles, canStartStroke, Stroke } =
  await import("data:text/javascript;base64," + Buffer.from(output[0].code).toString("base64"));

globalThis.document = { hidden: false, addEventListener() {} };
globalThis.window = { addEventListener() {} };
const artwork = new Proxy({}, { get: () => () => artwork });

function loadScene(index) {
  const engine = Matter.Engine.create({ gravity: { x: 0, y: 1 }, positionIterations: 8, velocityIterations: 6 });
  const place = (factory) => (...args) => {
    const body = factory(...args);
    Matter.Composite.add(engine.world, body);
    return body;
  };
  const scene = new LabScene();
  Object.assign(scene, {
    cameras: { main: artwork },
    game: { canvas: { getContext: () => ({}), getBoundingClientRect: () => ({ left: 0, top: 0, width: WIDTH, height: HEIGHT }),
      addEventListener() {}, setPointerCapture() {}, hasPointerCapture: () => false, style: {} } },
    add: { graphics: () => artwork, image: () => artwork },
    textures: { exists: () => false },
    events: { once() {} },
    matter: {
      bodies: Matter.Bodies, body: Matter.Body, constraint: Matter.Constraint,
      add: { circle: place(Matter.Bodies.circle), rectangle: place(Matter.Bodies.rectangle) },
      world: {
        add: (body) => Matter.Composite.add(engine.world, body),
        remove: (body) => Matter.Composite.remove(engine.world, body),
        step: (dt) => Matter.Engine.update(engine, dt),
        on: (_name, cb, context) => Matter.Events.on(engine, "collisionStart", (event) => cb.call(context, event)),
      },
    },
  });
  scene.init({ levelIndex: index });
  scene.create();
  return { scene, engine };
}

function run(index, path, replay = false) {
  const { scene } = loadScene(index);
  if (replay) {
    scene.replayStroke(path.map(([x, y]) => ({ x, y })));
  } else {
    const event = ([x, y]) => ({ button: 0, pointerId: 1, clientX: x, clientY: y, preventDefault() {} });
    scene.onDown(event(path[0]));
    if (!scene.stroke) return "invalid";
    path.slice(1, -1).forEach((point) => scene.onMove(event(point)));
    scene.onUp(event(path.at(-1)));
  }
  for (let count = 0; scene.phase === "attack" && count < 104; count++) scene.update(count * 100, 100);
  return scene.phase;
}

function startIssues(index) {
  const { engine } = loadScene(index);
  const dynamic = engine.world.bodies.filter(({label}) => label === "robot" || label === "load");
  const otherBodies = engine.world.bodies;
  const poses = levels[index].launchers.map((launcher) => {
    const { x, y } = launchDirection(launcher);
    return Matter.Bodies.circle(launcher.x + x * 3, launcher.y + y * 3, DRONE_RADIUS, { label: "drone" });
  });
  const issues = [];
  for (const [i, body] of [...dynamic, ...poses].entries()) {
    const overlap = Matter.Query.collides(body, otherBodies.filter((other) =>
      other !== body && (!other.isSensor || body.label === "robot")));
    for (const hit of overlap) {
      if (hit.depth > 1) issues.push(`${body.label} ${i + 1} × ${(hit.bodyA === body ? hit.bodyB : hit.bodyA).label} (${hit.depth.toFixed(1)})`);
    }
  }
  if (dynamic.some(({position})=>position.x < 0 || position.x > WIDTH || position.y < 0 || position.y > HEIGHT)) issues.push("Старт за границей поля");
  return [...new Set(issues)];
}

function genericStrokes(level, witness) {
  const robots = robotStarts(level);
  const left = Math.min(...robots.map(({x})=>x));
  const right = Math.max(...robots.map(({x})=>x));
  const top = Math.min(...robots.map(({y})=>y));
  const bottom = Math.max(...robots.map(({y})=>y));
  const x = (left + right) / 2;
  const y = (top + bottom) / 2;
  const clamp = (path) => path.map(([x,y])=>[Math.max(1, Math.min(WIDTH-1,x)), Math.max(1,Math.min(HEIGHT-1,y))]);
  const arc = (radiusX, radiusY, start, end, count) => Array.from({length:count+1}, (_, i) => {
    const angle = start + i/count*(end-start);
    return [x + Math.cos(angle)*radiusX, y + Math.sin(angle)*radiusY];
  });
  const heights = new Set([top - 40, top - 66, bottom + 55, ...(witness ?? []).filter(([_,y],index)=>index===0 || index===Math.floor(witness.length/2)).map(([_,y])=>y)]);
  const options = {
    "круг": [arc((right-left)/2+43,(bottom-top)/2+43,0,Math.PI*2,18), arc(35,36,0,Math.PI*2,16)],
    "крыша": [34,75].map((gap)=>[[left-gap,y+22],[left-gap,top-41],[right+gap,top-41],[right+gap,y+22]]),
    "перекладина": [...heights].flatMap((h)=>[[[6,h],[WIDTH-6,h]],[[WIDTH-6,h],[6,h]],[[left-75,h],[right+75,h]]]),
    "дуга": [60,95].map((gap)=>arc((right-left)/2+gap,75,Math.PI,Math.PI*2,14)),
    "источник": level.launchers.map((launcher)=>{
      const direction = launchDirection(launcher);
      const cx=launcher.x+direction.x*35,cy=launcher.y+direction.y*35;
      return [[cx-direction.y*36,cy-direction.x*36],[cx+direction.y*36,cy+direction.x*36]];
    }),
    "каракуль": [[[12,52],[WIDTH-12,95],[12,170],[WIDTH-12,230],[12,310],[WIDTH-12,370]],
      [[left-100,top-75],[right+100,top-60],[left-80,top-35],[right+60,top-33],[left-50,top-12]]],
  };
  return Object.entries(options).map(([name, paths])=>[name, paths.map(clamp)]);
}

function inkCheck(level) {
  const limit = level.inkLimit ?? MAX_INK;
  const obstacles = drawingObstacles(level);
  const start = {x:10,y:10};
  if (!canStartStroke(start, obstacles) || robotStarts(level).some((point) => canStartStroke(point, obstacles))) return false;
  const stroke = new Stroke(start, obstacles, limit);
  [[410,10],[410,510],[20,510],[20,10]].forEach(([x,y])=>stroke.add({x,y},true));
  return stroke.used <= limit + 0.001;
}

function solutionTrace(level, path) {
  if (!path?.length) return null;
  const points = path.map(([x, y]) => ({ x, y }));
  const obstacles = drawingObstacles(level);
  if (!canStartStroke(points[0], obstacles)) return { validStart: false };
  const stroke = new Stroke(points[0], obstacles, level.inkLimit);
  const clipped = [];
  points.slice(1).forEach((point, index) => {
    stroke.add(point, index === points.length - 2);
    const accepted = stroke.points.at(-1);
    if (Math.hypot(accepted.x - point.x, accepted.y - point.y) >= 3) clipped.push(index + 1);
  });
  const end = stroke.points.at(-1);
  const requested = points.at(-1);
  return { validStart: true, used: Math.round(stroke.used), limit: level.inkLimit ?? MAX_INK,
    reachedEnd: Math.hypot(end.x - requested.x, end.y - requested.y) < 3, clipped, points: stroke.points.length };
}

function sampledPath(path) {
  const sampled = [path[0]];
  for (let index = 1; index < path.length; index++) {
    const [x, y] = path[index - 1];
    const [endX, endY] = path[index];
    const steps = Math.ceil(Math.hypot(endX - x, endY - y) / 6);
    for (let step = 1; step <= steps; step++) sampled.push([
      x + (endX - x) * step / steps, y + (endY - y) * step / steps,
    ]);
  }
  return sampled;
}

if (levels.length !== 100 || levels.length !== new Set(levels.map(({ id }) => id)).size) throw Error("Invalid level count or duplicate IDs");
if (levels.some(({launchers, launches}) => launches.some((x,i) => !launchers[x.launcher] || x.at < 0 || x.at >= ROUND_MS || i && x.at < launches[i-1].at))) throw Error("Invalid launch waves");
if (!baseline) {
  const original = JSON.parse(await fs.readFile(new URL("../docs/campaign-baseline.json", import.meta.url), "utf8"));
  if (!levels.every(({id}, index) => id === original[index]?.id)) throw Error("Changed level ID or unlock order");
}
const results = [];
for (const [index, level] of levels.entries()) {
  const number = index + 1;
  if (!included(number)) continue;
  const issues = startIssues(index);
  const witness = fixtures[level.id];
  const start = performance.now();
  const test = witness ? [
    run(index, witness), run(index, witness, true),
    run(index, witness.map(([x,y],i)=>[x+(i%2?1:-1),y+1])),
    run(index, witness.map(([x,y],i)=>[x+(i%2?-1:1),y-1])),
  ] : [];
  const simulationMs = witness ? Math.round((performance.now() - start) / test.length) : null;
  const irrelevant = run(index, [[22,48],[50,48]]);
  const shortcuts = {};
  if (probe) for (const [name, paths] of genericStrokes(level, witness)) {
    const outcomes = paths.map((path)=>run(index,path));
    shortcuts[name] = { win:outcomes.filter((x)=>x==="won").length, tried:paths.length,
      valid:outcomes.filter((x)=>x==="won" || x==="lost").length };
  }
  const mechanics = [
    level.extraRobots?.length ? `${robotStarts(level).length} робота` : "1 робот",
    level.platforms.some((platform)=>platform.ice) ? "лёд" : "",
    level.platforms.some((platform)=>platform.collapseAt !== undefined) ? "обвал" : "",
    level.loads?.length ? `${level.loads.length} груз${level.loads.length === 1 ? "" : "а"}` : "",
    level.wind ? level.wind.reverseAt ? "реверс" : "боковой поток" : "",
    level.pins?.length ? `${level.pins.length} крепления` : "",
    level.jets?.length ? "направленная тяга" : "",
    level.platforms.some(p => p.travel) ? "вагонетка" : "",
    ...new Set((level.receivers ?? []).map(g => ({cargo:"приём груза",robot:"маршрут робота",light:"оптика"}[g.kind]))),
    level.coolantY !== undefined ? "хладагент" : level.hazardY !== undefined ? "разлом" : "",
    `${level.launchers.length} пусковые`,
  ].filter(Boolean);
  const row = { number, id:level.id, name:level.name, idea:level.description, mechanics, simulationMs, issues, test, irrelevant, ink:inkCheck(level), shortcuts };
  row.solutionTrace = solutionTrace(level, witness);
  if (dense && witness) row.denseInput = run(index, sampledPath(witness));
  if (previousSolutions) row.previousSolution = previousSolutions[level.id] ? run(index, previousSolutions[level.id]) : "missing";
  results.push(row);
  if (filter || issues.length || test.some((result)=>result !== "won") || irrelevant === "won") console.log(number, level.id, test.join("/"), irrelevant, issues.join("; "));
}
const won = results.filter(({test})=>test[0]==="won").length;
const stable = results.filter(({test})=>test.length===4 && test.every(x=>x==="won")).length;
console.log({ checked:results.length, won, stable, overlapping:results.filter(({issues})=>issues.length>0).length,
  offTargetWins:results.filter(({irrelevant})=>irrelevant==="won").length });
if (!filter) await fs.writeFile(new URL(baseline ? "../docs/campaign-baseline.json" : "../docs/campaign-verification.json",import.meta.url),JSON.stringify(results,null,2)+"\n");
if (outputFile) await fs.writeFile(resolve(outputFile), JSON.stringify(results, null, 2) + "\n");
if (!baseline && results.some(row=>row.test.length !== 4 || row.test.some((result)=>result!=="won") || row.issues.length || !row.ink || !row.solutionTrace?.reachedEnd || row.irrelevant === "won" || dense && row.denseInput !== "won")) process.exitCode = 1;
