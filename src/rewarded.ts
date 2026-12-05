import { creditAdReward, rewardCooldown } from "./progress";
import type { PlaygamaBridge } from "@playgama/bridge";
import { connectPlaygama, playgamaReady, playgamaRewardedAvailable, reportPlaygamaLoading, showPlaygamaInterstitial, showPlaygamaRewarded } from "./playgama";

type Result = "rewarded" | "closed" | "error" | "unavailable" | "cooldown" | "busy";
type Callbacks = { onOpen(): void; onRewarded(): void; onClose(): void; onError(error: unknown): void };
type SDK = {
  adv: { showRewardedVideo(options: { callbacks: Callbacks }): void };
  features?: { LoadingAPI?: { ready(): void } };
  environment?: { i18n?: { lang?: string } };
};
type PlatformWindow = Window & { YaGames?: { init(): Promise<SDK> } };
let sdk: SDK | undefined;
let loading: Promise<void> | undefined;
let busy = false;
let gameReady = false;
let readySent = false;
let platformPaused = false;
let platformAudioEnabled = true;
let mute: (active: boolean) => void = () => {};
const isPlaygama = import.meta.env.MODE === "playgama";

function syncMute() { mute(busy || platformPaused || !platformAudioEnabled); }
function setBusy(value: boolean) {
  busy = value;
  syncMute();
}

export function setRewardPauseHandler(handler: typeof mute) { mute = handler; syncMute(); }
export function isAdActive() { return busy || platformPaused; }

export function initializePlaygamaRewards(bridge: PlaygamaBridge) {
  connectPlaygama(bridge, (paused, audio) => {
    platformPaused = paused;
    platformAudioEnabled = audio;
    syncMute();
  });
}

function signalReady() {
  if (!gameReady || readySent || !sdk?.features?.LoadingAPI) return;
  sdk.features.LoadingAPI.ready();
  readySent = true;
}

export function markGameReady() {
  if (isPlaygama) return playgamaReady();
  gameReady = true;
  signalReady();
}
export function reportGameLoading(progress: number) {
  if (isPlaygama) reportPlaygamaLoading(Math.round(progress * 100));
}

function rewardedAvailable() { return isPlaygama ? playgamaRewardedAvailable() : Boolean(sdk); }
export function rewardStatus() {
  return { available: rewardedAvailable(), busy: isAdActive(), remainingMs: rewardCooldown() };
}

export function initializeRewards(): Promise<void> {
  if (isPlaygama) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    const platform = window as PlatformWindow;
    // Local development runs independently of the platform.
    if (import.meta.env.DEV && !platform.YaGames) return;
    try {
      if (!platform.YaGames) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          const timer = setTimeout(() => { script.remove(); reject(new Error("SDK timeout")); }, 12_000);
          script.src = "/sdk.js";
          script.async = true;
          script.onload = () => { clearTimeout(timer); resolve(); };
          script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error("SDK unavailable")); };
          document.head.append(script);
        });
      }
      const platformSdk = await platform.YaGames?.init();
      const requestedLanguage = platformSdk?.environment?.i18n?.lang ?? "ru";
      const supportedLanguages = ["ru"];
      document.documentElement.lang = supportedLanguages.includes(requestedLanguage) ? requestedLanguage : "ru";
      if (typeof platformSdk?.adv?.showRewardedVideo === "function") sdk = platformSdk;
      signalReady();
    } catch {
      sdk = undefined;
    }
  })();
  return loading;
}

function showVideo(): Promise<Result> {
  if (isAdActive()) return Promise.resolve("busy");
  if (!rewardedAvailable()) return Promise.resolve("unavailable");
  if (rewardCooldown() > 0) return Promise.resolve("cooldown");
  setBusy(true);
  return new Promise(resolve => {
    const id = crypto.randomUUID();
    let finished = false;
    let rewarded = false;
    let credited = false;
    let unsubscribe: (() => void) | void;
    const finish = (result: Result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      unsubscribe?.();
      setBusy(false);
      resolve(credited ? "rewarded" : result);
    };
    // Only time out a request which never opened. An opened video owns the
    // pause until the platform closes it or reports an error.
    const timer = setTimeout(() => finish("error"), 20_000);
    try {
      const callbacks: Callbacks = {
        onOpen() { if (!finished) clearTimeout(timer); },
        onRewarded() {
          if (finished || rewarded) return;
          rewarded = true;
          credited = creditAdReward(id);
        },
        onClose() { finish("closed"); },
        onError() { finish("error"); },
      };
      if (isPlaygama) unsubscribe = showPlaygamaRewarded(callbacks);
      else sdk!.adv.showRewardedVideo({ callbacks });
    } catch {
      clearTimeout(timer);
      finish("error");
    }
  });
}

export async function watchRewarded(): Promise<Result> {
  if (isAdActive()) return "busy";
  try {
    if (isPlaygama) return await showVideo();
    // Prevent two tabs from opening rewarded ads against the same local wallet.
    if (navigator.locks) {
      return await navigator.locks.request("drawguard-rewarded", { ifAvailable: true }, lock => lock ? showVideo() : "busy");
    }
    return await showVideo();
  } catch {
    setBusy(false);
    return "error";
  }
}

export async function watchLevelTransition() {
  if (!isPlaygama || isAdActive()) return;
  setBusy(true);
  try {
    await showPlaygamaInterstitial();
  } finally {
    setBusy(false);
  }
}
