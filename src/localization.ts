import { englishLevels } from "./campaign/localization";

const messages = {
  gameTitle: ["Save the Robot", "Спаси робота"],
  lineLength: ["Line length", "Длина линии"],
  lineRemaining: ["Remaining line length", "Остаток длины линии"],
  timeRemaining: ["Seconds remaining", "Осталось секунд"],
  second: ["s", "с"],
  stage: ["Playfield", "Игровое поле"],
  drawingArea: ["Playfield for drawing a shield", "Игровое поле для рисования щита"],
  next: ["Next", "Дальше"],
  retry: ["Try again", "Ещё раз"],
  level: ["Level", "Уровень"],
  ready: ["Draw a shield", "Нарисуй щит"],
  drawing: ["Release to start the attack", "Отпусти, чтобы запустить атаку"],
  attack: ["The swarm is attacking", "Рой атакует"],
  won: ["Robot saved", "Робот спасён"],
  lost: ["Shield breached", "Защита прорвана"],
  startLine: ["Start your line in an open area", "Начни линию на свободном месте"],
  goAround: ["Draw around the obstacle", "Обведи препятствие"],
  twoPoints: ["Draw at least two points inside the playfield", "Линия должна содержать хотя бы две точки внутри поля"],
  longerLine: ["Draw a longer line", "Проведи линию подлиннее"],
  coolant: ["The robot fell into the coolant", "Робот упал в хладагент"],
  cargoHit: ["The cargo hit the robot", "Груз задел робота"],
  droneHit: ["A drone hit the robot", "Дрон задел робота"],
  rift: ["The robot fell into the energy rift", "Робот упал в энергетический разлом"],
  fellOff: ["The robot fell off the platform", "Робот упал с площадки"],
  missedBeacon: ["The robot missed the blue beacon", "Робот не добрался до синего маяка"],
  missedReceiver: ["The cargo missed the orange receiver", "Груз не попал в оранжевый приёмник"],
  missedSensor: ["The beam missed the purple sensor", "Луч не зарядил фиолетовый датчик"],
  holdRobot: ["Keep the robot inside the double blue ring", "Удержи робота в двойном синем кольце"],
  missionComplete: ["Mission complete. The robots are safe", "Задание выполнено. Роботы в безопасности"],
  survived: ["The shield held for 10 seconds", "Щит выдержал 10 секунд"],
  shop: ["Shop", "Магазин"],
  restart: ["Restart", "Заново"],
  fullscreen: ["Full screen", "На весь экран"],
  exitFullscreen: ["Exit full screen", "Выйти из полноэкранного режима"],
  enableSound: ["Turn sound on", "Включить звук"],
  muteSound: ["Mute sound", "Выключить звук"],
  chooseLevel: ["Choose a level", "Выбери уровень"],
  closeLevels: ["Close level menu", "Закрыть меню уровней"],
  closeShop: ["Close shop", "Закрыть магазин"],
  coins: ["coins", "монет"],
  skinCategory: ["Skin category", "Категория скинов"],
  robot: ["Robot", "Робот"],
  line: ["Line", "Линия"],
  drones: ["Drones", "Дроны"],
  skins: ["Skins", "Скины"],
  closeHelp: ["Close instructions", "Закрыть подсказку"],
  welcome: ["Draw a shield in one stroke, then release to launch the drones. Hold out for 10 seconds.", "Нарисуй защиту одной линией и отпусти, чтобы запустить дронов. Продержись 10 секунд."],
  play: ["Play", "Играть"],
  startupError: ["Could not load the game", "Не удалось загрузить игру"],
  startupHelp: ["Check your connection and try again.", "Проверь подключение и попробуй ещё раз."],
  startupRetry: ["Retry", "Повторить"],
  goals: ["Goals {filled}/{total}", "Цели {filled}/{total}"],
  clearLevel: ["Beat level {level}", "Пройди уровень {level}"],
  lockedLevel: ["Unlocks after level {level}", "Откроется после уровня {level}"],
  currentLevel: ["Current", "Текущий"],
  cleared: ["Cleared", "Пройден"],
  coinReward: ["+{coins} coins", "+{coins} монет"],
  watchAd: ["Watch ad · +{coins} coins", "Реклама · +{coins} монет"],
  nextAd: ["Next ad in {time}", "Следующий просмотр через {time}"],
  openingAd: ["Opening ad…", "Открываем рекламу…"],
  robotEquipped: ["Equipped", "Надет"],
  lineEquipped: ["Selected", "Выбрана"],
  droneEquipped: ["Selected", "Выбран"],
  equip: ["Equip", "Надеть"],
  select: ["Select", "Выбрать"],
  buy: ["Buy for {coins}", "Купить за {coins}"],
  coinsMissing: ["Need {coins} more coins", "Не хватает {coins} монет"],
  festiveSkin: ["Holiday skin", "Новогодний скин"],
  adRewarded: ["Earned {coins} coins", "Начислено {coins} монет"],
  adClosed: ["Ad view did not count", "Просмотр не засчитан"],
  adUnavailable: ["Ad temporarily unavailable", "Реклама временно недоступна"],
  adBusy: ["An ad is already opening", "Реклама уже открывается"],
  debug: ["Level debug", "Отладка уровней"],
  debugLevelNumber: ["Level number", "Номер уровня"],
  debugOpen: ["Open", "Открыть"],
  debugBounds: ["Show bounds", "Показать границы"],
  debugCoordinates: ["Line coordinates (JSON)", "Координаты линии (JSON)"],
  debugReplay: ["Replay", "Воспроизвести"],
  debugCopy: ["Copy", "Копировать"],
  debugPaste: ["Paste", "Вставить"],
  debugInvalidJson: ["Check the JSON syntax.", "Проверьте синтаксис JSON."],
  debugInvalidPoints: ["Enter an array of points with numeric x and y coordinates.", "Введите массив точек с числовыми координатами x и y."],
  debugCopied: ["JSON copied.", "JSON скопирован."],
  debugCopyManually: ["Text selected. Copy it manually.", "Текст выделен. Скопируйте его вручную."],
  debugPasted: ["JSON pasted.", "JSON вставлен."],
  debugPasteManually: ["Paste the text into the JSON field manually.", "Вставьте текст в поле JSON вручную."],
  debugRecorded: ["Line recorded.", "Линия записана."],
} as const;

const englishLocations: Readonly<Record<string, string>> = {
  workshop: "Workshop",
  cryo: "Cryo Bay",
  garden: "Robot Garden",
  neon: "Neon City",
  spaceport: "Cargo Spaceport",
  clouds: "Cloud Power Plant",
  mushrooms: "Mushroom Planet",
  ocean: "Underwater Lab",
  forge: "Solar Forge",
  core: "Station Core",
};

const englishSkins: Readonly<Record<string, string>> = {
  astronaut: "Standard", unicorn: "Unicorn", dragon: "Dragon", phoenix: "Phoenix",
  kitsune: "Kitsune", kraken: "Kraken", gryphon: "Gryphon", snowman: "Snowman",
  mint: "Turquoise", amethyst: "Amethyst", amber: "Amber", plasma: "Lightning",
  frost: "Frost", nebula: "Nebula", bloom: "Cherry Blossom", circuit: "Pulse", rainbow: "RGB Rainbow",
  "drone-standard": "Standard", "drone-comet": "Comet", "drone-ufo": "UFO", "drone-beetle": "Beetle",
  "drone-shark": "Shark", "drone-ghost": "Ghost", "drone-gift": "Gift",
};

type MessageKey = keyof typeof messages;
type NamedItem = { id: string; name: string };
const staticAttributes = ["aria-label", "title"] as const;
let language: "en" | "ru" = "ru";

export function text(key: MessageKey, values?: Record<string, string | number>): string {
  const message = messages[key][language === "en" ? 0 : 1];
  return values ? message.replace(/\{(\w+)\}/g, (token, name: string) => String(values[name] ?? token)) : message;
}

export function setPlaygamaLanguage(platformLanguage?: string) {
  language = platformLanguage?.trim().toLowerCase().split(/[-_]/)[0] === "ru" ? "ru" : "en";
  localizeShell();
}

export function localizeShell() {
  document.documentElement.lang = language;
  document.title = text("gameTitle");
  for (const element of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
    element.textContent = text(element.dataset.i18n as MessageKey);
  }
  for (const attribute of staticAttributes) {
    for (const element of document.querySelectorAll<HTMLElement>(`[data-i18n-${attribute}]`)) {
      const key = element.getAttribute(`data-i18n-${attribute}`) as MessageKey;
      element.setAttribute(attribute, text(key));
    }
  }
}

export function levelText(level: NamedItem & { description: string }) {
  return language === "en" ? englishLevels[level.id] ?? level : level;
}

export function locationName(location: NamedItem) {
  return language === "en" ? englishLocations[location.id] ?? location.name : location.name;
}

export function skinName(skin: NamedItem) {
  return language === "en" ? englishSkins[skin.id] ?? skin.name : skin.name;
}

export function formatBalance(value: number) {
  return value.toLocaleString(language === "en" ? "en-US" : "ru-RU");
}
