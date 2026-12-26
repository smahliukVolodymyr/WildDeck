const messages = new Map<string, string>([
  [
    "Забагато запитів. Спробуй трохи пізніше.",
    "Too many requests. Please try again shortly.",
  ],
  ["Гру розпочато", "Game started"],
  [
    "Усі 100 кімнат зайняті. Спробуй пізніше.",
    "All 100 rooms are in use. Please try again later.",
  ],
  ["Перевір нік та аватар", "Check your nickname and avatar"],
  [
    "Кімната заповнена або гра вже триває",
    "Room full or game already in progress",
  ],
  ["Цей нік зайнято", "Nickname already taken"],
  ["Потрібно хоча б двоє", "At least two players are needed"],
  ["Помилка ходу", "Invalid move"],
  ["Перевір вибрані карти", "Check your selected cards"],
  ["Обери колір", "Choose a color"],
  ["Спробуй ще раз", "Try again"],
  ["Некоректне запрошення", "Invalid invitation"],
  ["Кімната недоступна", "Room unavailable"],
  ["Увійди в кімнату", "Join the room first"],
  ["Кімната зайнята, повтори хід", "Room busy. Try your move again."],
  ["Помилка сервера. Повтори спробу.", "Server error. Try again."],
  ["Немає зв’язку. Перевір мережу.", "Connection lost. Check your network."],
  ["Скопіюй посилання з поля вище", "Copy the link from the field above"],
]);

const actions = new Map<string, string>([
  ["Розворот", "Reverse"],
  ["Пропуск", "Skip"],
  ["Обмін", "Swap"],
  ["Добір +2", "Draw +2"],
  ["Добір +4", "Draw +4"],
  ["Зміна кольору", "Wild"],
  ["час вийшов", "Time up"],
  ["Фініш!", "Last!"],
  ["штраф +2", "Penalty +2"],
  ["запас порожній, хід передано", "Empty deck, turn passed"],
]);

function botName(text: string) {
  return text.replace(/^Бот (\d+)$/, "Bot $1");
}

export function translate(text: string, english: boolean): string {
  if (!english) return text;
  const direct = messages.get(text);
  if (direct) return direct;

  // Only translate the action suffix. Nicknames may include the separator.
  const parts = text.split(" • ");
  if (parts.length === 1) return botName(text);
  const detail = parts.pop()!;
  const hasExtra = detail === "Фініш!" || detail === "штраф +2";
  const hasTimeout = parts.at(-1) === "час вийшов";
  const previous =
    parts.length > 1 && (hasExtra || hasTimeout) ? parts.pop() : undefined;
  const translated = [previous, detail].map((part) =>
    part
      ?.replace(/^добір (\d+)$/, "Drew $1")
      .replace(
        /^(.+?)( ×\d+)?$/,
        (_, action, count) => (actions.get(action) ?? action) + (count ?? ""),
      ),
  );
  return [botName(parts.join(" • ")), ...translated]
    .filter(Boolean)
    .join(" • ");
}
