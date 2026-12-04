"use client";

import Link from "next/link";
import rough from "roughjs";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { shrinkImage } from "@/lib/image";
import { focusStyle } from "@/lib/picture";
import type { Focus } from "@/lib/types";
import { Icon } from "./Icon";

/* ------------------------------------------------------------------ */
/* Scribble: a hand-drawn outline that fits whatever box it sits in.   */
/* ------------------------------------------------------------------ */

const gen = rough.generator();

/** One pen weight for the circling and for card borders, so they match. */
export const PEN = 3.6;
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 2_000_000_000) + 1;
}

function roundedRect(x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, h / 2, w / 2));
  return `M${x + r},${y} L${x + w - r},${y} Q${x + w},${y} ${x + w},${y + r} L${x + w},${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h} L${x + r},${y + h} Q${x},${y + h} ${x},${y + h - r} L${x},${y + r} Q${x},${y} ${x + r},${y} Z`;
}

/**
 * A rounded box drawn like one pen stroke: each side is almost straight with one gentle outward bow,
 * the corners sit a touch off-square, and the pen runs a little past where it started.
 * Returns the filled shape and the pen line (which carries the small overlap at the end).
 */
/**
 * A circle drawn in one pen stroke: stays round (no egg), with a faint wobble, and the pen
 * runs a little past where it started, drifting just outside the first pass.
 */
function penCircle(cx: number, cy: number, rx: number, ry: number, seed: number) {
  const rand = seeded(seed);
  const start = rand() * Math.PI * 2;
  const overlap = 0.28 + rand() * 0.22; // how far past the start the pen carries on, in radians
  const sweep = Math.PI * 2 + overlap;
  // Faint wobble from a couple of slow waves, kept to about 1.5% so the outline still reads as round.
  const waves = [3, 5].map((k) => ({ k, amp: 0.006 + rand() * 0.006, phase: rand() * Math.PI * 2 }));
  const steps = 40;
  const pts: number[][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = start + sweep * t;
    let s = 1;
    for (const w of waves) s += w.amp * Math.sin(w.k * a + w.phase);
    // Over the last stretch the pen drifts slightly outward, so the end overlaps rather than retraces.
    const past = Math.max(0, (sweep * t - Math.PI * 2) / overlap);
    const out = past * 1.4;
    pts.push([cx + Math.cos(a) * (rx * s + out), cy + Math.sin(a) * (ry * s + out)]);
  }
  // Smooth curve through the points (Catmull-Rom as cubic Béziers).
  const f = (v: number) => v.toFixed(2);
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)},${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)},${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])},${f(p2[1])}`;
  }
  return d;
}

function penRect(x: number, y: number, w: number, h: number, r: number, seed: number) {
  r = Math.max(0, Math.min(r, h / 2, w / 2));
  const rand = seeded(seed);
  const j = (n: number) => (rand() - 0.5) * 2 * n;
  // Corners, nudged a little so the box isn't perfectly square.
  const c = [
    [x + j(0.8), y + j(0.8)],
    [x + w + j(0.8), y + j(0.8)],
    [x + w + j(0.8), y + h + j(0.8)],
    [x + j(0.8), y + h + j(0.8)],
  ];
  const f = (v: number) => v.toFixed(2);
  const pt = (p: number[]) => `${f(p[0])},${f(p[1])}`;
  const toward = (a: number[], b: number[], d: number) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len];
  };
  // Each side: from just after one corner to just before the next, with one soft outward bow.
  const sides = [0, 1, 2, 3].map((i) => {
    const a = c[i];
    const b = c[(i + 1) % 4];
    const s = toward(a, b, r);
    const e = toward(b, a, r);
    const len = Math.hypot(e[0] - s[0], e[1] - s[1]);
    const nx = (e[1] - s[1]) / (len || 1);
    const ny = -(e[0] - s[0]) / (len || 1);
    const bow = Math.min(1.6, len / 90) * (0.35 + rand() * 0.65);
    const at = (t: number, k: number) => [s[0] + (e[0] - s[0]) * t + nx * bow * k, s[1] + (e[1] - s[1]) * t + ny * bow * k];
    return { s, e, c1: at(0.3 + j(0.05), 1.33), c2: at(0.7 + j(0.05), 1.33) };
  });
  const sideD = (i: number) => ` C${pt(sides[i].c1)} ${pt(sides[i].c2)} ${pt(sides[i].e)}`;
  const cornerD = (i: number) => ` Q${pt(c[(i + 1) % 4])} ${pt(sides[(i + 1) % 4].s)}`;
  let outline = `M${pt(sides[0].s)}`;
  for (let i = 0; i < 4; i++) outline += sideD(i) + cornerD(i);
  // The pen: same path, but it carries on a little past the start and lifts off slightly outward.
  const s0 = sides[0].s;
  const tail = toward(s0, sides[0].e, 10 + rand() * 8);
  const lift = [tail[0], tail[1] - (0.8 + rand() * 0.8)];
  const mid = toward(s0, sides[0].e, 5);
  const pen = `M${f(s0[0])},${f(s0[1] + 0.5)}` + outline.slice(outline.indexOf(" C")) + ` Q${pt(mid)} ${pt(lift)}`;
  return { fill: outline + " Z", pen };
}

type Shape = "rounded" | "line" | "circle" | "underline" | "loop";

/** Small seeded random so each loop is different but stable between renders. */
function seeded(seed: number) {
  let t = seed;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function loopPoints(w: number, h: number, seed: number, pad: [number, number]): [number, number][] {
  const rand = seeded(seed);
  const cx = w / 2;
  const cy = h / 2;
  const rx = w / 2 + pad[0];
  const ry = h / 2 + pad[1];
  const start = -Math.PI * 0.6 + (rand() - 0.5) * 0.5;
  const turns = 1.14 + rand() * 0.06;
  const pts: [number, number][] = [];
  const n = 34;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = start + t * turns * Math.PI * 2;
    const grow = 0.97 + t * 0.08 + (rand() - 0.5) * 0.02;
    pts.push([cx + Math.cos(a) * rx * grow, cy + Math.sin(a) * ry * grow + t * 2.5]);
  }
  return pts;
}

export function Scribble({
  shape = "rounded",
  radius = 16,
  stroke = "var(--ink)",
  width = PEN,
  roughness = 1.2,
  bowing = 1,
  inset = 1.5,
  bump = 0,
  single = true,
  pad = [8, 5],
  hoverRedraw = false,
  draw = false,
  seed,
  fill,
}: {
  shape?: Shape;
  radius?: number;
  stroke?: string;
  width?: number;
  roughness?: number;
  bowing?: number;
  inset?: number;
  /** Change to redraw the line (used for a little wobble on hover). */
  bump?: number;
  single?: boolean;
  /** How far a loop reaches past the box, [x, y]. */
  pad?: [number, number];
  /** Draw a fresh loop each time the pointer comes back to the parent. */
  hoverRedraw?: boolean;
  /** Hidden until hovered, then drawn in like the pen (see .loop-path). */
  draw?: boolean;
  /** Fixed seed, so two scribbles can share exactly the same wobble. */
  seed?: number;
  /** Fill the shape with this colour (drawn as a solid, slightly uneven fill). */
  fill?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [hoverBump, setHoverBump] = useState(0);
  const autoSeed = hash(useId());
  const seedBase = seed ?? autoSeed;

  useIsoLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const measure = () => setSize({ w: parent.offsetWidth, h: parent.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(parent);
    const onEnter = () => setHoverBump((b) => b + 1);
    if (hoverRedraw) parent.addEventListener("mouseenter", onEnter);
    return () => {
      ro.disconnect();
      parent.removeEventListener("mouseenter", onEnter);
    };
  }, [hoverRedraw]);

  const paths = useMemo(() => {
    if (!size || size.w < 4 || size.h < 2) return [];
    const { w, h } = size;
    // Filled boxes (the red buttons): drawn like one pen stroke round the box, then filled in.
    if (fill && shape === "rounded") {
      const e = inset + 1;
      const r = penRect(e, e, w - e * 2, h - e * 2, radius, seedBase + (bump + hoverBump) * 7919);
      return [
        { d: r.fill, fill: "solid", stroke: "none", strokeWidth: 0 },
        { d: r.pen, fill: "none", stroke: "pen", strokeWidth: width * 0.75 },
      ];
    }
    // Circles (profile pictures and badges): one round pen stroke rather than the library's ellipse, which goes egg-shaped.
    if (shape === "circle")
      return [
        {
          d: penCircle(w / 2, h / 2, w / 2 - inset, h / 2 - inset, seedBase + (bump + hoverBump) * 7919),
          fill: "none",
          stroke: "pen",
          strokeWidth: width,
        },
      ];
    const opts = {
      roughness,
      bowing,
      stroke: "#000",
      strokeWidth: width,
      seed: seedBase + (bump + hoverBump) * 7919,
      disableMultiStroke: single,
      preserveVertices: false,
    };
    let d;
    if (shape === "line") d = gen.line(inset, h - inset, w - inset, h - inset - 0.5, opts);
    else if (shape === "underline") d = gen.line(4, h - 2, w - 4, h - 3, { ...opts, roughness: 0.8, bowing: 1.5 });
    else if (shape === "loop")
      d = gen.curve(loopPoints(w, h, opts.seed, pad), { ...opts, roughness: 0.7, bowing: 0.6, disableMultiStroke: true });
    else d = gen.path(roundedRect(inset, inset, w - inset * 2, h - inset * 2, radius), opts);
    const out = gen.toPaths(d);
    // Drawn-in marks: join the pen's separate pieces into one continuous line,
    // so the hover animation starts from one point instead of several at once.
    if (shape === "loop" || draw) for (const p of out) p.d = p.d.replace(/\s+M/g, " L");
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, shape, radius, width, roughness, bowing, inset, seedBase, bump, hoverBump, single, pad[0], pad[1], !!fill]);

  return (
    <svg ref={ref} className="scribble" width={size?.w ?? 0} height={size?.h ?? 0} aria-hidden="true">
      {paths.map((p, i) => (
        <path
          key={i}
          d={p.d}
          style={p.fill && p.fill !== "none" ? { fill: fill, stroke: "none" } : { stroke }}
          className={shape === "loop" || draw ? "loop-path" : undefined}
          pathLength={shape === "loop" || draw ? 1 : undefined}
          strokeWidth={p.strokeWidth}
          fill={p.fill && p.fill !== "none" ? fill : "none"}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

/**
 * The one hover effect in the app: a pen circling whatever it sits in.
 * Hidden until its parent is hovered, focused or switched on (see .loop-path in globals.css).
 */
/**
 * The hover mark, one rule site-wide: arrows and close X's get circled (light, with a finer black pen);
 * everything else gets a red underline drawn in by the pen.
 */
export function Loop({ pad = [8, 5], stroke, light }: { pad?: [number, number]; stroke?: string; light?: boolean }) {
  if (light) return <Scribble shape="loop" hoverRedraw pad={[pad[0] + 8, pad[1] + 6]} stroke={stroke ?? "var(--ink)"} width={PEN * 0.7} />;
  return <Scribble shape="underline" draw hoverRedraw stroke={stroke ?? "var(--red-muted)"} />;
}

/** Buttons: on hover the pen draws a black outline around them instead of a mark. */
function ButtonOutline() {
  return <Scribble radius={14} stroke="var(--ink)" roughness={1} draw hoverRedraw inset={1} />;
}

/** Icons drawn with the same pen as the outlines, so they wobble like everything else. */
const DRAWN: Record<string, string[]> = {
  pencil: ["M15.2 4.6 L19.4 8.8 L9 19.2 L4.2 19.8 L4.8 15 Z", "M13 6.8 L17.2 11", "M4.9 15.1 L8.9 19.1"],
  back: ["M19.4 12.3 C14.6 12 9.8 12.1 5 12.2", "M10.6 6.4 C8.8 8.4 6.9 10.3 4.8 12.2 C6.9 14 8.8 15.9 10.6 17.9"],
  caret: ["M6.5 9.6 C8.5 11.5 10.3 13.3 12 15 C13.8 13.2 15.6 11.4 17.5 9.5"],
  check: ["M5 12.6 C6.5 13.9 7.8 15.3 9 16.8 C11.9 12.7 15 8.9 18.8 5.6"],
};

export function DrawnIcon({ name, size = 22, width = 2 }: { name: keyof typeof DRAWN; size?: number; width?: number }) {
  const seed = hash(useId());
  const paths = useMemo(
    () =>
      DRAWN[name].flatMap((d) =>
        gen.toPaths(gen.path(d, { roughness: 0.55, bowing: 0.4, stroke: "#000", strokeWidth: width, seed, disableMultiStroke: true })),
      ),
    [name, width, seed],
  );
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="drawn-icon">
      {paths.map((p, i) => (
        <path key={i} d={p.d} stroke="currentColor" strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

/**
 * A little burst of hand-drawn red lines, drawn from Winnie's sketch: a dash off each side,
 * then a fan underneath (long outer lines, short ticks, one long line straight down).
 * "below" is the sketch as drawn; "around" adds the fan, flipped, over the top too.
 * Two frames: the short lines jump longer while the long ones jump shorter, then back.
 * With onHover, it only shows while the nearest .shine-hover parent is hovered.
 */
type Ray = { ax: "l" | "c" | "r"; ay: "t" | "m" | "b"; x0: number; y0: number; x1: number; y1: number };
// Measured off the sketch, in its own units, from the nearest edge of the text ("l"/"r"/"t"/"b") or its middle ("c"/"m").
const SIDE_RAYS: Ray[] = [
  { ax: "l", ay: "m", x0: -150, y0: 25, x1: -235, y1: 27 },
  { ax: "r", ay: "m", x0: 140, y0: 12, x1: 215, y1: 10 },
];
const FAN_RAYS: Ray[] = [
  { ax: "l", ay: "b", x0: -70, y0: 85, x1: -230, y1: 200 },
  { ax: "c", ay: "b", x0: -140, y0: 125, x1: -147, y1: 165 },
  { ax: "c", ay: "b", x0: 4, y0: 110, x1: 4, y1: 270 },
  { ax: "c", ay: "b", x0: 160, y0: 100, x1: 210, y1: 160 },
  { ax: "r", ay: "b", x0: 75, y0: 55, x1: 290, y1: 205 },
];
const flip = (r: Ray): Ray => ({ ax: r.ax === "l" ? "r" : r.ax === "r" ? "l" : "c", ay: "t", x0: -r.x0, y0: -r.y0, x1: -r.x1, y1: -r.y1 });

export function Shine({
  spread = "below",
  onHover,
  scale = 0.1,
  width = 2.2,
  seed = 11,
}: {
  spread?: "below" | "around";
  onHover?: boolean;
  /** Pixels per unit of the sketch. */
  scale?: number;
  width?: number;
  seed?: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const M = Math.ceil(300 * scale + 8);

  useIsoLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const measure = () => setSize({ w: parent.offsetWidth, h: parent.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(parent);
    return () => ro.disconnect();
  }, []);

  const rays = useMemo(() => {
    if (!size) return [];
    const { w, h } = size;
    const X = { l: M, c: M + w / 2, r: M + w };
    const Y = { t: M, m: M + h / 2, b: M + h };
    const list = spread === "around" ? [...SIDE_RAYS, ...FAN_RAYS, ...FAN_RAYS.map(flip)] : [...SIDE_RAYS, ...FAN_RAYS];
    return list.map((r, i) => {
      const x0 = X[r.ax] + r.x0 * scale;
      const y0 = Y[r.ay] + r.y0 * scale;
      const x1 = X[r.ax] + r.x1 * scale;
      const y1 = Y[r.ay] + r.y1 * scale;
      const d = gen.toPaths(
        gen.line(x0, y0, x1, y1, {
          roughness: 0.7,
          bowing: 1.5,
          stroke: "#000",
          strokeWidth: width,
          seed: seed + i * 31,
          disableMultiStroke: true,
        }),
      )[0]?.d;
      const isLong = Math.hypot(r.x1 - r.x0, r.y1 - r.y0) > 120;
      return { d, x0, y0, isLong };
    });
  }, [size, spread, scale, width, seed, M]);

  return (
    <svg
      ref={ref}
      className={`shine${onHover ? " on-hover" : ""}`}
      width={size ? size.w + M * 2 : 0}
      height={size ? size.h + M * 2 : 0}
      style={{ left: -M, top: -M }}
      aria-hidden="true"
    >
      {rays.map((r, i) => (
        <g key={i} className={r.isLong ? "shine-shrink" : "shine-grow"} style={{ transformOrigin: `${r.x0}px ${r.y0}px` }}>
          <path d={r.d} fill="none" strokeWidth={width} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </svg>
  );
}

export function BackButton({
  onClick,
  href,
  className = "",
  children = "Back",
}: {
  onClick?: () => void;
  href?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  if (href)
    return (
      <Link href={href} className={`quiet back-btn ${className}`}>
        {/* Only the arrow gets circled on these. */}
        <span className="loop-target">
          <DrawnIcon name="back" size={20} />
          <Loop pad={[-2, -2]} light />
        </span>
        <span>{children}</span>
      </Link>
    );
  return (
    <button type="button" className={`quiet back-btn ${className}`} onClick={onClick}>
      <span className="loop-target">
        <DrawnIcon name="back" size={20} />
        <Loop pad={[-2, -2]} light />
      </span>
      <span>{children}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "red";
  size?: "md" | "sm" | "lg";
  icon?: string;
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function Button({ variant = "primary", size = "md", icon, children, className = "", ...rest }: BtnProps) {
  return (
    <button type="button" className={`btn btn-${variant} ${size === "sm" ? "btn-sm" : size === "lg" ? "btn-lg" : ""} ${className}`} {...rest}>
      {variant === "red" && <Scribble radius={14} stroke="var(--red-muted)" fill="var(--red-muted)" roughness={0.9} inset={2} />}
      <ButtonOutline />
      <span className="btn-label">{children}</span>
    </button>
  );
}

export function LinkButton({
  href,
  variant = "primary",
  size = "md",
  icon,
  onClick,
  children,
}: {
  href: string;
  variant?: "primary" | "ghost";
  size?: "md" | "sm";
  icon?: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  const inner = (
    <>
      <ButtonOutline />
      <span className="btn-label">{children}</span>
    </>
  );
  const props = { className: `btn btn-${variant} ${size === "sm" ? "btn-sm" : ""}`, onClick };
  return href.startsWith("/") ? (
    <Link href={href} {...props}>
      {inner}
    </Link>
  ) : (
    <a href={href} {...props}>
      {inner}
    </a>
  );
}

/** Icon-only link (for mailto and the like). */
export function IconLink({ icon, label, href, size = 20 }: { icon: string; label: string; href: string; size?: number }) {
  return (
    <a className="icon-btn" href={href} aria-label={label} title={label}>
      <Loop pad={[-1, -3]} />
      <Icon name={icon} size={size} />
    </a>
  );
}

/** Low-key text button. */
export function Quiet({
  icon,
  children,
  danger,
  circleIcon,
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: string;
  danger?: boolean;
  /** On hover, circle the icon instead of underlining the words. */
  circleIcon?: boolean;
}) {
  return (
    <button type="button" className={`quiet ${danger ? "danger" : ""} ${circleIcon ? "quiet-circled" : ""} ${className}`} {...rest}>
      {icon &&
        (circleIcon ? (
          <span className="loop-target">
            <Icon name={icon} size={16} />
            <Loop pad={[-3, -3]} light />
          </span>
        ) : (
          <Icon name={icon} size={16} />
        ))}
      <span>{children}</span>
      {!circleIcon && <Loop pad={[7, 4]} />}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  size = 20,
  circle,
  redHover,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: string;
  label: string;
  size?: number;
  /** Circle the icon in this colour on hover, instead of underlining it. */
  circle?: string;
  /** No pen mark on hover: the icon just turns red. */
  redHover?: boolean;
}) {
  return (
    <button type="button" className={`icon-btn ${redHover ? "red-hover" : ""}`} aria-label={label} title={label} {...rest}>
      {!redHover && <Loop pad={[-1, -3]} light={icon === "x" || !!circle} stroke={circle} />}
      <Icon name={icon} size={size} />
    </button>
  );
}

export function Chip({ active, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button type="button" className="chip" aria-pressed={!!active} {...rest}>
      <Loop pad={[5, 3]} />
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Form fields                                                         */
/* ------------------------------------------------------------------ */

function FieldShell({
  label,
  optional,
  hint,
  error,
  children,
}: {
  label?: string;
  optional?: boolean;
  hint?: React.ReactNode;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <label className="field">
      {label && (
        <span className="field-label">
          {label}
          {optional && <em>optional</em>}
        </span>
      )}
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  optional?: boolean;
  hint?: React.ReactNode;
  error?: string | null;
  prefix?: string;
};

export function Field({ label, optional, hint, error, prefix, className = "", ...rest }: InputProps) {
  return (
    <FieldShell label={label} optional={optional} hint={hint} error={error}>
      <span className="field-control">
        {prefix && <span className="prefix">{prefix}</span>}
        <input className={`input ${className}`} {...rest} />
        <Scribble shape="line" stroke={error ? "var(--red-ink)" : "var(--ink)"} roughness={1.1} single />
      </span>
    </FieldShell>
  );
}

export function TextArea({
  label,
  optional,
  hint,
  error,
  ...rest
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; optional?: boolean; hint?: React.ReactNode; error?: string | null }) {
  return (
    <FieldShell label={label} optional={optional} hint={hint} error={error}>
      <span className="field-control">
        <textarea className="input" {...rest} />
        <Scribble radius={14} stroke="var(--ink)" roughness={1} />
      </span>
    </FieldShell>
  );
}

/** A hand-drawn dropdown: the pen circles the choice, and the menu is an outlined card. */
export function Dropdown<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function close() {
    setOpen(false);
    wrap.current?.querySelector<HTMLElement>(".dropdown-trigger")?.focus();
  }

  function onKey(e: React.KeyboardEvent) {
    if (!open) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const items = Array.from(list.current?.querySelectorAll<HTMLElement>("[role=option]") ?? []);
      const at = items.indexOf(document.activeElement as HTMLElement);
      items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    }
  }

  return (
    <div className="dropdown" ref={wrap} onKeyDown={onKey}>
      <button
        type="button"
        className="dropdown-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current.label}`}
        onClick={() => setOpen((o) => !o)}
      >
        <Loop pad={[4, 3]} />
        <span>{current.label}</span>
        <DrawnIcon name="caret" size={18} />
      </button>
      {open && (
        <>
          <div className="dropdown-menu" role="listbox" aria-label={label} ref={list}>
            <Scribble radius={16} />
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={o.value === value}
                className="dropdown-option"
                onClick={() => {
                  onChange(o.value);
                  close();
                }}
              >
                <Loop pad={[-6, -5]} />
                <span>{o.label}</span>
                {o.value === value && <DrawnIcon name="check" size={16} />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** A "…" button that opens a small outlined menu of actions (edit, delete). */
export function ActionMenu({
  label,
  items,
}: {
  label: string;
  items: { label: string; icon?: string; danger?: boolean; onSelect: () => void }[];
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    list.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function close() {
    setOpen(false);
    wrap.current?.querySelector<HTMLElement>(".icon-btn")?.focus();
  }

  function onKey(e: React.KeyboardEvent) {
    if (!open) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const all = Array.from(list.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
      const at = all.indexOf(document.activeElement as HTMLElement);
      all[(at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
    }
  }

  return (
    <div className="dropdown" ref={wrap} onKeyDown={onKey}>
      <IconButton icon="dots" label={label} redHover aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} />
      {open && (
        <div className="dropdown-menu action-menu" role="menu" aria-label={label} ref={list}>
          <Scribble radius={16} />
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              className={`dropdown-option ${it.danger ? "danger" : ""}`}
              onClick={() => {
                setOpen(false);
                it.onSelect();
              }}
            >
              <span>{it.label}</span>
              {/* Only the icon gets circled, like the back button. */}
              {it.icon && (
                <span className="loop-target">
                  <Icon name={it.icon} size={17} />
                  <Loop pad={[-2, -2]} light stroke={it.danger ? "var(--red-ink)" : undefined} />
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="check-box">
        <Scribble radius={6} roughness={1.4} />
        <span className="tick">
          <Icon name="check" size={18} />
        </span>
      </span>
      <span>{children}</span>
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                            */
/* ------------------------------------------------------------------ */

/** A box with a soft hand-drawn outline. */
export function Sketch({
  as: Tag = "div",
  className = "",
  stroke = "var(--ink)",
  radius = 20,
  children,
  ...rest
}: React.HTMLAttributes<HTMLElement> & { as?: "div" | "section" | "aside" | "article" | "li"; stroke?: string; radius?: number }) {
  return (
    <Tag className={className} style={{ position: "relative" }} {...rest}>
      <Scribble radius={radius} stroke={stroke} roughness={1} />
      {children}
    </Tag>
  );
}

const tints = ["#fde4de", "#f8eedb", "#e7f0e5", "#ede8f5", "#fbe8ee", "#e5eef4"];

export function Avatar({ name, src, focus, size = 36 }: { name: string; src?: string; focus?: Focus; size?: number }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("");
  const tint = tints[hash(name) % tints.length];
  return (
    <span className="avatar" style={{ width: size, height: size }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <span className="avatar-pic">
          <img src={src} alt="" style={focusStyle(focus)} />
        </span>
      ) : (
        <span className="initials" style={{ background: tint, fontSize: size * 0.4 }}>
          {initials || "?"}
        </span>
      )}
      <Scribble shape="circle" roughness={1.2} inset={0.5} width={PEN * 0.65} />
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  sub,
  wide,
  onBack,
  centered,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sub?: React.ReactNode;
  wide?: boolean;
  /** Sits in the middle of the screen instead of near the top. */
  centered?: boolean;
  /** Shows a back button in place of the close mark. */
  onBack?: () => void;
  children: React.ReactNode;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  // The latest onClose, kept in a ref: callers pass a new function on every render (the dashboard
  // refreshes every few seconds), and that must not count as the popup opening again.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  // Only when the popup opens: listen for Escape, lock the page's scroll, and put the cursor in the first box.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // With a popup on top of another, only the top one closes.
      const overlays = document.querySelectorAll(".overlay");
      if (overlays[overlays.length - 1] === sheet.current?.parentElement) closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!wide) {
      const first = sheet.current?.querySelector<HTMLElement>('input:not([type="checkbox"]):not([type="file"]), textarea');
      first?.focus({ preventScroll: true });
    }
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, wide]);

  if (!open) return null;
  return (
    <>
      <div className={`overlay ${centered ? "overlay-center" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div className={`sheet ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} ref={sheet}>
          <Scribble radius={22} stroke="var(--ink)" roughness={1.1} />
          {onBack ? (
            <div className="sheet-back">
              <BackButton onClick={onBack} />
            </div>
          ) : (
            <span className="sheet-close">
              <IconButton icon="x" label="Close" onClick={onClose} />
            </span>
          )}
          <h2>{title}</h2>
          {sub && <p className="ink-2">{sub}</p>}
          <div style={{ marginTop: 20 }}>{children}</div>
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Image picker                                                        */
/* ------------------------------------------------------------------ */

export function ImagePicker({
  value,
  onChange,
  label = "Add a picture",
  round,
  height = 180,
  max = 900,
  aspect,
  focus,
  onFocusChange,
  zoomable = true,
}: {
  value?: string;
  onChange: (v: string | undefined) => void;
  label?: string;
  round?: boolean;
  height?: number;
  max?: number;
  /** Width / height of the frame, matching where the picture is shown. */
  aspect?: number;
  /** Which part of the picture stays in view; drag the picture (and use the zoom slider) to change it. */
  focus?: Focus;
  onFocusChange?: (f: Focus) => void;
  /** Show the zoom slider (and + / − keys). Off: the picture can only be dragged. */
  zoomable?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; fx: number; fy: number; ow: number; oh: number; moved: boolean } | null>(null);
  const wasDrag = useRef(false);
  const movable = !!value && !!onFocusChange;
  const f = focus ?? { x: 50, y: 50 };
  const zoom = f.z ?? 1;

  async function pick(file?: File) {
    if (!file) return;
    setError(null);
    try {
      onChange(await shrinkImage(file, max));
      onFocusChange?.({ x: 50, y: 50 });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  /** How far the picture (zoomed) spills past the frame, in pixels, on each side combined. */
  function spill() {
    const el = img.current;
    const box = el?.parentElement;
    if (!el || !box || !el.naturalWidth) return { ow: 0, oh: 0 };
    const scale = Math.max(box.clientWidth / el.naturalWidth, box.clientHeight / el.naturalHeight) * zoom;
    return { ow: el.naturalWidth * scale - box.clientWidth, oh: el.naturalHeight * scale - box.clientHeight };
  }
  const setZoom = (z: number) => onFocusChange?.({ ...f, z: Math.round(Math.min(3, Math.max(1, z)) * 100) / 100 });
  const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)));

  return (
    <div className="stack" style={{ gap: 8, justifyItems: round ? "center" : "stretch" }}>
      <button
        type="button"
        className={`picker ${round ? "round" : ""} ${value ? "has-pic" : ""} ${movable ? "movable" : ""} ${dragging ? "dragging" : ""}`}
        style={{
          height: aspect ? undefined : height,
          aspectRatio: aspect,
          width: round ? height : aspect ? "min(100%, 340px)" : "100%",
        }}
        onPointerDown={(e) => {
          if (!movable || e.button !== 0) return;
          drag.current = { x: e.clientX, y: e.clientY, fx: f.x, fy: f.y, moved: false, ...spill() };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (!d.moved && Math.hypot(dx, dy) < 4) return;
          d.moved = true;
          setDragging(true);
          onFocusChange!({ ...f, x: d.ow > 0 ? clamp(d.fx - (dx / d.ow) * 100) : 50, y: d.oh > 0 ? clamp(d.fy - (dy / d.oh) * 100) : 50 });
        }}
        onPointerUp={() => {
          wasDrag.current = !!drag.current?.moved;
          drag.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
        }}
        onClick={() => {
          if (wasDrag.current) {
            wasDrag.current = false;
            return;
          }
          input.current?.click();
        }}
        onKeyDown={(e) => {
          if (!movable) return;
          if (zoomable && (e.key === "+" || e.key === "=" || e.key === "-")) {
            e.preventDefault();
            setZoom(zoom + (e.key === "-" ? -0.1 : 0.1));
            return;
          }
          const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
          if (!step) return;
          e.preventDefault();
          onFocusChange!({ ...f, x: clamp(f.x + step[0]), y: clamp(f.y + step[1]) });
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files?.[0]);
        }}
        aria-label={
          value
            ? movable
              ? `Change picture, or use the arrow keys to move it${zoomable ? " and + or − to zoom" : ""}`
              : "Change picture"
            : label
        }
      >
        <Scribble shape={round ? "circle" : "rounded"} radius={16} stroke="var(--faint)" roughness={1.6} />
        <span className="picker-inner">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img ref={img} src={value} alt="" draggable={false} style={focusStyle(f)} />
          ) : (
            <span style={{ display: "grid", justifyItems: "center", gap: 6, padding: 12, textAlign: "center" }}>
              <Icon name="image" size={24} />
              <span className="picker-label">
                {label}
                {!round && <Loop pad={[9, 5]} />}
              </span>
            </span>
          )}
        </span>
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      {movable && zoomable && (
        <label className="zoom-row">
          <span className="small muted">Zoom</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label="Zoom the picture"
          />
        </label>
      )}
      {value && (
        <div className="row" style={{ justifyContent: round ? "center" : "flex-start", gap: 14, flexWrap: "wrap" }}>
          {movable && (
            <span className="small muted" style={round ? { textAlign: "center" } : undefined}>
              {zoomable ? "Drag the picture to choose what shows, and zoom in to fit it." : "Drag the picture to adjust"}
            </span>
          )}
          <Quiet onClick={() => input.current?.click()}>Change</Quiet>
          <Quiet danger onClick={() => onChange(undefined)}>
            Remove
          </Quiet>
        </div>
      )}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

type Toast = { id: number; text: string };
const ToastCtx = createContext<(text: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            <Scribble radius={16} stroke="var(--ink)" />
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** Site logo: the hat drawing next to the name. Links home. */
export function Logo() {
  return (
    <Link href="/" className="logo" aria-label="secret santeddy, home">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/art/pup.png" alt="" />
      <span className="display">secret santeddy</span>
    </Link>
  );
}

/** Lights strip (the animated string-lights drawing). */
export function Lights({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/art/lights.webp" alt="" className={className} style={style} />;
}

/** The three friends, each its own picture so they can tilt their heads in turn (see .friend in globals.css). */
const FRIENDS = [
  { src: "/art/friend-1.png", width: 199 },
  { src: "/art/friend-2.png", width: 150 },
  { src: "/art/friend-3.png", width: 151 },
];
export function Friends({ className = "" }: { className?: string }) {
  const total = FRIENDS.reduce((sum, f) => sum + f.width, 0);
  return (
    <span className={`friends-group ${className}`} role="img" aria-label="Three little friends in Santa hats and antlers">
      {FRIENDS.map((f) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={f.src} src={f.src} alt="" className="friend" style={{ width: `${(f.width / total) * 100}%` }} />
      ))}
    </span>
  );
}
