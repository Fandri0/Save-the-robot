import astronaut from "./assets/astronaut-robot.png?url";

const costumeImages = import.meta.glob<string>("./assets/robots/*.png", { eager: true, query: "?url", import: "default" });

export const robotSkins = [
  { id: "astronaut", name: "Стандартный", price: 0, image: astronaut },
  { id: "unicorn", name: "Единорог", price: 950, image: costumeImages["./assets/robots/unicorn.png"] },
  { id: "dragon", name: "Дракон", price: 1450, image: costumeImages["./assets/robots/dragon.png"] },
  { id: "phoenix", name: "Феникс", price: 1900, image: costumeImages["./assets/robots/phoenix.png"] },
  { id: "kitsune", name: "Кицунэ", price: 2250, image: costumeImages["./assets/robots/kitsune.png"] },
  { id: "kraken", name: "Кракен", price: 2550, image: costumeImages["./assets/robots/kraken.png"] },
  { id: "gryphon", name: "Грифон", price: 3200, image: costumeImages["./assets/robots/gryphon.png"] },
  { id: "snowman", name: "Снеговик", price: 2400, image: costumeImages["./assets/robots/snowman.png"], festive: true },
] as const;

export const lineSkins = [
  { id: "mint", name: "Бирюза", price: 0, outer: 0x135f60, inner: 0x45d8bd, accent: 0xa9ffe9, effect: "none" },
  { id: "amethyst", name: "Аметист", price: 650, outer: 0x4b316f, inner: 0xa372e7, accent: 0xecc7ff, effect: "crystals" },
  { id: "amber", name: "Янтарь", price: 900, outer: 0x793828, inner: 0xff9d37, accent: 0xffdc67, effect: "embers" },
  { id: "plasma", name: "Молния", price: 1100, outer: 0x21256a, inner: 0x576bea, accent: 0xe1fbff, effect: "lightning" },
  { id: "frost", name: "Иней", price: 1350, outer: 0x276184, inner: 0x68c8f5, accent: 0xf0feff, effect: "frost" },
  { id: "nebula", name: "Туманность", price: 1700, outer: 0x211b48, inner: 0x68449f, accent: 0xf1ccff, effect: "stars" },
  { id: "bloom", name: "Сакура", price: 1900, outer: 0x852954, inner: 0xf0629d, accent: 0xffd1ea, effect: "petals" },
  { id: "circuit", name: "Импульс", price: 2250, outer: 0x12372d, inner: 0x246853, accent: 0xc2ff61, effect: "circuit" },
  { id: "rainbow", name: "Радуга RGB", price: 2900, outer: 0x292344, inner: 0xb65cf0, accent: 0xffffff, effect: "rainbow" },
] as const;

export const droneSkins = [
  { id: "drone-standard", name: "Стандартный", price: 0 },
  { id: "drone-comet", name: "Комета", price: 500 },
  { id: "drone-ufo", name: "НЛО", price: 700 },
  { id: "drone-beetle", name: "Жук", price: 950 },
  { id: "drone-shark", name: "Акула", price: 1200 },
  { id: "drone-ghost", name: "Призрак", price: 1450 },
  { id: "drone-gift", name: "Подарок", price: 1300, festive: true },
] as const;

export const catalogs = { robot: robotSkins, line: lineSkins, drone: droneSkins };
export type SkinCategory = keyof typeof catalogs;
export type RobotSkin = typeof robotSkins[number];
export type LineSkin = typeof lineSkins[number];
export type DroneSkin = typeof droneSkins[number];

export function robotTextureKey(skin: RobotSkin) {
  return `robot-${skin.id}`;
}
