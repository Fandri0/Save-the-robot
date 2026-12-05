type DebugPoint = { x: number; y: number };

type LevelDebugControls = {
  levelNumber: number;
  levelCount: number;
  selectLevel(number: number): void;
  replay(path: readonly DebugPoint[]): void;
  setBounds(visible: boolean): void;
};

type LevelDebug = {
  record(path: readonly DebugPoint[]): void;
  dispose(): void;
};

let draft = "[]";
let showBounds = false;
let panelOpen = false;

const disabledDebug: LevelDebug = { record() {}, dispose() {} };

function isPoint(value: unknown): value is DebugPoint {
  return typeof value === "object" && value !== null &&
    "x" in value && typeof value.x === "number" && Number.isFinite(value.x) &&
    "y" in value && typeof value.y === "number" && Number.isFinite(value.y);
}

function parsePoint(value: unknown): DebugPoint | null {
  if (isPoint(value)) return value;
  if (Array.isArray(value) && value.length === 2) {
    const [x, y]: unknown[] = value;
    const point = { x, y };
    if (isPoint(point)) return point;
  }
  return null;
}

export function installLevelDebug(controls: LevelDebugControls): LevelDebug {
  if (!import.meta.env.DEV || new URLSearchParams(location.search).get("debug") !== "1") {
    return disabledDebug;
  }

  const panel = document.createElement("details");
  panel.className = "level-debug";
  panel.open = panelOpen;
  panel.innerHTML = `
    <summary>Отладка уровней</summary>
    <div class="level-debug-body">
      <form class="level-debug-row" data-level-select>
        <label>Уровень <select aria-label="Номер уровня"></select></label>
        <button type="submit">Открыть</button>
        <button type="button" data-retry>Заново</button>
      </form>
      <label class="level-debug-row level-debug-bounds">
        <input type="checkbox" /> Показать границы
      </label>
      <label class="level-debug-path">Координаты линии (JSON)
        <textarea rows="4" spellcheck="false"></textarea>
      </label>
      <div class="level-debug-row">
        <button type="button" data-replay>Воспроизвести</button>
        <button type="button" data-copy>Копировать</button>
        <button type="button" data-paste>Вставить</button>
      </div>
      <p role="status"></p>
    </div>
    <style>
      .level-debug {
        position: absolute;
        z-index: 10;
        inset-block-start: 8px;
        inset-inline-end: max(8px, env(safe-area-inset-right));
        max-width: calc(100% - 16px);
        max-height: calc(100% - 16px);
        overflow: auto;
        overscroll-behavior: contain;
        border: 2px solid var(--ink);
        border-radius: 12px;
        background: var(--cream);
        color: var(--ink);
        box-shadow: 0 3px 0 var(--ink);
        font-size: 14px;
        text-align: start;
      }
      .level-debug summary { cursor: pointer; padding: 9px 10px; font-weight: 800; }
      .level-debug summary:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
      .level-debug-body { width: min(320px, calc(100vw - 20px)); padding: 0 10px 10px; }
      .level-debug-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      .level-debug-row :is(button, select) { min-height: 36px; }
      .level-debug-bounds { min-height: 36px; width: fit-content; cursor: pointer; }
      .level-debug-path { display: block; margin-bottom: 7px; }
      .level-debug textarea {
        display: block;
        width: 100%;
        margin-top: 3px;
        padding: 5px;
        resize: vertical;
        font: 16px monospace;
        color: inherit;
      }
      .level-debug p { margin: 8px 0 0; }
      .level-debug p:empty { margin: 0; }
    </style>`;

  const selection = panel.querySelector<HTMLSelectElement>("select")!;
  for (let number = 1; number <= controls.levelCount; number++) {
    selection.add(new Option(String(number), String(number)));
  }
  selection.value = String(controls.levelNumber);

  const bounds = panel.querySelector<HTMLInputElement>("input")!;
  const editor = panel.querySelector<HTMLTextAreaElement>("textarea")!;
  const status = panel.querySelector("p")!;
  bounds.checked = showBounds;
  editor.value = draft;
  controls.setBounds(showBounds);

  panel.addEventListener("toggle", () => { panelOpen = panel.open; });
  panel.querySelector("[data-level-select]")!.addEventListener("submit", (event) => {
    event.preventDefault();
    controls.selectLevel(Number(selection.value));
  });
  panel.querySelector("[data-retry]")!.addEventListener("click", () => {
    controls.selectLevel(controls.levelNumber);
  });
  bounds.addEventListener("change", () => {
    showBounds = bounds.checked;
    controls.setBounds(showBounds);
  });
  editor.addEventListener("input", () => {
    draft = editor.value;
    status.textContent = "";
  });

  panel.querySelector("[data-replay]")!.addEventListener("click", () => {
    let path: unknown;
    try {
      path = JSON.parse(editor.value);
    } catch {
      status.textContent = "Проверьте синтаксис JSON.";
      return;
    }
    const points = Array.isArray(path) ? (path as unknown[]).map(parsePoint) : [];
    if (points.length === 0 || points.some((point) => point === null)) {
      status.textContent = "Введите массив точек с числовыми координатами x и y.";
      return;
    }
    status.textContent = "";
    controls.replay(points.filter((point) => point !== null));
  });

  panel.querySelector("[data-copy]")!.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(editor.value);
      status.textContent = "JSON скопирован.";
    } catch {
      if (!panel.isConnected) return;
      editor.focus();
      editor.select();
      status.textContent = "Текст выделен. Скопируйте его вручную.";
    }
  });
  panel.querySelector("[data-paste]")!.addEventListener("click", async () => {
    try {
      const copied = await navigator.clipboard.readText();
      if (!panel.isConnected) return;
      editor.value = draft = copied;
      status.textContent = "JSON вставлен.";
    } catch {
      if (!panel.isConnected) return;
      editor.focus();
      editor.select();
      status.textContent = "Вставьте текст в поле JSON вручную.";
    }
  });

  (document.getElementById("game")?.parentElement ?? document.body).append(panel);

  return {
    record(path) {
      editor.value = draft = JSON.stringify(path.map(({ x, y }) => ({ x, y })));
      status.textContent = "Линия записана.";
    },
    dispose() {
      panelOpen = panel.open;
      panel.remove();
    },
  };
}
