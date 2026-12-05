import Phaser from "phaser";
import { readProgress, setAudioMuted } from "./progress";
import { text } from "./localization";

const clips = {
  music: ["music.mp3"],
  drawing: ["drawing.mp3"],
  drone: ["drone.mp3"],
  explosion: ["explosion.mp3"],
  impact: ["impact.mp3"],
  launch: ["launch.mp3"],
  shield: ["shield.mp3"],
  ui: ["ui.mp3"],
  won: ["won.mp3"],
  lost: ["lost.mp3"],
} as const;
type Effect = Exclude<keyof typeof clips, "music" | "drawing" | "drone">;
const volumes: Record<Effect, number> = {
  explosion: 0.28, impact: 0.18, launch: 0.16, shield: 0.20, ui: 0.12, won: 0.26, lost: 0.20,
};
type AudioState = { paused: boolean; drawing: boolean; drones: boolean };
const requestedMute = new WeakMap<Phaser.Game, boolean>();

export function applyAudioMute(game: Phaser.Game, muted: boolean) {
  // Gain getters can lag behind scheduled changes. Keep the requested value
  // authoritative, including when a new scene starts immediately after an ad.
  if (requestedMute.get(game) === muted) return;
  requestedMute.set(game, muted);
  game.sound.mute = muted;
}

export function preloadAudio(scene: Phaser.Scene) {
  for (const [key, files] of Object.entries(clips)) {
    if (!scene.cache.audio.exists(key)) scene.load.audio(key, files.map(file => `${import.meta.env.BASE_URL}audio/${file}`));
  }
}

export class GameAudio {
  private readonly music: Phaser.Sound.BaseSound | undefined;
  private readonly drawing: Phaser.Sound.BaseSound | undefined;
  private readonly drone: Phaser.Sound.BaseSound | undefined;
  private readonly effects = new Map<Effect, Phaser.Sound.BaseSound>();
  private readonly lastPlayed = new Map<Effect, number>();
  private state: AudioState = { paused: false, drawing: false, drones: false };
  private interacted = false;
  private muted = false;
  private readonly toggle = document.querySelector<HTMLButtonElement>("#sound-toggle")!;

  constructor(private readonly scene: Phaser.Scene) {
    const sound = scene.sound;
    this.muted = requestedMute.get(scene.game) ?? false;
    // The music belongs to the game and continues across level restarts.
    this.music = sound.get("music") ?? this.addSound("music", { loop: true, volume: 0.12 });
    this.drawing = this.addSound("drawing", { loop: true, volume: 0.25 });
    this.drone = this.addSound("drone", { loop: true, volume: 0.13 });
    for (const [key, volume] of Object.entries(volumes)) {
      const clip = this.addSound(key as Effect, { volume });
      if (clip) this.effects.set(key as Effect, clip);
    }
    this.interacted = !document.querySelector<HTMLDialogElement>("#welcome")?.open && !sound.locked;
    document.addEventListener("pointerdown", this.onInteraction, true);
    document.addEventListener("keydown", this.onInteraction, true);
    document.addEventListener("click", this.onButton, true);
    document.addEventListener("visibilitychange", this.onVisibility);
    sound.on(Phaser.Sound.Events.UNLOCKED, this.onVisibility);
    sound.on(Phaser.Sound.Events.GLOBAL_MUTE, this.onMute);
    this.toggle.addEventListener("click", this.onToggle);
    this.updateToggle();
  }

  private addSound(key: keyof typeof clips, config: Phaser.Types.Sound.SoundConfig) {
    // A failed download must not prevent the player from starting a level.
    return this.scene.cache.audio.exists(key) ? this.scene.sound.add(key, config) : undefined;
  }

  private onInteraction = (event: Event) => {
    if (event.isTrusted) this.interacted = true;
  };

  private onButton = (event: Event) => {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>("button");
    if (button && !button.disabled && button !== this.toggle) this.play("ui");
  };

  private onToggle = () => {
    setAudioMuted(!readProgress().audioMuted);
    this.scene.game.events.emit("audio-settings-changed");
    this.updateToggle();
    this.sync(this.state);
  };

  private updateToggle() {
    const muted = Boolean(readProgress().audioMuted);
    const label = text(muted ? "enableSound" : "muteSound");
    this.toggle.setAttribute("aria-label", label);
    this.toggle.title = label;
    this.toggle.setAttribute("aria-pressed", String(muted));
  }

  private onVisibility = () => this.sync(this.state);
  private onMute = (_manager: Phaser.Sound.BaseSoundManager, muted: boolean) => {
    this.muted = muted;
    this.sync(this.state);
  };

  private get silent() {
    return !this.interacted || document.hidden || this.muted || this.scene.sound.locked ||
      this.state.paused || Boolean(document.querySelector<HTMLDialogElement>("#welcome")?.open);
  }

  sync(state: AudioState) {
    this.state = state;
    const audible = !this.silent;
    if (audible && this.music) {
      if (this.music.isPaused) this.music.resume();
      else if (!this.music.isPlaying) this.music.play();
    } else if (this.music?.isPlaying) this.music.pause();
    this.syncLoop(this.drawing, audible && state.drawing);
    this.syncLoop(this.drone, audible && state.drones);
    if (!audible) for (const sound of this.effects.values()) {
      if (sound.isPlaying || sound.isPaused) sound.stop();
    }
  }

  private syncLoop(sound: Phaser.Sound.BaseSound | undefined, active: boolean) {
    if (!sound) return;
    if (active) {
      if (!sound.isPlaying) sound.play();
    } else if (sound.isPlaying || sound.isPaused) sound.stop();
  }

  play(effect: Effect) {
    if (this.silent) return;
    const now = performance.now();
    const cooldown = effect === "impact" ? 110 : effect === "launch" ? 80 : 40;
    if (now - (this.lastPlayed.get(effect) ?? -Infinity) < cooldown) return;
    this.lastPlayed.set(effect, now);
    this.effects.get(effect)?.play();
  }

  destroy() {
    document.removeEventListener("pointerdown", this.onInteraction, true);
    document.removeEventListener("keydown", this.onInteraction, true);
    document.removeEventListener("click", this.onButton, true);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.scene.sound.off(Phaser.Sound.Events.UNLOCKED, this.onVisibility);
    this.scene.sound.off(Phaser.Sound.Events.GLOBAL_MUTE, this.onMute);
    this.toggle.removeEventListener("click", this.onToggle);
    this.drawing?.destroy();
    this.drone?.destroy();
    for (const sound of this.effects.values()) sound.destroy();
  }
}
