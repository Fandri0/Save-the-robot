import { workshop } from "./campaign/workshop.ts";
import { cryo } from "./campaign/cryo.ts";
import { dock } from "./campaign/dock.ts";
import { channel } from "./campaign/channel.ts";
import { freight } from "./campaign/freight.ts";
import { vent } from "./campaign/vent.ts";
import { reactor } from "./campaign/reactor.ts";
import { range } from "./campaign/range.ts";
import { terminal } from "./campaign/terminal.ts";
import { endgame } from "./campaign/endgame.ts";

export const WIDTH = 420;
export const HEIGHT = 520;
export const ROUND_MS = 10_000;
export const MAX_INK = 506;
export const SHIELD_WIDTH = 13;
export const DRONE_RADIUS = 9;
export const ROBOT_WIDTH = 38;
export const ROBOT_HEIGHT = 40;
export const ROBOT_CHAMFER = 6;

export type Point = { x: number; y: number };
export type Area = Point & { width: number; height: number };
export type Travel = { dx: number; dy: number; period: number; delay: number };
export type Platform = Area & { angle?: number; ice?: boolean; collapseAt?: number; travel?: Travel };
export type Launcher = Point & { side?: "left" | "right" | "up"; interlock?: number };
export type Receiver = Point & { kind: "robot" | "cargo" | "light"; radius: number; holdMs?: number };
export type Lamp = Point & { angle: number };
export type AirJet = Area & { ax: number; ay: number };
export type Launch = { at: number; launcher: number; speed: number };
export type ShieldWind = { direction: -1 | 1; strength: number; y: number; reverseAt?: number };
export type FallingLoad = Point & { radius: number; drift?: number; at?: number };
export type Level = {
  id: string;
  name: string;
  description: string;
  inkLimit?: number;
  hazardY?: number;
  coolantY?: number;
  wind?: ShieldWind;
  robotStart: Point;
  extraRobots?: readonly Point[];
  loads?: readonly FallingLoad[];
  pins?: readonly Point[];
  receivers?: readonly Receiver[];
  lamps?: readonly Lamp[];
  jets?: readonly AirJet[];
  platforms: readonly Platform[];
  launchers: readonly Launcher[];
  launches: readonly Launch[];
};

export function robotStarts(level: Level): readonly Point[] {
  return [level.robotStart, ...(level.extraRobots ?? [])];
}

export function launchDirection({ side }: Launcher): Point {
  if (side === "left") return { x: -1, y: 0 };
  if (side === "right") return { x: 1, y: 0 };
  return { x: 0, y: side === "up" ? -1 : 1 };
}

export const levels: readonly Level[] = [...workshop, ...cryo, ...dock, ...channel, ...freight, ...vent, ...reactor, ...range, ...terminal, ...endgame];
