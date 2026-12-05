import type { AirJet, FallingLoad, Lamp, Launch, Launcher, Level, Platform, Point, Receiver } from "../level";

type XY = readonly [number, number];
type Port = Launcher & { first: number; interval: number };
type Deck = Pick<Platform, "ice" | "collapseAt">;

export const at = (x: number, y: number): Point => ({ x, y });
export function shelf(left: number, top: number, right: number, depth = 16, surface: Deck = {}): Platform {
  return { x: (left + right) / 2, y: top + depth / 2, width: right - left, height: depth, ...surface };
}
export function rail(x1: number, y1: number, x2: number, y2: number, depth = 14, surface: Deck = {}): Platform {
  return { x: (x1 + x2) / 2, y: (y1 + y2) / 2, width: Math.hypot(x2 - x1, y2 - y1), height: depth,
    angle: Math.atan2(y2 - y1, x2 - x1), ...surface };
}
export const ice = { ice: true };
export const hatch = (collapseAt: number): Deck => ({ collapseAt });
export function car(x: number, top: number, endX: number, endTop: number, width: number, period: number, delay = 0): Platform {
  return { ...shelf(x - width / 2, top, x + width / 2, 14), travel: { dx: endX - x, dy: endTop - top, period, delay } };
}
export const load = (x: number, y: number, radius = 13, at = 0, drift = 0): FallingLoad => ({ x, y, radius, at, drift });
export const beacon = (x: number, y: number, radius = 24): Receiver => ({ x, y, radius, kind: "robot" });
export const dockPad = (x: number, y: number, radius = 24): Receiver => ({ ...beacon(x, y, radius), holdMs: 550 });
export const bin = (x: number, y: number, radius = 23): Receiver => ({ x, y, radius, kind: "cargo" });
export const lens = (x: number, y: number, radius = 19): Receiver => ({ x, y, radius, kind: "light" });
export const lamp = (x: number, y: number, degrees: number): Lamp => ({ x, y, angle: degrees * Math.PI / 180 });
// Accelerations are expressed in multiples of ordinary scene gravity.
export const jet = (left: number, top: number, width: number, height: number, horizontal: number, vertical: number): AirJet =>
  ({ x: left + width / 2, y: top + height / 2, width, height, ax: horizontal * 0.001, ay: vertical * 0.001 });
export function port(x: number, y: number, side: Launcher["side"] | "down", first: number, interlock?: number, interval = 590): Port {
  return { x, y, side: side === "down" ? undefined : side, first, interval, interlock };
}

export function station(number: number, name: string, description: string, design: {
  robots: XY[]; decks: Platform[]; ports: Port[]; pins?: XY[]; goals?: Receiver[]; lamps?: Lamp[];
  loads?: FallingLoad[]; jets?: AirJet[]; ink: number; coolant?: number; pit?: number; wind?: Level["wind"];
}): Level {
  const launches: Launch[] = [];
  for (const [index, source] of design.ports.entries()) {
    for (let t = source.first; t < 9400; t += source.interval) {
      launches.push({ at: t, launcher: index, speed: 4.4 + (index % 3) * 0.3 });
    }
  }
  const [first, ...others] = design.robots.map(([x, y]) => at(x, y));
  return { id: `station-${number}`, name, description, robotStart: first, extraRobots: others,
    platforms: design.decks, launchers: design.ports.map(({first: _first, interval: _interval, ...source}) => source),
    launches: launches.sort((a, b) => a.at - b.at), inkLimit: design.ink,
    pins: design.pins?.map(([x, y]) => at(x, y)), receivers: design.goals, lamps: design.lamps, loads: design.loads,
    coolantY: design.coolant, hazardY: design.pit, wind: design.wind, jets: design.jets };
}
