"use client";

import { useRef, useState } from "react";
import { timeAgo } from "@/lib/format";
import { shrinkImage } from "@/lib/image";
import { Icon } from "./Icon";
import type { EventView, Post } from "@/lib/types";
import { Avatar, Button, IconButton, Quiet, Scribble, Sketch, TextArea, useToast } from "./ui";

type Act = (body: { type: string } & Record<string, unknown>) => Promise<EventView>;

export function Board({ view, act }: { view: EventView; act: Act }) {
  const toast = useToast();
  const [draft, setDraft] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const ready = !!draft.trim() || !!photo;

  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    try {
      // Shrunk in the browser so the post stays light for everyone loading the board.
      setPhoto(await shrinkImage(file, 1000, 0.8));
    } catch (e) {
      toast((e as Error).message);
    }
  }
  const me = view.me.participantId ?? "organizer";

  const person = (id: string) =>
    id === "organizer"
      ? { name: view.organizerName, avatar: undefined }
      : view.participants.find((p) => p.id === id) ?? { name: "Someone who left", avatar: undefined };

  async function post() {
    if (!ready) return;
    setBusy(true);
    try {
      await act({ type: "post.add", text: draft, image: photo });
      setDraft("");
      setPhoto(null);
    } catch (e) {
      toast((e as Error).message);
    }
    setBusy(false);
  }

  const posts = view.posts.slice().sort((a, b) => b.createdAt - a.createdAt);

  return (
    <section id="board">
      <div className="section-head">
        <div className="left">
          <h2>Community board</h2>
          <p className="ink-2">Status update? Roast column?</p>
        </div>
      </div>

      <div className="composer">
        <TextArea
          aria-label="Write a post"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Write something for the group…"
          rows={3}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) post();
          }}
        />
        {photo && (
          <div className="composer-photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="The photo you're adding" />
            <span className="composer-photo-remove">
              <IconButton icon="x" label="Remove photo" size={16} onClick={() => setPhoto(null)} />
            </span>
          </div>
        )}
        <div className="row" style={{ justifyContent: "space-between" }}>
          <Quiet icon="image" onClick={() => fileInput.current?.click()}>
            {photo ? "Change photo" : "Add a photo"}
          </Quiet>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              void choosePhoto(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button size="sm" icon="chat" onClick={post} disabled={busy || !ready}>
            {busy ? "Posting…" : "Post"}
          </Button>
        </div>
      </div>

      <div className="posts">
        {posts.length === 0 && <p className="muted" style={{ textAlign: "center", padding: "12px 0" }}>No posts yet. Be the first to say hello.</p>}
        {posts.map((p) => (
          <PostCard key={p.id} post={p} me={me} isHost={!!view.host} person={person} act={act} />
        ))}
      </div>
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
  person: (id: string) => { name: string; avatar?: string };
  act: Act;
}) {
  const toast = useToast();
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const author = person(post.authorId);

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
        <Avatar name={author.name} src={author.avatar} size={34} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{author.name}</b>
          <div className="small muted">{timeAgo(post.createdAt)}</div>
        </div>
        {(post.authorId === me || isHost) && (
          <Quiet danger onClick={() => confirm("remove this post?") && run({ type: "post.delete", postId: post.id })}>
            Remove
          </Quiet>
        )}
      </div>
      {post.text && <p className="post-text">{post.text}</p>}
      {post.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.image} alt={`Photo from ${author.name}`} className="post-photo" loading="lazy" />
      )}

      {post.comments.length > 0 && (
        <div className="comments">
          {post.comments.map((c) => {
            const who = person(c.authorId);
            return (
              <div key={c.id} className="comment">
                <Avatar name={who.name} src={who.avatar} size={26} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span className="who">{who.name}</span>
                  <span className="muted small">{timeAgo(c.createdAt)}</span>
                  <div className="post-text">{c.text}</div>
                </div>
                {(c.authorId === me || isHost) && (
                  <Quiet
                    danger
                    aria-label="Remove reply"
                    onClick={() => confirm("remove this reply?") && run({ type: "comment.delete", postId: post.id, commentId: c.id })}
                  >
                    ×
                  </Quiet>
                )}
              </div>
            );
          })}
        </div>
      )}

      <form
        className="reply-row"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!reply.trim()) return;
          if (await run({ type: "comment.add", postId: post.id, text: reply })) setReply("");
        }}
      >
        <span className="field-control" style={{ flex: 1 }}>
          <input className="input" style={{ fontSize: 14, padding: "6px 2px 8px" }} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply…" aria-label="Write a reply" />
          <Scribble shape="line" stroke="var(--faint)" roughness={1} single />
        </span>
        <Quiet type="submit" disabled={busy || !reply.trim()}>
          Reply
        </Quiet>
      </form>
    </Sketch>
  );
}
