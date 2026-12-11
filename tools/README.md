# Скрипты студии (Node.js 20+ и ffmpeg)

| Скрипт | Что делает |
|---|---|
| `ark-img.mjs <jobs.mjs>` | кадры Seedream 5.5 с образцами героев (refs) |
| `fal-i2v.mjs <clips.mjs>` | оживление кадров Omni Flash (`FAL_RES=720p`, у клипа `aspect: "16:9"`) |
| `el-lines.mjs <lines.json> <out> <voiceId> eleven_multilingual_v2 1.0 en` | закадровые реплики (TTS), длины в консоли |
| `el-voice.mjs sts <voiceId> <in.mp4> <out.mp4>` | переозвучить речь клипа постоянным голосом |
| `el-voice.mjs clone <name> <образцы…>` | копия голоса (для Leo не работает — см. PRODUCTION.md) |
| `el-audio.mjs <spec.json> <out>` | музыка и звуки ElevenLabs |

Ключи — переменные окружения `ARK_API_KEY`, `FAL_KEY`, `ELEVENLABS_API_KEY` (см. `keys.mjs`).
Примеры заданий — `examples/` (пути в них — как в студии владельца, поправь под свою папку).
