// Copies the exchanges saved on this computer (data/db.json) into the online database.
// Needs the database details in .env.local (copy them from the database page in Vercel), then:
//   npm run copy-to-database
// Exchanges already in the online database are left alone unless you add --overwrite.
import { readFile } from "node:fs/promises";
import { Redis } from "@upstash/redis";

const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
if (!url || !token) {
  console.error("No database details found. Put KV_REST_API_URL and KV_REST_API_TOKEN in .env.local first.");
  process.exit(1);
}
const overwrite = process.argv.includes("--overwrite");
const redis = new Redis({ url, token, automaticDeserialization: false });

const db = JSON.parse(await readFile(new URL("../data/db.json", import.meta.url), "utf8"));
const events = Object.values(db.events ?? {});
if (!events.length) console.log("No exchanges saved on this computer.");

for (const ev of events) {
  const saved = await redis.set(`event:${ev.id}`, JSON.stringify(ev), overwrite ? {} : { nx: true });
  if (saved) {
    await redis.incr(`event:${ev.id}:v`);
    console.log(`Copied "${ev.name}" (${ev.id}).`);
  } else {
    console.log(`Skipped "${ev.name}" (${ev.id}): already online. Add --overwrite to replace it.`);
  }
}
