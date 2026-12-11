// Animate stills with fal.ai (Gemini Omni Flash image-to-video).
// Usage: node scripts/fal-i2v.mjs <jobs.mjs> [onlyName...]
// A job: { name, image, prompt, duration?, aspect? }  (aspect "16:9" для горизонтальных роликов)
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { key } from "./keys.mjs";

const KEY = key("FAL_KEY");

const MODEL = process.env.FAL_MODEL || "google/gemini-omni-flash/v1.2/image-to-video";
const RES = process.env.FAL_RES || "360p"; // 360p — тестовые ролики (дёшево, мыльнее); чистовик: FAL_RES=720p
const [jobsFile, ...only] = process.argv.slice(2);
const { CLIPS, CLIP_OUT } = await import(pathToFileURL(path.resolve(jobsFile)).href);
fs.mkdirSync(CLIP_OUT, { recursive: true });

const api = async (method, url, body) => {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Key ${KEY}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status}: ${t.slice(0, 600)}`);
  return JSON.parse(t);
};

const toDataUri = (img) => {
  // кадр мог быть сохранён как .png или .jpg — берём тот, что есть
  if (!fs.existsSync(img)) {
    const alt = /\.png$/i.test(img) ? img.replace(/\.png$/i, ".jpg") : img.replace(/\.jpe?g$/i, ".png");
    if (!fs.existsSync(alt)) throw new Error(`Нет кадра: ${img}`);
    img = alt;
  }
  // JPEG keeps the request small; временный файл всегда отдельный (исходник не трогаем)
  const tmp = path.join(path.dirname(img), `.${path.basename(img)}.i2v.jpg`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", img, "-q:v", "3", tmp]);
  const b64 = fs.readFileSync(tmp).toString("base64");
  fs.unlinkSync(tmp);
  return `data:image/jpeg;base64,${b64}`;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = async (job) => {
  try {
    const q = await api("POST", `https://queue.fal.run/${MODEL}`, {
      prompt: job.prompt,
      image_url: toDataUri(job.image),
      aspect_ratio: job.aspect || process.env.FAL_ASPECT || "9:16", // 16:9 — YouTube (How It Works)
      resolution: RES,
      duration: job.duration ?? 4,
    });
    for (let i = 0; i < 300; i++) {
      await sleep(5000);
      const s = await api("GET", q.status_url);
      if (s.status === "COMPLETED") break;
      if (s.status === "FAILED" || s.error) throw new Error(JSON.stringify(s).slice(0, 400));
    }
    const r = await api("GET", q.response_url);
    const url = r.video?.url;
    if (!url) throw new Error("no video in response: " + JSON.stringify(r).slice(0, 300));
    const out = `${CLIP_OUT}/${job.name}.mp4`;
    fs.writeFileSync(out, Buffer.from(await fetch(url).then((x) => x.arrayBuffer())));
    console.log("ok", out);
  } catch (e) {
    console.log("ERROR", job.name, e.message);
  }
};

const list = CLIPS.filter((j) => !only.length || only.includes(j.name));
await Promise.all(list.map(run));
