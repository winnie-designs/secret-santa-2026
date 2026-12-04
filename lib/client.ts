"use client";

import type { EventView } from "./types";

const keyName = (id: string) => `santa:key:${id}`;
const LIST = "santa:events";

export type Remembered = { id: string; name: string; role: "organizer" | "participant" };

export const getKey = (id: string) => (typeof window === "undefined" ? null : localStorage.getItem(keyName(id)));
export const setKey = (id: string, key: string) => localStorage.setItem(keyName(id), key);
export const clearKey = (id: string) => localStorage.removeItem(keyName(id));

export function remember(entry: Remembered) {
  const list = rememberedEvents().filter((e) => e.id !== entry.id);
  localStorage.setItem(LIST, JSON.stringify([entry, ...list].slice(0, 20)));
}
export function forget(id: string) {
  localStorage.setItem(LIST, JSON.stringify(rememberedEvents().filter((e) => e.id !== id)));
}
export function rememberedEvents(): Remembered[] {
  try {
    return JSON.parse(localStorage.getItem(LIST) || "[]");
  } catch {
    return [];
  }
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function api<T>(
  url: string,
  opts: { body?: unknown; key?: string | null; method?: string; restore?: boolean } = {},
): Promise<T> {
  const res = await fetch(url, {
    method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
    headers: {
      ...(opts.body === undefined ? {} : { "content-type": "application/json" }),
      ...(opts.key ? { "x-santa-key": opts.key } : {}),
      // No key here: ask the server for the lasting copy it keeps in a cookie.
      ...(opts.restore ? { "x-santa-restore": "1" } : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fallback =
      res.status === 413
        ? "That’s too much to send at once. Try a smaller picture."
        : `Something went wrong (error ${res.status}). Try again.`;
    throw new ApiError(data.error || fallback, res.status);
  }
  return data as T;
}

export const act = (id: string, key: string, body: { type: string } & Record<string, unknown>) =>
  api<{ view: EventView }>(`/api/events/${id}/action`, { body, key }).then((r) => r.view);

/** Host only: deletes the exchange for everyone, and forgets it on this device. */
export async function deleteExchange(id: string, key: string) {
  await api(`/api/events/${id}`, { method: "DELETE", key });
  clearKey(id);
  forget(id);
}

export const origin = () => (typeof window === "undefined" ? "" : window.location.origin);
/** The link in the invite email: always opens "Make your profile", even on a device already signed in. */
export const inviteLink = (id: string) => `${origin()}/e/${id}?join`;
export const personalLink = (id: string, key: string) => `${origin()}/e/${id}?k=${key}`;

/** Opened from a home-screen icon rather than in the browser. */
export const isHomeScreenApp = () =>
  typeof window !== "undefined" &&
  ((navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches);

/**
 * iPhone and iPad Safari: Add to Home Screen saves whatever address is showing, and the home-screen
 * app can't see what Safari remembers. So there the private link stays in the address bar, and the
 * icon opens signed in.
 */
export const keepsLinkInAddress = () => {
  if (typeof window === "undefined" || isHomeScreenApp()) return false;
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
};

export const isLocalhost = () =>
  typeof window !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);

export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
