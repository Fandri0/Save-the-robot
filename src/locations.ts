import workshop from "./assets/orbital-workshop.png?url";
import cryo from "./assets/cryo-chamber.png?url";
import garden from "./assets/locations/garden.png?url";
import neon from "./assets/locations/neon.png?url";
import spaceport from "./assets/locations/spaceport.png?url";
import clouds from "./assets/locations/clouds.png?url";
import mushrooms from "./assets/locations/mushrooms.png?url";
import ocean from "./assets/locations/ocean.png?url";
import forge from "./assets/locations/forge.png?url";
import core from "./assets/locations/core.png?url";

export const LEVELS_PER_LOCATION = 10;

export const locations = [
  {
    id: "workshop", name: "Мастерская", background: workshop, backgroundColor: "#eef1d7",
    bench: { shadow: 0x9bbab1, shell: 0x234447, rim: 0x40716d, trim: 0x85d9c2, inset: 0x163337, bolt: 0x729f94 },
  },
  {
    id: "cryo", name: "Криоотсек", background: cryo, backgroundColor: "#c9edfd",
    bench: { shadow: 0x8c9bbe, shell: 0x293954, rim: 0x596d9b, trim: 0xb8efff, inset: 0x202c45, bolt: 0x9cb1d8 },
  },
  {
    id: "garden", name: "Робосад", background: garden, backgroundColor: "#d7e8bc",
    bench: { shadow: 0x779878, shell: 0x294c3a, rim: 0x5a824d, trim: 0xcde784, inset: 0x1c382b, bolt: 0xffa28b },
  },
  {
    id: "neon", name: "Неоновый город", background: neon, backgroundColor: "#686fa4",
    bench: { shadow: 0x41406f, shell: 0x261e50, rim: 0x6950a0, trim: 0xff9cdc, inset: 0x1b163d, bolt: 0x9bf8ff },
  },
  {
    id: "spaceport", name: "Грузовой космопорт", background: spaceport, backgroundColor: "#ead0a5",
    bench: { shadow: 0xa18470, shell: 0x4e3d38, rim: 0x9e5d37, trim: 0xffdd85, inset: 0x382d2a, bolt: 0xffae63 },
  },
  {
    id: "clouds", name: "Облачная электростанция", background: clouds, backgroundColor: "#d2e8f9",
    bench: { shadow: 0x82aac2, shell: 0x29485e, rim: 0x638da8, trim: 0xffe38b, inset: 0x1e364a, bolt: 0xd6f6ff },
  },
  {
    id: "mushrooms", name: "Грибная планета", background: mushrooms, backgroundColor: "#d0bfdc",
    bench: { shadow: 0x9681a8, shell: 0x423059, rim: 0x87659b, trim: 0xf8c3b3, inset: 0x302044, bolt: 0xb5e9bf },
  },
  {
    id: "ocean", name: "Подводная лаборатория", background: ocean, backgroundColor: "#9bd4d9",
    bench: { shadow: 0x5b9aac, shell: 0x164457, rim: 0x287986, trim: 0xa3f0d9, inset: 0x143546, bolt: 0xfab593 },
  },
  {
    id: "forge", name: "Солнечная кузница", background: forge, backgroundColor: "#e8b39d",
    bench: { shadow: 0x9c6059, shell: 0x522b36, rim: 0x9d503e, trim: 0xffe29f, inset: 0x3b222e, bolt: 0xf9a66f },
  },
  {
    id: "core", name: "Ядро станции", background: core, backgroundColor: "#a5afd3",
    bench: { shadow: 0x687098, shell: 0x252a52, rim: 0x595fa0, trim: 0x9bffed, inset: 0x1b1e39, bolt: 0xd6b0fc },
  },
] as const;

type BaseBenchColors = (typeof locations)[number]["bench"];
export type BenchColors = { [Color in keyof BaseBenchColors]: number };

export function locationForLevel(levelIndex: number) {
  const index = Math.floor(levelIndex / LEVELS_PER_LOCATION);
  const clamped = Math.min(locations.length - 1, Math.max(0, index));
  return locations[clamped] ?? locations[0];
}
