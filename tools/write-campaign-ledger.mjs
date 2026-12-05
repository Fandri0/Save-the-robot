import { existsSync, readFileSync, writeFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const before = JSON.parse(read("docs/campaign-baseline.json"));
const after = JSON.parse(read("docs/campaign-verification.json"));
const first20Report = new URL("../docs/first20-regression.json", import.meta.url);
if (existsSync(first20Report)) {
  for (const row of JSON.parse(readFileSync(first20Report, "utf8"))) after[row.number - 1] = row;
}

const first = [
  ["Крышка", "Поперечина на стойках", "Короткая линия падает между опорами", "Вводит две опоры и атаку сверху"],
  ["Боковой затвор", "Крюк на краю крыши", "Свободная стойка падает рядом с входом", "Переносит защиту на открытый бок"],
  ["Мост", "Перекладина между уступами шахты", "Крыша оставляет робота без пола", "Линия держит падающего робота"],
  ["Капсула", "Замкнутый контур на двух полках", "Открытое дно пропускает дронов", "Падение и атака с обеих сторон"],
  ["Обход стойки", "Ступенчатая крыша поверх пилона", "Прямая упирается в стойку", "Два верхних окна приходится связать"],
  ["Общий навес", "П-образная защита на длинной платформе", "Короткая крыша защищает одну цель", "Общий пролёт вместо отдельных ниш"],
  ["Грузовой отбойник", "Наклон от высокой опоры к нижней", "Горизонтальная крыша принимает груз над роботом", "Груз надо направить мимо платформы"],
  ["Обрушение", "Запасная поперечина под временным полом", "Опора на временный пол исчезает", "Рабочая геометрия меняется по таймеру"],
  ["Ступенчатый мост", "Концы сажаются в разновысокие пазы", "Ровная перекладина теряет одну опору", "Появляется перепад высот крепления"],
  ["Ветровой замок", "Навес с двумя внешними зацепами", "Плоскую крышку сдувает", "Нагрузка меняет направление"],
];
const comments = (file) => [...read("src/campaign/" + file + ".ts").matchAll(/^  \/\/ (\d+)\. (.+)$/gm)]
  .map(([, number, text]) => [Number(number), ...text.split(" / ")]);
const chapters = ["workshop", "cryo", "dock", "channel", "freight", "vent", "reactor", "range", "terminal", "endgame"];
const designs = new Map(chapters.flatMap(file => comments(file)).map(([number, ...design]) => [number, design]));
const cryoNotes = [...read("src/campaign/cryo.ts").matchAll(/^  \/\/ (.+)$/gm)];
cryoNotes.forEach(([, note], index) => designs.set(index + 11, note.trim().split(" / ")));
for (const [index, design] of first.entries()) {
  if (!designs.has(index + 1)) designs.set(index + 1, design);
}
const grades = [
  "1112212222", "2223232333", "2323323333", "3333434334", "4344434444",
  "4344434444", "4444545445", "5454554554", "5555455555", "5545555555",
].join("");
const shortcuts = [...new Set(after.flatMap(row => Object.keys(row.shortcuts)))];
const names = (row) => shortcuts.filter((key) => row.shortcuts[key]?.win).join(", ") || "—";
const clean = (value) => String(value).replaceAll("|", "\\|");
const line = (values) => "| " + values.map(clean).join(" | ") + " |";
const oldById = new Map(before.map((row) => [row.id, row]));

if (designs.size !== 100 || after.length !== 100 || grades.length !== 100) {
  throw new Error("Для каждой карты нужны результаты и описание.");
}

const header = [
  "# Поуровневый журнал Draw Guard",
  "",
  "Сложность от 1 до 5 — проектная оценка. Реализованная карта отмечена номером и сохранённым ID. Проверка «4/4» учитывает эталон, повтор и две версии линии со смещением контрольных точек. «Простые фигуры» перечисляют только победившие стратегии из запущенных проб.",
  "",
  "| № и ID | Название и задача | Семейство и линия | Типичная ошибка | Отличие от предыдущей карты | Механики | Сложность | Проверка | Простые фигуры до → после | Найденные проблемы |",
  "| --- | --- | --- | --- | --- | --- | :---: | :---: | --- | --- |",
];
const rows = after.map((row, index) => {
  const old = oldById.get(row.id);
  if (!old || old.number !== row.number || row.number !== index + 1) throw new Error("Изменился порядок ID.");
  const [family, solution, error] = designs.get(row.number) ?? [];
  if (!family || !solution || !error) throw new Error("Для уровня " + row.number + " отсутствует описание замысла.");
  const difference = row.number <= 20 ? "Начальная обучающая карта" : solution;
  const issues = [...old.issues.map((issue) => "до правок: " + issue), ...row.issues];
  return line([
    row.number + " · `" + row.id + "`", row.name + ". " + row.idea,
    family + ". " + solution, error, difference, row.mechanics.join(", "), grades[index],
    (row.test.filter((result) => result === "won").length + "/" + row.test.length),
    names(old) + " → " + names(row), issues.join(", ") || "—",
  ]);
});
writeFileSync(new URL("../docs/campaign-ledger.md", import.meta.url), [...header, ...rows, ""].join("\n"));
