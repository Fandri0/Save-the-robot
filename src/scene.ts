import Phaser from "phaser";
import { GameAudio, preloadAudio } from "./audio";
import { applyRobotSkin, drawBench, drawCoolant, drawDrone, drawEnergyPit, drawGuide, drawLauncher, drawLoad, drawStroke, drawWind, RENDER_SCALE } from "./art";
import { FlightMap } from "./flight";
import { isAdActive, markGameReady, reportGameLoading } from "./rewarded";
import { pencilCursor } from "./pencil-cursor";
import { coveredPins, insideReceiver, LIGHT_DWELL, nearSegment, pinShield, shieldPath, traceLight, wallEdges, type Segment } from "./apparatus";
import { drawApparatus, drawInterlock, drawJet, drawTrack } from "./apparatus-art";
import { DRONE_RADIUS, HEIGHT, MAX_INK, ROBOT_CHAMFER, ROBOT_HEIGHT, ROBOT_WIDTH, ROUND_MS, WIDTH, launchDirection, levels, robotStarts, type Launch, type Platform, type Point } from "./level";
import { locations, locationForLevel } from "./locations";
import { installLevelDebug } from "./level-debug";
import { text } from "./localization";
import { buildShield, canStartStroke, collisionCategory as category, drawingObstacles, Stroke, type Shield } from "./physics";
import { isLevelUnlocked, readProgress, recordWin, unlockedLevelCount } from "./progress";
import { droneSkins, lineSkins, robotSkins, robotTextureKey, type DroneSkin, type LineSkin } from "./skins";
import { GameUI, type Phase } from "./ui";

type Drone = {
  body: MatterJS.BodyType;
  art: Phaser.GameObjects.Graphics;
  launch: Launch;
  bouncedUntil: number;
  reboundNormal: Point | null;
  facing: number;
  target: Point;
  nextCourseCheck: number;
};
type Impact = Point & { at: number };
type Actor<Art> = { body: MatterJS.BodyType; art: Art };
const STEP = 1000 / 120;
const MIN_STROKE = 8;
const FLIGHT_MAP_INTERVAL = 90;
const DRONE_BOUNCE_MS = 95;

export class LabScene extends Phaser.Scene {
  private levelIndex = 0;
  private level = levels[0];
  private obstacles = drawingObstacles(this.level);
  private phase: Phase = "ready";
  private elapsed = 0;
  private accumulator = 0;
  private launchIndex = 0;
  private pointerId: number | null = null;
  private stroke: Stroke | null = null;
  private shield: Shield | null = null;
  private drones: Drone[] = [];
  private impacts: Impact[] = [];
  private readonly flight = new FlightMap();
  private nextFlightMap = 0;
  private robots: Actor<Phaser.GameObjects.Image>[] = [];
  private loads: (Actor<Phaser.GameObjects.Graphics> & { radius: number; drift: number; at: number; released: boolean })[] = [];
  private activePlatforms: readonly Platform[] = [];
  private collapsingPlatforms: (Actor<Phaser.GameObjects.Graphics> & { platform: Platform; at: number })[] = [];
  private cars: (Actor<Phaser.GameObjects.Graphics> & { platform: Platform; origin: Point })[] = [];
  private windArt!: Phaser.GameObjects.Graphics;
  private windDirection: -1 | 1 | null = null;
  private launchArt!: Phaser.GameObjects.Graphics;
  private shieldArt!: Phaser.GameObjects.Graphics;
  private impactArt!: Phaser.GameObjects.Graphics;
  private ui!: GameUI;
  private readyScheduled = false;
  private audio!: GameAudio;
  private drawingSoundUntil = 0;
  private lineSkin: LineSkin = lineSkins[0];
  private droneSkin: DroneSkin = droneSkins[0];
  private lastSkinFrame = -1;
  private pendingReplay: readonly Point[] | undefined;
  private debugPanel: ReturnType<typeof installLevelDebug> | undefined;
  private boundsArt: Phaser.GameObjects.Graphics | undefined;
  private rigArt!: Phaser.GameObjects.Graphics;
  private filled: boolean[] = [];
  private exposure: number[] = [];
  private caught: Point[] = [];
  private walls: Segment[] = [];
  private rays: Segment[] = [];
  private nextOptics = 0;

  init({ levelIndex, replay }: { levelIndex?: number; replay?: readonly Point[] }) {
    const requested = levelIndex === undefined && import.meta.env.DEV ? Number(new URLSearchParams(window.location.search).get("level")) : 0;
    this.levelIndex = levelIndex ?? (Number.isInteger(requested) && requested >= 1 && requested <= levels.length ? requested - 1 : 0);
    if (!isLevelUnlocked(this.levelIndex)) this.levelIndex = unlockedLevelCount() - 1;
    this.level = levels[this.levelIndex];
    this.obstacles = drawingObstacles(this.level);
    this.pendingReplay = replay;
  }

  preload() {
    preloadAudio(this);
    if (import.meta.env.MODE === "playgama") {
      this.load.on(Phaser.Loader.Events.PROGRESS, reportGameLoading);
      this.load.once(Phaser.Loader.Events.COMPLETE, () => {
        this.load.off(Phaser.Loader.Events.PROGRESS, reportGameLoading);
      });
    }
    for (const location of locations) {
      if (!this.textures.exists(location.id)) this.load.image(location.id, location.background);
    }
    for (const skin of robotSkins) {
      const key = robotTextureKey(skin);
      if (!this.textures.exists(key)) this.load.image(key, skin.image);
    }
  }

  create() {
    this.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);
    const context = this.game.canvas.getContext("2d");
    if (context) context.imageSmoothingQuality = "high";

    this.phase = "ready";
    this.elapsed = 0;
    this.accumulator = 0;
    this.launchIndex = 0;
    this.stroke = null;
    this.shield = null;
    this.pointerId = null;
    this.drones = [];
    this.impacts = [];
    this.nextFlightMap = 0;
    this.lastSkinFrame = -1;
    this.drawingSoundUntil = 0;
    this.audio = new GameAudio(this);

    const location = locationForLevel(this.levelIndex);
    this.cameras.main.setBackgroundColor(location.backgroundColor);
    if (this.textures.exists(location.id)) {
      this.add.image(0, 0, location.id).setOrigin(0).setDisplaySize(WIDTH, HEIGHT);
    }
    const terrain = this.add.graphics();
    this.level.jets?.forEach(jet => drawJet(terrain, jet));
    if (this.level.hazardY !== undefined) drawEnergyPit(terrain, this.level.hazardY);
    const { coolantY } = this.level;
    if (coolantY !== undefined) {
      drawCoolant(terrain, coolantY);
      this.matter.add.rectangle(WIDTH / 2, (coolantY + HEIGHT) / 2, WIDTH, HEIGHT - coolantY, {
        label: "coolant", isStatic: true, isSensor: true,
        collisionFilter: { category: category.coolant, mask: category.robot },
      });
    }
    this.windArt = this.add.graphics();
    this.windDirection = null;
    this.activePlatforms = this.level.platforms.map(p => p.travel ? { ...p } : p);
    this.cars = [];
    this.filled = (this.level.receivers ?? []).map(() => false);
    this.exposure = this.filled.map(() => 0);
    this.caught = [];
    this.rays = [];
    this.nextOptics = 0;
    this.walls = this.level.lamps?.length ? wallEdges(this.activePlatforms) : [];
    this.collapsingPlatforms = [];
    drawGuide(this.add.graphics(), this.level.launchers);
    this.launchArt = this.add.graphics();
    this.shieldArt = this.add.graphics().setDepth(2);
    this.impactArt = this.add.graphics().setDepth(4);
    this.rigArt = this.add.graphics().setDepth(2.5);
    this.ui = new GameUI(this.level.inkLimit ?? MAX_INK);
    this.ui.updateInk(0);
    this.ui.updateClock(0);
    this.ui.showPhase("ready");
    this.ui.setMission(this.level, this.filled, true);

    for (const platformSpec of this.activePlatforms) {
      const { x, y, width, height, ice, collapseAt, angle = 0 } = platformSpec;
      const platform = this.matter.add.rectangle(x, y, width, height, {
        isStatic: true,
        angle,
        label: "platform",
        friction: 0.95,
        frictionStatic: 1.25,
        collisionFilter: { category: category.platform, mask: category.robot | category.shield | category.drone | category.load },
      });
      // Matter replaces friction when a body becomes static.
      if (ice) {
        platform.friction = 0.006;
        platform.frictionStatic = 0;
      }
      const art = angle || collapseAt !== undefined || platformSpec.travel ? this.add.graphics() : terrain;
      if (angle || platformSpec.travel) {
        art.setPosition(x, y).setRotation(angle);
        drawBench(art, { ...platformSpec, x: 0, y: 0 }, location.bench);
      } else drawBench(art, platformSpec, location.bench);
      if (platformSpec.travel) {
        drawTrack(terrain, platformSpec);
        this.cars.push({ body: platform, art, platform: platformSpec, origin: { x, y } });
      }
      if (collapseAt !== undefined) this.collapsingPlatforms.push({ body: platform, art, platform: platformSpec, at: collapseAt });
    }

    this.robots = robotStarts(this.level).map(({ x, y }) => {
      const body = this.matter.add.rectangle(x, y, ROBOT_WIDTH, ROBOT_HEIGHT, {
        label: "robot",
        chamfer: { radius: ROBOT_CHAMFER },
        friction: 0.9,
        collisionFilter: { category: category.robot, mask: category.platform | category.shield | category.drone | category.robot | category.load | category.coolant },
      });
      this.matter.body.setMass(body, 1.65);
      const art = this.add.image(x, y, robotTextureKey(robotSkins[0]));
      return { body, art };
    });
    this.loads = (this.level.loads ?? []).map(({ x, y, radius, drift = 0, at = 0 }) => {
      const body = this.matter.add.circle(x, y, radius, {
        label: "load",
        restitution: 0.16,
        friction: 0.35,
        collisionFilter: { category: category.load, mask: category.platform | category.shield | category.robot | category.load },
      });
      this.matter.body.setMass(body, 1.3 * (radius / 17) ** 2);
      if (at > 0) this.matter.body.setStatic(body, true);
      const art = this.add.graphics().setDepth(1);
      drawLoad(art, radius, at > 0);
      return { body, art, radius, drift, at, released: false };
    });
    this.refreshSkins();
    this.matter.world.on("collisionstart", this.onCollision, this);

    const canvas = this.game.canvas;
    canvas.setAttribute("aria-label", text("drawingArea"));
    canvas.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onCancel);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibility);

    const switchLevel = (levelIndex: number) => this.scene.restart({ levelIndex });
    const unbindControls = this.ui.bindControls(this.levelIndex, switchLevel, () => {
      this.accumulator = 0;
      this.cancelStroke();
    }, () => this.refreshSkins());
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).get("debug") === "1") {
      this.debugPanel = installLevelDebug({
        levelNumber: this.levelIndex + 1,
        levelCount: levels.length,
        selectLevel: (number) => switchLevel(number - 1),
        replay: (replay) => this.scene.restart({ levelIndex: this.levelIndex, replay }),
        setBounds: (visible) => {
          this.boundsArt?.destroy();
          this.boundsArt = visible ? this.add.graphics().setDepth(10) : undefined;
          this.drawBounds();
        },
      });
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.audio.destroy();
      this.clearPointer();
      canvas.removeEventListener("pointerdown", this.onDown);
      window.removeEventListener("pointermove", this.onMove);
      window.removeEventListener("pointerup", this.onUp);
      window.removeEventListener("pointercancel", this.onCancel);
      window.removeEventListener("blur", this.onBlur);
      document.removeEventListener("visibilitychange", this.onVisibility);
      this.debugPanel?.dispose();
      this.debugPanel = undefined;
      this.boundsArt = undefined;
      unbindControls();
    });
    this.renderActors();
    this.drawRig(true);
    if (this.pendingReplay) this.replayStroke(this.pendingReplay);
    if (!this.readyScheduled) {
      this.readyScheduled = true;
      this.game.events.once(Phaser.Core.Events.POST_RENDER, markGameReady);
    }
  }

  private refreshSkins() {
    const { equipped } = readProgress();
    const robotSkin = robotSkins.find(({ id }) => id === equipped.robot) ?? robotSkins[0];
    for (const { art } of this.robots) applyRobotSkin(art, robotSkin);
    this.lineSkin = lineSkins.find(({ id }) => id === equipped.line) ?? lineSkins[0];
    this.game.canvas.style.cursor = pencilCursor(this.lineSkin);
    const droneSkin = droneSkins.find(({ id }) => id === equipped.drone) ?? droneSkins[0];
    if (droneSkin !== this.droneSkin) {
      this.droneSkin = droneSkin;
      for (const { art } of this.drones) drawDrone(art, droneSkin);
    }
    this.renderLine(performance.now());
  }

  private pointAt(event: PointerEvent): Point {
    const rect = this.game.canvas.getBoundingClientRect();
    return {
      x: Phaser.Math.Clamp((event.clientX - rect.left) * WIDTH / rect.width, 0, WIDTH),
      y: Phaser.Math.Clamp((event.clientY - rect.top) * HEIGHT / rect.height, 0, HEIGHT),
    };
  }

  private onDown = (event: PointerEvent) => {
    if (this.phase !== "ready" || this.ui.menuOpen || isAdActive() || event.button !== 0) return;
    event.preventDefault();
    if (!this.beginStroke(this.pointAt(event))) return;
    this.game.canvas.setPointerCapture(event.pointerId);
    this.pointerId = event.pointerId;
  };

  private beginStroke(start: Point) {
    if (!canStartStroke(start, this.obstacles)) {
      this.ui.showPhase("ready", text("startLine"));
      return false;
    }
    this.stroke = new Stroke(start, this.obstacles, this.level.inkLimit);
    this.phase = "drawing";
    this.ui.showPhase("drawing");
    this.redrawPreview();
    return true;
  }

  private onMove = (event: PointerEvent) => {
    if (event.pointerId !== this.pointerId || !this.stroke) return;
    if (isAdActive()) return this.cancelStroke();
    const samples = event.getCoalescedEvents?.() ?? [];
    const used = this.stroke.used;
    for (const sample of samples.length ? samples : [event]) this.stroke.add(this.pointAt(sample));
    if (this.stroke.used > used) this.drawingSoundUntil = performance.now() + 120;
    this.ui.showPhase("drawing", this.stroke.blocked ? text("goAround") : "");
    this.redrawPreview();
  };

  private onUp = (event: PointerEvent) => {
    if (event.pointerId !== this.pointerId || !this.stroke) return;
    if (isAdActive()) return this.cancelStroke();
    const stroke = this.stroke;
    stroke.add(this.pointAt(event), true);
    this.clearPointer();
    this.commitStroke(stroke);
  };

  private replayStroke(path: readonly Point[]) {
    if (path.length < 2 || path.some(({ x, y }) => x < 0 || x > WIDTH || y < 0 || y > HEIGHT)) {
      this.ui.showPhase("ready", text("twoPoints"));
      return;
    }
    if (!this.beginStroke(path[0]) || !this.stroke) return;
    for (const point of path.slice(1, -1)) this.stroke.add(point);
    this.stroke.add(path[path.length - 1], true);
    this.commitStroke(this.stroke);
  }

  private commitStroke(stroke: Stroke) {
    this.stroke = null;

    if (stroke.used < MIN_STROKE) {
      this.resetPreview(text("longerLine"));
      return;
    }

    const shield = buildShield(this.matter, stroke);
    if (!shield) {
      this.resetPreview(text("longerLine"));
      return;
    }

    this.shield = shield;
    if (this.level.pins?.length) {
      this.caught = coveredPins(this.level.pins, shieldPath(shield));
      pinShield(this.matter, shield, this.caught);
    }
    this.debugPanel?.record(stroke.points);
    this.releaseLoads();
    this.ui.updateInk(stroke.used);
    this.renderLine(performance.now());
    this.phase = "attack";
    this.audio.play("shield");
    this.ui.showPhase("attack");
    this.ui.setMission(this.level, this.filled, false);
    this.drawRig();
    this.renderActors();
  }

  private onCancel = (event: PointerEvent) => {
    if (event.pointerId === this.pointerId) this.cancelStroke();
  };

  private onBlur = () => this.cancelStroke();

  private onVisibility = () => {
    this.accumulator = 0;
    if (document.hidden) this.cancelStroke();
  };

  private clearPointer() {
    const id = this.pointerId;
    this.pointerId = null;
    if (id !== null && this.game.canvas.hasPointerCapture(id)) this.game.canvas.releasePointerCapture(id);
  }

  private cancelStroke() {
    if (this.phase !== "drawing") return;
    this.clearPointer();
    this.stroke = null;
    this.resetPreview();
  }

  private resetPreview(detail?: string) {
    this.phase = "ready";
    this.shieldArt.clear();
    this.ui.updateInk(0);
    this.ui.showPhase("ready", detail);
    this.drawRig(true);
  }

  private redrawPreview() {
    if (!this.stroke) return;
    this.renderLine(performance.now());
    this.ui.updateInk(this.stroke.used);
    this.drawRig(true);
  }

  private renderLine(time: number) {
    const path = this.stroke?.points ?? this.shield?.localPath;
    if (!path) return;
    this.shieldArt.clear();
    drawStroke(this.shieldArt, path, this.stroke !== null, this.lineSkin, time);
  }

  private launchDrone(launch: Launch) {
    this.audio.play("launch");
    const launcher = this.level.launchers[launch.launcher];
    const direction = launchDirection(launcher);
    const position = { x: launcher.x + direction.x * 3, y: launcher.y + direction.y * 3 };
    const target = this.flight.waypoint(position) ?? { x: position.x + direction.x, y: position.y + direction.y };
    const aim = Math.atan2(target.y - position.y, target.x - position.x);
    const body = this.matter.add.circle(position.x, position.y, DRONE_RADIUS, {
      label: "drone",
      restitution: 0.70,
      friction: 0.035,
      frictionAir: 0,
      ignoreGravity: true,
      collisionFilter: { category: category.drone, mask: category.platform | category.shield | category.robot },
    });
    this.matter.body.setMass(body, 0.48);
    this.matter.body.setVelocity(body, { x: Math.cos(aim) * launch.speed, y: Math.sin(aim) * launch.speed });
    const art = this.add.graphics().setDepth(3);
    drawDrone(art, this.droneSkin);
    this.drones.push({
      body, art, target, launch,
      facing: aim - Math.PI / 2, bouncedUntil: 0, reboundNormal: null, nextCourseCheck: 0,
    });
  }

  private steerDrone(drone: Drone) {
    if (this.elapsed < drone.bouncedUntil) return;
    const { position, velocity } = drone.body;
    if (this.elapsed >= drone.nextCourseCheck) {
      drone.target = this.flight.waypoint(position) ?? { ...position };
      drone.nextCourseCheck = this.elapsed + 36;
    }
    const { target } = drone;
    const dx = target.x - position.x;
    const dy = target.y - position.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 1) drone.facing = Phaser.Math.Angle.RotateTo(drone.facing, Math.atan2(dy, dx) - Math.PI / 2, 0.13);
    const factor = drone.launch.speed / Math.max(distance, 1);
    this.matter.body.setVelocity(drone.body, {
      x: velocity.x + (dx * factor - velocity.x) * 0.24,
      y: velocity.y + (dy * factor - velocity.y) * 0.24,
    });
  }

  private onCollision(event: { pairs: Phaser.Types.Physics.Matter.MatterCollisionPair[] }) {
    for (const pair of event.pairs) {
      const a = pair.bodyA.parent;
      const b = pair.bodyB.parent;
      if (a.label === "coolant" || b.label === "coolant") {
        this.finish("lost", text("coolant"));
        continue;
      }
      if ((a.label === "load" && b.label === "robot") || (b.label === "load" && a.label === "robot")) {
        this.finish("lost", text("cargoHit"));
        continue;
      }
      const drone = a.label === "drone" ? a : b.label === "drone" ? b : null;
      if (!drone) continue;
      const other = a === drone ? b : a;
      if (other.label === "robot") this.finish("lost", text("droneHit"));
      const actor = this.drones.find(({ body }) => body === drone);
      if (!actor || this.elapsed < actor.bouncedUntil) continue;
      if (other === this.shield?.body) {
        const { normal } = pair.collision;
        const direction = a === drone ? 1 : -1;
        actor.reboundNormal = { x: normal.x * direction, y: normal.y * direction };
        this.impacts.push({ ...drone.position, at: this.elapsed });
        this.audio.play("impact");
      }
      actor.bouncedUntil = this.elapsed + DRONE_BOUNCE_MS;
      actor.nextCourseCheck = actor.bouncedUntil;
    }
  }

  private applyRebound(drone: Drone) {
    const normal = drone.reboundNormal;
    if (!normal) return;
    drone.reboundNormal = null;
    // Matter already transferred momentum to the shield. Give the drone a short, readable retreat.
    const { velocity } = drone.body;
    const normalSpeed = velocity.x * normal.x + velocity.y * normal.y;
    const retreat = Phaser.Math.Clamp(normalSpeed, 2.8, 3.5);
    this.matter.body.setVelocity(drone.body, {
      x: normal.x * retreat + (velocity.x - normal.x * normalSpeed) * 0.45,
      y: normal.y * retreat + (velocity.y - normal.y * normalSpeed) * 0.45,
    });
  }

  private releaseLoads() {
    for (const load of this.loads) {
      if (load.released || this.elapsed < load.at) continue;
      load.released = true;
      if (load.body.isStatic) {
        this.matter.body.setStatic(load.body, false);
        drawLoad(load.art, load.radius);
      }
      this.matter.body.setVelocity(load.body, { x: load.drift, y: 0 });
    }
  }

  private drawRig(preview = false) {
    const { receivers = [], pins = [], lamps = [] } = this.level;
    if (!receivers.length && !pins.length && !lamps.length) return;
    const path = preview ? this.stroke?.points ?? [] : [];
    if (preview && lamps.length) this.rays = lamps.flatMap(lamp => traceLight(lamp, this.walls, path));
    drawApparatus(this.rigArt, receivers, this.filled, pins, preview ? coveredPins(pins, path) : this.caught, lamps, this.rays, this.exposure);
  }

  private updateReceivers() {
    const { receivers, lamps } = this.level;
    if (!receivers?.length) return;
    const sample = Boolean(lamps?.length && this.shield && this.elapsed >= this.nextOptics);
    if (sample) {
      if (this.cars.length) this.walls = wallEdges(this.activePlatforms);
      this.nextOptics = this.elapsed + 50;
      const path = shieldPath(this.shield!);
      this.rays = lamps!.flatMap(lamp => traceLight(lamp, this.walls, path));
    }
    let changed = false;
    let docking = false;
    for (const [i, goal] of receivers.entries()) {
      if (this.filled[i]) continue;
      if (goal.kind === "light") {
        if (!sample) continue;
        const hit = this.rays.some(({a, b}) => nearSegment(goal, a, b, goal.radius));
        this.exposure[i] = hit ? this.exposure[i] + 50 : 0;
        if (this.exposure[i] < LIGHT_DWELL) continue;
      } else if (goal.kind === "cargo") {
        const index = this.loads.findIndex(load => load.released && insideReceiver(goal, load.body.position));
        if (index < 0) continue;
        const [load] = this.loads.splice(index, 1);
        this.matter.world.remove(load.body);
        load.art.destroy();
      } else {
        const inside = this.robots.some(({ body }) => insideReceiver(goal, body.position));
        if (goal.holdMs) {
          const before = Math.floor(this.exposure[i] / 60);
          this.exposure[i] = inside ? this.exposure[i] + STEP : 0;
          if (before !== Math.floor(this.exposure[i] / 60)) docking = true;
          if (this.exposure[i] < goal.holdMs) continue;
        } else if (!inside) continue;
      }
      this.filled[i] = true;
      this.audio.play("shield");
      changed = true;
    }
    if (changed) this.ui.setMission(this.level, this.filled, false);
    if (sample || changed || docking) this.drawRig();
  }

  private applyJets() {
    const jets = this.level.jets;
    if (!jets?.length) return;
    for (const {body} of [...this.robots, ...this.loads]) {
      if (body.isStatic) continue;
      for (const jet of jets) {
        if (Math.abs(body.position.x - jet.x) > jet.width / 2 || Math.abs(body.position.y - jet.y) > jet.height / 2) continue;
        this.matter.body.applyForce(body, body.position, { x: body.mass * jet.ax, y: body.mass * jet.ay });
      }
    }
  }

  private moveCars() {
    for (const {body, art, platform, origin} of this.cars) {
      const {dx, dy, period, delay} = platform.travel!;
      const t = Math.max(0, this.elapsed - delay) / period;
      const fraction = (1 - Math.cos(2 * Math.PI * t)) / 2;
      platform.x = origin.x + dx * fraction;
      platform.y = origin.y + dy * fraction;
      this.matter.body.setPosition(body, {x: platform.x, y: platform.y}, true);
      art.setPosition(platform.x, platform.y);
    }
  }

  private currentWindDirection() {
    const wind = this.level.wind;
    if (!wind) return null;
    if (wind.reverseAt !== undefined && this.elapsed >= wind.reverseAt) return wind.direction === 1 ? -1 : 1;
    return wind.direction;
  }

  private collapsePlatforms() {
    this.collapsingPlatforms = this.collapsingPlatforms.filter(({ at, body, art, platform }) => {
      if (this.elapsed < at) {
        const warning = this.elapsed >= at - 850;
        art.setAlpha(warning && Math.floor(this.elapsed / 160) % 2 ? 0.58 : 1);
        return true;
      }
      this.matter.world.remove(body);
      art.destroy();
      this.activePlatforms = this.activePlatforms.filter((entry) => entry !== platform);
      if (this.level.lamps?.length) this.walls = wallEdges(this.activePlatforms);
      this.nextFlightMap = this.elapsed;
      this.impacts.push({ x: platform.x, y: platform.y, at: this.elapsed });
      this.audio.play("explosion");
      return false;
    });
  }

  update(time: number, delta: number) {
    this.syncAudio();
    if (document.hidden || this.ui.menuOpen || isAdActive()) return;
    if (this.lineSkin.effect !== "none" && (this.stroke || this.shield)) {
      const frame = Math.floor(time / 32);
      if (frame !== this.lastSkinFrame) {
        this.lastSkinFrame = frame;
        this.renderLine(time);
      }
    }
    if (this.phase !== "attack") return;
    const { launches, hazardY, wind } = this.level;
    this.accumulator += Math.min(100, delta);

    while (this.accumulator >= STEP && this.phase === "attack") {
      this.accumulator -= STEP;
      this.elapsed += STEP;
      this.releaseLoads();
      if (this.cars.length) this.moveCars();
      if (this.collapsingPlatforms.length) this.collapsePlatforms();
      if (this.shield && this.elapsed >= this.nextFlightMap) {
        this.flight.update(this.shield, this.robots.map(({ body }) => body.position), this.activePlatforms);
        this.nextFlightMap = this.elapsed + FLIGHT_MAP_INTERVAL;
      }
      while (launches[this.launchIndex]?.at <= this.elapsed) {
        const launch = launches[this.launchIndex++];
        const lock = this.level.launchers[launch.launcher].interlock;
        if (lock === undefined || !this.filled[lock]) this.launchDrone(launch);
      }
      for (const drone of this.drones) this.steerDrone(drone);
      if (wind && this.shield && !this.shield.body.isStatic) {
        const { body } = this.shield;
        const direction = this.currentWindDirection() ?? wind.direction;
        this.matter.body.applyForce(body, body.position, { x: direction * wind.strength * body.mass, y: 0 });
      }
      this.applyJets();
      this.matter.world.step(STEP);
      this.updateReceivers();
      for (const drone of this.drones) this.applyRebound(drone);
      this.drones = this.drones.filter((drone) => {
        const { x, y } = drone.body.position;
        if (x >= -65 && x <= WIDTH + 65 && y >= -85 && y <= HEIGHT + 65) return true;
        this.matter.world.remove(drone.body);
        drone.art.destroy();
        return false;
      });
      if (hazardY !== undefined && this.robots.some(({ body }) => body.bounds.max.y >= hazardY)) {
        this.finish("lost", text("rift"));
      } else if (this.robots.some(({ body: { position: { x, y } } }) => y > HEIGHT + 30 || y < -35 || x < -30 || x > WIDTH + 30)) {
        this.finish("lost", text("fellOff"));
      }
      if (this.elapsed >= ROUND_MS - 0.001) {
        this.elapsed = ROUND_MS;
        const missing = this.level.receivers?.find((_, i) => !this.filled[i]);
        if (missing) {
          const reason = { robot: "missedBeacon", cargo: "missedReceiver", light: "missedSensor" } as const;
          this.finish("lost", text(missing.holdMs ? "holdRobot" : reason[missing.kind]));
        } else this.finish("won", text(this.filled.length ? "missionComplete" : "survived"));
      }
    }
    this.ui.updateClock(this.elapsed);
    this.renderActors();
  }

  private finish(phase: "won" | "lost", detail: string) {
    if (this.phase !== "attack") return;
    this.phase = phase;
    this.syncAudio();
    if (phase === "lost") this.audio.play("explosion");
    this.audio.play(phase);
    const reward = phase === "won" && !this.debugPanel ? recordWin(this.level.id) : 0;
    this.ui.showPhase(phase, detail, reward, this.levelIndex + 1 < levels.length);
  }

  private syncAudio() {
    this.audio.sync({
      paused: this.ui.menuOpen || isAdActive(),
      drawing: this.phase === "drawing" && performance.now() < this.drawingSoundUntil,
      drones: this.phase === "attack" && this.drones.length > 0,
    });
  }

  private renderActors() {
    this.launchArt.clear();
    const { launches, launchers } = this.level;
    const direction = this.currentWindDirection();
    if (this.level.wind && direction !== null && direction !== this.windDirection) {
      this.windDirection = direction;
      this.windArt.clear();
      drawWind(this.windArt, { ...this.level.wind, direction });
    }
    const next = launches[this.launchIndex];
    launchers.forEach((point, index) => {
      const lock = point.interlock;
      const off = lock !== undefined && this.filled[lock];
      drawLauncher(this.launchArt, point, !off && this.phase === "attack" && next?.launcher === index && next.at - this.elapsed <= 420);
      if (lock !== undefined) drawInterlock(this.launchArt, point, this.level.receivers![lock], off);
    });
    for (const { art, body } of this.robots) art.setPosition(body.position.x, body.position.y).setRotation(body.angle);
    for (const { art, body } of this.loads) art.setPosition(body.position.x, body.position.y).setRotation(body.angle);
    if (this.shield) {
      const { body } = this.shield;
      this.shieldArt.setPosition(body.position.x, body.position.y).setRotation(body.angle);
    }
    for (const { body, art, facing } of this.drones) {
      art.setPosition(body.position.x, body.position.y).setRotation(facing);
    }
    this.impactArt.clear();
    this.impacts = this.impacts.filter(({ at }) => this.elapsed - at < 210);
    for (const { x, y, at } of this.impacts) {
      const progress = (this.elapsed - at) / 210;
      this.impactArt.lineStyle(2, 0xe09637, 1 - progress).strokeCircle(x, y, 5 + 12 * progress);
    }
    this.drawBounds();
  }

  private drawBounds() {
    if (!this.boundsArt) return;
    this.boundsArt.clear();
    for (const body of this.matter.world.getAllBodies()) {
      const color = body.label === "shield" ? 0x41ffff : body.isSensor ? 0xeaa4ff : 0xff705c;
      this.boundsArt.lineStyle(1, color, 0.9);
      for (const { vertices } of body.parts.length > 1 ? body.parts.slice(1) : body.parts) {
        if (!vertices?.length) continue;
        this.boundsArt.beginPath();
        this.boundsArt.moveTo(vertices[0].x, vertices[0].y);
        for (const point of vertices.slice(1)) this.boundsArt.lineTo(point.x, point.y);
        this.boundsArt.closePath();
        this.boundsArt.strokePath();
      }
    }
  }
}
