// BytePlus ModelArk (Seedream). Ключ — ARK_API_KEY; адрес — ARK_BASE_URL (по умолчанию международный BytePlus).
import { key } from "./keys.mjs";
export const BASE = (process.env.ARK_BASE_URL || "https://ark.ap-southeast.bytepluses.com/api/v3").replace(/\/$/, "");
export const MODEL = process.env.SEEDREAM_MODEL || "";
// Соединение с BytePlus иногда зависает или рвётся («terminated») — тайм-аут 150 с и до 3 попыток.
export async function ark(method, url, body, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(BASE + url, {
        method,
        headers: { Authorization: `Bearer ${key("ARK_API_KEY")}`, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(150_000),
      });
      const t = await res.text();
      if (res.ok) return JSON.parse(t);
      const err = new Error(`${method} ${url} -> ${res.status}: ${t.slice(0, 700)}`);
      if (res.status < 500 && res.status !== 429) throw Object.assign(err, { fatal: true });
      throw err;
    } catch (e) {
      if (e.fatal || i >= tries) throw e;
      console.log(`ark: попытка ${i} не удалась (${e.message.slice(0, 80)}), повтор…`);
      await new Promise((r) => setTimeout(r, 3000 * i));
    }
  }
}
