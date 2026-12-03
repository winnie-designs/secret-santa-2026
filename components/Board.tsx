"use client";

import { useState } from "react";
import { timeAgo } from "@/lib/format";
import type { EventView, Post } from "@/lib/types";
import { Avatar, Button, Quiet, Scribble, Sketch, TextArea, useToast } from "./ui";

type Act = (body: { type: string } & Record<string, unknown>) => Promise<EventView>;

export function Board({ view, act }: { view: EventView; act: Act }) {
  const toast = useToast();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const me = view.me.participantId ?? "organizer";

  const person = (id: string) =>
    id === "organizer"
      ? { name: view.organizerName, avatar: undefined }
      : view.participants.find((p) => p.id === id) ?? { name: "Someone who left", avatar: undefined };

  async function post() {
    if (!draft.trim()) return;
    setBusy(true);
    try {
      await act({ type: "post.add", text: draft });
      setDraft("");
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
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <Button size="sm" icon="chat" onClick={post} disabled={busy || !draft.trim()}>
            Post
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
      <p className="post-text">{post.text}</p>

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
