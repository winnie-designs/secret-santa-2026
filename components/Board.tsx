"use client";

import { useRef, useState } from "react";
import { timeAgo } from "@/lib/format";
import { shrinkImage } from "@/lib/image";
import { Icon } from "./Icon";
import type { Comment, EventView, Focus, Post } from "@/lib/types";
import { ActionMenu, Avatar, Button, IconButton, Modal, PEN, Quiet, Scribble, Sketch, useToast } from "./ui";

type Act = (body: { type: string } & Record<string, unknown>) => Promise<EventView>;

/**
 * Picking one photo to attach (to a post or a reply): shrunk in the browser so it stays light
 * for everyone loading the board. Returns the photo, a way to open the file picker, and the hidden input.
 */
function useAttachPhoto(start: string | null = null) {
  const toast = useToast();
  const [photo, setPhoto] = useState<string | null>(start);
  const input = useRef<HTMLInputElement>(null);
  const fileInput = (
    <input
      ref={input}
      type="file"
      accept="image/*"
      hidden
      onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        try {
          setPhoto(await shrinkImage(file, 1000, 0.8));
        } catch (err) {
          toast((err as Error).message);
        }
      }}
    />
  );
  return { photo, setPhoto, pick: () => input.current?.click(), fileInput };
}

/** The photo waiting to be posted, with an × to take it off. */
function PhotoPreview({ src, onRemove, small }: { src: string; onRemove: () => void; small?: boolean }) {
  return (
    <div className={`composer-photo ${small ? "small" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="The photo you're adding" />
      <span className="composer-photo-remove">
        <IconButton icon="x" label="Remove photo" size={16} onClick={onRemove} />
      </span>
    </div>
  );
}

export function Board({ view, act }: { view: EventView; act: Act }) {
  const toast = useToast();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  // Small screens: the post box opens in a popup from the red button instead of sitting above the feed.
  const [composeOpen, setComposeOpen] = useState(false);
  const { photo, setPhoto, pick, fileInput } = useAttachPhoto();
  const ready = !!draft.trim() || !!photo;
  const me = view.me.participantId ?? "organizer";

  const person = (id: string) =>
    id === "organizer"
      ? { name: view.organizerName, avatar: undefined, avatarFocus: undefined }
      : view.participants.find((p) => p.id === id) ?? { name: "Someone who left", avatar: undefined, avatarFocus: undefined };

  async function post() {
    if (!ready) return;
    setBusy(true);
    try {
      await act({ type: "post.add", text: draft, image: photo });
      setDraft("");
      setPhoto(null);
      setComposeOpen(false);
    } catch (e) {
      toast((e as Error).message);
    }
    setBusy(false);
  }

  const posts = view.posts.slice().sort((a, b) => b.createdAt - a.createdAt);

  const composerActions = (
    <div className="composer-actions">
      <IconButton icon="image" redHover label={photo ? "Change photo" : "Add a photo"} size={18} onClick={pick} />
      <Quiet className="red-hover" onClick={post} disabled={busy || !ready}>
        {busy ? "Posting…" : "Post"}
      </Quiet>
    </div>
  );
  // An outlined box with what you write and the photo you picked. Wider screens keep the photo + Post
  // buttons inside the box; the small-screen pop-up puts them underneath it.
  const composer = (popup: boolean) => (
    <div className={`composer ${popup ? "composer-popup" : ""}`}>
      <div className="field-control composer-box">
        <textarea
          className="input"
          aria-label="Write a post"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Say something naughty or nice to the group…"
          rows={3}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) post();
          }}
        />
        {photo && <PhotoPreview src={photo} onRemove={() => setPhoto(null)} />}
        {!popup && composerActions}
        <Scribble radius={14} stroke="var(--ink)" roughness={1} width={popup ? PEN * 0.55 : undefined} />
      </div>
      {popup && composerActions}
    </div>
  );

  return (
    <section id="board">
      {fileInput}
      {/* Wider screens: the post box sits above the feed. */}
      <div className="compose-inline">
        <div className="section-head">
          <div className="left">
            <h2>Post an update</h2>
          </div>
        </div>
        {composer(false)}
      </div>

      <div className="section-head board-head">
        <div className="left">
          <h2>Community board</h2>
          <p className="ink-2">Status report? Roast column?</p>
        </div>
      </div>
      <div className="posts">
        {posts.length === 0 && <p className="muted" style={{ textAlign: "center", padding: "12px 0" }}>No posts yet. Be the first to say hello.</p>}
        {posts.map((p) => (
          <PostCard key={p.id} post={p} me={me} isHost={!!view.host} person={person} act={act} />
        ))}
      </div>

      {/* Small screens: a red button in the corner opens the post box. */}
      <div className="compose-fab">
        <Button variant="red" onClick={() => setComposeOpen(true)}>
          <Icon name="plus" size={18} />
          Post an update
        </Button>
      </div>
      {composeOpen && (
        <Modal open centered onClose={() => setComposeOpen(false)} title="Post an update">
          {composer(true)}
        </Modal>
      )}
    </section>
  );
}

function PostCard({
  post,
  me,
  isHost,
  person,
  act,
}: {
  post: Post;
  me: string;
  isHost: boolean;
  person: (id: string) => { name: string; avatar?: string; avatarFocus?: Focus };
  act: Act;
}) {
  const toast = useToast();
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const replyPhoto = useAttachPhoto();
  const replyReady = !!reply.trim() || !!replyPhoto.photo;
  const author = person(post.authorId);
  const mine = post.authorId === me;
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function run(body: { type: string } & Record<string, unknown>) {
    setBusy(true);
    try {
      await act(body);
      return true;
    } catch (e) {
      toast((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sketch as="article" className="post">
      <div className="post-head">
        <Avatar name={author.name} src={author.avatar} focus={author.avatarFocus} size={34} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{author.name}</b>
          <div className="small muted">
            {timeAgo(post.createdAt)}
            {post.editedAt && " · edited"}
          </div>
        </div>
        {(mine || isHost) && (
          <ActionMenu
            label="Post options"
            items={[
              ...(mine ? [{ label: "Edit", icon: "edit", onSelect: () => setEditing(true) }] : []),
              {
                label: "Delete",
                icon: "trash",
                danger: true,
                onSelect: () => setConfirmDelete(true),
              },
            ]}
          />
        )}
      </div>
      <ConfirmDelete
        what="post"
        open={confirmDelete}
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (await run({ type: "post.delete", postId: post.id })) setConfirmDelete(false);
        }}
      />
      {editing ? (
        <EditBox
          label="Edit your post"
          text={post.text}
          image={post.image}
          busy={busy}
          onCancel={() => setEditing(false)}
          onSave={async (text, image) => {
            if (await run({ type: "post.edit", postId: post.id, text, image })) setEditing(false);
          }}
        />
      ) : (
        <>
          {post.text && <p className="post-text">{post.text}</p>}
          {post.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={post.image} alt={`Photo from ${author.name}`} className="post-photo" loading="lazy" />
          )}
        </>
      )}

      {post.comments.length > 0 && (
        <div className="comments">
          {post.comments.map((c) => (
            <Reply key={c.id} postId={post.id} comment={c} me={me} isHost={isHost} person={person} busy={busy} run={run} />
          ))}
        </div>
      )}

      {replyPhoto.photo && <PhotoPreview src={replyPhoto.photo} onRemove={() => replyPhoto.setPhoto(null)} small />}
      <form
        className="reply-row"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!replyReady) return;
          if (await run({ type: "comment.add", postId: post.id, text: reply, image: replyPhoto.photo })) {
            setReply("");
            replyPhoto.setPhoto(null);
          }
        }}
      >
        <span className="field-control" style={{ flex: 1 }}>
          <input className="input" style={{ fontSize: 14, padding: "6px 2px 8px" }} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply…" aria-label="Write a reply" />
          <Scribble shape="line" stroke="var(--faint)" roughness={1} single width={PEN * 0.5} />
        </span>
        <IconButton icon="image" redHover label={replyPhoto.photo ? "Change photo" : "Add a photo"} size={18} onClick={replyPhoto.pick} />
        {replyPhoto.fileInput}
        <Quiet type="submit" className="red-hover" disabled={busy || !replyReady}>
          Reply
        </Quiet>
      </form>
    </Sketch>
  );
}

/** One reply under a post, with a "…" menu: Edit (your own) and Delete (yours, or any as host). */
function Reply({
  postId,
  comment: c,
  me,
  isHost,
  person,
  busy,
  run,
}: {
  postId: string;
  comment: Comment;
  me: string;
  isHost: boolean;
  person: (id: string) => { name: string; avatar?: string; avatarFocus?: Focus };
  busy: boolean;
  run: (body: { type: string } & Record<string, unknown>) => Promise<boolean>;
}) {
  const who = person(c.authorId);
  const mine = c.authorId === me;
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <div className="comment">
      <Avatar name={who.name} src={who.avatar} focus={who.avatarFocus} size={26} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <span className="who">{who.name}</span>
        <span className="muted small">
          {timeAgo(c.createdAt)}
          {c.editedAt && " · edited"}
        </span>
        {editing ? (
          <EditBox
            label="Edit your reply"
            text={c.text}
            image={c.image}
            busy={busy}
            small
            onCancel={() => setEditing(false)}
            onSave={async (text, image) => {
              if (await run({ type: "comment.edit", postId, commentId: c.id, text, image })) setEditing(false);
            }}
          />
        ) : (
          <>
            {c.text && <div className="post-text">{c.text}</div>}
            {c.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.image} alt={`Photo from ${who.name}`} className="post-photo comment-photo" loading="lazy" />
            )}
          </>
        )}
      </div>
      {(mine || isHost) && (
        <ActionMenu
          label="Reply options"
          items={[
            ...(mine ? [{ label: "Edit", icon: "edit", onSelect: () => setEditing(true) }] : []),
            { label: "Delete", icon: "trash", danger: true, onSelect: () => setConfirmDelete(true) },
          ]}
        />
      )}
      <ConfirmDelete
        what="reply"
        open={confirmDelete}
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (await run({ type: "comment.delete", postId, commentId: c.id })) setConfirmDelete(false);
        }}
      />
    </div>
  );
}

/** Asks before a post or reply is deleted. */
function ConfirmDelete({
  what,
  open,
  busy,
  onCancel,
  onConfirm,
}: {
  what: "post" | "reply";
  open: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={`are you sure you want to delete this ${what}?`} sub="teddy supports your first amendment rights">
      <div className="sheet-actions" style={{ marginTop: 0 }}>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="red" disabled={busy} onClick={onConfirm}>
          {busy ? "Deleting…" : "Delete"}
        </Button>
      </div>
    </Modal>
  );
}

/** Changing a post or reply in place: the same box as writing a post, with the words and photo filled in. */
function EditBox({
  label,
  text: startText,
  image: startImage,
  busy,
  small,
  onCancel,
  onSave,
}: {
  label: string;
  text: string;
  image?: string;
  busy: boolean;
  small?: boolean;
  onCancel: () => void;
  /** The photo is left out when unchanged, null when taken off, or the new picture. */
  onSave: (text: string, image: string | null | undefined) => Promise<void>;
}) {
  const [text, setText] = useState(startText);
  const { photo, setPhoto, pick, fileInput } = useAttachPhoto(startImage ?? null);
  const ready = !!text.trim() || !!photo;
  const save = () => {
    if (!ready || busy) return;
    void onSave(text, photo === (startImage ?? null) ? undefined : photo);
  };
  return (
    <div className={`field-control composer-box post-edit ${small ? "small" : ""}`}>
      <textarea
        className="input"
        aria-label={label}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={small ? 2 : 3}
        autoFocus
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
          if (e.key === "Escape") onCancel();
        }}
      />
      {photo && <PhotoPreview src={photo} onRemove={() => setPhoto(null)} small={small} />}
      <div className="composer-actions">
        <IconButton icon="image" redHover label={photo ? "Change photo" : "Add a photo"} size={18} onClick={pick} />
        {fileInput}
        <Quiet onClick={onCancel}>Cancel</Quiet>
        <Button size="sm" onClick={save} disabled={busy || !ready}>
          {busy ? "Saving…" : "Save"}
        </Button>
      </div>
      <Scribble radius={14} stroke="var(--ink)" roughness={1} />
    </div>
  );
}
