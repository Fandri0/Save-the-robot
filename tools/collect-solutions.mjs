import { readdir, writeFile } from "node:fs/promises";
import { levels as campaign } from "../src/level.ts";

const directory = new URL("../src/campaign/", import.meta.url);
const solutions = {};
for (const filename of await readdir(directory)) {
  if (!filename.endsWith(".ts")) continue;
  const chapter = await import(new URL(filename, directory));
  const name = Object.keys(chapter).find((key) => Array.isArray(chapter[key]) && chapter[`${key}Witnesses`]);
  if (!name) continue;
  const levels = chapter[name];
  const witnesses = chapter[`${name}Witnesses`];
  if (levels.length !== witnesses.length) throw new Error(`Mismatched levels and recordings in ${filename}`);
  for (const [index, level] of levels.entries()) {
    if (!campaign.includes(level)) continue;
    if (Object.hasOwn(solutions, level.id)) throw new Error(`Duplicate recording for ${level.id}`);
    solutions[level.id] = witnesses[index];
  }
}
if (campaign.length !== Object.keys(solutions).length) throw new Error("Missing campaign recordings");
await writeFile(new URL("../docs/campaign-solutions.json", import.meta.url), JSON.stringify(solutions, null, 2) + "\n");
console.log(`Collected ${Object.keys(solutions).length} recorded lines`);
