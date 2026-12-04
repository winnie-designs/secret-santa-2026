import { StorageError, withEvent } from "@/lib/db";
import { blockedSet, canDraw, makeDraw } from "@/lib/draw";
import {
  type Auth,
  InputError,
  actorOf,
  audience,
  authFor,
  day,
  email,
  fail,
  focus,
  image,
  link,
  money,
  nameOf,
  newToken,
  notify,
  santaOf,
  text,
  tokenFrom,
  uid,
  viewFor,
} from "@/lib/server";
import type { EventRecord, Participant } from "@/lib/types";

type Body = { type: string } & Record<string, unknown>;

class Denied extends Error {}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = tokenFrom(req);
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return fail("Couldn't read that request.");
  }

  try {
    const view = await withEvent(id, (ev) => {
      if (!ev) throw new InputError("We couldn't find that exchange.");
      const auth = authFor(ev, token);
      if (!auth) throw new Denied();
      run(ev, auth, body);
      // A host token survives, but a reset participant must re-auth with the new key.
      return viewFor(ev, authFor(ev, token) ?? auth);
    });
    return Response.json({ view });
  } catch (e) {
    if (e instanceof Denied) return fail("Your link has expired. Ask the host for a fresh one.", 401);
    if (e instanceof InputError) return fail(e.message);
    if (e instanceof StorageError) return fail(e.message, 503);
    throw e;
  }
}

function hostOnly(auth: Auth) {
  if (auth.role !== "organizer") throw new Denied();
}

function find(ev: EventRecord, pid: unknown): Participant {
  const p = ev.participants.find((p) => p.id === pid);
  if (!p) throw new InputError("That guest isn't on the list anymore.");
  return p;
}

function uniqueEmail(ev: EventRecord, mail: string, except?: string) {
  if (ev.participants.some((p) => p.email === mail && p.id !== except))
    throw new InputError(`${mail} is already on the list.`);
}

/** Take someone out and, where the rules allow, close the gap so nobody else is affected but one person. */
function removePerson(ev: EventRecord, pid: string) {
  const draw = ev.draw;
  if (draw && pid in draw) {
    const giver = Object.keys(draw).find((g) => draw[g] === pid);
    const receiver = draw[pid];
    delete draw[pid];
    if (giver) {
      delete draw[giver];
      const blocked = blockedSet(ev.restrictions.filter((r) => r.a !== pid && r.b !== pid));
      if (receiver && canDraw(blocked, giver, receiver)) {
        draw[giver] = receiver;
        const g = ev.participants.find((p) => p.id === giver);
        if (g) {
          g.revealed = false;
          notify(ev, giver, "draw", "Your match changed. Open the dashboard to see who you have now.");
        }
      }
    }
  }
  ev.participants = ev.participants.filter((p) => p.id !== pid);
  ev.restrictions = ev.restrictions.filter((r) => r.a !== pid && r.b !== pid);
  ev.wishes = ev.wishes.filter((w) => w.ownerId !== pid);
  if (ev.organizer.participantId === pid) ev.organizer.participantId = undefined;
}

function run(ev: EventRecord, auth: Auth, b: Body) {
  const actor = actorOf(auth);
  const me = auth.pid ? ev.participants.find((p) => p.id === auth.pid) : undefined;
  const needMe = () => {
    if (!me) throw new InputError("Join the draw to do that.");
    return me;
  };

  switch (b.type) {
    // --- everyone -------------------------------------------------------
    case "profile": {
      const name = text(b.name, 60, { required: "Add your name." })!;
      const mail = email(b.email);
      const avatar = b.avatar === null ? undefined : image(b.avatar);
      if (me) {
        uniqueEmail(ev, mail, me.id);
        me.name = name;
        me.email = mail;
        me.avatar = avatar;
        me.avatarFocus = avatar ? focus(b.avatarFocus) : undefined;
      }
      if (auth.role === "organizer") {
        ev.organizer.name = name;
        ev.organizer.email = mail;
      }
      return;
    }
    case "revealed": {
      needMe().revealed = true;
      return;
    }
    case "wish.add": {
      const owner = needMe();
      const wish = {
        id: uid(),
        ownerId: owner.id,
        title: text(b.title, 140, { required: "Say what the item is." })!,
        image: image(b.image),
        imageFocus: b.image ? focus(b.imageFocus) : undefined,
        link: link(b.link),
        price: money(b.price),
        notes: text(b.notes, 600),
        createdAt: Date.now(),
      };
      ev.wishes.push(wish);
      const santa = santaOf(ev, owner.id);
      if (santa) notify(ev, santa, "wish", `${owner.name} added “${wish.title}” to their wishlist.`);
      return;
    }
    case "wish.update": {
      const w = ev.wishes.find((w) => w.id === b.id);
      if (!w || w.ownerId !== auth.pid) throw new InputError("You can only edit your own wishes.");
      w.title = text(b.title, 140, { required: "Say what the item is." })!;
      w.image = b.image === null ? undefined : image(b.image);
      w.imageFocus = w.image ? focus(b.imageFocus) : undefined;
      w.link = link(b.link);
      w.price = money(b.price);
      w.notes = text(b.notes, 600);
      return;
    }
    case "wish.delete": {
      const w = ev.wishes.find((w) => w.id === b.id);
      if (!w) return;
      if (w.ownerId !== auth.pid && auth.role !== "organizer") throw new InputError("You can only remove your own wishes.");
      ev.wishes = ev.wishes.filter((x) => x.id !== w.id);
      return;
    }
    case "post.add": {
      // A post needs words, a photo, or both.
      const pic = image(b.image);
      const t = text(b.text, 1500, pic ? {} : { required: "Write something or add a photo first." }) ?? "";
      ev.posts.push({ id: uid(), authorId: actor, text: t, ...(pic ? { image: pic } : {}), createdAt: Date.now(), comments: [] });
      const who = nameOf(ev, actor);
      const what = pic ? (t ? "posted a photo" : "shared a photo") : "posted";
      for (const to of audience(ev)) if (to !== actor) notify(ev, to, "post", `${who} ${what} on the board.`);
      return;
    }
    case "comment.add": {
      const post = ev.posts.find((p) => p.id === b.postId);
      if (!post) throw new InputError("That post was removed.");
      // A reply needs words, a photo, or both.
      const pic = image(b.image);
      const t = text(b.text, 800, pic ? {} : { required: "Write something or add a photo first." }) ?? "";
      post.comments.push({ id: uid(), authorId: actor, text: t, ...(pic ? { image: pic } : {}), createdAt: Date.now() });
      const who = nameOf(ev, actor);
      const short = t.length > 60 ? `${t.slice(0, 57)}…` : t;
      const message = t ? `${who} commented on the board: “${short}”${pic ? " (with a photo)" : ""}` : `${who} replied with a photo on the board.`;
      for (const to of audience(ev)) if (to !== actor) notify(ev, to, "comment", message);
      return;
    }
    case "post.edit": {
      const post = ev.posts.find((p) => p.id === b.postId);
      if (!post) throw new InputError("That post was removed.");
      if (post.authorId !== actor) throw new InputError("You can only edit your own posts.");
      // The photo: left out keeps it, null takes it off, a new picture replaces it.
      const pic = b.image === undefined ? post.image : image(b.image);
      const t = text(b.text, 1500, pic ? {} : { required: "Write something or add a photo first." }) ?? "";
      post.text = t;
      if (pic) post.image = pic;
      else delete post.image;
      post.editedAt = Date.now();
      return;
    }
    case "post.delete": {
      const post = ev.posts.find((p) => p.id === b.postId);
      if (!post) return;
      if (post.authorId !== actor && auth.role !== "organizer") throw new InputError("You can only remove your own posts.");
      ev.posts = ev.posts.filter((p) => p.id !== post.id);
      return;
    }
    case "comment.edit": {
      const post = ev.posts.find((p) => p.id === b.postId);
      const c = post?.comments.find((c) => c.id === b.commentId);
      if (!post || !c) throw new InputError("That reply was removed.");
      if (c.authorId !== actor) throw new InputError("You can only edit your own replies.");
      // The photo: left out keeps it, null takes it off, a new picture replaces it.
      const pic = b.image === undefined ? c.image : image(b.image);
      c.text = text(b.text, 800, pic ? {} : { required: "Write something or add a photo first." }) ?? "";
      if (pic) c.image = pic;
      else delete c.image;
      c.editedAt = Date.now();
      return;
    }
    case "comment.delete": {
      const post = ev.posts.find((p) => p.id === b.postId);
      const c = post?.comments.find((c) => c.id === b.commentId);
      if (!post || !c) return;
      if (c.authorId !== actor && auth.role !== "organizer") throw new InputError("You can only remove your own replies.");
      post.comments = post.comments.filter((x) => x.id !== c.id);
      return;
    }
    case "notices.read": {
      for (const n of ev.notices) if (n.to === actor) n.read = true;
      return;
    }

    // --- host only ------------------------------------------------------
    case "details.update": {
      hostOnly(auth);
      ev.name = text(b.name, 80, { required: "Give the exchange a name." })!;
      ev.image = b.image === null ? undefined : image(b.image);
      ev.imageFocus = ev.image ? focus(b.imageFocus) : undefined;
      ev.date = day(b.date);
      ev.budget = money(b.budget) ?? 0;
      ev.description = text(b.description, 1200);
      return;
    }
    case "guest.add": {
      hostOnly(auth);
      const name = text(b.name, 60, { required: "Add their name." })!;
      const mail = email(b.email);
      uniqueEmail(ev, mail);
      ev.participants.push({ id: uid(6), name, email: mail, token: newToken(), claimed: false, revealed: false });
      return;
    }
    case "guest.update": {
      hostOnly(auth);
      const p = find(ev, b.id);
      const mail = email(b.email);
      uniqueEmail(ev, mail, p.id);
      p.name = text(b.name, 60, { required: "Add their name." })!;
      p.email = mail;
      if (p.id === ev.organizer.participantId) {
        ev.organizer.name = p.name;
        ev.organizer.email = p.email;
      }
      return;
    }
    case "guest.remove": {
      hostOnly(auth);
      const p = find(ev, b.id);
      removePerson(ev, p.id);
      return;
    }
    case "guest.reset": {
      // Lets someone join again (new device, wrong person claimed the spot).
      hostOnly(auth);
      const p = find(ev, b.id);
      if (p.id === ev.organizer.participantId) throw new InputError("Your own spot uses your host link.");
      p.claimed = false;
      p.token = newToken();
      return;
    }
    case "host.include": {
      hostOnly(auth);
      if (b.include && !ev.organizer.participantId) {
        uniqueEmail(ev, ev.organizer.email);
        const p: Participant = {
          id: uid(6),
          name: ev.organizer.name,
          email: ev.organizer.email,
          token: newToken(),
          claimed: true,
          revealed: false,
          joinedAt: Date.now(),
        };
        ev.participants.unshift(p);
        ev.organizer.participantId = p.id;
      } else if (!b.include && ev.organizer.participantId) {
        removePerson(ev, ev.organizer.participantId);
      }
      return;
    }
    case "rules.set": {
      hostOnly(auth);
      const ids = new Set(ev.participants.map((p) => p.id));
      const list = Array.isArray(b.rules) ? (b.rules as { a: string; b: string; mutual: boolean }[]) : [];
      ev.restrictions = list
        .filter((r) => ids.has(r.a) && ids.has(r.b) && r.a !== r.b)
        .map((r) => ({ id: uid(6), a: r.a, b: r.b, mutual: !!r.mutual }));
      return;
    }
    case "draw.redo": {
      hostOnly(auth);
      if (ev.participants.length < 3) throw new InputError("Add at least three people first.");
      const draw = makeDraw(
        ev.participants.map((p) => p.id),
        ev.restrictions,
      );
      if (!draw) throw new InputError("Those rules don't leave anyone a valid match. Loosen one and try again.");
      ev.draw = draw;
      for (const p of ev.participants) {
        p.revealed = false;
        notify(ev, p.id, "draw", "The host redid the draw. Open the dashboard to see your new match.");
      }
      return;
    }
    case "draw.slotIn": {
      // Fit one newcomer in by changing a single existing match: giver -> newcomer -> giver's old match.
      hostOnly(auth);
      const newbie = find(ev, b.id);
      const draw = (ev.draw ??= {});
      if (newbie.id in draw) return;
      const blocked = blockedSet(ev.restrictions);
      const givers = Object.keys(draw).sort(() => Math.random() - 0.5);
      for (const g of givers) {
        const r = draw[g];
        if (canDraw(blocked, g, newbie.id) && canDraw(blocked, newbie.id, r)) {
          draw[g] = newbie.id;
          draw[newbie.id] = r;
          const giver = ev.participants.find((p) => p.id === g);
          if (giver) {
            giver.revealed = false;
            notify(ev, g, "draw", "Your match changed. Open the dashboard to see who you have now.");
          }
          return;
        }
      }
      throw new InputError(`There's no way to fit ${newbie.name} in without breaking a rule. Redo the whole draw instead.`);
    }
    default:
      throw new InputError("Unknown action.");
  }
}
