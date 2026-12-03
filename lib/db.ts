import { promises as fs } from "fs";
import path from "path";
import { Redis } from "@upstash/redis";
import type { EventRecord } from "./types";

/**
 * Where exchanges are saved.
 *
 * Online (Vercel): an Upstash Redis database, one entry per exchange. Vercel fills in the
 * connection details when the database is connected to the project.
 * On this computer, with no database details set: the file data/db.json, as before.
 *
 * Every change goes through withEvent(), which re-reads the exchange, applies the change and
 * saves it only if nobody else saved in the meantime (otherwise it tries again on the fresh copy),
 * so two people saving at once can't overwrite each other.
 */

// Pasted values sometimes keep the quotes or spaces from the .env snippet; tidy them up.
// Also drops a "NAME=" prefix if the whole line was pasted as the value.
const clean = (v?: string) =>
  v
    ?.trim()
    .replace(/^(export\s+)?[A-Z][A-Z0-9_]*\s*=\s*/, "")
    .replace(/^["']|["']$/g, "")
    .trim() || undefined;
const url = clean(process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL);
const token = clean(process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN);
const redis = url && token ? new Redis({ url, token, automaticDeserialization: false }) : null;
const online = !!process.env.VERCEL;

/** A saving or loading problem, with a message plain enough to show on the page. */
export class StorageError extends Error {}

function storageProblem(e: unknown): StorageError {
  if (e instanceof StorageError) return e;
  const msg = String((e as Error)?.message ?? e);
  console.error("[storage]", msg);
  if (/WRONGPASS|unauthori[sz]ed|401|invalid.*token/i.test(msg)) return new StorageError("The app can't sign in to its database: the token in Vercel's settings isn't right.");
  if (/NOPERM|read.?only/i.test(msg)) return new StorageError("The database token in Vercel's settings is read-only. Use the main (read-write) token.");
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|Invalid URL|URL|network/i.test(msg)) return new StorageError("The app can't reach its database: check the database address in Vercel's settings.");
  if (/EROFS|read-only file system|EACCES/i.test(msg)) return new StorageError("The app isn't connected to its database yet, so it can't save.");
  return new StorageError("The app couldn't save just now. Try again in a moment.");
}

if (!redis && online) {
  console.error("[storage] No database connected: add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in the Vercel project's settings, then redeploy.");
}

export const usingDatabase = () => !!redis;

/** For /api/health: is saving working? Writes one tiny test entry. */
export async function checkStorage(): Promise<{ storage: "database" | "file"; ok: boolean; problem?: string }> {
  if (!redis) {
    return online
      ? { storage: "file", ok: false, problem: "No database connected: the database settings aren't in this deployment." }
      : { storage: "file", ok: true };
  }
  try {
    await redis.set("health:check", String(Date.now()));
    await redis.get("health:check");
    return { storage: "database", ok: true };
  } catch (e) {
    return { storage: "database", ok: false, problem: storageProblem(e).message };
  }
}

/** Runs a storage step and turns any failure into a plain StorageError. */
async function guard<T>(step: () => Promise<T>): Promise<T> {
  try {
    return await step();
  } catch (e) {
    throw storageProblem(e);
  }
}

/** Reads one exchange, or null if there isn't one with that id. */
export async function getEvent(id: string): Promise<EventRecord | null> {
  return guard(() => readEvent(id));
}
async function readEvent(id: string): Promise<EventRecord | null> {
  if (redis) {
    const raw = await redis.get<string>(key(id));
    return raw ? (JSON.parse(raw) as EventRecord) : null;
  }
  const db = await loadFile();
  return db.events[id] ?? null;
}

/** Saves a brand-new exchange. */
export async function createEvent(ev: EventRecord): Promise<void> {
  return guard(() => saveNewEvent(ev));
}
async function saveNewEvent(ev: EventRecord): Promise<void> {
  if (!redis && online) throw new StorageError("The app isn't connected to its database yet, so it can't save.");
  if (redis) {
    const ok = await redis.set(key(ev.id), JSON.stringify(ev), { nx: true });
    if (!ok) throw new Error("An exchange with that id already exists.");
    await redis.set(versionKey(ev.id), "1");
    return;
  }
  await fileChange(async (db) => {
    if (db.events[ev.id]) throw new Error("An exchange with that id already exists.");
    db.events[ev.id] = ev;
  });
}

/**
 * Changes one exchange. `fn` gets the current exchange (or null if it doesn't exist), changes it
 * in place and returns whatever the caller needs. Online, `fn` may run more than once if someone
 * else saved at the same moment, so it should only change the exchange it's given.
 */
export async function withEvent<T>(id: string, fn: (ev: EventRecord | null) => T | Promise<T>): Promise<T> {
  if (!redis && online) throw new StorageError("The app isn't connected to its database yet, so it can't save.");
  if (!redis) {
    return fileChange(async (db) => fn(db.events[id] ?? null));
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    const [raw, version] = await guard(() => redis.mget<[string | null, string | null]>(key(id), versionKey(id)));
    const ev = raw ? (JSON.parse(raw) as EventRecord) : null;
    const result = await fn(ev);
    if (!ev) return result;
    const saved = await guard(() => redis.eval<[string, string], number>(SAVE_IF_UNCHANGED, [key(id), versionKey(id)], [version ?? "", JSON.stringify(ev)]));
    if (Number(saved) === 1) return result;
    // Someone else saved first: wait a moment and redo the change on their version.
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 120));
  }
  throw new StorageError("Too many people saving at once. Please try again.");
}

/** Deletes an exchange for good. */
export async function deleteEvent(id: string): Promise<void> {
  if (!redis && online) throw new StorageError("The app isn't connected to its database yet, so it can't save.");
  return guard(async () => {
    if (redis) {
      await redis.del(key(id), versionKey(id));
      return;
    }
    await fileChange(async (db) => {
      delete db.events[id];
    });
  });
}

const key = (id: string) => `event:${id}`;
const versionKey = (id: string) => `event:${id}:v`;

// Saves only if the version number is still the one that was read, then bumps it. Runs as one step on the server.
const SAVE_IF_UNCHANGED = `
local current = redis.call('GET', KEYS[2]) or ''
if current ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('INCR', KEYS[2])
return 1
`;

/* --- The local file (used when no database is connected) ---------- */

type DB = { events: Record<string, EventRecord> };

const FILE = path.join(process.cwd(), "data", "db.json");

type Store = { db: DB | null; chain: Promise<unknown> };
const g = globalThis as unknown as { __santaStore?: Store };
const store: Store = (g.__santaStore ??= { db: null, chain: Promise.resolve() });

async function loadFile(): Promise<DB> {
  await store.chain;
  if (store.db) return store.db;
  try {
    store.db = JSON.parse(await fs.readFile(FILE, "utf8")) as DB;
  } catch {
    store.db = { events: {} };
  }
  return store.db;
}

async function saveFile() {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store.db));
  await fs.rename(tmp, FILE);
}

/** Runs one file change at a time so two saves can't clobber each other. */
function fileChange<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
  const run = store.chain.then(async () => {
    if (!store.db) {
      try {
        store.db = JSON.parse(await fs.readFile(FILE, "utf8")) as DB;
      } catch {
        store.db = { events: {} };
      }
    }
    const result = await fn(store.db);
    await saveFile();
    return result;
  });
  store.chain = run.catch(() => undefined);
  return run;
}
