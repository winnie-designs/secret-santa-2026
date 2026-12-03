import { promises as fs } from "fs";
import path from "path";
import type { EventRecord } from "./types";

// A small file-backed store: everything lives in data/db.json.
// Fine for one family on one machine. Putting the app online means
// swapping this file for a hosted database; nothing else has to change.

type DB = { events: Record<string, EventRecord> };

const FILE = path.join(process.cwd(), "data", "db.json");

type Store = { db: DB | null; chain: Promise<unknown> };
const g = globalThis as unknown as { __santaStore?: Store };
const store: Store = (g.__santaStore ??= { db: null, chain: Promise.resolve() });

async function load(): Promise<DB> {
  if (store.db) return store.db;
  try {
    store.db = JSON.parse(await fs.readFile(FILE, "utf8")) as DB;
  } catch {
    store.db = { events: {} };
  }
  return store.db;
}

async function save() {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store.db));
  await fs.rename(tmp, FILE);
}

export async function getEvent(id: string): Promise<EventRecord | null> {
  await store.chain;
  const db = await load();
  return db.events[id] ?? null;
}

/** Runs one change at a time so two people saving at once can't clobber each other. */
export function withEvents<T>(fn: (events: Record<string, EventRecord>) => T | Promise<T>): Promise<T> {
  const run = store.chain.then(async () => {
    const db = await load();
    const result = await fn(db.events);
    await save();
    return result;
  });
  store.chain = run.catch(() => undefined);
  return run;
}
