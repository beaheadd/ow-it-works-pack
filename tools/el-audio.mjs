// Музыка и звуки ElevenLabs по описанию.
// Usage: node scripts/el-audio.mjs <spec.json> <outDir>
// spec: { "music": {"prompt": "...", "sec": 30, "file": "music.mp3"}, "sfx": {"wind": ["steppe wind", 4], ...} }
// Не больше 3 запросов одновременно (на тарифе Creator — максимум 6 вместе с голосами).
import fs from "node:fs";
import path from "node:path";
import { el } from "./el.mjs";

const [specFile, outDir] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(specFile, "utf8"));
fs.mkdirSync(outDir, { recursive: true });

const tasks = [];
if (spec.music) {
  tasks.push(async () => {
    const m = spec.music;
    const { buf } = await el("POST", "/v1/music?output_format=mp3_44100_192", {
      prompt: `${m.prompt} Instrumental only, no vocals.`,
      music_length_ms: Math.round((m.sec || 30) * 1000),
      model_id: "music_v1",
      force_instrumental: true,
    }, { raw: true });
    fs.writeFileSync(path.join(outDir, m.file || "music.mp3"), buf);
    console.log("ok music", m.file || "music.mp3");
  });
}
for (const [name, [text, sec]] of Object.entries(spec.sfx || {})) {
  tasks.push(async () => {
    const { buf } = await el("POST", "/v1/sound-generation?output_format=mp3_44100_192",
      { text, duration_seconds: sec || 1.5, prompt_influence: 0.6 }, { raw: true });
    fs.writeFileSync(path.join(outDir, `${name}.mp3`), buf);
    console.log("ok sfx", name);
  });
}
// очередь по 3
const queue = [...tasks];
await Promise.all(Array.from({ length: 3 }, async () => {
  while (queue.length) {
    const t = queue.shift();
    try { await t(); } catch (e) { console.log("ERROR", e.message.slice(0, 300)); }
  }
}));
