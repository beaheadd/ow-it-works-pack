// Generate images with Seedream (BytePlus Ark). Same jobs format as oa-img.mjs.
// Usage: node scripts/ark-img.mjs <jobs.mjs> [onlyName...]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { ark, MODEL as M } from "./ark.mjs";

const MODEL = process.env.ARK_MODEL || M || "dola-seedream-5-5-261028";
const SIZE = process.env.ARK_SIZE || "1152x2048"; // 9:16
const [jobsFile, ...only] = process.argv.slice(2);
const { JOBS, OUT } = await import(pathToFileURL(path.resolve(jobsFile)).href);
fs.mkdirSync(OUT, { recursive: true });

const dataUri = (p) => {
  const tmp = path.join(path.dirname(p), `.${path.basename(p)}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.ark.jpg`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", p, "-vf", "scale='min(1536,iw)':-2", "-q:v", "3", tmp]);
  const b = fs.readFileSync(tmp).toString("base64");
  fs.unlinkSync(tmp);
  return `data:image/jpeg;base64,${b}`;
};

const run = async (job) => {
  try {
    const body = {
      model: MODEL,
      prompt: job.prompt,
      size: job.arkSize || SIZE,
      response_format: "b64_json",
      watermark: false,
      ...(job.refs?.length ? { image: job.refs.map(dataUri) } : {}),
    };
    const r = await ark("POST", "/images/generations", body);
    const d = r.data?.[0];
    const out = `${OUT}/${job.name}.png`;
    if (d?.b64_json) fs.writeFileSync(out, Buffer.from(d.b64_json, "base64"));
    else if (d?.url) fs.writeFileSync(out, Buffer.from(await fetch(d.url).then((x) => x.arrayBuffer())));
    else throw new Error("no image: " + JSON.stringify(r).slice(0, 300));
    console.log("ok", out, r.usage ? JSON.stringify(r.usage) : "");
  } catch (e) {
    console.log("ERROR", job.name, e.message);
  }
};

const list = JOBS.filter((j) => !only.length || only.includes(j.name));
await Promise.all(list.map(run));
