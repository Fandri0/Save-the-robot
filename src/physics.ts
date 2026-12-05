import type Phaser from "phaser";
import { MAX_INK, ROBOT_CHAMFER, ROBOT_HEIGHT, ROBOT_WIDTH, SHIELD_WIDTH, robotStarts, type Level, type Point } from "./level";

export const collisionCategory = { platform: 1, robot: 2, shield: 4, drone: 8, load: 16, coolant: 32 };
const SAMPLE_SPACING = 4;
const MAX_POINTS = Math.ceil(MAX_INK / SAMPLE_SPACING) + 2;
const END_OVERLAP = SHIELD_WIDTH * 0.62;
// The outer corner of a Matter segment can extend past the visible centerline at an endpoint.
const CLEARANCE = Math.hypot(SHIELD_WIDTH / 2, END_OVERLAP / 2) + 0.15;

type DrawObstacle = Point & {
  coreX: number;
  coreY: number;
  radius: number;
  cos: number;
  sin: number;
};

function roundedObstacle({ x, y }: Point, halfWidth: number, halfHeight: number, radius = 0, angle = 0): DrawObstacle {
  return { x, y, coreX: halfWidth - radius, coreY: halfHeight - radius,
    radius: radius + CLEARANCE, cos: Math.cos(angle), sin: Math.sin(angle) };
}

function obstaclePoint(point: Point, obstacle: DrawObstacle): Point {
  const x = point.x - obstacle.x;
  const y = point.y - obstacle.y;
  return { x: x * obstacle.cos + y * obstacle.sin, y: y * obstacle.cos - x * obstacle.sin };
}

export function drawingObstacles(level: Level): DrawObstacle[] {
  const { platforms, launchers, loads = [] } = level;
  return [
    ...platforms.map((platform) => roundedObstacle(platform, platform.width / 2, platform.height / 2, 0, platform.angle)),
    ...robotStarts(level).map((point) => roundedObstacle(point, ROBOT_WIDTH / 2, ROBOT_HEIGHT / 2, ROBOT_CHAMFER)),
    ...loads.map((load) => roundedObstacle(load, load.radius, load.radius, load.radius)),
    ...launchers.map(({ x, y }) => roundedObstacle({ x, y: y - 1 }, 29, 20, 11)),
  ];
}

export function canStartStroke(point: Point, drawObstacles: DrawObstacle[]) {
  return drawObstacles.every((obstacle) => {
    const { x, y } = obstaclePoint(point, obstacle);
    const dx = Math.max(0, Math.abs(x) - obstacle.coreX);
    const dy = Math.max(0, Math.abs(y) - obstacle.coreY);
    return dx * dx + dy * dy > obstacle.radius * obstacle.radius;
  });
}

function boxEntry(a: Point, d: Point, halfWidth: number, halfHeight: number, limit: number) {
  let enter = 0;
  let exit = limit;
  for (const [origin, delta, extent] of [[a.x, d.x, halfWidth], [a.y, d.y, halfHeight]]) {
    if (delta === 0) {
      if (Math.abs(origin) > extent) return limit;
      continue;
    }
    const near = (-extent - origin) / delta;
    const far = (extent - origin) / delta;
    enter = Math.max(enter, Math.min(near, far));
    exit = Math.min(exit, Math.max(near, far));
    if (enter > exit) return limit;
  }
  return enter;
}

function circleEntry(a: Point, d: Point, squaredLength: number, x: number, y: number, radius: number, limit: number) {
  const dx = a.x - x;
  const dy = a.y - y;
  const offset = dx * dx + dy * dy - radius * radius;
  if (offset <= 0) return 0;
  if (squaredLength === 0) return limit;
  const dot = dx * d.x + dy * d.y;
  const discriminant = dot * dot - squaredLength * offset;
  if (discriminant < 0) return limit;
  const entry = (-dot - Math.sqrt(discriminant)) / squaredLength;
  return entry >= 0 && entry < limit ? entry : limit;
}

// A rounded rectangle is the union of two slabs and four corner discs.
function obstructionFraction(start: Point, end: Point, drawObstacles: DrawObstacle[]) {
  let first = 1;
  for (const obstacle of drawObstacles) {
    const { coreX, coreY, radius } = obstacle;
    const a = obstaclePoint(start, obstacle);
    const b = obstaclePoint(end, obstacle);
    const d = { x: b.x - a.x, y: b.y - a.y };
    if (boxEntry(a, d, coreX + radius, coreY + radius, first) === first) continue;
    first = boxEntry(a, d, coreX + radius, coreY, first);
    first = boxEntry(a, d, coreX, coreY + radius, first);
    const squaredLength = d.x * d.x + d.y * d.y;
    for (const x of [-coreX, coreX]) {
      for (const y of [-coreY, coreY]) {
        first = circleEntry(a, d, squaredLength, x, y, radius, first);
      }
    }
  }
  return first;
}

export class Stroke {
  readonly points: Point[];
  used = 0;
  blocked = false;

  constructor(start: Point, readonly obstacles: DrawObstacle[], private readonly inkLimit = MAX_INK) {
    this.points = [start];
  }

  add(point: Point, final = false) {
    const last = this.points[this.points.length - 1];
    const dx = point.x - last.x;
    const dy = point.y - last.y;
    const distance = Math.hypot(dx, dy);
    const available = this.inkLimit - this.used;
    if (distance <= 0 || available <= 0 || this.points.length >= MAX_POINTS) return;
    const obstruction = obstructionFraction(last, point, this.obstacles);
    this.blocked = obstruction < 1;
    const clearLength = this.blocked ? Math.max(0, obstruction * distance - 0.25) : distance;
    const length = Math.min(clearLength, available);
    if (length < 0.05 || (!final && length < SAMPLE_SPACING && length < available)) return;
    this.points.push({
      x: last.x + dx * (length / distance),
      y: last.y + dy * (length / distance),
    });
    this.used += length;
  }
}

export function distanceFromSegment(point: Point, start: Point, end: Point) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const projection = lengthSquared === 0 ? 0 :
    Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
  return Math.hypot(point.x - start.x - projection * dx, point.y - start.y - projection * dy);
}

function simplify(points: Point[], obstacles: DrawObstacle[]): Point[] {
  if (points.length <= 2) return points;
  let largestDeviation = 1.6;
  let split = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const deviation = distanceFromSegment(points[i], points[0], points[points.length - 1]);
    if (deviation > largestDeviation) {
      largestDeviation = deviation;
      split = i;
    }
  }
  if (!split) {
    if (obstructionFraction(points[0], points[points.length - 1], obstacles) === 1) return [points[0], points[points.length - 1]];
    split = Math.floor(points.length / 2);
  }
  return [...simplify(points.slice(0, split + 1), obstacles).slice(0, -1), ...simplify(points.slice(split), obstacles)];
}

export function buildShield(matter: Phaser.Physics.Matter.MatterPhysics, stroke: Stroke) {
  const { bodies, body: bodyTools, world } = matter;
  const path = simplify(stroke.points, stroke.obstacles);
  const options = {
    collisionFilter: {
      group: 0,
      category: collisionCategory.shield,
      mask: collisionCategory.platform | collisionCategory.drone | collisionCategory.robot | collisionCategory.load,
    },
    friction: 0.16,
    frictionStatic: 0.42,
    frictionAir: 0.012,
    restitution: 0.06,
  };
  const parts: MatterJS.BodyType[] = [];

  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < 0.1) continue;
    parts.push(bodies.rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, length + END_OVERLAP, SHIELD_WIDTH, {
      ...options,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    }));
  }

  if (parts.length === 0) return null;
  const body = bodyTools.create({ ...options, parts, label: "shield" });
  bodyTools.setMass(body, 1.0 + stroke.used / 390);
  const localPath = path.map((point) => ({
    x: point.x - body.position.x,
    y: point.y - body.position.y,
  }));
  world.add(body);
  return { body, localPath };
}

export type Shield = NonNullable<ReturnType<typeof buildShield>>;

