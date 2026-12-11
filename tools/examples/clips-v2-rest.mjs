// Пилот v2, сцены 8–40 — говорящие клипы (Omni Flash 720p 16:9): реплика в задании, губы/экран в такт.
// Потом речь клипа переозвучивается голосом HIW Leo / HIW Bolt (scripts/el-voice.mjs sts).
// FAL_RES=720p node scripts/fal-i2v.mjs series/kak-ustroeno/clips-v2-rest.mjs [имя…]
export const CLIP_OUT = "episodes/hiw-02-v2/clips/omni";
const S = "Stylized 3D animated feature film, keep exactly the same characters, faces, hair, clothes and robot design as in the image. Smooth natural animation, no text, no morphing, no extra characters.";
const LEO = (l) => `The young man talks expressively, saying: "${l}" — natural lip movement in sync with the words, lively facial expressions and hand gestures.`;
const BOLT = (l) => `The little round robot talks, saying: "${l}" — while it speaks, a small glowing mouth line on its black screen face moves in sync with the words and its screen eyes change expression; it bobs gently and gestures with its tiny hands. The robot's white shell has no mouth.`;
const IMG = { OLD: (n) => `episodes/hiw-01-internet/img/${n}.png`, NEW: (n) => `episodes/hiw-02-v2/img/${n}.png` };
export const CLIPS = [
  { name: "t10", image: IMG.OLD("s06a-laugh"), duration: 4, aspect: "16:9", prompt: `${LEO("So the first message on the internet was LO?!")} He laughs, holding his stomach, then asks incredulously. Warm vintage lab light. Static camera. ${S}` },
  { name: "t11a", image: IMG.NEW("b11-bolt-lab"), duration: 9, aspect: "16:9", prompt: `${BOLT("Lo and behold! And on January 1st, 1983, all these networks switched to one shared language.")} Old computer lab lights blink behind it. Slow push-in. ${S}` },
  { name: "t12", image: IMG.NEW("v05-bolt-chip"), duration: 7, aspect: "16:9", prompt: `${BOLT("Step one. Computers don't understand names. Your phone needs a number.")} It counts on its tiny fingers. Golden light pulses race along the traces. Static camera. ${S}` },
  { name: "t14", image: IMG.NEW("v04-leo-chip"), duration: 4, aspect: "16:9", prompt: `${LEO("And what if we run out of numbers?")} He looks a bit worried and curious. Golden light pulses race along the traces behind him. Static camera. ${S}` },
  { name: "t15a", image: IMG.NEW("v05-bolt-chip"), duration: 10, aspect: "16:9", prompt: `${BOLT("We already did! The old system, IPv4, has only about four point three billion addresses.")} It laughs at 'We already did!' then explains seriously, gesturing with its tiny hands. Slow push-in. ${S}` },
  { name: "t18", image: IMG.NEW("b18-bolt-router"), duration: 7, aspect: "16:9", prompt: `${BOLT("Then it goes down a cable to your internet provider — your on-ramp to the internet.")} It points along the cable into the wall while talking; router lights blink. Slow push-in. ${S}` },
  { name: "t20", image: IMG.OLD("s18-nod"), duration: 4, aspect: "16:9", prompt: `${LEO("How many packets?")} His eyes widen with curiosity as he asks. Teal light streams flow behind him. Static camera. ${S}` },
  { name: "t24", image: IMG.NEW("l24-leo-worried"), duration: 4, aspect: "16:9", prompt: `${LEO("And if a router breaks?")} He points back at the broken red road, worried. Red sparks flicker. Static camera. ${S}` },
  { name: "t28", image: IMG.OLD("s20-fiber"), duration: 4, aspect: "16:9", prompt: `${LEO("Then why do I get lag in games?")} He flies through the glowing glass tunnel and turns his head to ask the question. Fast forward motion. ${S}` },
  { name: "t33a", image: IMG.OLD("s24-sly"), duration: 7, aspect: "16:9", prompt: `${BOLT("But here's the twist. Very often, your video doesn't cross the ocean at all.")} It leans toward the camera with a sly, knowing look, one screen eye squinting. Server lights blink behind. Slow push-in. ${S}` },
  { name: "t34a", image: IMG.OLD("s25-shock"), duration: 4, aspect: "16:9", prompt: `${LEO("So it was waiting for me nearby?!")} His jaw drops and he grabs his head in happy shock. Static camera. ${S}` },
  { name: "t34b", image: IMG.OLD("s24-sly"), duration: 5, aspect: "16:9", prompt: `${BOLT("Exactly. That's why it starts so fast.")} It nods proudly with a cheeky grin on its screen. Static camera. ${S}` },
  { name: "t36", image: IMG.OLD("s27-globe"), duration: 4, aspect: "16:9", prompt: `${LEO("So who owns the internet?")} He turns from the glowing network globe to the robot and asks. Slow camera. ${S}` },
  { name: "t37a", image: IMG.OLD("s29-finger"), duration: 10, aspect: "16:9", prompt: `${BOLT("Nobody! It's tens of thousands of separate networks — providers, companies, universities.")} It shakes its head at 'Nobody!' and then counts on its tiny fingers. The network globe glows behind. Gentle camera drift. ${S}` },
  { name: "t39a", image: IMG.OLD("s31-back"), duration: 4, aspect: "16:9", prompt: `${LEO("I'm never complaining about buffering again.")} He watches the video on his phone, grins and shakes his head. Warm lamp light. Static camera. ${S}` },
  { name: "t39b", image: IMG.OLD("s32-viewer"), duration: 4, aspect: "16:9", prompt: `${BOLT("Yes, you will.")} It turns to the camera with a smug wink on its screen. Static camera. ${S}` },
  { name: "t40", image: IMG.OLD("s32-viewer"), duration: 8, aspect: "16:9", prompt: `${BOLT("Next time: how does Wi-Fi go through walls? Tell us in the comments what we should shrink down and explore next!")} It looks straight at the viewer and waves its tiny hand at the end. Gentle slow push-in. ${S}` },
];
