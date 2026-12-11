# Заявки на публикацию YouTube

Новый файл `publish/<имя>.json` в любой ветке → GitHub Actions (`.github/workflows/youtube-upload.yml`) загружает видео
на канал и пишет ответ в `publish/<имя>.result.txt` (ссылка на видео или ошибка). Один файл — одна загрузка,
повторно тот же файл не грузится (только новые файлы в коммите).

```json
{
  "video": "output/how-it-works-01-internet.mp4",
  "thumbnail": "episodes/hiw-01-internet/thumbnail.jpg",
  "title": "…", "description": "…", "tags": ["…"],
  "categoryId": "27", "defaultLanguage": "en", "madeForKids": false,
  "privacyStatus": "private",
  "publishAt": "2026-12-20T13:00:00Z"
}
```
- `privacyStatus`: `private` (сначала проверить в Studio), `unlisted` или `public`. `publishAt` — отложенный выход (UTC).
- Ролик больше 100 МБ (лимит GitHub): `split -b 75M -d <видео> output/parts/<имя>.mp4.part` — workflow склеит сам.
- Ключи — только секреты репозитория: `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`. В файлы и чат — никогда.
- Пока Google-проект не прошёл проверку YouTube API (audit), загруженные видео остаются приватными.

- Только обложка к уже загруженному видео: `{ "videoId": "…", "video": null, "thumbnail": "…jpg" }`.
