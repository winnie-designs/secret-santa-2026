import { getEvent } from "@/lib/db";
import { authFor, cookieKeys } from "@/lib/server";

export const dynamic = "force-dynamic";

/**
 * The exchanges this browser is signed in to, from the lasting cookies, so the home page can list
 * them even after Safari has cleared the page's own memory.
 */
export async function GET(req: Request) {
  const found = await Promise.all(
    [...cookieKeys(req)].map(async ([id, key]) => {
      const ev = await getEvent(id).catch(() => null);
      const auth = ev && authFor(ev, key);
      return ev && auth ? { id, name: ev.name, role: auth.role, key } : null;
    }),
  );
  return Response.json({ exchanges: found.filter(Boolean) });
}
