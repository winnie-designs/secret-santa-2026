import { StorageError, withEvent } from "@/lib/db";
import { InputError, email, fail, focus, hostInbox, image, keyCookie, notify, text } from "@/lib/server";

type Result = { key: string; returning?: boolean } | { error: string; status: number };

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: { name?: string; email?: string; avatar?: string; avatarFocus?: unknown; signIn?: boolean };
  try {
    body = await req.json();
  } catch {
    return fail("Couldn't read that request.");
  }

  try {
    // Signing back in only needs the email; making a profile also needs a name.
    const signIn = body.signIn === true;
    const mail = email(body.email);
    const name = signIn ? "" : text(body.name, 60, { required: "Add your name." })!;
    const avatar = signIn ? undefined : image(body.avatar);

    const result = await withEvent<Result>(id, (ev) => {
      if (!ev) return { error: "We couldn't find that exchange.", status: 404 };
      const p = ev.participants.find((p) => p.email === mail);
      // The host's own email doesn't open the host dashboard (it shows the whole draw): that takes the host link.
      if (mail === ev.organizer.email.toLowerCase() || (p && p.id === ev.organizer.participantId))
        return {
          error: "That’s the host’s email. Use your host link to get back in. It’s under Your profile on the device you set this up on.",
          status: 409,
        };
      if (!p)
        return {
          error: `That email isn't on the guest list. Use the one ${ev.organizer.name} sent the invite to, or ask them to add you.`,
          status: 404,
        };
      // Already joined (on another device, say): just sign them back in. Their profile stays as it was.
      if (p.claimed) return { key: p.token, returning: true };
      if (signIn)
        return { error: "That email hasn’t joined yet. Make your profile instead.", status: 404 };
      p.claimed = true;
      p.joinedAt = Date.now();
      p.name = name;
      if (avatar) {
        p.avatar = avatar;
        p.avatarFocus = focus(body.avatarFocus);
      }
      if (p.id !== ev.organizer.participantId) notify(ev, hostInbox(ev), "join", `${name} joined the exchange.`);
      return { key: p.token };
    });

    if ("error" in result) return fail(result.error, result.status);
    return Response.json(result, { headers: { "set-cookie": keyCookie(req, id, result.key) } });
  } catch (e) {
    if (e instanceof InputError) return fail(e.message);
    if (e instanceof StorageError) return fail(e.message, 503);
    throw e;
  }
}
