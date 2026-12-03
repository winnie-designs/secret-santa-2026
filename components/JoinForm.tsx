"use client";

import { useState } from "react";
import { focusStyle } from "@/lib/picture";
import { api, isHomeScreenApp } from "@/lib/client";
import { longDate, money } from "@/lib/format";
import type { PublicEvent } from "@/lib/types";
import { Button, Field, ImagePicker, Lights, Sketch } from "./ui";

export function JoinForm({
  pub,
  keyRejected,
  alreadyIn = false,
  onJoined,
}: {
  pub: PublicEvent;
  keyRejected: boolean;
  /** Opened from an invite link on a device that's already signed in to this exchange (e.g. the host's). */
  alreadyIn?: boolean;
  onJoined: (key: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [avatar, setAvatar] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Only ever drawn in the browser (the page shows "loading" on the server), so this is safe to read here.
  const inApp = isHomeScreenApp();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Add your name.");
    if (!email.trim()) return setError("Add the email your invite came to.");
    setBusy(true);
    try {
      const r = await api<{ key: string }>(`/api/events/${pub.id}/join`, { body: { name, email, avatar } });
      await onJoined(r.key);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="landing">
      <div className="landing-inner" style={{ gap: 22 }}>
        <Lights className="lights" />
        {pub.image && (
          <div style={{ position: "relative", width: 160, aspectRatio: "4 / 3", borderRadius: 18, overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pub.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", ...focusStyle(pub.imageFocus) }} />
          </div>
        )}
        <div className="stack" style={{ gap: 10, justifyItems: "center" }}>
          <span className="eyebrow">{pub.organizerName} invited you to</span>
          <h1>{pub.name}</h1>
          <p className="ink-2">
            {longDate(pub.date)} · {money(pub.budget)} budget · {pub.count} people
          </p>
        </div>

        {keyRejected && (
          <Sketch className="notice-line" stroke="var(--red-ink)">
            That private link isn’t active anymore. Join below, or ask {pub.organizerName} for a fresh one.
          </Sketch>
        )}

        {inApp && !keyRejected && (
          <Sketch className="notice-line" stroke="var(--ink)">
            Already joined in Safari? This icon can’t see that. Remove it, open your private link in Safari, and add
            it to your home screen again.
          </Sketch>
        )}

        {alreadyIn && (
          <Sketch className="notice-line" stroke="var(--ink)">
            This device is already signed in to this exchange.{" "}
            {/* A full page load, so the page drops the invite view and opens the dashboard. */}
            <a href={`/e/${pub.id}`}>
              Go to my dashboard
            </a>
          </Sketch>
        )}

        <Sketch as="section" className="card" stroke="var(--ink)" style={{ width: "100%", textAlign: "left", padding: "28px 28px 30px" }}>
          <form onSubmit={submit} className="stack" style={{ gap: 22 }}>
            <div className="stack" style={{ gap: 4 }}>
              <h2 style={{ fontSize: 24 }}>Make your profile</h2>
              <p className="ink-2 small">Then we’ll show you who you drew.</p>
            </div>
            <ImagePicker value={avatar} onChange={setAvatar} round height={112} label="Add a photo" max={500} />
            <Field label="Your name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" />
            <Field
              label="Your email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@email.com"
              hint="Use the address your invite was sent to."
              autoComplete="email"
            />
            {error && <span className="field-error">{error}</span>}
            <div>
              <Button type="submit" icon="gift" disabled={busy}>
                {busy ? "Joining…" : "Join and see who I drew"}
              </Button>
            </div>
          </form>
        </Sketch>
      </div>
    </main>
  );
}
