import Phaser from "phaser";
import { RENDER_SCALE } from "./art";
import { LabScene } from "./scene";
import { HEIGHT, WIDTH } from "./level";
import { setupGameShell } from "./ui";
import { initializeRewards, setRewardPauseHandler } from "./rewarded";
import "./style.css";

setupGameShell();

export const game = new Phaser.Game({
  type: Phaser.CANVAS,
  parent: "game",
  width: WIDTH * RENDER_SCALE,
  height: HEIGHT * RENDER_SCALE,
  backgroundColor: "#eef1d7",
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { mouse: false, touch: false, keyboard: false, gamepad: false },
  physics: {
    default: "matter",
    matter: { autoUpdate: false, gravity: { x: 0, y: 1 }, positionIterations: 8, velocityIterations: 6 },
  },
  scene: LabScene,
});

let previousMute = false;
let mutedByPlatform = false;
let muteRequested = false;
function syncMute() {
  if (!game.sound || mutedByPlatform === muteRequested) return;
  mutedByPlatform = muteRequested;
  const active = mutedByPlatform;
  if (active) {
    previousMute = game.sound.mute;
    game.sound.mute = true;
  } else game.sound.mute = previousMute;
}
game.events.once(Phaser.Core.Events.READY, syncMute);
setRewardPauseHandler(active => {
  muteRequested = active;
  syncMute();
});
void initializeRewards();
