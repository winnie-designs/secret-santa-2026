import { StorageError, createEvent } from "@/lib/db";
import { makeDraw } from "@/lib/draw";
import { InputError, day, email, fail, focus, image, keyCookie, money, newToken, text, uid } from "@/lib/server";
import { ME, type CreatePayload, type EventRecord, type Participant } from "@/lib/types";

export async function POST(req: Request) {
  let body: CreatePayload;
  try {
    body = await req.json();
  } catch {
    return fail("Couldn't read that request.");
  }

  try {
    const orgName = text(body.organizer?.name, 60, { required: "Add your name." })!;
    const orgEmail = email(body.organizer?.email);
    const included = !!body.organizer?.included;

    const idMap = new Map<string, string>();
    const people: Participant[] = [];
    const seen = new Set<string>();

    const add = (clientId: string, name: string, mail: string, claimed: boolean) => {
      if (seen.has(mail)) throw new InputError(`${mail} is on the list twice.`);
      seen.add(mail);
      const id = uid(6);
      idMap.set(clientId, id);
      people.push({ id, name, email: mail, token: newToken(), claimed, revealed: false, joinedAt: claimed ? Date.now() : undefined });
    };

    if (included) add(ME, orgName, orgEmail, true);
    for (const p of body.participants ?? []) {
      const name = text(p.name, 60, { required: "Every guest needs a name." })!;
      add(String(p.id), name, email(p.email), false);
    }
    if (people.length < 3) throw new InputError("A Secret Santa needs at least three people.");
    if (people.length > 80) throw new InputError("That's a lot of people. Keep it under 80.");

    const restrictions = (body.restrictions ?? [])
      .map((r) => ({ id: uid(6), a: idMap.get(String(r.a))!, b: idMap.get(String(r.b))!, mutual: !!r.mutual }))
      .filter((r) => r.a && r.b && r.a !== r.b);

    const draw = makeDraw(
      people.map((p) => p.id),
      restrictions,
    );
    if (!draw) throw new InputError("Those rules don't leave anyone a valid match. Loosen one and try again.");

    const ev: EventRecord = {
      id: uid(6),
      createdAt: Date.now(),
      name: text(body.name, 80, { required: "Give the exchange a name." })!,
      image: image(body.image),
      imageFocus: body.image ? focus(body.imageFocus) : undefined,
      date: day(body.date),
      budget: money(body.budget) ?? 0,
      description: text(body.description, 1200),
      organizer: { name: orgName, email: orgEmail, token: newToken(), participantId: included ? idMap.get(ME) : undefined },
      participants: people,
      restrictions,
      draw,
      wishes: [],
      posts: [],
      notices: [],
    };

    await createEvent(ev);
    return Response.json({ id: ev.id, key: ev.organizer.token }, { headers: { "set-cookie": keyCookie(req, ev.id, ev.organizer.token) } });
  } catch (e) {
    if (e instanceof InputError) return fail(e.message);
    if (e instanceof StorageError) return fail(e.message, 503);
    throw e;
  }
}
