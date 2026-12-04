import { StorageError, deleteEvent, getEvent } from "@/lib/db";
import { authFor, cookieKey, fail, keyCookie, publicView, tokenFrom, viewFor, wantsRestore } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let ev;
  try {
    ev = await getEvent(id);
  } catch (e) {
    if (e instanceof StorageError) return fail(e.message, 503);
    throw e;
  }
  if (!ev) return fail("We couldn't find that exchange.", 404);

  const token = tokenFrom(req);
  const saved = cookieKey(req, id);

  // Signed in with the page's own key: keep a lasting copy in the cookie too.
  const auth = authFor(ev, token);
  if (auth) {
    const headers = saved === token ? undefined : { "set-cookie": keyCookie(req, id, token) };
    return Response.json({ view: viewFor(ev, auth) }, { headers });
  }

  // The page lost its key (Safari clears it after a week away): sign back in from the cookie.
  if (!token && wantsRestore(req) && saved) {
    const restored = authFor(ev, saved);
    if (restored) return Response.json({ view: viewFor(ev, restored), key: saved });
  }

  // Not signed in. A cookie that no longer works (a link the host reset, say) is dropped.
  const stale = saved && !authFor(ev, saved);
  return Response.json(
    { public: publicView(ev), keyRejected: !!token },
    { headers: stale ? { "set-cookie": keyCookie(req, id, null) } : undefined },
  );
}

/** The host deletes the whole exchange, for everyone. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const ev = await getEvent(id);
    if (!ev) return fail("We couldn't find that exchange.", 404);
    if (authFor(ev, tokenFrom(req))?.role !== "organizer") return fail("Only the host can delete this exchange.", 403);
    await deleteEvent(id);
    return Response.json({ deleted: true }, { headers: { "set-cookie": keyCookie(req, id, null) } });
  } catch (e) {
    if (e instanceof StorageError) return fail(e.message, 503);
    throw e;
  }
}
