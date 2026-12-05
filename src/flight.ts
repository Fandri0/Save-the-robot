import { DRONE_RADIUS, HEIGHT, SHIELD_WIDTH, WIDTH, type Platform, type Point } from "./level";
import type { Shield } from "./physics";

const CELL = 8;
const LEFT = -24;
const TOP = 24;
const COLUMNS = Math.ceil((WIDTH - LEFT * 2) / CELL) + 1;
const ROWS = Math.ceil((HEIGHT - TOP) / CELL) + 1;
const SIZE = COLUMNS * ROWS;
const UNREACHED = -1;
const CLEARANCE = DRONE_RADIUS + SHIELD_WIDTH / 2 + 1;
const ATTACK_RANGE = CLEARANCE + CELL * 2;

function location(index: number): Point {
  return { x: LEFT + index % COLUMNS * CELL, y: TOP + Math.floor(index / COLUMNS) * CELL };
}

function indexAt(point: Point) {
  const col = Math.round((point.x - LEFT) / CELL);
  const row = Math.round((point.y - TOP) / CELL);
  return col >= 0 && col < COLUMNS && row >= 0 && row < ROWS ? row * COLUMNS + col : -1;
}

function closestOnSegment(point: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

export class FlightMap {
  private readonly platforms = new Uint8Array(SIZE);
  private readonly occupied = new Uint8Array(SIZE);
  private readonly robotRoutes = new Int16Array(SIZE);
  private readonly shieldRoutes = new Int16Array(SIZE);
  private readonly attackSeeds = new Float32Array(SIZE);
  private readonly attackTargets: Array<Point | undefined> = new Array(SIZE);
  private readonly queue = new Int16Array(SIZE);
  private goals: Point[] = [];
  private readonly goalForSeed: Point[] = [];

  update(shield: Shield, robots: readonly Point[], platforms: readonly Platform[]) {
    this.platforms.fill(0);
    this.robotRoutes.fill(UNREACHED);
    this.shieldRoutes.fill(UNREACHED);
    this.attackSeeds.fill(Infinity);
    this.goals = robots.map((point) => ({ ...point }));

    for (const { x, y, width, height, angle = 0 } of platforms) {
      const halfWidth = width / 2;
      const halfHeight = height / 2;
      const margin = DRONE_RADIUS + 1;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const extentX = Math.abs(cos) * halfWidth + Math.abs(sin) * halfHeight;
      const extentY = Math.abs(sin) * halfWidth + Math.abs(cos) * halfHeight;
      this.visitArea(x - extentX, x + extentX, y - extentY, y + extentY, margin, (index, point) => {
        const px = point.x - x;
        const py = point.y - y;
        const dx = Math.max(0, Math.abs(px * cos + py * sin) - halfWidth);
        const dy = Math.max(0, Math.abs(-px * sin + py * cos) - halfHeight);
        if (dx * dx + dy * dy <= margin * margin) this.platforms[index] = 1;
      });
    }

    this.occupied.set(this.platforms);
    const { position, angle } = shield.body;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const points = shield.localPath.map(({ x, y }) => ({
      x: position.x + x * cos - y * sin,
      y: position.y + x * sin + y * cos,
    }));
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      this.visitArea(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y),
        ATTACK_RANGE, (index, point) => {
          if (this.occupied[index]) return;
          const hit = closestOnSegment(point, a, b);
          const distance = Math.hypot(point.x - hit.x, point.y - hit.y);
          if (distance <= CLEARANCE) {
            this.occupied[index] = 1;
          } else if (distance <= ATTACK_RANGE && distance < this.attackSeeds[index] && this.isClear(point, hit, this.platforms)) {
            this.attackSeeds[index] = distance;
            this.attackTargets[index] = hit;
          }
        });
    }
    this.buildRobotRoutes();
    this.buildShieldRoutes();
  }

  private visitArea(left: number, right: number, top: number, bottom: number, margin: number,
    visit: (index: number, point: Point) => void) {
    const minCol = Math.max(0, Math.ceil((left - margin - LEFT) / CELL));
    const maxCol = Math.min(COLUMNS - 1, Math.floor((right + margin - LEFT) / CELL));
    const minRow = Math.max(0, Math.ceil((top - margin - TOP) / CELL));
    const maxRow = Math.min(ROWS - 1, Math.floor((bottom + margin - TOP) / CELL));
    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        const index = row * COLUMNS + col;
        visit(index, location(index));
      }
    }
  }

  private buildRobotRoutes() {
    let end = 0;
    for (const goal of this.goals) {
      const { x, y } = goal;
      this.visitArea(x, x, y, y, 15, (index, point) => {
        if (this.occupied[index] || this.robotRoutes[index] !== UNREACHED || Math.hypot(point.x - x, point.y - y) > 15) return;
        this.robotRoutes[index] = index;
        this.goalForSeed[index] = goal;
        this.queue[end++] = index;
      });
    }
    this.expand(this.robotRoutes, end);
  }

  private buildShieldRoutes() {
    let end = 0;
    for (let index = 0; index < SIZE; index++) {
      if (this.occupied[index] || !Number.isFinite(this.attackSeeds[index])) continue;
      this.shieldRoutes[index] = index;
      this.queue[end++] = index;
    }
    this.expand(this.shieldRoutes, end);
  }

  // Both searches start at their respective targets and share the same obstacle grid.
  private expand(routes: Int16Array, end: number) {
    for (let start = 0; start < end; start++) {
      const index = this.queue[start];
      const col = index % COLUMNS;
      const row = Math.floor(index / COLUMNS);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = col + dx;
          const y = row + dy;
          if (x < 0 || x >= COLUMNS || y < 0 || y >= ROWS) continue;
          const entry = y * COLUMNS + x;
          if (this.occupied[entry] || routes[entry] !== UNREACHED) continue;
          if (dx && dy && (this.occupied[index + dx] || this.occupied[index + dy * COLUMNS])) continue;
          routes[entry] = index;
          this.queue[end++] = entry;
        }
      }
    }
  }

  waypoint(from: Point): Point | null {
    let direct: Point | null = null;
    let distance = Infinity;
    for (const goal of this.goals) {
      const nextDistance = Math.hypot(goal.x - from.x, goal.y - from.y);
      if (nextDistance < distance && this.isClear(from, goal, this.occupied)) {
        direct = goal;
        distance = nextDistance;
      }
    }
    if (direct) return direct;
    const index = indexAt(from);
    if (index < 0) return null;
    if (this.occupied[index]) {
      // A physical rebound can leave the drone inside the padded grid cell for a few frames.
      let exit: Point | null = null;
      let bestDistance = Infinity;
      this.visitArea(from.x, from.x, from.y, from.y, CELL * 1.5, (neighbor, point) => {
        if (this.robotRoutes[neighbor] < 0 && this.shieldRoutes[neighbor] < 0) return;
        const distance = Math.hypot(point.x - from.x, point.y - from.y);
        if (distance < bestDistance) {
          bestDistance = distance;
          exit = point;
        }
      });
      return exit;
    }
    if (this.robotRoutes[index] !== UNREACHED) {
      return this.follow(from, index, this.robotRoutes, (seed) => {
        const goal = this.goalForSeed[seed];
        return this.isClear(from, goal, this.occupied) ? goal : null;
      });
    }
    if (this.shieldRoutes[index] !== UNREACHED) {
      return this.follow(from, index, this.shieldRoutes, (entry) => {
        const hit = this.attackTargets[entry];
        return hit && this.isClear(from, hit, this.platforms) ? hit : null;
      });
    }
    return null;
  }

  private follow(from: Point, index: number, routes: Int16Array, aim: (index: number) => Point | null) {
    let next = routes[index];
    let target = location(next);
    for (let i = 0; i < 7; i++) {
      if (next === routes[next]) return aim(next) ?? target;
      next = routes[next];
      const candidate = location(next);
      if (!this.isClear(from, candidate, this.occupied)) break;
      target = candidate;
    }
    return target;
  }

  private isClear(from: Point, to: Point, obstacles: Uint8Array) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const samples = Math.ceil(Math.hypot(dx, dy) / (CELL / 2));
    for (let i = 0; i <= samples; i++) {
      const t = samples ? i / samples : 0;
      const index = indexAt({ x: from.x + dx * t, y: from.y + dy * t });
      if (index === -1 || obstacles[index]) return false;
    }
    return true;
  }
}
