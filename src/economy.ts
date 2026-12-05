export const economy = {
  firstLevelCoins: 20,
  locationIncrease: 5,
  locationSize: 10,
  locationBonus: 100,
  rewardedCoins: 50,
  rewardedCooldownMs: 120_000,
} as const;

export function firstClearReward(levelIndex: number) {
  const location = Math.floor(levelIndex / economy.locationSize);
  const completion = (levelIndex + 1) % economy.locationSize === 0 ? economy.locationBonus : 0;
  return economy.firstLevelCoins + location * economy.locationIncrease + completion;
}
