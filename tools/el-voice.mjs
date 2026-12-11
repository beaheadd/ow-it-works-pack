// Голоса героев из клипов Omni Flash: копия голоса (clone) и «переодевание» речи клипа в этот голос (sts).
//   clone <name> <sample1.mp4|wav> [sample2 …]   — Instant Voice Clone по образцам (речь очищается от фона), печатает voice_id
//   sts <voiceId> <clip.mp4> <out.mp4>            — речь клипа → тот же голос (слова, интонация и тайминг сохраняются,
//                                                   губы совпадают), новый звук вклеивается в клип
// Облако: NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt ELEVENLABS_API_KEY=x node scripts/el-voice.mjs …
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { key } from "./keys.mjs";

const KEY = key("ELEVENLABS_API_KEY");
const BASE = "https://api.elevenlabs.io";
const tmp = (ext) => path.join(os.tmpdir(), `elv-${process.pid}-${Math.random().toString(36).slice(2, 8)}.${ext}`);
const toWav = (f) => { const o = tmp("wav"); execFileSync("ffmpeg", ["-y", "-v", "error", "-i", f, "-vn", "-ac", "1", "-ar", "44100", o]); return o; };
const post = async (url, fd) => {
  const r = await fetch(BASE + url, { method: "POST", headers: { "xi-api-key": KEY }, body: fd });
  if (!r.ok) throw new Error(`${url} -> ${r.status}: ${(await r.text()).slice(0, 400)}`);
  return r;
};
const isolate = async (wav) => {
  const fd = new FormData();
  fd.append("audio", new Blob([fs.readFileSync(wav)]), "a.wav");
  const r = await post("/v1/audio-isolation", fd);
  const o = tmp("mp3"); fs.writeFileSync(o, Buffer.from(await r.arrayBuffer())); return o;
};

const [cmd, ...a] = process.argv.slice(2);
if (cmd === "clone") {
  const [name, ...samples] = a;
  const fd = new FormData();
  fd.append("name", name);
  fd.append("description", "How It Works character voice, cloned from Omni Flash clip speech");
  // очистка (audio-isolation) — если у ключа есть право; иначе берём речь как есть (у Omni она почти чистая)
  for (const s of samples) {
    let f = toWav(s);
    try { f = await isolate(f); } catch (e) { if (!/audio_isolation|audio_too_short/.test(e.message)) throw e; }
    fd.append("files", new Blob([fs.readFileSync(f)]), path.basename(s) + path.extname(f));
  }
  const j = await (await post("/v1/voices/add", fd)).json();
  console.log("voice_id", j.voice_id, name);
} else if (cmd === "sts") {
  const [voiceId, clip, out] = a;
  const fd = new FormData();
  fd.append("audio", new Blob([fs.readFileSync(toWav(clip))]), "a.wav");
  fd.append("model_id", "eleven_multilingual_sts_v2");
  fd.append("voice_settings", JSON.stringify({ stability: 0.5, similarity_boost: 0.9 }));
  const r = await post(`/v1/speech-to-speech/${voiceId}?output_format=mp3_44100_192`, fd);
  const voice = tmp("mp3"); fs.writeFileSync(voice, Buffer.from(await r.arrayBuffer()));
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", clip, "-i", voice, "-map", "0:v", "-map", "1:a", "-c:v", "copy",
    "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "192k", "-shortest", out]);
  console.log("ok", out);
} else throw new Error("Usage: el-voice.mjs clone <name> <samples…> | sts <voiceId> <clip.mp4> <out.mp4>");
