import type { PlaygamaBridge } from "@playgama/bridge";

type AdCallbacks = {
  onOpen(): void;
  onRewarded(): void;
  onClose(): void;
  onError(error: unknown): void;
};

let bridge: PlaygamaBridge | undefined;
let ready = false;
let loadingProgress = 0;

export function connectPlaygama(sdk: PlaygamaBridge, onPlatformState: (paused: boolean, audio: boolean) => void) {
  bridge = sdk;
  const { platform, EVENT_NAME } = sdk;
  let paused = platform.isPaused;
  let audio = platform.isAudioEnabled;
  platform.on(EVENT_NAME.PAUSE_STATE_CHANGED, (value: boolean) => {
    paused = value;
    onPlatformState(paused, audio);
  });
  platform.on(EVENT_NAME.AUDIO_STATE_CHANGED, (value: boolean) => {
    audio = value;
    onPlatformState(paused, audio);
  });
  onPlatformState(paused, audio);
  const language = platform.language?.toLowerCase().split("-")[0];
  document.documentElement.lang = language === "ru" ? language : "ru";
  sdk.setGameLoadingProgress(0);
}

export function reportPlaygamaLoading(percent: number) {
  if (!bridge || ready || percent <= loadingProgress) return;
  loadingProgress = percent;
  bridge.setGameLoadingProgress(percent);
}

export function playgamaReady() {
  if (!bridge || ready) return;
  reportPlaygamaLoading(100);
  ready = true;
  void bridge.platform.sendMessage(bridge.PLATFORM_MESSAGE.GAME_READY).catch(console.error);
}

function adBridge() {
  if (!bridge) return;
  const { platform, PLATFORM_ID } = bridge;
  if (platform.id === PLATFORM_ID.STANDALONE || platform.id === PLATFORM_ID.MOCK || platform.id === PLATFORM_ID.QA_TOOL) return;
  return bridge;
}

export function playgamaRewardedAvailable() {
  return Boolean(adBridge()?.advertisement.isRewardedSupported);
}

export function showPlaygamaRewarded(callbacks: AdCallbacks) {
  const sdk = adBridge();
  if (!sdk) return callbacks.onError(new Error("Rewarded ad unavailable"));
  const { advertisement, EVENT_NAME, REWARDED_STATE } = sdk;
  const event = EVENT_NAME.REWARDED_STATE_CHANGED;
  const remove = () => advertisement.off(event, onState);
  const onState = (state: string) => {
    if (state === REWARDED_STATE.OPENED) callbacks.onOpen();
    if (state === REWARDED_STATE.REWARDED) {
      callbacks.onOpen();
      callbacks.onRewarded();
    }
    if (state === REWARDED_STATE.CLOSED) {
      remove();
      callbacks.onClose();
    }
    if (state === REWARDED_STATE.FAILED) {
      remove();
      callbacks.onError(new Error("Rewarded ad failed"));
    }
  };
  advertisement.on(event, onState);
  try {
    advertisement.showRewarded("shop_coins");
  } catch (error) {
    remove();
    callbacks.onError(error);
  }
  return remove;
}

export function showPlaygamaInterstitial() {
  const sdk = adBridge();
  if (!sdk?.advertisement.isInterstitialSupported) return Promise.resolve();
  const { advertisement, EVENT_NAME, INTERSTITIAL_STATE } = sdk;
  const event = EVENT_NAME.INTERSTITIAL_STATE_CHANGED;
  return new Promise<void>(resolve => {
    let loading = false;
    const finish = () => {
      clearTimeout(timeout);
      advertisement.off(event, onState);
      resolve();
    };
    const onState = (state: string) => {
      if (state === INTERSTITIAL_STATE.LOADING) loading = true;
      if (state === INTERSTITIAL_STATE.OPENED) {
        loading = true;
        clearTimeout(timeout);
      }
      if (state === INTERSTITIAL_STATE.CLOSED || state === INTERSTITIAL_STATE.FAILED) finish();
    };
    const timeout = setTimeout(finish, 20_000);
    advertisement.on(event, onState);
    try {
      advertisement.showInterstitial("level_transition");
      // The SDK can skip a request during its configured cooldown.
      if (!loading && advertisement.interstitialState !== INTERSTITIAL_STATE.LOADING &&
        advertisement.interstitialState !== INTERSTITIAL_STATE.OPENED) finish();
    } catch {
      finish();
    }
  });
}
