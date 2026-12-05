import type Phaser from "phaser";
import { HEIGHT, WIDTH, launchDirection, type Launcher, type Platform, type Point, type ShieldWind } from "./level";
import type { BenchColors } from "./locations";
import { canvasBrush, paintLine } from "./line-art";
import { robotTextureKey, type DroneSkin, type LineSkin, type RobotSkin } from "./skins";

type Graphics = Phaser.GameObjects.Graphics;

export const RENDER_SCALE = 3;

export function drawLoad(g: Graphics, radius: number, hung = false) {
  g.clear();
  if (hung) {
    g.lineStyle(2, 0x4b5b7e, 0.85).lineBetween(0, -radius - 13, 0, -radius);
    g.fillStyle(0x475469).fillRoundedRect(-7, -radius - 18, 14, 5, 2);
    g.fillStyle(0xffc56e).fillCircle(0, -radius - 15.5, 1.5);
  }
  g.fillStyle(0x374859).fillCircle(0, 0, radius);
  g.fillStyle(0x798b9e).fillCircle(0, 0, radius - 2);
  g.fillStyle(0xb9cbd0).fillCircle(0, 0, radius * 0.52);
  g.fillStyle(0x374859).fillCircle(0, 0, radius * 0.24);
  for (const angle of [0, 2 * Math.PI / 3, 4 * Math.PI / 3]) {
    g.fillStyle(0xffc56e).fillCircle(Math.cos(angle) * radius * 0.71, Math.sin(angle) * radius * 0.71, 2);
  }
}

export function drawEnergyPit(g: Graphics, y: number) {
  g.fillStyle(0xc25646, 0.85).fillRect(0, y, WIDTH, HEIGHT - y);
  g.fillStyle(0xffa36e).fillRect(0, y, WIDTH, 5);
  g.lineStyle(3, 0xffd38c, 0.62);
  for (let x = 4; x < WIDTH; x += 35) {
    g.lineBetween(x, y + 15, x + 13, y + 8);
    g.lineBetween(x + 13, y + 8, x + 28, y + 15);
  }
}

export function drawCoolant(g: Graphics, top: number) {
  g.fillStyle(0x5884d0, 0.84).fillRect(0, top, WIDTH, HEIGHT - top);
  g.fillStyle(0xc9ffff).fillRect(0, top, WIDTH, 3);
  g.lineStyle(2, 0x89d9fa, 0.9);
  for (let px = 5; px + 15 < WIDTH; px += 25) {
    g.lineBetween(px, top + 11, px + 7, top + 7);
    g.lineBetween(px + 7, top + 7, px + 15, top + 11);
  }
}

export function drawWind(g: Graphics, { direction, y }: ShieldWind) {
  const fan = direction > 0 ? 20 : WIDTH - 20;
  g.fillStyle(0x355758).fillRoundedRect(fan - 15, y - 23, 30, 46, 7);
  g.fillStyle(0x91d4cb).fillRoundedRect(fan - 11, y - 19, 22, 38, 5);
  g.lineStyle(3, 0x355758);
  for (const offset of [-11, 0, 11]) g.lineBetween(fan - 7, y + offset, fan + 7, y + offset);
  g.lineStyle(2, 0x2a8c8d, 0.42);
  for (const offset of [23, 72, 120, 169, 219, 270, 315, 357]) {
    const end = fan + direction * (offset + 16);
    g.lineBetween(end - direction * 14, y, end, y);
    g.lineBetween(end - direction * 5, y - 4, end, y);
    g.lineBetween(end - direction * 5, y + 4, end, y);
  }
}

export function drawBench(g: Graphics, { x, y, width, height, ice, collapseAt }: Platform, colors: BenchColors) {
  const left = x - width / 2;
  const top = y - height / 2;
  g.fillStyle(colors.shadow, 0.45).fillRoundedRect(left + 3, top + 5, width, height, 6);
  g.fillStyle(colors.shell).fillRoundedRect(left, top, width, height, 5);
  g.fillStyle(colors.rim).fillRoundedRect(left + 2, top, width - 4, 7, 2);
  if (width >= 46) {
    g.fillStyle(colors.trim).fillRect(left + 9, top + 2, width - 18, 2);
    g.fillStyle(colors.inset).fillRoundedRect(left + 18, y, width - 36, 9, 3);
    for (const bolt of [left + 10, left + width - 10]) {
      g.fillStyle(colors.bolt).fillCircle(bolt, y + 5, 2);
    }
    g.fillStyle(colors.trim).fillRoundedRect(x - 11, y + 3, 22, 3, 1);
  } else {
    g.fillStyle(colors.bolt).fillCircle(x, y + 4, 2);
  }
  if (ice) {
    g.fillStyle(0xaeefff).fillRoundedRect(left + 2, top, width - 4, 8, 3);
    g.lineStyle(2, 0xffffff, 0.86);
    for (let px = left + 7; px < left + width - 8; px += 13) g.lineBetween(px, top + 6, px + 5, top + 2);
  }
  if (collapseAt !== undefined) {
    g.fillStyle(0xffc472).fillRoundedRect(left + 2, top + 1, width - 4, 6, 2);
    g.lineStyle(2, 0x6f493a);
    for (let px = left + 6; px < left + width - 8; px += 13) g.lineBetween(px, top + 6, px + 5, top + 2);
  }
}

export function drawLauncher(g: Graphics, point: Point, charging: boolean) {
  const { x, y } = point;
  if (charging) g.fillStyle(0xffae60, 0.24).fillCircle(x, y, 35);
  g.fillStyle(0x98b6ad, 0.53).fillRoundedRect(x - 29, y - 17, 58, 40, 11);
  g.fillStyle(0x2b484b).fillRoundedRect(x - 29, y - 21, 58, 40, 11);
  g.fillStyle(0x527071).fillRoundedRect(x - 25, y - 17, 50, 30, 8);
  g.fillStyle(0x1b3237).fillRoundedRect(x - 19, y - 11, 38, 21, 6);
  g.fillStyle(charging ? 0xffae60 : 0xbc6c43).fillRoundedRect(x - 10, y - 3, 20, 4, 2);
  g.fillStyle(0x9eb9b2).fillCircle(x - 22, y + 10, 2).fillCircle(x + 22, y + 10, 2);
}

export function drawGuide(g: Graphics, launchers: readonly Launcher[]) {
  g.lineStyle(1, 0xb57552, 0.52);
  for (const launcher of launchers) {
    const { x, y } = launcher;
    const { x: dx, y: dy } = launchDirection(launcher);
    const start = dx ? 34 : 28;
    const end = start + 8;
    const tipX = x + dx * end;
    const tipY = y + dy * end;
    g.lineBetween(x + dx * start, y + dy * start, tipX, tipY);
    for (const side of [-3, 3]) {
      g.lineBetween(tipX - dx * 3 - dy * side, tipY - dy * 3 + dx * side, tipX, tipY);
    }
  }
}

export function applyRobotSkin(robot: Phaser.GameObjects.Image, skin: RobotSkin) {
  const { textures } = robot.scene;
  const textureKey = robotTextureKey(skin);
  const texture = textures.get(textureKey);
  const standard = skin.id === "astronaut";
  if (standard && !texture.has("body")) texture.add("body", 0, 100, 76, 1046, 1156);
  robot.setTexture(textureKey, standard ? "body" : undefined);
  const scale = standard ? 46 / robot.width : 54 / Math.max(robot.width, robot.height);
  const height = robot.height * scale;
  return robot.setDisplaySize(robot.width * scale, height).setOrigin(0.5, 1 - 20 / height).setDepth(1);
}

function paintDrone(id: DroneSkin["id"], brush: Pick<ReturnType<typeof canvasBrush>, "polygon" | "dot"> & {
  box: (x: number, y: number, w: number, h: number, radius: number, color: number) => void;
}) {
  const { box } = brush;
  const dot = (x: number, y: number, size: number, color: number) => brush.dot({ x, y }, size, color);
  const poly = (color: number, ...points: [number, number][]) => brush.polygon(points.map(([x, y]) => ({ x, y })), color);
  const ink = 0x24304a;

  switch (id) {
    case "drone-standard":
      box(-14, -6, 28, 9, 4, 0x925139);
      box(-14, -6, 28, 4, 2, 0xffc76b);
      box(-9, -8, 18, 16, 5, 0x513f40);
      box(-7, -7, 14, 12, 4, 0xf18b52);
      box(-5, -2, 10, 6, 3, 0x50363a);
      dot(0, 1, 2, 0xffe9a7);
      break;
    case "drone-comet":
      poly(ink, [-15, 3], [-9, -5], [-5, -5], [0, -10], [5, -5], [9, -5], [15, 3], [5, 4], [0, 11], [-5, 4]);
      poly(0xea4e95, [-12, 2], [-7, -4], [0, -3], [7, -4], [12, 2], [0, 8]);
      poly(0xffb246, [-5, -6], [-4, -10], [0, -14], [4, -10], [5, -6]);
      poly(0xffeea7, [-2, -5], [0, -11], [2, -5]);
      box(-3, -2, 6, 6, 3, ink);
      dot(0, 1, 1.4, 0x99ffff);
      break;
    case "drone-ufo":
      box(-8, -10, 16, 16, 8, ink);
      box(-6, -8, 12, 15, 6, 0x6adfce);
      box(-16, -3, 32, 11, 5, ink);
      box(-14, -2, 28, 7, 3, 0xa987ff);
      for (const x of [-9, 0, 9]) dot(x, 2, 1.7, 0xdfff90);
      break;
    case "drone-beetle":
      box(-12, -8, 24, 16, 7, ink);
      box(-10, -7, 9, 13, 4, 0xf45549);
      box(1, -7, 9, 13, 4, 0xf45549);
      dot(-6, -3, 1.8, ink);
      dot(6, -3, 1.8, ink);
      box(-6, 2, 12, 9, 4, ink);
      dot(-2.5, 6, 1.5, 0xffdc7e);
      dot(2.5, 6, 1.5, 0xffdc7e);
      break;
    case "drone-shark":
      poly(ink, [-15, -1], [-7, -4], [-5, -7], [5, -7], [7, -4], [15, -1], [8, 1], [5, 7], [0, 11], [-5, 7], [-8, 1]);
      poly(0x4ca3e9, [-12, -1], [-5, -4], [-4, -6], [4, -6], [5, -4], [12, -1], [5, 1], [4, 5], [0, 9], [-4, 5], [-5, 1]);
      poly(0x2871b5, [-5, -4], [0, -11], [3, -2]);
      box(-4, 1, 8, 4, 2, ink);
      poly(0xfff2d7, [-2, 2], [0, 5], [2, 2]);
      break;
    case "drone-ghost":
      poly(ink, [-11, 2], [-11, -5], [-14, -10], [-7, -8], [-2, -11], [3, -8], [9, -10], [11, -3], [11, 3], [8, 8], [0, 11], [-8, 8]);
      poly(0xc4eaff, [-9, 2], [-10, -7], [-7, -6], [-2, -9], [3, -6], [8, -8], [9, -3], [9, 3], [6, 7], [0, 9], [-6, 7]);
      box(-7, -1, 14, 7, 3, 0x5d55ae);
      dot(-3, 2.5, 1.5, 0xf0fffd);
      dot(3, 2.5, 1.5, 0xf0fffd);
      break;
    case "drone-gift":
      box(-15, -3, 30, 7, 3, 0x204d45);
      box(-14, -2, 28, 4, 2, 0x7ee2b0);
      box(-10, -8, 20, 18, 4, 0x55263f);
      box(-8, -7, 16, 15, 3, 0xf04c66);
      box(-2, -7, 4, 15, 1, 0xffdc65);
      poly(0xffca4e, [0, -6], [-7, -9], [-8, -13], [-3, -13], [0, -9], [3, -13], [8, -13], [7, -9]);
      box(-5, 0, 10, 5, 2, ink);
      dot(-2, 2.5, 1.2, 0xd4fff2);
      dot(2, 2.5, 1.2, 0xd4fff2);
      break;
  }
}

export function drawDrone(g: Graphics, skin: DroneSkin) {
  g.clear();
  paintDrone(skin.id, {
    box: (x, y, w, h, radius, color) => { g.fillStyle(color).fillRoundedRect(x, y, w, h, radius); },
    polygon(points, color) {
      g.beginPath().moveTo(points[0].x, points[0].y);
      for (const point of points.slice(1)) g.lineTo(point.x, point.y);
      g.closePath().fillStyle(color).fillPath();
    },
    dot: ({ x, y }, radius, color) => { g.fillStyle(color).fillCircle(x, y, radius); },
  });
}

export function drawDronePreview(canvas: HTMLCanvasElement, skin: DroneSkin) {
  const context = canvas.getContext("2d");
  if (!context) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.translate(canvas.width / 2, canvas.height / 2);
  context.scale(5.2, 5.2);
  paintDrone(skin.id, {
    ...canvasBrush(context),
    box(x, y, w, h, radius, color) {
      context.beginPath();
      context.roundRect(x, y, w, h, radius);
      context.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
      context.fill();
    },
  });
  context.restore();
}

export function drawStroke(g: Graphics, path: Point[], active: boolean, skin: LineSkin, time: number) {
  const trace = (points: readonly Point[]) => {
    g.beginPath().moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
  };
  paintLine({
    stroke(points, width, color, alpha = 1) {
      trace(points);
      g.lineStyle(width, color, alpha).strokePath();
      g.fillStyle(color, alpha);
      for (const point of points) g.fillCircle(point.x, point.y, width / 2);
    },
    polygon(points, color, alpha = 1) {
      trace(points);
      g.closePath().fillStyle(color, alpha).fillPath();
    },
    dot(point, radius, color, alpha = 1) {
      g.fillStyle(color, alpha).fillCircle(point.x, point.y, radius);
    },
  }, path, skin, time, active);
}
