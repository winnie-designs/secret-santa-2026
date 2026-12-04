"use client";

import { useEffect, useMemo, useState } from "react";
import { getKey } from "@/lib/client";
import { shrinkImage } from "@/lib/image";
import { CategoryArt } from "./CategoryArt";
import { firstName, hostFromUrl, money, possessive } from "@/lib/format";
import type { EventView, Focus, WishItem } from "@/lib/types";
import { focusStyle } from "@/lib/picture";
import { Icon } from "./Icon";
import { Button, Chip, Dropdown, Loop, Field, Friends, IconButton, ImagePicker, Modal, Sketch, TextArea, useToast } from "./ui";

type Sort = "new" | "old" | "low" | "high";
type Act = (body: { type: string } & Record<string, unknown>) => Promise<EventView>;

function sortWishes(list: WishItem[], sort: Sort) {
  const byPrice = (dir: 1 | -1) => (a: WishItem, b: WishItem) => {
    if (a.price === undefined && b.price === undefined) return b.createdAt - a.createdAt;
    if (a.price === undefined) return 1; // no price goes last
    if (b.price === undefined) return -1;
    return (a.price - b.price) * dir;
  };
  const copy = list.slice();
  if (sort === "new") return copy.sort((a, b) => b.createdAt - a.createdAt);
  if (sort === "old") return copy.sort((a, b) => a.createdAt - b.createdAt);
  return copy.sort(byPrice(sort === "low" ? 1 : -1));
}

export function Wishlist({
  view,
  act,
  ownerId,
  onSelect,
  addRequest = 0,
}: {
  view: EventView;
  act: Act;
  ownerId: string | null;
  onSelect: (id: string) => void;
  /** Bumped by the "add to wishlist" button in the nav. */
  addRequest?: number;
}) {
  const toast = useToast();
  const [sort, setSort] = useState<Sort>("new");
  const [editing, setEditing] = useState<WishItem | "new" | null>(null);
  // The wish shown large in a popup, by id so it stays up to date as the dashboard refreshes.
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = openId ? view.wishes.find((w) => w.id === openId) ?? null : null;

  useEffect(() => {
    if (addRequest) setEditing("new");
  }, [addRequest]);

  const meId = view.me.participantId;
  const owner = view.participants.find((p) => p.id === ownerId) ?? null;
  const isMine = !!meId && ownerId === meId;
  const isMatch = !!view.match && ownerId === view.match.id;
  const items = useMemo(
    () => sortWishes(view.wishes.filter((w) => w.ownerId === ownerId), sort),
    [view.wishes, ownerId, sort],
  );

  const title = "Wishlists";
  const sub = isMine
    ? "Add things you’d love. Your Santa gets a heads-up each time you add something."
    : isMatch
      ? "Me when I’m Santa"
      : owner
        ? "Peek for ideas, or just to be nosy."
        : "Pick someone from the guest list.";

  async function remove(w: WishItem) {
    if (!confirm(`remove “${w.title}”?`)) return;
    try {
      await act({ type: "wish.delete", id: w.id });
    } catch (e) {
      toast((e as Error).message);
    }
  }

  return (
    <>
      <section id="wishlist">
        <div className="section-head">
          <div className="left">
            <h2>{title}</h2>
            <p className="ink-2">{sub}</p>
          </div>
        </div>

        <div className="toolbar">
          <div className="row" style={{ gap: 18, flexWrap: "wrap" }}>
            {meId && (
              <Chip active={isMine} onClick={() => onSelect(meId)}>
                Mine
              </Chip>
            )}
            {view.match && (
              <Chip active={isMatch} onClick={() => onSelect(view.match!.id)}>
                <Icon name="gift" size={15} />
                {possessive(firstName(view.match.name))}
              </Chip>
            )}
            {owner && !isMine && !isMatch && <Chip active>{possessive(firstName(owner.name))}</Chip>}
          </div>
          <Dropdown
            label="Sort wishes"
            value={sort}
            onChange={setSort}
            options={[
              { value: "new", label: "Newest first" },
              { value: "old", label: "Oldest first" },
              { value: "low", label: "Price: low to high" },
              { value: "high", label: "Price: high to low" },
            ]}
          />
        </div>

        {items.length === 0 ? (
          <Sketch className="empty">
            <Friends className="friends" />
            {isMine ? (
              <>
                <p>Your wishlist is empty. Give your Santa a few ideas !</p>
                <Button variant="red" onClick={() => setEditing("new")}>
                  + Add your first wish
                </Button>
              </>
            ) : (
              <p>{owner ? `${firstName(owner.name)} hasn’t added anything yet.` : "Nothing here yet."}</p>
            )}
          </Sketch>
        ) : (
          <div className="wishes">
            {items.map((w) => (
              <Sketch
                as="article"
                key={w.id}
                className="wish wish-openable"
                role="button"
                tabIndex={0}
                aria-label={`Open “${w.title}”`}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("a, button")) return;
                  setOpenId(w.id);
                }}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
                  e.preventDefault();
                  setOpenId(w.id);
                }}
              >
                {w.image ? (
                  <div className="wish-img">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={w.image} alt="" style={focusStyle(w.imageFocus)} />
                  </div>
                ) : (
                  <div className="wish-img">
                    <CategoryArt title={w.title} link={w.link} />
                  </div>
                )}
                <div className="wish-body">
                  <div className="wish-title">{w.title}</div>
                  {w.price !== undefined && <div className="wish-price">{money(w.price)}</div>}
                  {w.notes && <div className="wish-notes">{w.notes}</div>}
                  {w.link && (
                    <a href={w.link} target="_blank" rel="noopener noreferrer" className="quiet" style={{ padding: "2px 0", justifySelf: "start" }}>
                      <Icon name="external" size={16} />
                      {hostFromUrl(w.link)}
                      <Loop pad={[7, 4]} />
                    </a>
                  )}
                  {/* Just the buttons here; the date added shows when the card is opened. */}
                  {(isMine || view.host) && (
                    <div className="wish-foot wish-foot-buttons">
                      {isMine && <IconButton icon="edit" label="Edit" size={17} onClick={() => setEditing(w)} />}
                      <IconButton icon="trash" label="Remove" circle="var(--red-ink)" size={17} onClick={() => remove(w)} />
                    </div>
                  )}
                </div>
              </Sketch>
            ))}
            {/* The next card's slot: where a new wish will go. */}
            {isMine && (
              <div className="wish-add-slot">
                <Button variant="red" className="btn-square" aria-label="Add a wish" title="Add a wish" onClick={() => setEditing("new")}>
                  <Icon name="plus" size={32} />
                </Button>
              </div>
            )}
          </div>
        )}

        {opened && (
          <WishDetail
            wish={opened}
            canEdit={isMine}
            canRemove={isMine || !!view.host}
            onEdit={() => {
              setOpenId(null);
              setEditing(opened);
            }}
            onRemove={async () => {
              await remove(opened);
            }}
            onClose={() => setOpenId(null)}
          />
        )}

        {editing && <WishForm eventId={view.id} wish={editing === "new" ? null : editing} act={act} onClose={() => setEditing(null)} />}
      </section>
    </>
  );
}

/** Asks the server for the product picture on a shop page. */
async function pictureFromLink(eventId: string, url: string, signal: AbortSignal) {
  const key = getKey(eventId);
  const res = await fetch(`/api/events/${eventId}/preview`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(key ? { "x-santa-key": key } : {}) },
    body: JSON.stringify({ url }),
    signal,
  });
  if (!res.ok) {
    const why = await res.json().catch(() => null);
    throw new Error(why?.error ?? "Couldn’t find a picture on that page. You can add one below.");
  }
  const blob = await res.blob();
  return shrinkImage(new File([blob], "picture", { type: blob.type }), 800);
}

/** A wish shown large: the whole picture, title, price, notes and shop link. */
function WishDetail({
  wish: w,
  canEdit,
  canRemove,
  onEdit,
  onRemove,
  onClose,
}: {
  wish: WishItem;
  canEdit: boolean;
  canRemove: boolean;
  onEdit: () => void;
  onRemove: () => Promise<void>;
  onClose: () => void;
}) {
  return (
    <Modal open onClose={onClose} title={w.title}>
      <div className="wish-detail">
        <div className="wish-detail-img">
          {w.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={w.image} alt="" />
          ) : (
            <CategoryArt title={w.title} link={w.link} />
          )}
        </div>
        {w.price !== undefined && <div className="wish-price wish-detail-price">{money(w.price)}</div>}
        {w.notes && <p className="wish-detail-notes">{w.notes}</p>}
        {w.link && (
          <a href={w.link} target="_blank" rel="noopener noreferrer" className="quiet" style={{ justifySelf: "start" }}>
            <Icon name="external" size={16} />
            Open on {hostFromUrl(w.link)}
            <Loop pad={[7, 4]} />
          </a>
        )}
        <div className="wish-foot">
          <span>Added {new Date(w.createdAt).toLocaleDateString(undefined, { month: "long", day: "numeric" })}</span>
          {canRemove && (
            <span className="row" style={{ gap: 0 }}>
              {canEdit && <IconButton icon="edit" label="Edit" size={18} onClick={onEdit} />}
              <IconButton icon="trash" label="Remove" circle="var(--red-ink)" size={18} onClick={() => void onRemove()} />
            </span>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function WishForm({
  eventId,
  wish,
  act,
  onClose,
  onSaved,
}: {
  eventId: string;
  wish: WishItem | null;
  act: Act;
  onClose: () => void;
  /** Called after a successful save, before onClose. */
  onSaved?: () => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState(wish?.title ?? "");
  const [image, setImage] = useState<string | undefined>(wish?.image);
  // Which part of the picture shows on the card: drag it and zoom in the picture box.
  const [imageFocus, setImageFocus] = useState<Focus>(wish?.imageFocus ?? { x: 50, y: 50 });
  const [link, setLink] = useState(wish?.link ?? "");
  const [price, setPrice] = useState(wish?.price !== undefined ? String(wish.price) : "");
  const [notes, setNotes] = useState(wish?.notes ?? "");
  // A picture found from the link can be swapped when the link changes; one you chose yourself stays.
  const [autoPic, setAutoPic] = useState(false);
  const [picNote, setPicNote] = useState<string | null>(null);

  useEffect(() => {
    const url = link.trim();
    if (!url || !/[a-z0-9-]\.[a-z]{2,}/i.test(url) || url === (wish?.link ?? "")) {
      setPicNote(null);
      return;
    }
    if (image && !autoPic) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setPicNote("Looking for a picture on that page…");
      try {
        const pic = await pictureFromLink(eventId, url, ctrl.signal);
        if (ctrl.signal.aborted) return;
        setImage(pic);
        setImageFocus({ x: 50, y: 50 });
        setAutoPic(true);
        setPicNote("Found a picture from the link.");
      } catch (err) {
        if (!ctrl.signal.aborted) setPicNote((err as Error).message || "Couldn’t find a picture on that page. You can add one below.");
      }
    }, 700);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // Only a new link should start a search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError("Say what the item is.");
    setBusy(true);
    try {
      await act({
        type: wish ? "wish.update" : "wish.add",
        id: wish?.id,
        title,
        image: image ?? null,
        imageFocus,
        link,
        price,
        notes,
      });
      toast(wish ? "Wish updated." : "Added to your wishlist.");
      onSaved?.();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={wish ? "Edit wish" : "Add a wish"} sub={wish ? undefined : "Your Santa will get a little heads-up."}>
      <form onSubmit={save} className="stack" style={{ gap: 22 }}>
        <Field label="Description" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Cosy wool socks, size M" />
        <div className="grid-2">
          <Field
            label="Link to the item"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="shop.com/socks"
            inputMode="url"
            hint={picNote}
          />
          <Field label="Price estimate" prefix="$" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="25" inputMode="decimal" />
        </div>
        <div className="field">
          <span className="field-label">
            Picture<em>optional</em>
          </span>
          <ImagePicker
            value={image}
            onChange={(v) => {
              setImage(v);
              setAutoPic(false);
              setPicNote(null);
            }}
            max={800}
            aspect={4 / 3}
            focus={imageFocus}
            onFocusChange={setImageFocus}
          />
        </div>
        <TextArea
          label="Notes"
          optional
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Any colour but yellow. Second-hand is great too."
          rows={3}
        />
        {error && <span className="field-error">{error}</span>}
        <div className="sheet-actions" style={{ marginTop: 4 }}>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : wish ? "Save" : "Add to wishlist"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
