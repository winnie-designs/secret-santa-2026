import { StorageError, deleteEvent, getEvent } from "@/lib/db";
import { authFor, fail, publicView, tokenFrom, viewFor } from "@/lib/server";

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
  const auth = authFor(ev, token);
  if (!auth) return Response.json({ public: publicView(ev), keyRejected: !!token });
  return Response.json({ view: viewFor(ev, auth) });
}

/** The host deletes the whole exchange, for everyone. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const ev = await getEvent(id);
    if (!ev) return fail("We couldn't find that exchange.", 404);
    if (authFor(ev, tokenFrom(req))?.role !== "organizer") return fail("Only the host can delete this exchange.", 403);
    await deleteEvent(id);
    return Response.json({ deleted: true });
  } catch (e) {
    if (e instanceof StorageError) return fail(e.message, 503);
    throw e;
  }
}
