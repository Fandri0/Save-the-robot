import { ROUND_MS, levels, type Level } from "./level";
import { canvasBrush, paintLine } from "./line-art";
import { drawDronePreview } from "./art";
import { economy } from "./economy";
import { LEVELS_PER_LOCATION, locationForLevel } from "./locations";
import { buySkin, equipSkin, isOwned, isLevelUnlocked, readProgress } from "./progress";
import { isAdActive, rewardStatus, watchLevelTransition, watchRewarded } from "./rewarded";
import { catalogs, type LineSkin, type SkinCategory } from "./skins";

export type Phase = "ready" | "drawing" | "attack" | "won" | "lost";
const isPlaygama = import.meta.env.MODE === "playgama";

function element<T extends HTMLElement>(id: string) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing UI element: ${id}`);
  return node as T;
}

export function setupGameShell() {
  const welcome = element<HTMLDialogElement>("welcome");
  const shell = element("game-shell");
  const fullscreen = element<HTMLButtonElement>("fullscreen");

  if (document.fullscreenEnabled && shell.requestFullscreen) {
    fullscreen.hidden = false;
    document.addEventListener("fullscreenchange", () => {
      const label = document.fullscreenElement === shell ? "Выйти из полноэкранного режима" : "На весь экран";
      fullscreen.setAttribute("aria-label", label);
      fullscreen.title = label;
    });
    fullscreen.addEventListener("click", async () => {
      try {
        if (document.fullscreenElement === shell) await document.exitFullscreen();
        else await shell.requestFullscreen();
      } catch {
        fullscreen.hidden = true;
      }
    });
  }

  welcome.showModal();
}

export class GameUI {
  private readonly ink = element<HTMLProgressElement>("ink-progress");
  private readonly inkValue = element("ink-value");
  private readonly timer = element("timer");
  private readonly status = element("status");
  private readonly statusText = this.status.querySelector("b")!;
  private readonly result = element("result");
  private readonly resultTitle = element("result-title");
  private readonly resultDetail = element("result-detail");
  private readonly resultReward = element("result-reward");
  private readonly restart = element<HTMLButtonElement>("restart");
  private readonly retry = element<HTMLButtonElement>("retry");
  private readonly nextLevel = element<HTMLButtonElement>("next-level");
  private readonly levelsButton = element<HTMLButtonElement>("levels-button");
  private readonly levelMenu = element<HTMLDialogElement>("level-menu");
  private readonly shopMenu = element<HTMLDialogElement>("shop-menu");

  get menuOpen() { return this.levelMenu.open || this.shopMenu.open; }

  constructor(private readonly inkLimit: number) {}

  setMission(level: Level, filled: readonly boolean[], ready: boolean) {
    const panel = element("mission-brief");
    const hasRig = Boolean(level.pins?.length || filled.length);
    panel.hidden = !hasRig || (!ready && filled.length === 0);
    if (panel.hidden) return;
    const counter = filled.length ? `Цели ${filled.filter(Boolean).length}/${filled.length}` : "";
    panel.textContent = ready ? [level.description, counter].filter(Boolean).join(" · ") : counter;
  }

  bindControls(current: number, selectLevel: (index: number) => void, pause: () => void, refreshSkins: () => void) {
    let leaving = false;
    let disposed = false;
    this.nextLevel.disabled = false;
    const restart = () => {
      if (!leaving && !isAdActive()) selectLevel(current);
    };
    const next = async () => {
      const target = current + 1;
      if (leaving || isAdActive() || !isLevelUnlocked(target)) return;
      leaving = true;
      this.nextLevel.disabled = true;
      if (isPlaygama && current > 0) await watchLevelTransition().catch(console.error);
      if (!disposed) selectLevel(target);
    };
    const levelList = element("level-list");
    const openMenu = () => {
      if (leaving || isAdActive()) return;
      pause();
      const { cleared } = readProgress();
      for (const [index, button] of Array.from(levelList.querySelectorAll<HTMLButtonElement>(".level-choice")).entries()) {
        button.disabled = !isLevelUnlocked(index, cleared);
        button.querySelector("small")!.textContent = button.disabled ? `Пройди уровень ${index}` : levels[index].description;
        button.title = button.disabled ? `Откроется после уровня ${index}` : levels[index].name;
      }
      for (const marker of levelList.querySelectorAll<HTMLElement>(".level-cleared")) {
        marker.hidden = !cleared.includes(marker.dataset.levelId!);
      }
      this.levelMenu.showModal();
      levelList.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
    };
    element("level-number").textContent = String(current + 1);
    element("game-shell").dataset.location = locationForLevel(current).id;
    const choices = levels.map(({id, name, description}, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "level-choice";
      button.disabled = !isLevelUnlocked(index);
      const number = document.createElement("span");
      number.className = "level-tile";
      number.textContent = String(index + 1);
      const copy = document.createElement("span");
      const heading = document.createElement("span");
      heading.className = "level-choice-heading";
      const title = document.createElement("strong");
      title.textContent = name;
      heading.append(title);
      if (index === current) {
        button.setAttribute("aria-current", "true");
        const label = document.createElement("span");
        label.className = "level-current";
        label.textContent = "Текущий";
        heading.append(label);
      }
      const hint = document.createElement("small");
      hint.textContent = button.disabled ? `Пройди уровень ${index}` : description;
      copy.append(heading, hint);
      const cleared = document.createElement("span");
      cleared.className = "level-cleared";
      cleared.dataset.levelId = id;
      cleared.innerHTML = '<span aria-hidden="true">✓</span><span class="sr-only">Пройден</span>';
      cleared.hidden = true;
      button.append(number, copy, cleared);
      button.addEventListener("click", () => {
        if (!isLevelUnlocked(index)) return;
        this.levelMenu.close();
        if (index !== current) selectLevel(index);
      });
      return button;
    });
    levelList.replaceChildren();
    for (let start = 0; start < choices.length; start += LEVELS_PER_LOCATION) {
      const group = document.createElement("section");
      group.className = "level-group";
      const title = document.createElement("h3");
      title.id = `level-group-${start}`;
      title.textContent = locationForLevel(start).name;
      group.setAttribute("aria-labelledby", title.id);
      group.append(title, ...choices.slice(start, start + LEVELS_PER_LOCATION));
      levelList.append(group);
    }
    this.restart.addEventListener("click", restart);
    this.retry.addEventListener("click", restart);
    this.nextLevel.addEventListener("click", next);
    this.levelsButton.addEventListener("click", openMenu);
    const unbindShop = bindShop(this.shopMenu, pause, refreshSkins);
    return () => {
      disposed = true;
      this.restart.removeEventListener("click", restart);
      this.retry.removeEventListener("click", restart);
      this.nextLevel.removeEventListener("click", next);
      this.levelsButton.removeEventListener("click", openMenu);
      unbindShop();
    };
  }

  updateInk(used: number) {
    const remaining = Math.max(0, Math.round(100 * (1 - used / this.inkLimit)));
    this.ink.value = remaining;
    this.inkValue.textContent = `${remaining}%`;
  }

  updateClock(elapsed: number) {
    const text = (Math.ceil(Math.max(0, ROUND_MS - elapsed) / 100) / 10).toFixed(1);
    if (this.timer.textContent !== text) this.timer.textContent = text;
  }

  showPhase(phase: Phase, detail = "", reward = 0, hasNext = false) {
    const messages = {
      ready: "Нарисуй щит",
      drawing: "Отпусти, чтобы запустить атаку",
      attack: "Рой атакует",
      won: "Робот спасён",
      lost: "Защита прорвана",
    };
    this.status.dataset.state = phase;
    const finished = phase === "won" || phase === "lost";
    if (finished) element("mission-brief").hidden = true;
    const status = finished ? "" : detail || messages[phase];
    if (this.statusText.textContent !== status) this.statusText.textContent = status;
    this.status.hidden = finished;
    this.result.hidden = !finished;
    if (!finished) return;

    this.result.dataset.state = phase;
    this.resultTitle.textContent = messages[phase];
    this.resultDetail.textContent = detail;
    this.resultReward.hidden = reward === 0;
    this.resultReward.textContent = reward ? `+${reward} монет` : "";
    this.nextLevel.hidden = phase !== "won" || !hasNext;
    (this.nextLevel.hidden ? this.retry : this.nextLevel).focus({ preventScroll: true });
  }
}

const previewPath = Array.from({ length: 41 }, (_, index) => {
  const t = index / 40;
  return { x: 79 + t * 262, y: 130 - 57 * t + 31 * Math.cos(t * 3 * Math.PI) * Math.sin(t * Math.PI) };
});

function bindShop(dialog: HTMLDialogElement, pause: () => void, onChange: () => void) {
  const open = element<HTMLButtonElement>("open-shop");
  const action = element<HTMLButtonElement>("shop-action");
  const close = dialog.querySelector<HTMLButtonElement>(".welcome-close")!;
  const rewardButton = element<HTMLButtonElement>("shop-reward");
  const rewards = rewardButton.closest<HTMLElement>(".shop-rewards")!;
  const rewardTimer = element("shop-reward-timer");
  const rewardFeedback = element("shop-reward-status");
  const choices = element("shop-choices");
  const robotPreview = element<HTMLImageElement>("shop-robot-preview");
  const linePreview = element<HTMLCanvasElement>("shop-line-preview");
  const dronePreview = element<HTMLCanvasElement>("shop-drone-preview");
  const context = linePreview.getContext("2d");
  const brush = context && canvasBrush(context);
  const categories = ["robot", "line", "drone"] as const;
  const tabs = categories.map((item) => ({ item, button: element<HTMLButtonElement>(`shop-${item}`) }));
  let category: SkinCategory = "robot";
  let selection = 0;
  let animation = 0;
  let lastFrame = -1;
  let refreshRewardsTimer = 0;
  let rewardMessage = "";
  let requestingReward = false;

  rewardButton.textContent = `Реклама · +${economy.rewardedCoins} монет`;

  const renderRewards = () => {
    const { available, busy, remainingMs } = rewardStatus();
    const waiting = busy || requestingReward;
    if (isPlaygama) rewards.hidden = !available;
    close.disabled = waiting;
    rewardButton.disabled = !available || waiting || remainingMs > 0;
    const seconds = Math.ceil(remainingMs / 1000);
    const timer = seconds > 0 ? `Следующий просмотр через ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "";
    const feedback = waiting ? "Открываем рекламу…" : rewardMessage;
    if (rewardTimer.textContent !== timer) rewardTimer.textContent = timer;
    if (rewardFeedback.textContent !== feedback) rewardFeedback.textContent = feedback;
  };

  const stopPreview = () => cancelAnimationFrame(animation);
  const previewLine = (skin: LineSkin, now: number) => {
    if (!brush || !context) return;
    context.clearRect(0, 0, linePreview.width, linePreview.height);
    paintLine(brush, previewPath, skin, now);
  };
  const animatePreview = (now: number) => {
    if (category !== "line" || !dialog.open) return;
    const frame = Math.floor(now / 32);
    const skin = catalogs.line[selection];
    if (frame !== lastFrame) {
      lastFrame = frame;
      previewLine(skin, now);
    }
    if (skin.effect !== "none") animation = requestAnimationFrame(animatePreview);
  };

  const render = () => {
    const save = readProgress();
    const skin = catalogs[category][selection];
    element("shop-coins").textContent = save.coins.toLocaleString("ru-RU");
    for (const tab of tabs) tab.button.setAttribute("aria-pressed", String(category === tab.item));
    robotPreview.hidden = category !== "robot";
    linePreview.hidden = category !== "line";
    dronePreview.hidden = category !== "drone";
    stopPreview();
    if ("image" in skin) robotPreview.src = skin.image;
    else if ("effect" in skin) {
      previewLine(skin, performance.now());
      if (skin.effect !== "none") animation = requestAnimationFrame(animatePreview);
    } else drawDronePreview(dronePreview, skin);
    Array.from(choices.children).forEach((button, index) => button.setAttribute("aria-pressed", String(selection === index)));

    const equipped = save.equipped[category] === skin.id;
    const owned = isOwned(save, skin);
    const missing = Math.max(0, skin.price - save.coins);
    action.disabled = equipped || (!owned && missing > 0);
    const equippedLabel = { robot: "Надет", line: "Выбрана", drone: "Выбран" };
    action.textContent = equipped ? equippedLabel[category]
      : owned ? (category === "robot" ? "Надеть" : "Выбрать") : `Купить за ${skin.price}`;
    element("shop-hint").textContent = !owned && missing > 0 ? `Не хватает ${missing} монет` : "";
  };

  const showCategory = (value: SkinCategory) => {
    category = value;
    const { equipped } = readProgress();
    selection = Math.max(0, catalogs[value].findIndex(({ id }) => id === equipped[value]));
    choices.replaceChildren(...catalogs[value].map((skin, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = skin.name;
      if ("festive" in skin) {
        button.dataset.festive = "";
        button.title = "Новогодний скин";
      }
      button.addEventListener("click", () => { selection = index; render(); });
      return button;
    }));
    render();
  };

  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const stopShop = () => {
    stopPreview();
    window.clearInterval(refreshRewardsTimer);
  };
  dialog.addEventListener("close", stopShop, options);
  const keepOpenDuringAd = (event: Event) => {
    if (requestingReward || rewardStatus().busy) event.preventDefault();
  };
  dialog.addEventListener("cancel", keepOpenDuringAd, options);
  dialog.addEventListener("submit", keepOpenDuringAd, options);
  open.addEventListener("click", () => {
    if (isAdActive()) return;
    pause();
    showCategory(category);
    rewardMessage = "";
    renderRewards();
    dialog.showModal();
    refreshRewardsTimer = window.setInterval(renderRewards, 1000);
  }, options);
  rewardButton.addEventListener("click", async () => {
    if (requestingReward) return;
    requestingReward = true;
    rewardMessage = "";
    renderRewards();
    const outcome = await watchRewarded().catch(() => "error" as const);
    requestingReward = false;
    if (listeners.signal.aborted) return;
    if (outcome === "rewarded") onChange();
    const messages = {
      rewarded: `Начислено ${economy.rewardedCoins} монет`,
      closed: "Просмотр не засчитан",
      error: "Реклама временно недоступна",
      unavailable: "Реклама временно недоступна",
      cooldown: "",
      busy: "Реклама уже открывается",
    };
    rewardMessage = messages[outcome];
    render();
    renderRewards();
  }, options);
  for (const tab of tabs) tab.button.addEventListener("click", () => showCategory(tab.item), options);
  action.addEventListener("click", () => {
    const skin = catalogs[category][selection];
    if (isOwned(readProgress(), skin)) equipSkin(category, skin.id);
    else buySkin(category, skin.id);
    onChange();
    render();
    if (action.disabled) (choices.children[selection] as HTMLButtonElement).focus();
  }, options);
  return () => {
    stopShop();
    listeners.abort();
  };
}
