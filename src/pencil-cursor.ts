import type { LineSkin } from "./skins";

const cursorCache = new Map<string, string>();
const hex = (value: number) => "#" + value.toString(16).padStart(6, "0");

// The sharp graphite endpoint is also the browser's exact drawing hotspot.
export function pencilCursor(skin: LineSkin) {
  const cached = cursorCache.get(skin.id);
  if (cached) return cached;
  const motifs: Record<LineSkin["effect"], string> = {
    none: '<path d="M18 27L30 13" />',
    crystals: '<path d="M22 18l5-2 1 5-5 2zM17 26l4-1 1 4-4 1z"/>',
    embers: '<path d="M23 18q-5 7 1 9 7-3 3-7l-2 3z"/>',
    lightning: '<path d="M29 14l-9 9 5 1-9 9 14-11-5-1z"/>',
    frost: '<path d="M19 20l10 9M28 18l-8 12M18 26l13-4"/>',
    stars: '<path d="M25 17l1 4 4 1-4 1-1 4-1-4-4-1 4-1zM17 29h3"/>',
    petals: '<path d="M25 19q-7-4-4 3-5 5 2 4 5 5 5-2 6-5-1-4z"/>',
    circuit: '<path d="M18 30l5-6-1-4 6-7M23 24l6 1 4-5"/>',
    rainbow: '<path d="M18 28l12-14"/>',
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
    <defs><linearGradient id="rgb" x1="0" y1="1" x2="1" y2="0">
      <stop stop-color="#ff5a91"/><stop offset=".2" stop-color="#ffb642"/>
      <stop offset=".4" stop-color="#f2ef59"/><stop offset=".6" stop-color="#52e6bb"/>
      <stop offset=".8" stop-color="#5bb8ff"/><stop offset="1" stop-color="#be78ff"/>
    </linearGradient></defs>
    <path d="M6 43L12 28 34 3Q36 1 39 4L45 10Q47 12 44 15L23 37Z"
      fill="#fff8e8" stroke="#fff8e8" stroke-width="4" stroke-linejoin="round"/>
    <path d="M12 28L31 6 42 16 23 37Z"
      fill="${skin.effect === "rainbow" ? "url(#rgb)" : hex(skin.inner)}"
      stroke="${hex(skin.outer)}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M15 28L33 8" stroke="white" opacity=".55" stroke-width="2"/>
    <g fill="none" stroke="${hex(skin.accent)}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${motifs[skin.effect]}</g>
    <path d="M31 6L34 3Q36 1 39 4L45 10Q47 12 44 15L42 16Z"
      fill="${hex(skin.accent)}" stroke="${hex(skin.outer)}" stroke-width="2"/>
    <path d="M12 28L23 37 6 43Z" fill="#f8d7a1" stroke="${hex(skin.outer)}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M9 36L14 40 6 43Z" fill="${hex(skin.outer)}"/>
  </svg>`;
  const cursor = `url("data:image/svg+xml,${encodeURIComponent(svg)}") 6 43, default`;
  cursorCache.set(skin.id, cursor);
  return cursor;
}
