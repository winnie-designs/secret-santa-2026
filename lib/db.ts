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

const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token, automaticDeserialization: false }) : null;

if (!redis && process.env.VERCEL) {
  console.error("No database connected: add Upstash Redis in the Vercel project's Storage tab, then redeploy.");
}

export const usingDatabase = () => !!redis;

/** Reads one exchange, or null if there isn't one with that id. */
export async function getEvent(id: string): Promise<EventRecord | null> {
  if (redis) {
    const raw = await redis.get<string>(key(id));
    return raw ? (JSON.parse(raw) as EventRecord) : null;
  }
  const db = await loadFile();
  return db.events[id] ?? null;
}

/** Saves a brand-new exchange. */
export async function createEvent(ev: EventRecord): Promise<void> {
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
  if (!redis) {
    return fileChange(async (db) => fn(db.events[id] ?? null));
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    const [raw, version] = await redis.mget<[string | null, string | null]>(key(id), versionKey(id));
    const ev = raw ? (JSON.parse(raw) as EventRecord) : null;
    const result = await fn(ev);
    if (!ev) return result;
    const saved = await redis.eval<[string, string], number>(SAVE_IF_UNCHANGED, [key(id), versionKey(id)], [version ?? "", JSON.stringify(ev)]);
    if (Number(saved) === 1) return result;
    // Someone else saved first: wait a moment and redo the change on their version.
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 120));
  }
  throw new Error("Too many people saving at once. Please try again.");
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
