import { getEvent } from "@/lib/db";
import { authFor, fail, publicView, tokenFrom, viewFor } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ev = await getEvent(id);
  if (!ev) return fail("We couldn't find that exchange.", 404);

  const token = tokenFrom(req);
  const auth = authFor(ev, token);
  if (!auth) return Response.json({ public: publicView(ev), keyRejected: !!token });
  return Response.json({ view: viewFor(ev, auth) });
}
