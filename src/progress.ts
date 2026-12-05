import { levels } from "./level";
import { catalogs, type SkinCategory } from "./skins";
import { economy, firstClearReward } from "./economy";
import type { PlaygamaBridge } from "@playgama/bridge";

const SAVE_KEY = "draw-guard.progress.v1";
const legacyRobotIds: Readonly<Record<string, string>> = { mechanic: "unicorn", cosmonaut: "dragon" };

type Progress = {
  coins: number;
  cleared: string[];
  owned: string[];
  equipped: Record<SkinCategory, string>;
  adReward?: { id: string; nextAt: number };
  audioMuted?: boolean;
};

let progress: Progress = {
  coins: 0,
  cleared: [],
  owned: [],
  equipped: { robot: catalogs.robot[0].id, line: catalogs.line[0].id, drone: catalogs.drone[0].id },
};
type PlatformStorage = Pick<PlaygamaBridge["storage"], "get" | "set">;
let platformStorage: PlatformStorage | undefined;

function restoreProgress(raw: unknown) {
  try {
    if (!raw) return progress;
    const save = (typeof raw === "string" ? JSON.parse(raw) : raw) as Partial<Progress> | null;
    if (!save || typeof save.coins !== "number" || !Number.isSafeInteger(save.coins) || save.coins < 0) return progress;
    const cleared = Array.isArray(save.cleared) ? levels.filter(({ id }) => save.cleared?.includes(id)).map(({ id }) => id) : [];
    const savedItems = Array.isArray(save.owned) ? save.owned.map((id) => legacyRobotIds[id] ?? id) : [];
    const owned = Object.values(catalogs).flat().filter(({ id, price }) => price > 0 && savedItems.includes(id)).map(({ id }) => id);
    const requestedRobot = save.equipped?.robot;
    const robotId = requestedRobot && (legacyRobotIds[requestedRobot] ?? requestedRobot);
    const robot = catalogs.robot.find((skin) => skin.id === robotId && (skin.price === 0 || owned.includes(skin.id)));
    const line = catalogs.line.find((skin) => skin.id === save.equipped?.line && (skin.price === 0 || owned.includes(skin.id)));
    const drone = catalogs.drone.find((skin) => skin.id === save.equipped?.drone && (skin.price === 0 || owned.includes(skin.id)));
    progress = {
      coins: save.coins,
      cleared,
      owned,
      equipped: { robot: (robot ?? catalogs.robot[0]).id, line: (line ?? catalogs.line[0]).id, drone: (drone ?? catalogs.drone[0]).id },
      adReward: typeof save.adReward?.id === "string" && Number.isSafeInteger(save.adReward.nextAt) && save.adReward.nextAt >= 0
        ? { id: save.adReward.id, nextAt: save.adReward.nextAt } : undefined,
      audioMuted: save.audioMuted === true,
    };
  } catch {
    // A blocked or invalid local save still allows play in this tab.
  }
  return progress;
}

export async function initializePlaygamaProgress(storage: PlatformStorage) {
  const data = await storage.get([SAVE_KEY]);
  restoreProgress(Array.isArray(data) ? data[0] : data);
  platformStorage = storage;
}

export function readProgress(): Progress {
  if (platformStorage) return progress;
  try {
    return restoreProgress(localStorage.getItem(SAVE_KEY));
  } catch {
    return progress;
  }
}

function writeProgress(next: Progress) {
  progress = next;
  if (platformStorage) {
    void platformStorage.set([SAVE_KEY], [next]).catch(console.error);
    return;
  }
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(next));
  } catch {
    // Keep the in-memory progress if storage is unavailable.
  }
}

export function recordWin(levelId: string) {
  const current = readProgress();
  const index = levels.findIndex(level => level.id === levelId);
  if (!isLevelUnlocked(index, current.cleared) || current.cleared.includes(levelId)) return 0;
  const reward = firstClearReward(index);
  if (!Number.isSafeInteger(current.coins + reward)) return 0;
  writeProgress({ ...current, coins: current.coins + reward, cleared: [...current.cleared, levelId] });
  return reward;
}

export function setAudioMuted(audioMuted: boolean) {
  writeProgress({ ...readProgress(), audioMuted });
}

export function unlockedLevelCount(cleared: readonly string[] = readProgress().cleared) {
  const firstIncomplete = levels.findIndex(level => !cleared.includes(level.id));
  return firstIncomplete < 0 ? levels.length : firstIncomplete + 1;
}

export function isLevelUnlocked(index: number, cleared?: readonly string[]) {
  return Number.isInteger(index) && index >= 0 && index < unlockedLevelCount(cleared);
}

export function isOwned(current: Progress, skin: { id: string; price: number }) {
  return skin.price === 0 || current.owned.includes(skin.id);
}

export function rewardCooldown(now = Date.now()) {
  return Math.max(0, (readProgress().adReward?.nextAt ?? 0) - now);
}

export function creditAdReward(id: string, now = Date.now()) {
  const current = readProgress();
  if (!id || current.adReward?.id === id || rewardCooldown(now) > 0) return false;
  const coins = current.coins + economy.rewardedCoins;
  if (!Number.isSafeInteger(coins)) return false;
  writeProgress({ ...current, coins, adReward: { id, nextAt: now + economy.rewardedCooldownMs } });
  return true;
}

export function buySkin(category: SkinCategory, id: string) {
  const current = readProgress();
  const skin = catalogs[category].find((item) => item.id === id);
  if (!skin || isOwned(current, skin) || current.coins < skin.price) return;
  writeProgress({ ...current, coins: current.coins - skin.price, owned: [...current.owned, id] });
}

export function equipSkin(category: SkinCategory, id: string) {
  const current = readProgress();
  const skin = catalogs[category].find((item) => item.id === id);
  if (!skin || !isOwned(current, skin) || current.equipped[category] === id) return;
  writeProgress({ ...current, equipped: { ...current.equipped, [category]: id } });
}
