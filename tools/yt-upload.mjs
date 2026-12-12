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

// комментарии без ответа канала: { "comments": true } → печатает JSON-строки COMMENT {…} (для ИИ-ответчика)
if (meta.comments) {
  const api = "https://www.googleapis.com/youtube/v3";
  const ch = (await (await fetch(`${api}/channels?part=id,snippet&mine=true`, { headers: auth })).json()).items[0];
  const r = await fetch(`${api}/commentThreads?part=snippet,replies&allThreadsRelatedToChannelId=${ch.id}&order=time&maxResults=100&textFormat=plainText`, { headers: auth });
  const j = await r.json();
  if (!r.ok) { console.log(`Комментарии: ${r.status} ${JSON.stringify(j).slice(0, 300)}`); process.exit(1); }
  let n = 0;
  for (const t of j.items || []) {
    const top = t.snippet.topLevelComment;
    const replies = t.replies?.comments || [];
    if (top.snippet.authorChannelId?.value === ch.id) continue;            // свой комментарий
    if (replies.some((c) => c.snippet.authorChannelId?.value === ch.id)) continue; // уже ответили
    n++;
    console.log("COMMENT " + JSON.stringify({ id: top.id, videoId: t.snippet.videoId, author: top.snippet.authorDisplayName,
      text: top.snippet.textOriginal, likes: top.snippet.likeCount, at: top.snippet.publishedAt,
      others: replies.map((c) => `${c.snippet.authorDisplayName}: ${c.snippet.textOriginal}`).slice(0, 5) }));
  }
  console.log(`Канал ${ch.snippet.title}: без ответа — ${n}`);
  process.exit(0);
}

// ответы на комментарии: { "replies": [{ "parentId": "…", "text": "…" }, …] }
if (meta.replies) {
  let bad = 0;
  for (const x of meta.replies) {
    const r = await fetch("https://www.googleapis.com/youtube/v3/comments?part=snippet", { method: "POST",
      headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ snippet: { parentId: x.parentId, textOriginal: x.text } }) });
    if (r.ok) console.log(`ответ: ${x.parentId}`); else { bad++; console.log(`не отправлено ${x.parentId}: ${r.status} ${(await r.text()).slice(0, 300)}`); }
  }
  process.exit(bad ? 1 : 0);
}

// заменить текст в описании видео: { "videoId": "…", "replace": [["старое", "новое"], …] }
// + необязательно "tags": [...] (заменить теги целиком), "prepend": "текст в начало описания" (если его там ещё нет)
if (meta.videoId && (meta.replace || meta.tags || meta.prepend)) {
  const api = "https://www.googleapis.com/youtube/v3";
  const v = (await (await fetch(`${api}/videos?part=snippet&id=${meta.videoId}`, { headers: auth })).json()).items?.[0];
  if (!v) { console.log(`Видео не найдено: ${meta.videoId}`); process.exit(1); }
  const s = v.snippet; let d = s.description;
  for (const [a, b] of meta.replace || []) d = d.split(a).join(b);
  if (meta.prepend && !d.startsWith(meta.prepend)) d = meta.prepend + "\n\n" + d;
  const r = await fetch(`${api}/videos?part=snippet`, { method: "PUT", headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ id: meta.videoId, snippet: { title: s.title, description: d, tags: meta.tags || s.tags, categoryId: s.categoryId, defaultLanguage: s.defaultLanguage, defaultAudioLanguage: s.defaultAudioLanguage } }) });
  console.log(r.ok ? `Описание/теги обновлены: https://youtu.be/${meta.videoId} (тегов ${(meta.tags || s.tags || []).length})` : `Описание: ${r.status} ${(await r.text()).slice(0, 300)}`);
  process.exit(r.ok ? 0 : 1);
}

// плейлист: { "playlist": { "title", "description", "privacy": "public", "lang": "en" }, "add": ["videoId", …] }
// ищет плейлист с таким названием на канале (или создаёт) и добавляет видео, которых в нём ещё нет
if (meta.playlist) {
  const api = "https://www.googleapis.com/youtube/v3";
  const pl = meta.playlist;
  const mine = await (await fetch(`${api}/playlists?part=snippet&mine=true&maxResults=50`, { headers: auth })).json();
  let id = (mine.items || []).find((p) => p.snippet.title === pl.title)?.id;
  if (!id) {
    const r = await fetch(`${api}/playlists?part=snippet,status`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ snippet: { title: pl.title, description: pl.description || "", defaultLanguage: pl.lang || "en" }, status: { privacyStatus: pl.privacy || "public" } }) });
    const j = await r.json();
    if (!r.ok) { console.log(`Плейлист: ${r.status} ${JSON.stringify(j).slice(0, 300)}`); process.exit(1); }
    id = j.id; console.log(`Плейлист создан: ${pl.title}`);
  }
  const have = await (await fetch(`${api}/playlistItems?part=snippet&playlistId=${id}&maxResults=50`, { headers: auth })).json();
  const inPl = new Set((have.items || []).map((i) => i.snippet.resourceId.videoId));
  // "addUploads": true — добавить все открытые длинные видео канала (кроме Shorts), от старых к новым
  let add = meta.add || [];
  if (meta.addUploads) {
    const ch = await (await fetch(`${api}/channels?part=contentDetails&mine=true`, { headers: auth })).json();
    const up = ch.items[0].contentDetails.relatedPlaylists.uploads;
    const items = (await (await fetch(`${api}/playlistItems?part=snippet,status,contentDetails&playlistId=${up}&maxResults=50`, { headers: auth })).json()).items || [];
    const ids = items.filter((i) => i.status.privacyStatus === "public").map((i) => i.contentDetails.videoId);
    const det = ids.length ? (await (await fetch(`${api}/videos?part=contentDetails,snippet&id=${ids.join(",")}`, { headers: auth })).json()).items : [];
    const sec = (d) => { const m = d.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };
    const long = det.filter((v) => sec(v.contentDetails.duration) > 180 && (!meta.lang || (v.snippet.defaultAudioLanguage || v.snippet.defaultLanguage || "").startsWith(meta.lang)))
      .sort((a, b) => a.snippet.publishedAt.localeCompare(b.snippet.publishedAt)).map((v) => v.id);
    add = [...long, ...add];
  }
  for (const v of add) {
    if (inPl.has(v)) { console.log(`уже в плейлисте: ${v}`); continue; }
    const r = await fetch(`${api}/playlistItems?part=snippet`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ snippet: { playlistId: id, resourceId: { kind: "youtube#video", videoId: v } } }) });
    console.log(r.ok ? `добавлено: ${v}` : `не добавлено ${v}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  }
  console.log(`Плейлист: https://www.youtube.com/playlist?list=${id}`);
  process.exit(0);
}

// анализ чужих видео (публичные данные): { "info": ["videoId", …] } → название, длина, просмотры, теги, описание (главы)
if (meta.info) {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${meta.info.join(",")}`, { headers: auth });
  const j = await r.json();
  if (!r.ok) { console.log(`Инфо: ${r.status} ${JSON.stringify(j).slice(0, 300)}`); process.exit(1); }
  for (const v of j.items || []) {
    const s = v.snippet, st = v.statistics;
    console.log(`\n### ${s.title}\nhttps://youtu.be/${v.id} · ${s.channelTitle} · ${s.publishedAt} · ${v.contentDetails.duration}`);
    console.log(`просмотры ${st.viewCount} · лайки ${st.likeCount ?? "-"} · комментарии ${st.commentCount ?? "-"}`);
    console.log(`теги: ${(s.tags || []).join(", ")}\n--- описание ---\n${s.description}`);
  }
  process.exit(0);
}

// сменить доступ у уже загруженного видео: { "videoId": "…", "setPrivacy": "private"|"unlisted"|"public" } (видео не удаляется)
if (meta.videoId && meta.setPrivacy) {
  const u = await fetch("https://www.googleapis.com/youtube/v3/videos?part=status", {
    method: "PUT", headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ id: meta.videoId, status: { privacyStatus: meta.setPrivacy, selfDeclaredMadeForKids: meta.madeForKids ?? false } }),
  });
  console.log(u.ok ? `Доступ изменён: https://youtu.be/${meta.videoId} → ${meta.setPrivacy}` : `Доступ: ${u.status} ${(await u.text()).slice(0, 300)}`);
  process.exit(u.ok ? 0 : 1);
}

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
