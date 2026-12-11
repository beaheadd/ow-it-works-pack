// Ключи нейросетей — ТОЛЬКО из переменных окружения (claude.ai/code → среда → Environment variables).
// В репозитории ключей нет и быть не должно.
export function key(name) {
  const v = (process.env[name] || "").trim();
  if (!v) {
    throw new Error(
      `Нет ключа ${name}. Владелец задаёт его в настройках облачной среды Claude Code ` +
        `(claude.ai/code → Environments → Environment variables) — см. README.md.`,
    );
  }
  return v;
}
export const has = (name) => Boolean((process.env[name] || "").trim());
