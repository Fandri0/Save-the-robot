import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Node strips TypeScript; resolve the extensionless imports used by Vite.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
      return nextResolve(specifier + '.ts', context);
    }
    return nextResolve(specifier, context);
  },
});
const adapter = await import('../src/playgama.ts');
globalThis.document = { documentElement: {}, querySelectorAll: () => [] };

function setup(platformId, supported = true) {
  const advertisement = Object.assign(new EventEmitter(), {
    isRewardedSupported: supported,
    isInterstitialSupported: true,
    showRewarded(placement) { this.placement = placement; },
    showInterstitial(placement) {
      this.placement = placement;
      this.interstitialState = 'loading';
      this.emit('interstitial', 'loading');
      queueMicrotask(() => this.emit('interstitial', 'closed'));
    },
  });
  const sdk = {
    platform: Object.assign(new EventEmitter(), { id: platformId, isPaused: false, isAudioEnabled: true }),
    PLATFORM_ID: { STANDALONE: 'standalone', MOCK: 'mock', QA_TOOL: 'qa_tool' },
    EVENT_NAME: { REWARDED_STATE_CHANGED: 'reward', INTERSTITIAL_STATE_CHANGED: 'interstitial' },
    REWARDED_STATE: { OPENED: 'opened', REWARDED: 'rewarded', CLOSED: 'closed', FAILED: 'failed' },
    INTERSTITIAL_STATE: { LOADING: 'loading', OPENED: 'opened', CLOSED: 'closed', FAILED: 'failed' },
    advertisement,
    setGameLoadingProgress() {},
  };
  adapter.connectPlaygama(sdk, () => {});
  return { adapter, advertisement };
}

for (const platform of ['qa_tool', 'playgama']) {
  test(`${platform}: rewarded is available and routes SDK states to callbacks`, () => {
    const { adapter, advertisement } = setup(platform);
    assert.equal(adapter.playgamaRewardedAvailable(), true);
    const events = [];
    adapter.showPlaygamaRewarded({
      onOpen: () => events.push('open'), onRewarded: () => events.push('reward'),
      onClose: () => events.push('close'), onError: () => events.push('error'),
    });
    assert.equal(advertisement.placement, 'shop_coins');
    advertisement.emit('reward', 'opened');
    assert.deepEqual(events, ['open'], 'opening alone does not grant a reward');
    advertisement.emit('reward', 'rewarded');
    advertisement.emit('reward', 'closed');
    assert.deepEqual(events, ['open', 'open', 'reward', 'close']);
    assert.equal(advertisement.listenerCount('reward'), 0);
  });

  test(`${platform}: interstitial completes through the SDK`, async () => {
    const { adapter, advertisement } = setup(platform);
    await adapter.showPlaygamaInterstitial();
    assert.equal(advertisement.placement, 'level_transition');
    assert.equal(advertisement.listenerCount('interstitial'), 0);
  });

  test(`${platform}: unsupported rewarded remains unavailable`, () => {
    assert.equal(setup(platform, false).adapter.playgamaRewardedAvailable(), false);
  });
}

for (const platform of ['mock', 'standalone']) {
  test(`${platform}: local simulation cannot open an ad or grant currency`, () => {
    const { adapter, advertisement } = setup(platform);
    assert.equal(adapter.playgamaRewardedAvailable(), false);
    const events = [];
    adapter.showPlaygamaRewarded({
      onOpen: () => events.push('open'), onRewarded: () => events.push('reward'),
      onClose: () => events.push('close'), onError: () => events.push('error'),
    });
    assert.deepEqual(events, ['error']);
    assert.equal(advertisement.placement, undefined);
  });
}
