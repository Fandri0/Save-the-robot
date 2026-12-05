import type { Lamp, Platform, Point, Receiver } from "./level";
import type { Shield } from "./physics";

export type Segment = { a: Point; b: Point };
export const PIN_REACH = 11;
export const LIGHT_DWELL = 300;

export function nearSegment(p: Point, a: Point, b: Point, radius: number) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const along = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return (a.x + along * dx - p.x) ** 2 + (a.y + along * dy - p.y) ** 2 <= radius * radius;
}

export function shieldPath({ body, localPath }: Shield): Point[] {
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  return localPath.map(p => ({ x: body.position.x + p.x * cos - p.y * sin, y: body.position.y + p.x * sin + p.y * cos }));
}

export function coveredPins(pins: readonly Point[], path: readonly Point[]) {
  return pins.filter(pin => path.some((end, i) => i > 0 && nearSegment(pin, path[i - 1], end, PIN_REACH)));
}

export function pinShield(matter: Phaser.Physics.Matter.MatterPhysics, shield: Shield, pins: readonly Point[]) {
  if (pins.length >= 2) {
    matter.body.setStatic(shield.body, true);
  } else if (pins.length === 1) {
    const pin = pins[0];
    const offset = { x: pin.x - shield.body.position.x, y: pin.y - shield.body.position.y };
    matter.world.add(matter.constraint.create({
      pointA: { ...pin }, bodyB: shield.body, pointB: offset, length: 0, stiffness: 1, damping: 0.12,
    }));
  }
}

export function wallEdges(platforms: readonly Platform[]): Segment[] {
  return platforms.flatMap(p => {
    const cos = Math.cos(p.angle ?? 0);
    const sin = Math.sin(p.angle ?? 0);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => ({
      x: p.x + u * p.width / 2 * cos - v * p.height / 2 * sin,
      y: p.y + u * p.width / 2 * sin + v * p.height / 2 * cos,
    }));
    return corners.map((a, i) => ({ a, b: corners[(i + 1) % 4] }));
  });
}

function hitDistance(p: Point, dir: Point, {a, b}: Segment) {
  const vx = b.x - a.x, vy = b.y - a.y;
  const cross = dir.x * vy - dir.y * vx;
  if (Math.abs(cross) < 0.00001) return Infinity;
  const dx = a.x - p.x, dy = a.y - p.y;
  const t = (dx * vy - dy * vx) / cross;
  const u = (dx * dir.y - dy * dir.x) / cross;
  return t > 0.08 && u >= 0 && u <= 1 ? t : Infinity;
}

export function traceLight(lamp: Lamp, walls: readonly Segment[], shield: readonly Point[]) {
  const rays: Segment[] = [];
  let p: Point = lamp;
  let dir = { x: Math.cos(lamp.angle), y: Math.sin(lamp.angle) };
  for (let reflection = 0; reflection <= 3; reflection++) {
    let distance = 850;
    let mirror: Segment | undefined;
    for (const wall of walls) distance = Math.min(distance, hitDistance(p, dir, wall));
    for (let i = 1; i < shield.length; i++) {
      const face = { a: shield[i - 1], b: shield[i] };
      const t = hitDistance(p, dir, face);
      if (t < distance) { distance = t; mirror = face; }
    }
    const end = { x: p.x + distance * dir.x, y: p.y + distance * dir.y };
    rays.push({ a: p, b: end });
    if (!mirror) break;
    const sx = mirror.b.x - mirror.a.x, sy = mirror.b.y - mirror.a.y;
    const projection = 2 * (dir.x * sx + dir.y * sy) / (sx * sx + sy * sy);
    dir = { x: projection * sx - dir.x, y: projection * sy - dir.y };
    p = end;
  }
  return rays;
}

export function insideReceiver(goal: Receiver, p: Point) {
  return (p.x - goal.x) ** 2 + (p.y - goal.y) ** 2 <= goal.radius ** 2;
}
