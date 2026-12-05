import type Phaser from "phaser";
import type { AirJet, Lamp, Launcher, Platform, Point, Receiver } from "./level";
import type { Segment } from "./apparatus";

type Graphics = Phaser.GameObjects.Graphics;
const INK = 0x203e49;
const colors = { robot: 0x65cdf4, cargo: 0xffb04d, light: 0xd6a0ff };

export function drawTrack(g: Graphics, platform: Platform) {
  if (!platform.travel) return;
  const {x, y, travel: {dx, dy}} = platform;
  const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy) / 11));
  g.lineStyle(2, 0x446a75, 0.58);
  for (let i = 0; i < steps; i++) {
    g.lineBetween(x + dx * i / steps, y + dy * i / steps, x + dx * (i + 0.5) / steps, y + dy * (i + 0.5) / steps);
  }
  g.strokeCircle(x, y, 5).strokeCircle(x + dx, y + dy, 5);
}

export function drawJet(g: Graphics, jet: AirJet) {
  const {x,y,width,height,ax,ay} = jet;
  const magnitude = Math.hypot(ax, ay);
  const dx = ax / magnitude, dy = ay / magnitude;
  g.fillStyle(0x4dbac4, 0.16).fillRoundedRect(x - width / 2, y - height / 2, width, height, 6);
  for (let px = x - width / 2 + 13; px < x + width / 2 - 6; px += 27) {
    for (let py = y - height / 2 + 13; py < y + height / 2 - 6; py += 30) {
      g.lineStyle(1.6, 0x277f88, 0.65).lineBetween(px - 5*dx, py - 5*dy, px + 5*dx, py + 5*dy)
        .lineBetween(px + 5*dx, py + 5*dy, px + 3*dy, py - 3*dx)
        .lineBetween(px + 5*dx, py + 5*dy, px - 3*dy, py + 3*dx);
    }
  }
}

function symbol(g: Graphics, x: number, y: number, kind: Receiver["kind"], size: number) {
  g.lineStyle(2, INK);
  if (kind === "light") {
    g.beginPath().moveTo(x, y - size).lineTo(x + size * 0.72, y).lineTo(x, y + size)
      .lineTo(x - size * 0.72, y).closePath().strokePath();
  } else if (kind === "robot") {
    g.strokeRoundedRect(x - size, y - size * 0.7, size * 2, size * 1.4, 2);
    g.fillStyle(INK).fillCircle(x - size * 0.4, y, 1.4).fillCircle(x + size * 0.4, y, 1.4);
  } else {
    g.strokeCircle(x, y, size * 0.85).fillStyle(INK).fillCircle(x, y, size * 0.32);
  }
}

export function drawApparatus(g: Graphics, receivers: readonly Receiver[], filled: readonly boolean[],
  pins: readonly Point[], caught: readonly Point[], lamps: readonly Lamp[], rays: readonly Segment[], exposure: readonly number[]) {
  g.clear();
  for (const {a, b} of rays) {
    g.lineStyle(5, 0xc079e8, 0.25).lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(1.7, 0x9243ba, 0.95).lineBetween(a.x, a.y, b.x, b.y);
  }
  for (const {x, y, angle} of lamps) {
    g.fillStyle(INK).fillCircle(x, y, 9);
    g.fillStyle(colors.light).fillCircle(x, y, 6);
    g.lineStyle(4, INK).lineBetween(x, y, x + Math.cos(angle) * 12, y + Math.sin(angle) * 12);
  }
  receivers.forEach(({ x, y, radius, kind, holdMs }, i) => {
    const color = filled[i] ? 0x58cf98 : colors[kind];
    g.fillStyle(color, 0.29).fillCircle(x, y, radius);
    g.lineStyle(2, INK, 0.8).strokeCircle(x, y, radius);
    g.lineStyle(2, color).strokeCircle(x, y, radius - 2);
    g.fillStyle(color).fillCircle(x, y, 9);
    if (holdMs) {
      g.lineStyle(2, INK, 0.65).strokeCircle(x, y, radius - 5);
      const fraction = Math.min(1, exposure[i] / holdMs);
      if (fraction > 0) g.lineStyle(3.5, 0x2ca576).beginPath()
        .arc(x, y, radius - 5, -Math.PI / 2, -Math.PI / 2 + fraction * Math.PI * 2, false).strokePath();
    }
    if (filled[i]) g.lineStyle(2.5, INK).lineBetween(x - 5, y, x - 1, y + 4).lineBetween(x - 1, y + 4, x + 6, y - 5);
    else symbol(g, x, y, kind, 5.5);
  });
  for (const pin of pins) {
    const { x, y } = pin;
    g.fillStyle(INK).fillCircle(x, y, 7);
    g.fillStyle(caught.includes(pin) ? 0x70ebac : 0xffdb6d).fillCircle(x, y, 5);
    g.lineStyle(1.8, INK).lineBetween(x - 2.5, y + 2.5, x + 2.5, y - 2.5);
  }
}

export function drawInterlock(g: Graphics, port: Launcher, goal: Receiver, off: boolean) {
  const x = port.x + 20, y = port.y - 15;
  g.fillStyle(INK).fillCircle(x, y, 8);
  g.fillStyle(off ? 0x65d69e : colors[goal.kind]).fillCircle(x, y, 6.5);
  if (off) g.lineStyle(2, INK).lineBetween(x - 3, y, x + 3, y);
  else symbol(g, x, y, goal.kind, 3.6);
}
