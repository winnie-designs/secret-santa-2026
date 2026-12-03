import { StorageError, withEvent } from "@/lib/db";
import { InputError, email, fail, hostInbox, image, notify, text } from "@/lib/server";

type Result = { key: string } | { error: string; status: number };

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: { name?: string; email?: string; avatar?: string };
  try {
    body = await req.json();
  } catch {
    return fail("Couldn't read that request.");
  }

  try {
    const name = text(body.name, 60, { required: "Add your name." })!;
    const mail = email(body.email);
    const avatar = image(body.avatar);

    const result = await withEvent<Result>(id, (ev) => {
      if (!ev) return { error: "We couldn't find that exchange.", status: 404 };
      const p = ev.participants.find((p) => p.email === mail);
      if (!p)
        return {
          error: `That email isn't on the guest list. Use the one ${ev.organizer.name} sent the invite to, or ask them to add you.`,
          status: 404,
        };
      if (p.claimed)
        return {
          error: `Someone already joined with that email. If that was you on another device, ask ${ev.organizer.name} to resend your private link.`,
          status: 409,
        };
      p.claimed = true;
      p.joinedAt = Date.now();
      p.name = name;
      if (avatar) p.avatar = avatar;
      if (p.id !== ev.organizer.participantId) notify(ev, hostInbox(ev), "join", `${name} joined the exchange.`);
      return { key: p.token };
    });

    if ("error" in result) return fail(result.error, result.status);
    return Response.json(result);
  } catch (e) {
    if (e instanceof InputError) return fail(e.message);
    if (e instanceof StorageError) return fail(e.message, 503);
    throw e;
  }
}
