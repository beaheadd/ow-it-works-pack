// Точная «объясняющая» графика кодом (канал «Как это устроено»): всё, где важны числа, подписи и счёт деталей.
// Рисуется на «сцене» 1920×1080 и вписывается в кадр любого формата (16:9 — на весь кадр, 9:16 — полосой по центру).
// Время внутри компонента — кадры от начала графики; фазы считаются долями её длины, поэтому любая длина сцены годится.
import React from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { fontFamily } from "./font";

export const NAVY = "#0c1828";
export const TEAL = "#2ad4c4";
export const YELLOW = "#f5c242";
export const RED = "#ff5a5f";
export const INK = "#eef4f8";
const DIM = "rgba(238,244,248,0.28)";

export type Icon = "phone" | "router" | "isp" | "server" | "dns" | "globe" | "pc" | "cloud" | "lock" | "wifi" | "video" | "terminal" | "mail" | "game" | "apps" | "fire" | "steam" | "turbine" | "factory" | "transformer" | "pylon" | "socket" | "battery" | "bolt" | "lungs" | "heart" | "body" | "brain" | "gut" | "kidney" | "eye" | "hand";
export type Node = { label: string; icon?: Icon; sub?: string };
type Base = { from: number; to: number; panel?: boolean };
// title — карточка главы; label — плашка снизу; chain — схема-цепочка; packets — видео режется на пакеты, они идут
// разными путями, один теряется и приходит заново, сборка по номерам; mesh — паутина сети, узел гаснет, поток в обход;
// counter — счётчик; lookup — DNS: имя → номер; ping — сигнал туда-обратно с таймером; letters — LOGIN → «LO» и сбой
export type Gfx = Base &
  (
    | { kind: "title"; text: string; kicker?: string }
    | { kind: "label"; text: string; sub?: string }
    | { kind: "chain"; nodes: Node[]; title?: string; packet?: boolean | "spark" }
    | { kind: "packets"; count?: number; lost?: number; title?: string; envelope?: { from: string; to: string; n: string; fromLabel?: string; toLabel?: string }; videoLabel?: string }
    | { kind: "mesh"; title?: string; failAt?: number }
    | { kind: "counter"; value: number; label: string; prefix?: string; suffix?: string; exact?: string; sep?: string }
    | { kind: "cards"; cards: { big: string; sub?: string }[]; title?: string }
    | { kind: "gauge"; value: number; unit: string; dec?: string; label: string; low?: string; high?: string }
    | { kind: "race"; title?: string; lanes: { label: string; sub?: string; speed: number; icon?: "snail" | "electron" | "bolt"; color?: string }[] }
    | { kind: "lookup"; name: string; value: string; aLabel?: string; bLabel?: string }
    | { kind: "ping"; a: string; b: string; ms: number; title?: string }
    | { kind: "letters"; text: string; sent: number; a: string; b: string; crash?: string }
    // subscribe — призыв: кнопка «Подписаться» + колокольчик, рука нажимает кнопку, потом колокольчик (звенит)
    | { kind: "subscribe"; text: string; done: string; channel?: string; y?: number }
    // comment — вопрос зрителю: пузырь с вопросом и строка комментария с мигающим курсором
    | { kind: "comment"; text: string; kicker?: string; hint?: string }
    | { kind: "roads"; title?: string; vehicles: { label: string; icon?: Icon; hl?: boolean }[]; note?: string; timeline?: { year: string; label: string }[] }
  );

/* ---------- общее ---------- */
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ramp = (f: number, a: number, b: number, e = Easing.inOut(Easing.cubic)) => interpolate(f, [a, b], [0, 1], { ...clamp, easing: e });
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
type Pt = [number, number];

// позиция на ломаной по доле пути u ∈ [0,1]
const along = (pts: Pt[], u: number): Pt => {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let d = Math.max(0, Math.min(1, u)) * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const k = seg[i] ? Math.min(1, d / seg[i]) : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
    }
    d -= seg[i];
  }
  return pts[pts.length - 1];
};
const poly = (pts: Pt[]) => pts.map((p) => p.join(",")).join(" ");

const Txt: React.FC<{ x: number; y: number; size?: number; color?: string; weight?: number; children: React.ReactNode; o?: number; mono?: boolean }> = ({ x, y, size = 40, color = INK, weight = 700, children, o = 1, mono }) => (
  <div style={{ position: "absolute", left: x - 600, top: y - size * 0.62, width: 1200, textAlign: "center", fontFamily: mono ? "ui-monospace, Menlo, monospace" : fontFamily, fontSize: size, fontWeight: weight, color, opacity: o, lineHeight: 1.2, whiteSpace: "pre" }}>
    {children}
  </div>
);

const Heading: React.FC<{ text?: string }> = ({ text }) => {
  const f = useCurrentFrame();
  if (!text) return null;
  const a = ramp(f, 0, 14);
  return (
    <div style={{ position: "absolute", left: 110, top: 70, fontFamily, opacity: a, transform: `translateY(${(1 - a) * 12}px)` }}>
      <div style={{ fontSize: 56, fontWeight: 800, color: INK }}>{text}</div>
      <div style={{ marginTop: 12, width: 110 * a, height: 5, borderRadius: 3, background: TEAL }} />
    </div>
  );
};

/* ---------- значки (простые и одинаковые на всех схемах) ---------- */
export const IconView: React.FC<{ name: Icon; size: number; color?: string; glow?: number }> = ({ name, size, color = TEAL, glow = 0 }) => {
  const s = { fill: "none", stroke: color, strokeWidth: 5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const fill = { fill: color, stroke: "none" };
  const body: Record<Icon, React.ReactNode> = {
    fire: (<><path d="M50 90 C26 90 20 70 28 54 C32 62 38 64 40 60 C36 44 44 26 58 12 C58 30 76 40 78 60 C80 78 70 90 50 90 Z" {...s} /><path d="M50 88 C42 88 38 80 42 72 C46 76 50 74 50 68 C56 74 60 80 56 86" {...s} /></>),
    steam: (<><path d="M30 86 C20 74 40 66 30 54 C20 42 40 34 30 20" {...s} /><path d="M50 86 C40 74 60 66 50 54 C40 42 60 34 50 20" {...s} /><path d="M70 86 C60 74 80 66 70 54 C60 42 80 34 70 20" {...s} /></>),
    turbine: (<><circle cx={50} cy={50} r={9} {...s} />{[0, 120, 240].map((a) => <path key={a} d="M50 41 C44 26 48 12 58 10 C64 22 60 34 50 41 Z" transform={`rotate(${a} 50 50)`} {...s} />)}<circle cx={50} cy={50} r={40} {...s} strokeDasharray="4 10" /></>),
    factory: (<><path d="M12 88 L12 50 L32 62 L32 50 L52 62 L52 50 L72 62 L72 20 L86 20 L86 88 Z" {...s} /><rect x={22} y={72} width={10} height={8} {...fill} /><rect x={42} y={72} width={10} height={8} {...fill} /><rect x={62} y={72} width={10} height={8} {...fill} /></>),
    transformer: (<><rect x={24} y={30} width={52} height={56} rx={6} {...s} /><line x1={36} y1={30} x2={36} y2={14} {...s} /><line x1={50} y1={30} x2={50} y2={14} {...s} /><line x1={64} y1={30} x2={64} y2={14} {...s} /><path d="M54 44 L42 60 L52 60 L46 74 L60 56 L50 56 Z" {...fill} /></>),
    pylon: (<><path d="M50 8 L30 92 M50 8 L70 92 M38 58 L62 58 M34 76 L66 76 M42 40 L58 40" {...s} /><line x1={14} y1={24} x2={86} y2={24} {...s} /><line x1={22} y1={40} x2={78} y2={40} {...s} /><circle cx={16} cy={30} r={3} {...fill} /><circle cx={84} cy={30} r={3} {...fill} /></>),
    socket: (<><rect x={16} y={16} width={68} height={68} rx={16} {...s} /><circle cx={50} cy={50} r={24} {...s} /><circle cx={40} cy={50} r={4.5} {...fill} /><circle cx={60} cy={50} r={4.5} {...fill} /></>),
    battery: (<><rect x={26} y={18} width={48} height={72} rx={8} {...s} /><rect x={40} y={8} width={20} height={10} rx={3} {...fill} /><rect x={34} y={56} width={32} height={26} rx={3} {...fill} /></>),
    bolt: (<><path d="M58 8 L24 56 L48 56 L40 92 L78 40 L54 40 Z" {...s} /></>),
    lungs: (<><path d="M50 10 L50 46 M50 40 C44 46 40 46 36 44 M50 40 C56 46 60 46 64 44" {...s} /><path d="M36 30 C20 34 12 60 14 82 C16 92 30 92 40 84 C44 72 44 50 42 34 Z" {...s} /><path d="M64 30 C80 34 88 60 86 82 C84 92 70 92 60 84 C56 72 56 50 58 34 Z" {...s} /></>),
    heart: (<><path d="M50 86 C30 70 12 56 12 36 C12 22 24 12 36 14 C44 15 48 20 50 26 C52 20 56 15 64 14 C76 12 88 22 88 36 C88 56 70 70 50 86 Z" {...s} /><path d="M26 48 L38 48 L44 36 L52 62 L58 48 L74 48" {...s} /></>),
    body: (<><circle cx={50} cy={16} r={9} {...s} /><path d="M50 26 L50 60 M28 36 L72 36 M50 60 L36 90 M50 60 L64 90 M28 36 L22 60 M72 36 L78 60" {...s} /></>),
    brain: (<><path d="M48 18 C38 10 22 16 22 30 C12 34 12 50 20 56 C16 70 30 82 42 76 C46 84 48 84 48 84 L48 18 Z" {...s} /><path d="M52 18 C62 10 78 16 78 30 C88 34 88 50 80 56 C84 70 70 82 58 76 C54 84 52 84 52 84 L52 18 Z" {...s} /><path d="M30 40 C36 42 38 48 36 54 M70 40 C64 42 62 48 64 54" {...s} /></>),
    gut: (<><path d="M30 16 C30 30 40 30 54 28 C70 26 74 40 62 46 C48 52 26 46 26 60 C26 72 48 66 62 66 C76 66 78 80 64 84 C54 86 46 84 40 90" {...s} /></>),
    kidney: (<><path d="M30 18 C14 22 12 46 18 62 C24 80 40 84 44 70 C46 62 38 56 40 48 C42 38 50 34 48 26 C46 18 38 16 30 18 Z" {...s} /><path d="M70 18 C86 22 88 46 82 62 C76 80 60 84 56 70 C54 62 62 56 60 48 C58 38 50 34 52 26 C54 18 62 16 70 18 Z" {...s} /></>),
    eye: (<><path d="M8 50 C24 26 76 26 92 50 C76 74 24 74 8 50 Z" {...s} /><circle cx={50} cy={50} r={13} {...s} /><circle cx={50} cy={50} r={5} {...fill} /></>),
    hand: (<><path d="M34 90 L34 50 L26 40 C22 34 28 28 34 34 L40 42 L40 16 C40 10 48 10 48 16 L48 40 L48 12 C48 6 56 6 56 12 L56 40 L56 16 C56 10 64 10 64 16 L64 44 L64 24 C64 18 72 18 72 24 L72 62 C72 78 64 90 50 90 Z" {...s} /></>),
    phone: (<><rect x={30} y={10} width={40} height={80} rx={9} {...s} /><circle cx={50} cy={79} r={3.5} {...fill} /><line x1={44} y1={18} x2={56} y2={18} {...s} /></>),
    router: (<><rect x={14} y={52} width={72} height={30} rx={7} {...s} /><line x1={30} y1={52} x2={24} y2={18} {...s} /><line x1={70} y1={52} x2={76} y2={18} {...s} /><circle cx={30} cy={67} r={4} {...fill} /><circle cx={44} cy={67} r={4} {...fill} /><circle cx={58} cy={67} r={4} {...fill} /></>),
    isp: (<><rect x={22} y={14} width={56} height={76} rx={4} {...s} />{[0, 1, 2].map((r) => [0, 1].map((c) => <rect key={`${r}${c}`} x={33 + c * 22} y={26 + r * 18} width={12} height={10} {...fill} />))}<rect x={43} y={74} width={14} height={16} {...s} /></>),
    server: (<>{[0, 1, 2].map((i) => (<g key={i}><rect x={16} y={14 + i * 25} width={68} height={20} rx={4} {...s} /><circle cx={28} cy={24 + i * 25} r={3.5} {...fill} /><line x1={46} y1={24 + i * 25} x2={74} y2={24 + i * 25} {...s} /></g>))}</>),
    dns: (<><path d="M50 22 C38 14 22 14 12 18 V82 C22 78 38 78 50 86 C62 78 78 78 88 82 V18 C78 14 62 14 50 22 Z" {...s} /><line x1={50} y1={22} x2={50} y2={86} {...s} /><line x1={22} y1={34} x2={40} y2={36} {...s} /><line x1={22} y1={48} x2={40} y2={50} {...s} /><line x1={60} y1={36} x2={78} y2={34} {...s} /><line x1={60} y1={50} x2={78} y2={48} {...s} /></>),
    globe: (<><circle cx={50} cy={50} r={36} {...s} /><ellipse cx={50} cy={50} rx={16} ry={36} {...s} /><line x1={14} y1={50} x2={86} y2={50} {...s} /><path d="M20 32 H80 M20 68 H80" {...s} /></>),
    pc: (<><rect x={12} y={16} width={76} height={50} rx={5} {...s} /><line x1={50} y1={66} x2={50} y2={80} {...s} /><line x1={32} y1={84} x2={68} y2={84} {...s} /></>),
    cloud: (<path d="M28 76 H74 A16 16 0 0 0 72 44 A22 22 0 0 0 30 40 A18 18 0 0 0 28 76 Z" {...s} />),
    lock: (<><rect x={22} y={44} width={56} height={42} rx={7} {...s} /><path d="M34 44 V32 A16 16 0 0 1 66 32 V44" {...s} /><circle cx={50} cy={63} r={5} {...fill} /></>),
    wifi: (<><path d="M14 40 A52 52 0 0 1 86 40" {...s} /><path d="M26 54 A34 34 0 0 1 74 54" {...s} /><path d="M38 68 A16 16 0 0 1 62 68" {...s} /><circle cx={50} cy={80} r={5} {...fill} /></>),
    video: (<><rect x={10} y={22} width={80} height={56} rx={8} {...s} /><path d="M42 36 L62 50 L42 64 Z" {...fill} /></>),
    mail: (<><rect x={12} y={24} width={76} height={52} rx={6} {...s} /><path d="M14 28 L50 54 L86 28" {...s} /></>),
    game: (<><path d="M22 34 H78 A14 14 0 0 1 92 50 L88 70 A9 9 0 0 1 72 74 L64 64 H36 L28 74 A9 9 0 0 1 12 70 L8 50 A14 14 0 0 1 22 34 Z" {...s} /><line x1={28} y1={50} x2={40} y2={50} {...s} /><line x1={34} y1={44} x2={34} y2={56} {...s} /><circle cx={66} cy={46} r={3.5} {...fill} /><circle cx={74} cy={54} r={3.5} {...fill} /></>),
    apps: (<>{[0, 1].map((r) => [0, 1].map((c) => <rect key={`${r}${c}`} x={18 + c * 36} y={18 + r * 36} width={28} height={28} rx={7} {...s} />))}</>),
    terminal: (<><rect x={10} y={16} width={80} height={56} rx={5} {...s} /><path d="M24 34 L34 42 L24 50" {...s} /><line x1={40} y1={52} x2={56} y2={52} {...s} /><rect x={30} y={78} width={40} height={8} rx={2} {...s} /></>),
  };
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ overflow: "visible", filter: glow ? `drop-shadow(0 0 ${14 * glow}px ${color})` : undefined }}>
      {body[name]}
    </svg>
  );
};

// конверт-пакет с номером (или замком)
export const Envelope: React.FC<{ x: number; y: number; w?: number; n?: number | string; color?: string; o?: number; lock?: boolean }> = ({ x, y, w = 64, n, color = YELLOW, o = 1, lock }) => {
  const h = w * 0.68;
  return (
    <div style={{ position: "absolute", left: x - w / 2, top: y - h / 2, width: w, height: h, opacity: o, filter: `drop-shadow(0 0 10px ${color}88)` }}>
      <svg width={w} height={h} viewBox="0 0 100 68" style={{ position: "absolute", inset: 0 }}>
        <rect x={2} y={2} width={96} height={64} rx={8} fill={color} />
        <path d="M4 6 L50 38 L96 6" fill="none" stroke={NAVY} strokeWidth={4} strokeOpacity={0.45} />
      </svg>
      {n !== undefined ? (
        <div style={{ position: "absolute", right: -w * 0.18, bottom: -w * 0.18, minWidth: w * 0.42, height: w * 0.42, borderRadius: w, background: NAVY, border: `3px solid ${color}`, color: INK, fontFamily, fontWeight: 800, fontSize: w * 0.26, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px" }}>{n}</div>
      ) : null}
      {lock ? <div style={{ position: "absolute", right: -w * 0.2, bottom: -w * 0.24 }}><IconView name="lock" size={w * 0.5} color={TEAL} /></div> : null}
    </div>
  );
};

/* ---------- title: карточка главы ---------- */
const Title: React.FC<{ g: Extract<Gfx, { kind: "title" }> }> = ({ g }) => {
  const f = useCurrentFrame();
  const a = ramp(f, 0, 16);
  const b = ramp(f, 8, 26);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", fontFamily, textAlign: "center" }}>
      {g.kicker ? <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: 10, color: TEAL, opacity: a, marginBottom: 22 }}>{g.kicker.toUpperCase()}</div> : null}
      <div style={{ fontSize: 120, fontWeight: 900, color: INK, opacity: b, transform: `translateY(${(1 - b) * 24}px)`, maxWidth: 1600, lineHeight: 1.05 }}>{g.text}</div>
      <div style={{ marginTop: 34, width: 260 * b, height: 6, borderRadius: 3, background: YELLOW }} />
    </AbsoluteFill>
  );
};

/* ---------- label: плашка внизу слева ---------- */
const Label: React.FC<{ g: Extract<Gfx, { kind: "label" }> }> = ({ g }) => {
  const f = useCurrentFrame();
  const a = ramp(f, 0, 14);
  return (
    <div style={{ position: "absolute", left: 110, bottom: 110, fontFamily, opacity: a, transform: `translateX(${(1 - a) * -40}px)`, display: "flex", alignItems: "stretch" }}>
      <div style={{ width: 8, background: TEAL, borderRadius: 4, marginRight: 22 }} />
      <div style={{ background: "rgba(12,24,40,0.82)", padding: "18px 30px", borderRadius: 14 }}>
        <div style={{ fontSize: 54, fontWeight: 800, color: INK }}>{g.text}</div>
        {g.sub ? <div style={{ fontSize: 34, fontWeight: 600, color: TEAL, marginTop: 6 }}>{g.sub}</div> : null}
      </div>
    </div>
  );
};

/* ---------- chain: узлы появляются по очереди, стрелки дорисовываются, пакет бежит по цепочке ---------- */
const Chain: React.FC<{ g: Extract<Gfx, { kind: "chain" }>; len: number }> = ({ g, len }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = g.nodes.length;
  const build = Math.min(len * 0.75, n * 1.4 * fps); // всё построено к 75% сцены (не дольше 1,4 с на узел)
  const step = build / n;
  const size = Math.min(190, 1300 / n);
  const x0 = 1920 / 2 - ((n - 1) * Math.min(330, 1560 / Math.max(1, n - 1))) / 2;
  const dx = Math.min(330, 1560 / Math.max(1, n - 1));
  const y = 520;
  const xs = g.nodes.map((_, i) => x0 + i * dx);
  const longest = Math.max(...g.nodes.map((m) => m.label.length));
  // подпись не шире промежутка между узлами (казахские/русские слова длиннее английских)
  const label = Math.min(44, (300 / Math.max(6, longest)) * 1.6, (dx * 0.92) / (Math.max(4, longest) * 0.6));
  // пакет: идёт за стрелкой при постройке, потом бегает по всей цепочке
  const built = f >= build;
  const loopLen = Math.max(1, n - 1) * step * 0.7;
  const u = built ? ((f - build) % loopLen) / loopLen : Math.max(0, (f - step) / Math.max(1, build - step));
  const [px, py] = along(xs.map((x) => [x, y] as Pt), u);
  return (
    <AbsoluteFill>
      <Heading text={g.title} />
      {g.nodes.slice(1).map((_, i) => {
        const k = ramp(f, (i + 0.55) * step, (i + 1) * step, Easing.out(Easing.cubic));
        const a = xs[i] + size * 0.62, b = xs[i + 1] - size * 0.62;
        const e = a + (b - a) * k;
        return (
          <svg key={`a${i}`} width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
            <line x1={a} y1={y} x2={e} y2={y} stroke={DIM} strokeWidth={6} strokeLinecap="round" />
            <line x1={a} y1={y} x2={e} y2={y} stroke={TEAL} strokeWidth={6} strokeLinecap="round" strokeOpacity={k} />
            {k > 0.95 ? <path d={`M${b - 22} ${y - 16} L${b} ${y} L${b - 22} ${y + 16}`} fill="none" stroke={TEAL} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" /> : null}
          </svg>
        );
      })}
      {g.nodes.map((m, i) => {
        const s = spring({ frame: f - i * step, fps, config: { damping: 13, stiffness: 170 } });
        const now = !built && f >= i * step && f < (i + 1) * step ? 1 : 0;
        return (
          <div key={i} style={{ position: "absolute", left: xs[i] - size / 2, top: y - size / 2, width: size, height: size, transform: `scale(${s})` }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: size, background: "rgba(42,212,196,0.08)", border: `4px solid ${now ? YELLOW : TEAL}`, boxShadow: now ? `0 0 40px ${YELLOW}88` : `0 0 24px ${TEAL}44` }} />
            <div style={{ position: "absolute", inset: size * 0.2 }}><IconView name={m.icon ?? "server"} size={size * 0.6} color={now ? YELLOW : TEAL} /></div>
            <Txt x={size / 2} y={size + 44} size={label} weight={800}>{m.label}</Txt>
            {m.sub ? <Txt x={size / 2} y={size + 44 + label * 1.15} size={label * 0.66} color={TEAL} weight={600}>{m.sub}</Txt> : null}
          </div>
        );
      })}
      {g.packet === "spark" && f >= step && n > 1 ? (
        <div style={{ position: "absolute", left: px - 22, top: y - size * 0.62 - 56, width: 44, height: 44, borderRadius: 22, background: YELLOW, boxShadow: `0 0 30px 10px ${YELLOW}aa, 0 0 70px 20px ${YELLOW}55` }} />
      ) : g.packet !== false && g.packet !== "spark" && f >= step && n > 1 ? <Envelope x={px} y={y - size * 0.62 - 34} w={58} /> : null}
    </AbsoluteFill>
  );
};

/* ---------- packets: режем видео на пакеты → разные пути через роутеры → сборка по номерам, потерянный — заново ---------- */
const Packets: React.FC<{ g: Extract<Gfx, { kind: "packets" }>; len: number }> = ({ g, len }) => {
  const f = useCurrentFrame();
  const N = Math.max(3, Math.min(10, g.count ?? 6));
  const lost = g.lost ?? (N >= 4 ? 3 : 0); // номер потерянного пакета (1…N), 0 — без потерь
  const S: Pt = [330, 560];
  const E: Pt = [1420, 560];
  const routes: Pt[][] = [
    [S, [680, 300], [1060, 330], E],
    [S, [680, 560], [1060, 560], E],
    [S, [680, 820], [1060, 790], E],
  ];
  const routers: Pt[] = [routes[0][1], routes[0][2], routes[1][1], routes[1][2], routes[2][1], routes[2][2]];
  // фазы — доли длины сцены
  const tSplit = len * 0.14, tGo = len * 0.18, tArrive = len * 0.62, tResend = len * 0.66, tDone = len * 0.86;
  const split = ramp(f, len * 0.04, tSplit);
  // слоты сборки справа
  const slotW = Math.min(96, 420 / N);
  const slotX = (i: number) => 1650 - ((N - 1) * slotW) / 2 + i * slotW;
  const slotY = 760;
  // порядок отправки и маршрут каждого пакета: короткий путь у части «поздних» — придут вразнобой
  const plan = Array.from({ length: N }, (_, i) => {
    const r = [1, 0, 2][i % 3];
    const dep = tGo + (i * (tArrive - tGo) * 0.45) / N + (r === 1 ? (tArrive - tGo) * 0.12 : 0);
    const dur = (tArrive - tGo) * (r === 1 ? 0.38 : 0.55);
    return { r, dep, dur };
  });
  const envelope = g.envelope;
  return (
    <AbsoluteFill>
      <Heading text={g.title} />
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {routes.map((r, i) => <polyline key={i} points={poly(r)} fill="none" stroke={DIM} strokeWidth={5} strokeDasharray="2 14" strokeLinecap="round" />)}
      </svg>
      {routers.map(([x, y], i) => (
        <div key={i} style={{ position: "absolute", left: x - 46, top: y - 46, width: 92, height: 92, borderRadius: 92, background: NAVY, border: `3px solid ${TEAL}66`, padding: 14 }}>
          <IconView name="router" size={64} />
        </div>
      ))}
      {/* видео слева: распадается на пакеты */}
      <div style={{ position: "absolute", left: S[0] - 150, top: S[1] - 100, width: 200, height: 200, opacity: 1 - split, transform: `scale(${1 + split * 0.15})` }}>
        <IconView name="video" size={200} color={INK} />
      </div>
      <Txt x={S[0] - 50} y={S[1] + 150} size={36} color={TEAL} o={1 - split}>{g.videoLabel ?? "video"}</Txt>
      {/* телефон и слоты справа */}
      <div style={{ position: "absolute", left: 1650 - 90, top: 330, width: 180, height: 180 }}><IconView name="phone" size={180} color={INK} /></div>
      {Array.from({ length: N }, (_, i) => (
        <div key={i} style={{ position: "absolute", left: slotX(i) - slotW * 0.42, top: slotY - slotW * 0.3, width: slotW * 0.84, height: slotW * 0.6, borderRadius: 8, border: `3px dashed ${DIM}` }} />
      ))}
      {/* пакеты */}
      {plan.map((p, i) => {
        const num = i + 1;
        const isLost = num === lost;
        const grid: Pt = [S[0] - 110 + (i % 3) * 64, S[1] - 70 + Math.floor(i / 3) * 52];
        let x: number, y: number, o = 1, color = YELLOW;
        if (f < p.dep) {
          [x, y] = [interpolate(split, [0, 1], [S[0] - 50, grid[0]]), interpolate(split, [0, 1], [S[1], grid[1]])];
          o = split;
        } else {
          const u = (f - p.dep) / p.dur;
          if (isLost && u > 0.5) {
            [x, y] = along(routes[p.r], 0.5);
            const k = Math.min(1, (u - 0.5) * 6);
            color = RED;
            o = 1 - k;
          } else if (u < 1) [x, y] = along(routes[p.r], Easing.inOut(Easing.quad)(u));
          else {
            const k = ramp(f, p.dep + p.dur, p.dep + p.dur + 14, Easing.out(Easing.cubic));
            x = E[0] + (slotX(i) - E[0]) * k;
            y = E[1] + (slotY - E[1]) * k;
          }
        }
        return <Envelope key={i} x={x} y={y} w={slotW * 0.8} n={num} color={color} o={o} />;
      })}
      {/* потерянный — телефон просит снова, копия идёт коротким путём */}
      {lost ? (() => {
        const ask = ramp(f, tArrive, tArrive + 10);
        const u = (f - tResend) / ((tDone - tResend) * 0.7);
        const i = lost - 1;
        let x: number, y: number;
        if (u <= 0) [x, y] = S;
        else if (u < 1) [x, y] = along(routes[1], Easing.inOut(Easing.quad)(u));
        else {
          const k = ramp(f, tResend + (tDone - tResend) * 0.7, tResend + (tDone - tResend) * 0.7 + 14, Easing.out(Easing.cubic));
          x = E[0] + (slotX(i) - E[0]) * k;
          y = E[1] + (slotY - E[1]) * k;
        }
        return (
          <>
            {f >= tArrive && u < 1 ? <Txt x={slotX(i)} y={slotY + 70} size={30} color={RED} o={ask}>{`#${lost}?`}</Txt> : null}
            {f >= tResend ? <Envelope x={x} y={y} w={slotW * 0.8} n={lost} /> : null}
          </>
        );
      })() : null}
      {/* наклейка пакета крупно — в начале */}
      {envelope ? (() => {
        const a = ramp(f, tSplit * 0.6, tSplit) * (1 - ramp(f, tGo + len * 0.12, tGo + len * 0.16));
        return (
          <div style={{ position: "absolute", left: 640, top: 150, width: 640, opacity: a, transform: `translateY(${(1 - a) * 20}px)`, background: YELLOW, borderRadius: 18, padding: "26px 34px", fontFamily, color: NAVY, boxShadow: "0 20px 60px rgba(0,0,0,0.45)" }}>
            {[[envelope.fromLabel ?? "FROM", envelope.from], [envelope.toLabel ?? "TO", envelope.to], ["#", envelope.n]].map(([k, v]) => (
              <div key={k} style={{ display: "flex", fontSize: 40, fontWeight: 800, lineHeight: 1.5 }}>
                <span style={{ width: 220, opacity: 0.6 }}>{k}</span><span>{v}</span>
              </div>
            ))}
          </div>
        );
      })() : null}
    </AbsoluteFill>
  );
};

/* ---------- mesh: паутина; узел на пути гаснет — поток плавно уходит в обход ---------- */
const MESH: Pt[] = [
  [230, 560], [520, 330], [540, 780], [800, 520], [820, 230], [860, 860], [1080, 400], [1110, 700], [1340, 250], [1360, 560], [1380, 860], [1640, 380], [1660, 740], [1860, 560],
];
const EDGES: [number, number][] = [
  [0, 1], [0, 2], [0, 3], [1, 3], [1, 4], [2, 3], [2, 5], [3, 6], [3, 7], [4, 6], [4, 8], [5, 7], [5, 10], [6, 8], [6, 9], [7, 9], [7, 10], [8, 11], [9, 11], [9, 12], [10, 12], [11, 13], [12, 13],
];
const MAIN = [0, 3, 6, 9, 11, 13];
const ALT = [0, 2, 5, 10, 12, 13];
const FAIL = 9;
const Mesh: React.FC<{ g: Extract<Gfx, { kind: "mesh" }>; len: number }> = ({ g, len }) => {
  const f = useCurrentFrame();
  const tFail = len * (g.failAt ?? 0.4);
  const dead = ramp(f, tFail, tFail + 12);
  const swap = ramp(f, tFail + 6, tFail + 30);
  const pathPts = (ids: number[]) => ids.map((i) => MESH[i]);
  const onPath = (ids: number[], a: number, b: number) => ids.some((v, k) => k < ids.length - 1 && ((v === a && ids[k + 1] === b) || (v === b && ids[k + 1] === a)));
  const stream = (ids: number[], o: number) =>
    o > 0.01 ? Array.from({ length: 7 }, (_, k) => {
      const u = ((f / 75 + k / 7) % 1);
      const [x, y] = along(pathPts(ids), u);
      // на мёртвом пути пакеты за погасшим узлом исчезают — не «проходят сквозь» него
      return <Envelope key={k} x={x} y={y} w={44} o={o} />;
    }) : null;
  return (
    <AbsoluteFill>
      <Heading text={g.title} />
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {EDGES.map(([a, b], i) => {
          const touchesDead = a === FAIL || b === FAIL;
          const main = onPath(MAIN, a, b) ? 1 - swap : 0;
          const alt = onPath(ALT, a, b) ? swap : 0;
          const hot = Math.max(main, alt);
          return (
            <line key={i} x1={MESH[a][0]} y1={MESH[a][1]} x2={MESH[b][0]} y2={MESH[b][1]}
              stroke={hot > 0.02 ? TEAL : INK} strokeOpacity={touchesDead ? 0.28 * (1 - dead) + 0.06 : 0.22 + hot * 0.7} strokeWidth={4 + hot * 3} />
          );
        })}
      </svg>
      {stream(MAIN, 1 - swap)}
      {stream(ALT, swap)}
      {MESH.map(([x, y], i) => {
        const isDead = i === FAIL;
        const end = i === 0 || i === MESH.length - 1;
        const c = isDead ? (dead > 0 ? RED : TEAL) : end ? YELLOW : TEAL;
        const flash = isDead ? interpolate(f, [tFail, tFail + 4, tFail + 20], [0, 1, 0], clamp) : 0;
        const r = end ? 34 : 24;
        return (
          <div key={i} style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r * 2, background: isDead && dead ? `rgba(255,90,95,${0.25 * (1 - dead) + 0.08})` : NAVY, border: `4px solid ${c}`, opacity: isDead ? 1 - dead * 0.55 : 1, boxShadow: flash ? `0 0 ${60 * flash}px ${RED}` : end ? `0 0 26px ${YELLOW}66` : undefined }} />
        );
      })}
      {dead > 0 ? <Txt x={MESH[FAIL][0]} y={MESH[FAIL][1] - 1} size={46} color={RED} weight={900} o={dead}>×</Txt> : null}
    </AbsoluteFill>
  );
};

/* ---------- counter: число набегает до значения ---------- */
const Counter: React.FC<{ g: Extract<Gfx, { kind: "counter" }>; len: number }> = ({ g, len }) => {
  const f = useCurrentFrame();
  const k = ramp(f, 6, Math.min(len * 0.7, 75), Easing.out(Easing.cubic));
  const lab = ramp(f, 10, 26);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", fontFamily, textAlign: "center" }}>
      {(() => {
        // огромные числа: точная строка в конце (JS-числа теряют последние цифры) и авто-размер шрифта
        const s = `${g.prefix ?? ""}${g.exact && k > 0.985 ? g.exact : fmt(g.value * k).replace(/,/g, g.sep ?? ",")}${g.suffix ?? ""}`;
        const full = `${g.prefix ?? ""}${g.exact ?? fmt(g.value)}${g.suffix ?? ""}`;
        const size = Math.min(210, Math.floor(1780 / (full.length * 0.62)));
        return <div style={{ fontSize: size, fontWeight: 900, color: YELLOW, fontVariantNumeric: "tabular-nums", letterSpacing: size > 150 ? -4 : -1, textShadow: `0 0 60px ${YELLOW}55`, whiteSpace: "nowrap" }}>{s}</div>;
      })()}
      <div style={{ marginTop: 10, fontSize: 52, fontWeight: 700, color: INK, opacity: lab, maxWidth: 1400 }}>{g.label}</div>
    </AbsoluteFill>
  );
};


/* ---------- race: дорожки, объекты едут со своей скоростью (speed — доля дорожки за всю сцену; >1 — улетает) ---------- */
const RaceIcon: React.FC<{ kind?: string; color: string }> = ({ kind, color }) => {
  if (kind === "snail") return (
    <svg width={120} height={90} viewBox="0 0 120 90">
      <path d="M8 78 Q10 62 30 62 L96 62 Q112 62 114 78 Z" fill="#c9a77a" />
      <circle cx={62} cy={42} r={30} fill="#b5733c" stroke="#7a4a22" strokeWidth={5} />
      <path d="M62 42 m0 0 a8 8 0 1 1 8 -8 a16 16 0 1 1 -16 16 a22 22 0 1 1 22 -22" fill="none" stroke="#7a4a22" strokeWidth={4} />
      <path d="M100 64 L106 40 M108 64 L116 44" stroke="#c9a77a" strokeWidth={5} strokeLinecap="round" />
      <circle cx={106} cy={38} r={4} fill="#3a2a1a" /><circle cx={117} cy={42} r={4} fill="#3a2a1a" />
    </svg>);
  if (kind === "bolt") return (
    <svg width={110} height={90} viewBox="0 0 110 90"><path d="M60 4 L18 52 L48 52 L38 86 L92 32 L60 32 Z" fill={color} style={{ filter: `drop-shadow(0 0 14px ${color})` }} /></svg>);
  return (
    <svg width={90} height={90} viewBox="0 0 90 90">
      <circle cx={45} cy={45} r={30} fill={color} style={{ filter: `drop-shadow(0 0 18px ${color})` }} />
      <rect x={30} y={41} width={30} height={8} rx={4} fill={NAVY} />
    </svg>);
};
const Race: React.FC<{ g: Extract<Gfx, { kind: "race" }>; len: number }> = ({ g, len }) => {
  const f = useCurrentFrame();
  const n = g.lanes.length, top = g.title ? 300 : 230, gap = Math.min(250, 640 / n);
  const X0 = 520, X1 = 1760;
  return (
    <AbsoluteFill style={{ fontFamily }}>
      {g.title ? <div style={{ position: "absolute", top: 110, width: "100%", textAlign: "center", fontSize: 72, fontWeight: 900, color: INK, opacity: ramp(f, 0, 14) }}>{g.title}</div> : null}
      {g.lanes.map((l, i) => {
        const y = top + i * gap + gap / 2;
        const appear = ramp(f, 6 + i * 10, 20 + i * 10);
        const t = Math.max(0, (f - 20 - i * 10) / Math.max(1, len - 30));
        const x = X0 + (X1 - X0) * Math.min(1.15, l.speed * t);
        const col = l.color ?? (l.icon === "snail" ? "#c9a77a" : l.icon === "bolt" ? YELLOW : TEAL);
        return (
          <div key={i} style={{ opacity: appear }}>
            <div style={{ position: "absolute", left: 110, top: y - 50, width: 380 }}>
              <div style={{ fontSize: 50, fontWeight: 900, color: col }}>{l.label}</div>
              {l.sub ? <div style={{ fontSize: 34, fontWeight: 700, color: INK, opacity: 0.85 }}>{l.sub}</div> : null}
            </div>
            <div style={{ position: "absolute", left: X0, top: y + 40, width: X1 - X0, height: 6, borderRadius: 3, background: DIM }} />
            <div style={{ position: "absolute", left: X1, top: y - 50, width: 6, height: 96, background: DIM }} />
            <div style={{ position: "absolute", left: x - 55, top: y - 52 }}><RaceIcon kind={l.icon} color={col} /></div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};


/* ---------- cards: 1–3 карточки «крупная цифра + подпись», появляются по очереди ---------- */
const Cards: React.FC<{ g: Extract<Gfx, { kind: "cards" }>; len: number }> = ({ g }) => {
  const f = useCurrentFrame();
  const n = g.cards.length, w = n === 1 ? 1100 : n === 2 ? 760 : 520;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", fontFamily }}>
      {g.title ? <div style={{ position: "absolute", top: 150, fontSize: 64, fontWeight: 900, color: INK, opacity: ramp(f, 0, 14) }}>{g.title}</div> : null}
      <div style={{ display: "flex", gap: 60 }}>
        {g.cards.map((c, i) => {
          const a = ramp(f, 6 + i * 22, 24 + i * 22);
          const big = Math.min(150, Math.floor((w - 80) / (c.big.length * 0.6)));
          return (
            <div key={i} style={{ width: w, padding: "56px 40px", borderRadius: 32, background: "rgba(12,24,40,0.86)", border: `3px solid ${i === 0 ? YELLOW : TEAL}55`, textAlign: "center", opacity: a, transform: `translateY(${(1 - a) * 40}px)` }}>
              <div style={{ fontSize: big, fontWeight: 900, color: i === 0 ? YELLOW : TEAL, whiteSpace: "nowrap", letterSpacing: -2 }}>{c.big}</div>
              {c.sub ? <div style={{ fontSize: 42, fontWeight: 700, color: INK, marginTop: 18, lineHeight: 1.2 }}>{c.sub}</div> : null}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/* ---------- gauge: стрелочный прибор частоты — качается к «мало», потом к «много», возвращается в норму ---------- */
const Gauge: React.FC<{ g: Extract<Gfx, { kind: "gauge" }>; len: number }> = ({ g, len }) => {
  const f = useCurrentFrame();
  const t = f / Math.max(1, len);
  const dev = interpolate(t, [0, 0.15, 0.35, 0.5, 0.7, 0.85, 1], [0, 0, -1, -1, 1, 0.9, 0], clamp);
  const ang = dev * 55; // ±55° = ±1 Гц для наглядности
  const val = (g.value + dev * 0.8).toFixed(2).replace(".", g.dec ?? ".");
  const col = Math.abs(dev) > 0.5 ? "#ff6b5b" : TEAL;
  const cx = 960, cy = 700, r = 360;
  const arc = (a0: number, a1: number) => { const p = (a: number) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return `M${x0} ${y0} A${r} ${r} 0 0 1 ${x1} ${y1}`; };
  return (
    <AbsoluteFill style={{ fontFamily }}>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <path d={arc(-80, -30)} stroke="#ff6b5b" strokeWidth={26} fill="none" strokeLinecap="round" />
        <path d={arc(-22, 22)} stroke={TEAL} strokeWidth={26} fill="none" strokeLinecap="round" />
        <path d={arc(30, 80)} stroke="#ff6b5b" strokeWidth={26} fill="none" strokeLinecap="round" />
        <line x1={cx} y1={cy} x2={cx + (r - 50) * Math.sin((ang * Math.PI) / 180)} y2={cy - (r - 50) * Math.cos((ang * Math.PI) / 180)} stroke={INK} strokeWidth={12} strokeLinecap="round" />
        <circle cx={cx} cy={cy} r={26} fill={INK} />
      </svg>
      <div style={{ position: "absolute", left: 0, right: 0, top: 760, textAlign: "center" }}>
        <div style={{ fontSize: 130, fontWeight: 900, color: col, fontVariantNumeric: "tabular-nums" }}>{val} {g.unit}</div>
        <div style={{ fontSize: 46, fontWeight: 700, color: INK, opacity: 0.85 }}>{g.label}</div>
      </div>
      {g.low ? <div style={{ position: "absolute", left: 230, top: 470, width: 380, textAlign: "center", fontSize: 40, fontWeight: 800, color: "#ff6b5b", opacity: dev < -0.5 ? 1 : 0.35 }}>{g.low}</div> : null}
      {g.high ? <div style={{ position: "absolute", right: 230, top: 470, width: 380, textAlign: "center", fontSize: 40, fontWeight: 800, color: "#ff6b5b", opacity: dev > 0.5 ? 1 : 0.35 }}>{g.high}</div> : null}
    </AbsoluteFill>
  );
};

/* ---------- lookup: DNS — «имя?» летит к справочнику, назад приходит номер, имя превращается в номер ---------- */
const Lookup: React.FC<{ g: Extract<Gfx, { kind: "lookup" }>; len: number }> = ({ g, len }) => {
  const f = useCurrentFrame();
  const A: Pt = [420, 560], B: Pt = [1500, 560];
  const go = ramp(f, len * 0.12, len * 0.38);
  const back = ramp(f, len * 0.45, len * 0.7);
  const morph = ramp(f, len * 0.72, len * 0.82);
  const bubble = (x: number, y: number, text: string, color: string, o: number) => (
    <div style={{ position: "absolute", left: x - 260, top: y - 44, width: 520, textAlign: "center", opacity: o }}>
      <span style={{ display: "inline-block", background: color, color: NAVY, fontFamily, fontWeight: 800, fontSize: 44, padding: "12px 28px", borderRadius: 40 }}>{text}</span>
    </div>
  );
  return (
    <AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <line x1={A[0] + 120} y1={A[1]} x2={B[0] - 120} y2={B[1]} stroke={DIM} strokeWidth={5} strokeDasharray="2 14" strokeLinecap="round" />
      </svg>
      <div style={{ position: "absolute", left: A[0] - 100, top: A[1] - 100 }}><IconView name="phone" size={200} color={INK} /></div>
      <div style={{ position: "absolute", left: B[0] - 100, top: B[1] - 100 }}><IconView name="dns" size={200} /></div>
      <Txt x={A[0]} y={A[1] + 150} size={38} color={TEAL}>{g.aLabel ?? "your phone"}</Txt>
      <Txt x={B[0]} y={B[1] + 150} size={38} color={TEAL}>{g.bLabel ?? "DNS server"}</Txt>
      {go > 0 && back === 0 ? bubble(A[0] + (B[0] - A[0]) * go, A[1] - 170, `${g.name} ?`, INK, ramp(f, len * 0.12, len * 0.16) * (1 - ramp(f, len * 0.38, len * 0.42))) : null}
      {back > 0 ? bubble(B[0] + (A[0] - B[0]) * back, A[1] - 170, g.value, YELLOW, ramp(f, len * 0.45, len * 0.49)) : null}
      {/* итог сверху: имя → номер */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 120, textAlign: "center", fontFamily, fontSize: 72, fontWeight: 900 }}>
        <span style={{ color: INK, opacity: 1 - morph * 0.55 }}>{g.name}</span>
        <span style={{ color: TEAL, opacity: morph, margin: "0 30px" }}>→</span>
        <span style={{ color: YELLOW, opacity: morph }}>{g.value}</span>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- ping: свет идёт туда и обратно, таймер считает миллисекунды ---------- */
const Ping: React.FC<{ g: Extract<Gfx, { kind: "ping" }>; len: number }> = ({ g, len }) => {
  const f = useCurrentFrame();
  const A: Pt = [300, 640], B: Pt = [1620, 640];
  const t0 = len * 0.12, t1 = len * 0.72;
  const u = ramp(f, t0, t1, Easing.linear);
  const there = u < 0.5;
  const k = there ? u * 2 : 2 - u * 2;
  const arc = (k: number): Pt => [A[0] + (B[0] - A[0]) * k, A[1] - Math.sin(Math.PI * k) * 300];
  const [x, y] = arc(k);
  const trail = Array.from({ length: 41 }, (_, i) => arc(i / 40));
  const done = f >= t1;
  return (
    <AbsoluteFill>
      <Heading text={g.title} />
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <polyline points={poly(trail)} fill="none" stroke={DIM} strokeWidth={5} strokeDasharray="2 14" strokeLinecap="round" />
        {f >= t0 && !done ? <circle cx={x} cy={y} r={16} fill={YELLOW} style={{ filter: `drop-shadow(0 0 18px ${YELLOW})` }} /> : null}
      </svg>
      {[[A, g.a], [B, g.b]].map(([p, name], i) => (
        <React.Fragment key={i}>
          <div style={{ position: "absolute", left: (p as Pt)[0] - 22, top: (p as Pt)[1] - 22, width: 44, height: 44, borderRadius: 44, background: TEAL, boxShadow: `0 0 30px ${TEAL}` }} />
          <Txt x={(p as Pt)[0]} y={(p as Pt)[1] + 80} size={48} weight={800}>{name as string}</Txt>
        </React.Fragment>
      ))}
      <div style={{ position: "absolute", left: 0, right: 0, top: 760, textAlign: "center", fontFamily, fontWeight: 900, fontSize: 130, color: done ? YELLOW : INK, fontVariantNumeric: "tabular-nums" }}>
        {done ? "≈ " : ""}{Math.round(g.ms * u)} ms
      </div>
    </AbsoluteFill>
  );
};

/* ---------- letters: буквы летят по линии; на букве sent+1 связь рвётся ---------- */
const Letters: React.FC<{ g: Extract<Gfx, { kind: "letters" }>; len: number }> = ({ g, len }) => {
  const f = useCurrentFrame();
  const A: Pt = [330, 520], B: Pt = [1590, 520];
  const chars = g.text.split("");
  const per = (len * 0.6) / (g.sent + 1);
  const crash = per * (g.sent + 0.55) + len * 0.08;
  const broke = ramp(f, crash, crash + 8);
  const mid = (A[0] + B[0]) / 2;
  return (
    <AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <line x1={A[0] + 120} y1={A[1]} x2={mid - 30 * broke} y2={A[1]} stroke={broke ? RED : TEAL} strokeWidth={6} />
        <line x1={mid + 30 * broke} y1={A[1]} x2={B[0] - 120} y2={B[1]} stroke={broke ? RED : TEAL} strokeWidth={6} />
      </svg>
      {[[A, g.a], [B, g.b]].map(([p, name], i) => (
        <React.Fragment key={i}>
          <div style={{ position: "absolute", left: (p as Pt)[0] - 100, top: (p as Pt)[1] - 100 }}><IconView name="terminal" size={200} color={INK} /></div>
          <Txt x={(p as Pt)[0]} y={(p as Pt)[1] + 150} size={44} color={TEAL} weight={800}>{name as string}</Txt>
        </React.Fragment>
      ))}
      {/* что ушло: всё слово над отправителем; что дошло — над получателем */}
      <div style={{ position: "absolute", left: A[0] - 300, width: 600, top: 240, textAlign: "center", fontFamily, fontSize: 80, fontWeight: 900, letterSpacing: 10 }}>
        {chars.map((c, i) => <span key={i} style={{ color: i < g.sent ? INK : i === g.sent ? (broke ? RED : INK) : DIM }}>{c}</span>)}
      </div>
      <div style={{ position: "absolute", left: B[0] - 300, width: 600, top: 240, textAlign: "center", fontFamily, fontSize: 80, fontWeight: 900, letterSpacing: 10, color: YELLOW }}>
        {chars.slice(0, g.sent).map((c, i) => <span key={i} style={{ opacity: f > len * 0.08 + per * (i + 1) ? 1 : 0 }}>{c}</span>)}
      </div>
      {chars.slice(0, g.sent + 1).map((c, i) => {
        const t0 = len * 0.08 + per * i;
        const u = (f - t0) / per;
        if (u < 0 || (i < g.sent && u >= 1)) return null;
        const failing = i === g.sent;
        const k = failing ? Math.min(u, 0.5) : u;
        const fall = failing ? Math.max(0, f - crash) : 0;
        return <Txt key={i} x={A[0] + 120 + (B[0] - A[0] - 240) * k} y={A[1] - 60 + fall * fall * 0.25} size={70} weight={900} color={failing && broke ? RED : YELLOW} o={1 - ramp(f, crash + 8, crash + 26)}>{c}</Txt>;
      })}
      {broke ? <Txt x={mid} y={A[1] + 90} size={44} color={RED} weight={900} o={broke}>{g.crash ?? "CRASH"}</Txt> : null}
    </AbsoluteFill>
  );
};

/* ---------- roads: интернет — дороги, по ним едут разные виды «транспорта» (веб, почта, звонки…); снизу — шкала лет ---------- */
const Roads: React.FC<{ g: Extract<Gfx, { kind: "roads" }>; len: number }> = ({ g, len }) => {
  const f = useCurrentFrame();
  const lanes = [380, 520, 660];
  const roadIn = ramp(f, 0, 18);
  const note = ramp(f, len * 0.22, len * 0.22 + 14);
  const tl = ramp(f, len * 0.5, len * 0.5 + 20);
  const span = 2600;
  return (
    <AbsoluteFill>
      <Heading text={g.title} />
      {lanes.map((y, i) => (
        <div key={i} style={{ position: "absolute", left: 0, right: 0, top: y - 52, height: 104, background: "#132538", opacity: roadIn, borderTop: "3px solid rgba(42,212,196,0.25)", borderBottom: "3px solid rgba(42,212,196,0.25)" }}>
          <div style={{ position: "absolute", left: 0, right: 0, top: 50, height: 4, backgroundImage: "linear-gradient(90deg, rgba(238,244,248,0.35) 50%, transparent 50%)", backgroundSize: "60px 4px", backgroundPositionX: -f * 4 }} />
        </div>
      ))}
      {g.vehicles.map((v, i) => {
        const lane = lanes[i % lanes.length];
        const speed = 7 + (i % 3) * 2.2;
        const x = ((f * speed + i * (span / g.vehicles.length) * 1.37) % span) - 300;
        const c = v.hl ? YELLOW : TEAL;
        const glow = v.hl ? note : 0;
        return (
          <div key={i} style={{ position: "absolute", left: x, top: lane - 38, height: 76, display: "flex", alignItems: "center", gap: 14, padding: "0 26px 0 14px", borderRadius: 40, background: v.hl ? YELLOW : NAVY, border: `4px solid ${c}`, opacity: roadIn, boxShadow: glow ? `0 0 ${50 * glow}px ${YELLOW}` : undefined }}>
            <IconView name={v.icon ?? "globe"} size={52} color={v.hl ? NAVY : TEAL} />
            <span style={{ fontFamily, fontSize: 40, fontWeight: 800, color: v.hl ? NAVY : INK, whiteSpace: "nowrap" }}>{v.label}</span>
          </div>
        );
      })}
      {g.note ? (
        <div style={{ position: "absolute", left: 0, right: 0, top: 200, textAlign: "center", fontFamily, fontSize: 52, fontWeight: 800, color: INK, opacity: note, transform: `translateY(${(1 - note) * 14}px)` }}>{g.note}</div>
      ) : null}
      {g.timeline?.length ? (
        <div style={{ position: "absolute", left: 360, right: 360, top: 800, height: 200, opacity: tl, fontFamily }}>
          <div style={{ position: "absolute", left: 0, right: 0, top: 40, height: 6, borderRadius: 3, background: TEAL, transform: `scaleX(${tl})`, transformOrigin: "0 50%" }} />
          {g.timeline.map((t, i) => {
            const k = ramp(f, len * 0.5 + 10 + i * 24, len * 0.5 + 26 + i * 24);
            const left = g.timeline!.length > 1 ? (i / (g.timeline!.length - 1)) * 100 : 50;
            return (
              <div key={i} style={{ position: "absolute", left: `${left}%`, top: 0, transform: "translateX(-50%)", textAlign: "center", opacity: k }}>
                <div style={{ width: 34, height: 34, borderRadius: 34, background: i === g.timeline!.length - 1 ? YELLOW : TEAL, margin: "26px auto 12px", boxShadow: `0 0 20px ${TEAL}` }} />
                <div style={{ fontSize: 56, fontWeight: 900, color: i === g.timeline!.length - 1 ? YELLOW : INK }}>{t.year}</div>
                <div style={{ fontSize: 32, fontWeight: 600, color: TEAL, whiteSpace: "nowrap" }}>{t.label}</div>
              </div>
            );
          })}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

/* ---------- subscribe: кнопка подписки + колокольчик, рука-курсор жмёт по очереди ---------- */
const HAND = "M8,1.5 C9.1,1.5 10,2.4 10,3.5 L10,11 C10,11 10.5,10.6 11.5,10.6 C12.6,10.6 13.3,11.3 13.3,11.3 C13.6,10.6 14.3,10.2 15.2,10.2 C16.3,10.2 17,11 17,11 C17.3,10.5 17.9,10.1 18.8,10.1 C20,10.1 21,11 21,12.3 L21,18 C21,22.5 18.5,26 14,26 L12.5,26 C10,26 8.6,25 7.3,23.2 L3,16.8 C2.4,15.9 2.6,14.7 3.5,14.1 C4.4,13.5 5.5,13.8 6.1,14.6 L6,14.5 L6,3.5 C6,2.4 6.9,1.5 8,1.5 Z";
const BELL = "M12 2.5c-.8 0-1.4.6-1.4 1.4v.6C7.6 5.2 5.6 7.8 5.6 11v4.2L3.8 17.4v1h16.4v-1l-1.8-2.2V11c0-3.2-2-5.8-5-6.5v-.6c0-.8-.6-1.4-1.4-1.4zM9.6 19.6a2.4 2.4 0 0 0 4.8 0z";
const Subscribe: React.FC<{ g: Extract<Gfx, { kind: "subscribe" }>; len: number }> = ({ g, len }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: f, fps, config: { damping: 13, stiffness: 140 } });
  const c1 = Math.min(len * 0.32, 1.3 * fps), c2 = Math.min(len * 0.62, 2.6 * fps); // клик по кнопке, клик по колокольчику
  const subbed = f >= c1, rung = f >= c2;
  const press = (c: number) => 1 - 0.1 * Math.max(0, 1 - Math.abs(f - c) / 4);
  const cy = g.y ?? 860;
  // ширина кнопки — по самой длинной надписи (до и после нажатия), чтобы не прыгала и не переносилась
  const bw = Math.max(470, Math.round(Math.max(g.text.length * 34, g.done.length * 34 + 62) + 100));
  const total = bw + 28 + 112, bx = 960 - total / 2 + bw / 2, bellX = 960 + total / 2 - 56;
  // путь руки: снизу справа → кнопка → колокольчик → уходит вниз
  const hx = interpolate(f, [0, c1 - 4, c1 + 6, c2 - 4, c2 + 10, len], [1500, bx + 60, bx + 60, bellX + 10, bellX + 10, bellX + 220], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const hy = interpolate(f, [0, c1 - 4, c1 + 6, c2 - 4, c2 + 10, len], [1150, cy + 18, cy + 18, cy + 18, cy + 18, cy + 320], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const tap = (c: number) => Math.max(0, 1 - Math.abs(f - c) / 5);
  const ring = rung ? Math.sin((f - c2) * 1.4) * 22 * Math.max(0, 1 - (f - c2) / (1.2 * fps)) : 0;
  const wave = rung ? (f - c2) / (0.7 * fps) : 0;
  return (
    <div style={{ position: "absolute", inset: 0, fontFamily }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: cy - 60, height: 120, display: "flex", justifyContent: "center", alignItems: "center", gap: 28,
        transform: `translateY(${(1 - pop) * 160}px) scale(${0.85 + 0.15 * pop})`, opacity: Math.min(1, pop * 1.4) }}>
        {g.channel ? <div style={{ background: "rgba(12,24,40,0.85)", color: INK, fontSize: 40, fontWeight: 800, padding: "26px 34px", borderRadius: 60 }}>{g.channel}</div> : null}
        <div style={{ width: bw, height: 112, borderRadius: 56, display: "flex", alignItems: "center", justifyContent: "center", gap: 16,
          background: subbed ? "#3a3a3a" : "#e62117", color: "#fff", fontSize: 50, whiteSpace: "nowrap", fontWeight: 800, letterSpacing: 1,
          boxShadow: subbed ? "0 10px 30px rgba(0,0,0,0.45)" : "0 10px 40px rgba(230,33,23,0.55)", transform: `scale(${press(c1)})` }}>
          {subbed ? <svg width="46" height="46" viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg> : null}
          {subbed ? g.done : g.text}
        </div>
        <div style={{ position: "relative", width: 112, height: 112, borderRadius: 56, background: rung ? YELLOW : "rgba(12,24,40,0.85)", display: "flex", alignItems: "center", justifyContent: "center",
          transform: `scale(${press(c2)})`, boxShadow: rung ? "0 0 40px rgba(245,194,66,0.7)" : "0 10px 30px rgba(0,0,0,0.45)" }}>
          {rung && wave < 1 ? <div style={{ position: "absolute", inset: -40 * wave, borderRadius: "50%", border: `6px solid rgba(245,194,66,${1 - wave})` }} /> : null}
          <svg width="66" height="66" viewBox="0 0 24 24" style={{ transform: `rotate(${ring}deg)`, transformOrigin: "50% 15%" }}><path d={BELL} fill={rung ? NAVY : INK} /></svg>
        </div>
      </div>
      {[c1, c2].map((c, i) => tap(c) > 0 ? <div key={i} style={{ position: "absolute", left: hx - 50, top: hy - 50, width: 100, height: 100, borderRadius: 50, border: `5px solid rgba(255,255,255,${tap(c)})`, transform: `scale(${1.6 - tap(c) * 0.6})` }} /> : null)}
      <svg width="130" height="160" viewBox="0 0 24 28" style={{ position: "absolute", left: hx - 130 * (8 / 24), top: hy - 160 * (1.5 / 28), filter: "drop-shadow(0 8px 14px rgba(0,0,0,0.5))",
        transform: `scale(${1 - 0.12 * Math.max(tap(c1), tap(c2))})`, transformOrigin: "33% 5%", opacity: Math.min(1, pop * 1.4) }}>
        <path d={HAND} fill="#fff" stroke="#111" strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    </div>
  );
};

/* ---------- comment: вопрос зрителю + строка комментария, текст «печатается» ---------- */
const Comment: React.FC<{ g: Extract<Gfx, { kind: "comment" }>; len: number }> = ({ g, len }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: f, fps, config: { damping: 14, stiffness: 120 } });
  const hint = g.hint ?? "";
  const typed = Math.round(hint.length * ramp(f, 0.35 * len, Math.min(len * 0.8, 0.35 * len + hint.length * 2.2)));
  const caret = Math.floor(f / 15) % 2 === 0;
  return (
    <div style={{ position: "absolute", left: 160, right: 160, top: 120, fontFamily, transform: `translateY(${(1 - pop) * -120}px)`, opacity: Math.min(1, pop * 1.4) }}>
      <div style={{ background: "rgba(12,24,40,0.9)", borderRadius: 34, padding: "34px 46px", boxShadow: "0 18px 50px rgba(0,0,0,0.5)", border: `3px solid ${TEAL}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20, color: TEAL, fontSize: 38, fontWeight: 800, letterSpacing: 2, textTransform: "uppercase" }}>
          <svg width="56" height="56" viewBox="0 0 24 24"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill={TEAL} /><circle cx="8" cy="10.5" r="1.4" fill={NAVY} /><circle cx="12" cy="10.5" r="1.4" fill={NAVY} /><circle cx="16" cy="10.5" r="1.4" fill={NAVY} /></svg>
          {g.kicker ?? "Comments"}
        </div>
        <div style={{ color: INK, fontSize: 60, fontWeight: 800, lineHeight: 1.18, marginTop: 16 }}>{g.text}</div>
        {hint ? (
          <div style={{ marginTop: 24, borderBottom: `3px solid ${DIM}`, paddingBottom: 10, color: INK, fontSize: 42, fontWeight: 600, display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{ width: 54, height: 54, borderRadius: 27, background: YELLOW, flex: "none" }} />
            <span>{hint.slice(0, typed)}<span style={{ opacity: caret ? 1 : 0, color: TEAL }}>|</span></span>
          </div>
        ) : null}
      </div>
    </div>
  );
};

/* ---------- обёртка: панель-фон, вписывание сцены 1920×1080 в кадр, мягкое появление/исчезание ---------- */
export const GfxView: React.FC<{ g: Gfx }> = ({ g }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const len = g.to - g.from;
  const o = interpolate(f, [0, 10, len - 10, len], [0, 1, 1, 0], clamp);
  const k = Math.min(width / 1920, height / 1080);
  const body = (() => {
    switch (g.kind) {
      case "title": return <Title g={g} />;
      case "label": return <Label g={g} />;
      case "chain": return <Chain g={g} len={len} />;
      case "packets": return <Packets g={g} len={len} />;
      case "mesh": return <Mesh g={g} len={len} />;
      case "counter": return <Counter g={g} len={len} />;
      case "lookup": return <Lookup g={g} len={len} />;
      case "ping": return <Ping g={g} len={len} />;
      case "letters": return <Letters g={g} len={len} />;
      case "roads": return <Roads g={g} len={len} />;
      case "race": return <Race g={g} len={len} />;
      case "cards": return <Cards g={g} len={len} />;
      case "gauge": return <Gauge g={g} len={len} />;
      case "subscribe": return <Subscribe g={g} len={len} />;
      case "comment": return <Comment g={g} len={len} />;
    }
  })();
  return (
    <AbsoluteFill style={{ opacity: o }}>
      {g.panel ? <GfxPanel /> : null}
      <div style={{ position: "absolute", left: (width - 1920 * k) / 2, top: (height - 1080 * k) / 2, width: 1920, height: 1080, transform: `scale(${k})`, transformOrigin: "0 0" }}>
        {body}
      </div>
    </AbsoluteFill>
  );
};

// фон «чертежа»: тёмно-синий с мягким светом и тонкой сеткой
export const GfxPanel: React.FC = () => (
  <AbsoluteFill
    style={{
      backgroundColor: NAVY,
      backgroundImage: `radial-gradient(ellipse 70% 60% at 50% 45%, rgba(42,212,196,0.10), rgba(0,0,0,0) 70%),
        linear-gradient(rgba(238,244,248,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(238,244,248,0.045) 1px, transparent 1px)`,
      backgroundSize: "100% 100%, 60px 60px, 60px 60px",
    }}
  />
);
