// Загрузка видео на YouTube (YouTube Data API v3, resumable upload) + обложка.
// Usage: node scripts/yt-upload.mjs <video.mp4> <meta.json> [thumbnail.jpg]
// meta.json: { "title", "description", "tags": [...], "categoryId": "27", "privacyStatus": "private"|"unlisted"|"public",
//              "publishAt": "2026-12-20T15:00:00Z"?, "madeForKids": false, "defaultLanguage": "en" }
//
// Ключи — НЕ в репозитории и не в чате. Облачная среда:
//   • oauth2.googleapis.com — network secret типа Basic (логин = OAuth Client ID, пароль = Client secret):
//     прокси сам подставит заголовок Authorization: Basic …;
//   • YT_REFRESH_TOKEN — переменная окружения (без client secret он бесполезен).
// Вне облака: YT_CLIENT_ID и YT_CLIENT_SECRET в переменных окружения.
// Запуск в облаке: NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt node scripts/yt-upload.mjs …
import fs from "node:fs";

const [video, metaFile, thumb] = process.argv.slice(2);
if (!video || !metaFile) throw new Error("Usage: node scripts/yt-upload.mjs <video.mp4> <meta.json> [thumbnail.jpg]");
const meta = JSON.parse(fs.readFileSync(metaFile, "utf8"));
// "channel": "ru" в заявке → второй канал (RU/KK), свой ключ YT_REFRESH_TOKEN_RU; без поля — основной (EN)
const refresh = meta.channel ? process.env[`YT_REFRESH_TOKEN_${meta.channel.toUpperCase()}`] : process.env.YT_REFRESH_TOKEN;
if (!refresh) throw new Error(`Нет refresh token для канала ${meta.channel || "основной"} (секрет YT_REFRESH_TOKEN${meta.channel ? "_" + meta.channel.toUpperCase() : ""})`);

// 1. access token из refresh token
const form = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh });
const headers = { "Content-Type": "application/x-www-form-urlencoded" };
if (process.env.YT_CLIENT_ID && process.env.YT_CLIENT_SECRET) {
  form.set("client_id", process.env.YT_CLIENT_ID);
  form.set("client_secret", process.env.YT_CLIENT_SECRET);
} else headers.Authorization = "Basic x"; // облако: прокси заменит на настоящий Client ID / secret
const tr = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers, body: form });
const tok = await tr.json();
if (!tok.access_token) throw new Error("Токен не получен: " + JSON.stringify(tok).slice(0, 300));
const auth = { Authorization: `Bearer ${tok.access_token}` };

// только обложка к уже загруженному видео: { "videoId": "…" } в meta.json
if (meta.videoId) {
  const t = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${meta.videoId}`, {
    method: "POST", headers: { ...auth, "Content-Type": "image/jpeg" }, body: fs.readFileSync(thumb),
  });
  console.log(t.ok ? `Обложка установлена: https://youtu.be/${meta.videoId}` : `Обложка: ${t.status} ${(await t.text()).slice(0, 300)}`);
  process.exit(t.ok ? 0 : 1);
}

// 2. начать resumable upload с метаданными
const size = fs.statSync(video).size;
const body = {
  snippet: {
    title: meta.title, description: meta.description, tags: meta.tags || [], categoryId: meta.categoryId || "27",
    defaultLanguage: meta.defaultLanguage || "en", defaultAudioLanguage: meta.defaultLanguage || "en",
  },
  status: {
    privacyStatus: meta.publishAt ? "private" : meta.privacyStatus || "private",
    ...(meta.publishAt ? { publishAt: meta.publishAt } : {}),
    selfDeclaredMadeForKids: meta.madeForKids ?? false,
    containsSyntheticMedia: meta.syntheticMedia ?? false,
  },
};
const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
  method: "POST",
  headers: { ...auth, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Length": String(size), "X-Upload-Content-Type": "video/mp4" },
  body: JSON.stringify(body),
});
if (!init.ok) throw new Error(`Начало загрузки: ${init.status} ${(await init.text()).slice(0, 500)}`);
const url = init.headers.get("location");

// 3. файл кусками по 16 МБ (обрыв связи — продолжаем с места, где остановились)
const CHUNK = 16 * 1024 * 1024;
const fd = fs.openSync(video, "r");
let pos = 0, res;
while (pos < size) {
  const end = Math.min(pos + CHUNK, size);
  const buf = Buffer.alloc(end - pos);
  fs.readSync(fd, buf, 0, buf.length, pos);
  for (let attempt = 1; ; attempt++) {
    try {
      res = await fetch(url, { method: "PUT", headers: { ...auth, "Content-Length": String(buf.length), "Content-Range": `bytes ${pos}-${end - 1}/${size}` }, body: buf });
      break;
    } catch (e) {
      if (attempt >= 5) throw e;
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
  if (res.status === 308) {
    const range = res.headers.get("range");
    pos = range ? Number(range.split("-")[1]) + 1 : pos;
  } else if (res.ok) pos = size;
  else throw new Error(`Загрузка: ${res.status} ${(await res.text()).slice(0, 500)}`);
  process.stdout.write(`\r${Math.round((pos / size) * 100)}%`);
}
fs.closeSync(fd);
const v = await res.json();
console.log(`\nЗагружено: https://youtu.be/${v.id} · статус: ${v.status?.privacyStatus}${meta.publishAt ? " · выйдет " + meta.publishAt : ""}`);

// 4. обложка (нужен подтверждённый телефоном канал)
if (thumb) {
  const t = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${v.id}`, {
    method: "POST", headers: { ...auth, "Content-Type": "image/jpeg" }, body: fs.readFileSync(thumb),
  });
  console.log(t.ok ? "Обложка установлена" : `Обложка: ${t.status} ${(await t.text()).slice(0, 300)}`);
}
