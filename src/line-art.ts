import { SHIELD_WIDTH, type Point } from "./level";
import type { LineSkin } from "./skins";

type Brush = {
  stroke: (path: readonly Point[], width: number, color: number, alpha?: number) => void;
  polygon: (points: readonly Point[], color: number, alpha?: number) => void;
  dot: (point: Point, radius: number, color: number, alpha?: number) => void;
};

function samples(path: readonly Point[], spacing: number) {
  const result: Array<Point & { nx: number; ny: number; at: number }> = [];
  let at = 0;
  let length = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segment = Math.hypot(dx, dy);
    if (segment === 0) continue;
    for (; at <= length + segment; at += spacing) {
      const t = (at - length) / segment;
      result.push({ x: a.x + dx * t, y: a.y + dy * t, nx: -dy / segment, ny: dx / segment, at });
    }
    length += segment;
  }
  return result;
}

function rainbowColor(hue: number, white = 0) {
  const channel = (offset: number) => {
    const phase = (hue + offset) % 6;
    const value = Math.max(0, Math.min(1, Math.abs(phase - 3) - 1));
    return Math.round(37 + 218 * (white + value * (1 - white)));
  };
  return (channel(0) << 16) | (channel(4) << 8) | channel(2);
}

export function paintLine(brush: Brush, path: readonly Point[], skin: LineSkin, time: number, active = false) {
  if (!path.length) return;
  const { stroke, polygon, dot } = brush;
  const { outer, inner, accent, effect } = skin;
  const outlineWidth = SHIELD_WIDTH + 3;
  const coreWidth = SHIELD_WIDTH - 2;
  const seconds = time / 1000;
  if (path.length === 1) {
    dot(path[0], outlineWidth / 2, outer);
    dot(path[0], coreWidth / 2, inner);
    return;
  }
  stroke(path, outlineWidth, outer);
  stroke(path, coreWidth, inner);

  if (effect === "none") {
    if (active) stroke(path, coreWidth, accent, 0.43);
    return;
  }

  if (effect === "rainbow") {
    const points = [...samples(path, 4), path[path.length - 1]];
    for (let i = 1; i < points.length; i++) {
      const hue = (seconds * 2.1 + i * 0.18) % 6;
      stroke([points[i - 1], points[i]], coreWidth, rainbowColor(hue));
      stroke([points[i - 1], points[i]], 2, rainbowColor(hue, 0.68), 0.7);
    }
    for (const p of samples(path, 26)) {
      const twinkle = 0.5 + 0.5 * Math.sin(seconds * 8 - p.at / 7);
      dot({ x: p.x + p.nx * 8, y: p.y + p.ny * 8 }, 1 + twinkle, accent, twinkle * 0.85);
    }
    return;
  }

  const features = samples(path, effect === "lightning" ? 6 : 15);
  const zigzag: Point[] = [];
  features.forEach((p, index) => {
    const direction = index % 2 === 0 ? 1 : -1;
    const phase = (seconds * 0.9 + index * 0.37) % 1;
    const pulse = 0.5 + 0.5 * Math.sin(seconds * 6 + index * 1.7);
    const shift = (normal: number, along = 0): Point => ({
      x: p.x + p.nx * direction * normal + p.ny * along,
      y: p.y + p.ny * direction * normal - p.nx * along,
    });

    switch (effect) {
      case "crystals":
        polygon([shift(0, -5), shift(8, -2), shift(13, 2), shift(6, 5)], outer);
        polygon([shift(1, -4), shift(8, -2), shift(11, 2), shift(6, 4)], accent, 0.58 + pulse * 0.35);
        break;
      case "embers":
        stroke([shift(0, -5), shift(4, 2)], 3, accent, 0.55 + pulse * 0.38);
        dot(shift(5 + phase * 15, phase * 7), 2.2 * (1 - phase) + 0.45, accent, 1 - phase);
        break;
      case "lightning":
        zigzag.push(shift(1 + pulse * 5));
        if (index % 6 === 2) stroke([shift(2), shift(7, 1), shift(10, -3)], 1.8, accent, pulse);
        break;
      case "frost":
        polygon([shift(1, -4), shift(12, -2), shift(6, 4), shift(0, 1)], accent, 0.73 + pulse * 0.26);
        dot(shift(9 + phase * 6, -3), 1.35, accent, 1 - phase);
        break;
      case "stars": {
        const star = shift(5 * direction, 2);
        const size = 1.5 + pulse * 3;
        polygon([{ x: star.x, y: star.y - size }, { x: star.x + size, y: star.y },
          { x: star.x, y: star.y + size }, { x: star.x - size, y: star.y }], accent, 0.35 + pulse * 0.6);
        dot(shift(12, -4), 1 + pulse, 0x78b6ff, 0.35 + pulse * 0.55);
        break;
      }
      case "petals": {
        const drift = 5 + phase * 12;
        polygon([shift(drift, -3), shift(drift + 4, -1), shift(drift + 4, 3),
          shift(drift + 1, 5), shift(drift - 2, 2)], accent, 0.25 + (1 - phase) * 0.7);
        dot(shift(0, -1), 1.6, accent, 0.8);
        break;
      }
      case "circuit": {
        const lit = (index / 6 - seconds * 1.7) % 1;
        const alpha = Math.abs(lit) < 0.26 ? 1 : 0.38;
        stroke([shift(0, -5), shift(4, -2), shift(4, 4)], 1.6, accent, alpha);
        dot(shift(4, 4), 2.1, accent, alpha);
        break;
      }
    }
  });
  if (zigzag.length >= 2) stroke(zigzag, 2.4, accent, 0.95);
}

export function canvasBrush(context: CanvasRenderingContext2D): Brush {
  const css = (color: number) => `#${color.toString(16).padStart(6, "0")}`;
  const trace = (points: readonly Point[]) => {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) context.lineTo(points[i].x, points[i].y);
  };
  return {
    stroke(points, width, color, alpha = 1) {
      trace(points);
      context.globalAlpha = alpha;
      context.strokeStyle = css(color);
      context.lineWidth = width;
      context.lineCap = context.lineJoin = "round";
      context.stroke();
    },
    polygon(points, color, alpha = 1) {
      trace(points);
      context.globalAlpha = alpha;
      context.fillStyle = css(color);
      context.fill();
    },
    dot(point, radius, color, alpha = 1) {
      context.beginPath();
      context.arc(point.x, point.y, radius, 0, Math.PI * 2);
      context.globalAlpha = alpha;
      context.fillStyle = css(color);
      context.fill();
    },
  };
}
