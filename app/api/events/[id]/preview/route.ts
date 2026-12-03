import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { StorageError, getEvent } from "@/lib/db";
import { InputError, authFor, fail, link, tokenFrom } from "@/lib/server";

/**
 * Finds the product picture on a shop page (the one shops share for link previews)
 * and hands the picture back so the wish form can use it.
 * Only public websites are fetched, never anything on this computer or its network.
 */

const PAGE_LIMIT = 1_500_000; // bytes of HTML read before giving up
const IMAGE_LIMIT = 6_000_000;
const TIMEOUT = 7000;
const RASTER = /^image\/(jpeg|png|webp|gif|avif)/i;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let ev;
  try {
    ev = await getEvent(id);
  } catch (e) {
    if (e instanceof StorageError) return fail(e.message, 503);
    throw e;
  }
  if (!ev) return fail("That exchange doesn't exist.", 404);
  if (!authFor(ev, tokenFrom(req))) return fail("You're not in this exchange.", 403);

  let pageUrl: string | undefined;
  try {
    const body = await req.json();
    pageUrl = link(body?.url);
  } catch (e) {
    return fail(e instanceof InputError ? e.message : "Couldn't read that request.");
  }
  if (!pageUrl) return fail("Add a link first.");

  try {
    const page = await safeFetch(pageUrl, "text/html,application/xhtml+xml");
    const type = page.res.headers.get("content-type") ?? "";
    let imageUrl: string | null = null;
    if (RASTER.test(type)) {
      // The link is already a picture.
      return pictureResponse(page.res, page.url);
    }
    if (/html/i.test(type)) {
      const html = await readText(page.res, PAGE_LIMIT);
      imageUrl = findProductImage(html, page.url);
    } else {
      await page.res.body?.cancel();
    }
    if (!imageUrl) return fail("Couldn’t find a picture on that page. You can add one below.", 404);

    const pic = await safeFetch(imageUrl, "image/avif,image/webp,image/png,image/jpeg,image/*");
    return pictureResponse(pic.res, pic.url);
  } catch (e) {
    // Some shops turn away anything that isn't a person's browser (bot checks). Say so plainly.
    if (e instanceof ShopSaidNo) return fail("That shop doesn’t let apps look at its pages, so add the picture yourself below.", 422);
    return fail("Couldn’t open that page. Check the link, or add the picture yourself below.", 422);
  }
}

async function pictureResponse(res: Response, from: string) {
  const type = res.headers.get("content-type") ?? "";
  if (!RASTER.test(type)) {
    await res.body?.cancel();
    return fail("Couldn’t find a picture on that page. You can add one below.", 404);
  }
  const bytes = await readBytes(res, IMAGE_LIMIT);
  if (!bytes) return fail("That picture is too big.", 413);
  return new Response(bytes, { headers: { "content-type": type.split(";")[0], "x-picture-from": new URL(from).hostname } });
}

/* --- Finding the picture in the page ------------------------------ */

function attr(tag: string, name: string) {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? (m[2] ?? m[3] ?? m[4] ?? "") : null;
}

function decode(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x2F;|&#47;/g, "/")
    .trim();
}

function findProductImage(html: string, base: string): string | null {
  const candidates: string[] = [];
  const metas = html.match(/<meta\b[^>]*>/gi) ?? [];
  const wanted = ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src", "product:image"];
  for (const key of wanted) {
    for (const tag of metas) {
      const name = (attr(tag, "property") ?? attr(tag, "name") ?? attr(tag, "itemprop") ?? "").toLowerCase();
      const content = attr(tag, "content");
      if (name === key && content) candidates.push(content);
    }
  }
  // Structured product data: { "@type": "Product", "image": ... }
  for (const m of html.matchAll(/<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const img = productImage(JSON.parse(m[1].trim()));
      if (img) candidates.push(img);
    } catch {
      /* not valid JSON; skip */
    }
  }
  const linkTag = (html.match(/<link\b[^>]*>/gi) ?? []).find((t) => (attr(t, "rel") ?? "").toLowerCase() === "image_src");
  const href = linkTag && attr(linkTag, "href");
  if (href) candidates.push(href);

  // Shops that skip the usual tags (Amazon): the main product photo's own attributes.
  const landing = html.match(/<img\b[^>]*\bid\s*=\s*["']landingImage["'][^>]*>/i)?.[0];
  const landingSrc = landing && (attr(landing, "data-old-hires") || attr(landing, "src"));
  if (landingSrc) candidates.push(landingSrc);
  const hiRes = html.match(/"hiRes"\s*:\s*"(https?:[^"]+)"/)?.[1] ?? html.match(/data-old-hires\s*=\s*"(https?:[^"]+)"/)?.[1];
  if (hiRes) candidates.push(hiRes);

  for (const c of candidates) {
    try {
      const u = new URL(decode(c), base);
      if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
    } catch {
      /* try the next one */
    }
  }
  return null;
}

function productImage(data: unknown): string | null {
  const list = Array.isArray(data) ? data : [data];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    if (o["@graph"]) {
      const found = productImage(o["@graph"]);
      if (found) return found;
    }
    const type = o["@type"];
    const isProduct = type === "Product" || (Array.isArray(type) && type.includes("Product"));
    if (!isProduct) continue;
    const img = o.image;
    if (typeof img === "string") return img;
    if (Array.isArray(img) && img.length) {
      const first = img[0];
      if (typeof first === "string") return first;
      if (first && typeof first === "object" && typeof (first as Record<string, unknown>).url === "string") return (first as Record<string, string>).url;
    }
    if (img && typeof img === "object" && typeof (img as Record<string, unknown>).url === "string") return (img as Record<string, string>).url;
  }
  return null;
}

/* --- Fetching only public addresses ------------------------------- */

function isPrivate(ip: string) {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return isPrivate(v.slice(7));
    return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("ff");
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

async function assertPublic(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("bad scheme");
  if (url.username || url.password) throw new Error("credentials in url");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (/^localhost$|\.localhost$|\.local$|\.internal$/i.test(host)) throw new Error("local host");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error("private address");
}

/** The shop answered, but turned the request away (a bot check or similar). */
class ShopSaidNo extends Error {}

async function safeFetch(start: string, accept: string) {
  let url = new URL(start);
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT),
      headers: {
        accept,
        "accept-language": "en-US,en;q=0.8",
        "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel();
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      if ([401, 403, 429, 503].includes(res.status)) throw new ShopSaidNo();
      throw new Error(`status ${res.status}`);
    }
    return { res, url: url.toString() };
  }
  throw new Error("too many redirects");
}

async function readBytes(res: Response, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array(new ArrayBuffer(0));
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(new ArrayBuffer(size));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

async function readText(res: Response, limit: number) {
  // Product tags live in the <head>, so a cut-off page is fine.
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let html = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    html += decoder.decode(value, { stream: true });
    if (size > limit) {
      await reader.cancel();
      break;
    }
  }
  return html;
}
