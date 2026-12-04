import { randomBytes, timingSafeEqual } from "crypto";
import { drawIssue } from "./draw";
import type { EventRecord, EventView, Focus, NoticeKind, PublicEvent } from "./types";

export const uid = (bytes = 9) => randomBytes(bytes).toString("base64url");
export const newToken = () => uid(18);

export type Auth = { role: "organizer" | "participant"; pid: string | null };

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function authFor(ev: EventRecord, token: string | null): Auth | null {
  if (!token) return null;
  if (same(token, ev.organizer.token)) return { role: "organizer", pid: ev.organizer.participantId ?? null };
  const p = ev.participants.find((p) => same(token, p.token));
  return p ? { role: "participant", pid: p.id } : null;
}

/** Who did something: a participant id, or "organizer" for a host outside the draw. */
export const actorOf = (a: Auth) => a.pid ?? "organizer";

export function nameOf(ev: EventRecord, id: string) {
  if (id === "organizer") return ev.organizer.name;
  return ev.participants.find((p) => p.id === id)?.name ?? "Someone";
}

/** Everyone who gets community-board news. */
export function audience(ev: EventRecord): string[] {
  const ids = ev.participants.map((p) => p.id);
  if (!ev.organizer.participantId) ids.push("organizer");
  return ids;
}

/** Where host-only news goes. */
export const hostInbox = (ev: EventRecord) => ev.organizer.participantId ?? "organizer";

export function notify(ev: EventRecord, to: string, kind: NoticeKind, text: string) {
  ev.notices.push({ id: uid(), to, kind, text, createdAt: Date.now(), read: false });
  if (ev.notices.length > 600) ev.notices.splice(0, ev.notices.length - 600);
}

export const santaOf = (ev: EventRecord, pid: string) =>
  ev.draw ? Object.keys(ev.draw).find((g) => ev.draw![g] === pid) ?? null : null;

export function issueOf(ev: EventRecord) {
  return drawIssue(
    ev.participants.map((p) => p.id),
    ev.restrictions,
    ev.draw,
  );
}

export function publicView(ev: EventRecord): PublicEvent {
  return {
    id: ev.id,
    name: ev.name,
    image: ev.image,
    imageFocus: ev.imageFocus,
    date: ev.date,
    budget: ev.budget,
    organizerName: ev.organizer.name,
    count: ev.participants.length,
  };
}

export function viewFor(ev: EventRecord, auth: Auth): EventView {
  const isHost = auth.role === "organizer";
  const me = auth.pid ? ev.participants.find((p) => p.id === auth.pid) ?? null : null;
  const matchId = me && ev.draw ? ev.draw[me.id] : undefined;
  const match = matchId ? ev.participants.find((p) => p.id === matchId) : undefined;
  const actor = actorOf(auth);

  return {
    id: ev.id,
    createdAt: ev.createdAt,
    name: ev.name,
    image: ev.image,
    imageFocus: ev.imageFocus,
    date: ev.date,
    budget: ev.budget,
    description: ev.description,
    organizerName: ev.organizer.name,
    me: {
      role: auth.role,
      participantId: me?.id ?? null,
      name: me?.name ?? ev.organizer.name,
      email: me?.email ?? ev.organizer.email,
      avatar: me?.avatar,
      avatarFocus: me?.avatarFocus,
      revealed: me ? me.revealed : true,
    },
    participants: ev.participants.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      avatarFocus: p.avatarFocus,
      joined: p.claimed,
      isOrganizer: p.id === ev.organizer.participantId,
      ...(isHost ? { email: p.email, token: p.token, revealed: p.revealed } : {}),
    })),
    match: match ? { id: match.id, name: match.name, avatar: match.avatar, avatarFocus: match.avatarFocus } : null,
    wishes: ev.wishes,
    posts: ev.posts,
    notices: ev.notices.filter((n) => n.to === actor).slice(-60),
    host: isHost
      ? {
          token: ev.organizer.token,
          included: !!ev.organizer.participantId,
          restrictions: ev.restrictions,
          draw: ev.draw,
          drawIssue: issueOf(ev),
          undrawn: ev.participants.filter((p) => !ev.draw || !(p.id in ev.draw)).map((p) => p.id),
        }
      : null,
  };
}

// --- input checks -------------------------------------------------------

export class InputError extends Error {}

export function text(v: unknown, max: number, opts: { required?: string } = {}): string | undefined {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  if (!s && opts.required) throw new InputError(opts.required);
  return s || undefined;
}

export function email(v: unknown): string {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new InputError(`"${s || "(blank)"}" doesn't look like an email.`);
  return s;
}

const MAX_IMAGE = 1_400_000; // characters of a data URL, roughly 1MB
export function image(v: unknown): string | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  if (typeof v !== "string" || !v.startsWith("data:image/") || v.length > MAX_IMAGE)
    throw new InputError("That picture didn't work. Try a smaller one.");
  return v;
}

export function focus(v: unknown): Focus | undefined {
  if (!v || typeof v !== "object") return undefined;
  const { x, y, z } = v as Record<string, unknown>;
  const clamp = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 50);
  const zoom = typeof z === "number" && Number.isFinite(z) ? Math.min(3, Math.max(1, Math.round(z * 100) / 100)) : 1;
  return zoom > 1 ? { x: clamp(x), y: clamp(y), z: zoom } : { x: clamp(x), y: clamp(y) };
}

export function money(v: unknown): number | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(n) || n < 0) throw new InputError("Price should be a number.");
  return Math.round(n * 100) / 100;
}

export function day(v: unknown): string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new InputError("Pick a date for the exchange.");
  return v;
}

export function link(v: unknown): string | undefined {
  const s = text(v, 2000);
  if (!s) return undefined;
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error();
    return u.toString();
  } catch {
    throw new InputError("That link doesn't look right.");
  }
}

export function fail(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export const tokenFrom = (req: Request) => req.headers.get("x-santa-key");

/*
 * Lasting sign-in. The browser keeps each key in localStorage, but Safari wipes that after about
 * 7 days without a visit. A cookie set by the server (HttpOnly, so pages can't write it) isn't
 * wiped, so the server keeps a copy there and hands the key back when the page asks to restore it.
 */
const COOKIE_PREFIX = "santa_";
const YEAR = 60 * 60 * 24 * 365;

/** Every exchange key this browser's cookies hold, by exchange id. */
export function cookieKeys(req: Request): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const name = part.slice(0, eq).trim();
    if (name.startsWith(COOKIE_PREFIX)) out.set(name.slice(COOKIE_PREFIX.length), decodeURIComponent(part.slice(eq + 1).trim()));
  }
  return out;
}

export const cookieKey = (req: Request, id: string) => cookieKeys(req).get(id) ?? null;

/** A Set-Cookie value that keeps (or, with null, forgets) this browser's key for one exchange. */
export function keyCookie(req: Request, id: string, token: string | null) {
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  const value = token ? encodeURIComponent(token) : "";
  return `${COOKIE_PREFIX}${id}=${value}; Path=/; Max-Age=${token ? YEAR : 0}; HttpOnly; SameSite=Lax${secure}`;
}

/** The page asks the server to restore a forgotten key from the cookie. */
export const wantsRestore = (req: Request) => req.headers.get("x-santa-restore") === "1";
