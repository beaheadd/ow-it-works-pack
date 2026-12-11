// Generate several short voice lines (one mp3 each) and print their durations.
// Usage: node scripts/el-lines.mjs <lines.json> <outDir> <voiceId> [model] [speed] [lang]
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { el } from "./el.mjs";

const [linesFile, outDir, voiceId, model = "eleven_multilingual_v2", speed = "1.15", lang = "ru"] =
  process.argv.slice(2);
const lines = JSON.parse(fs.readFileSync(linesFile, "utf8"));
fs.mkdirSync(outDir, { recursive: true });

let prev = null;
for (const [name, text] of Object.entries(lines)) {
  const body = {
    text,
    model_id: model,
    language_code: lang,
    voice_settings: { stability: 0.4, similarity_boost: 0.8, style: 0.45, speed: Number(speed) },
    // v3/v4 do not take request stitching
    ...(prev && !/eleven_v[34]/.test(model) ? { previous_text: prev } : {}),
  };
  const { buf } = await el("POST", `/v1/text-to-speech/${voiceId}?output_format=mp3_44100_192`, body, {
    raw: true,
  });
  const raw = `${outDir}/${name}.raw.mp3`;
  fs.writeFileSync(raw, buf);
  // trim leading/trailing silence, normalize loudness
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-i", raw,
    "-af",
    "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02," +
      "areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse," +
      "loudnorm=I=-14:TP=-1.5:LRA=11",
    "-ar", "48000", `${outDir}/${name}.wav`,
  ]);
  fs.unlinkSync(raw);
  const d = execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `${outDir}/${name}.wav`,
  ]).toString().trim();
  console.log(`${name}\t${Number(d).toFixed(2)}s\t${text}`);
  prev = text;
}
