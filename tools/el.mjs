// ElevenLabs: голоса, музыка, звуки. Ключ — ELEVENLABS_API_KEY.
import { key } from "./keys.mjs";
export const BASE = "https://api.elevenlabs.io";
export async function el(method, url, body, { raw = false, headers = {} } = {}) {
  const res = await fetch(BASE + url, {
    method,
    headers: { "xi-api-key": key("ELEVENLABS_API_KEY"), ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status}: ${(await res.text()).slice(0, 600)}`);
  if (raw) return { buf: Buffer.from(await res.arrayBuffer()), headers: res.headers };
  const ct = res.headers.get("content-type") || "";
  return ct.includes("json") ? res.json() : res.text();
}
