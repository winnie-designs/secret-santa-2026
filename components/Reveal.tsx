"use client";

import { useState } from "react";
import { longDate, money } from "@/lib/format";
import type { EventView } from "@/lib/types";
import { Avatar, Button, Lights, Loop, Scribble, Shine } from "./ui";
import { Icon } from "./Icon";

const COLORS = ["#e2666c", "#f4a097", "#c9434f", "#ffd6cc", "#f2c26b", "#7fb08a", "#ffffff"];

async function burst() {
  const confetti = (await import("canvas-confetti")).default;
  const base = { colors: COLORS, disableForReducedMotion: true, scalar: 1.05, ticks: 260 };
  confetti({ ...base, particleCount: 120, spread: 80, startVelocity: 48, origin: { x: 0.5, y: 0.55 } });
  setTimeout(() => {
    confetti({ ...base, particleCount: 70, angle: 60, spread: 60, origin: { x: 0, y: 0.7 } });
    confetti({ ...base, particleCount: 70, angle: 120, spread: 60, origin: { x: 1, y: 0.7 } });
  }, 220);
}

export function Reveal({ view, onDone }: { view: EventView; onDone: () => Promise<unknown> }) {
  const [shown, setShown] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const match = view.match!;

  return (
    <div className="reveal" role="dialog" aria-modal="true" aria-label="Your Secret Santa match">
      <div className="reveal-inner">
        <Lights className="lights" />
        {!shown ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/art/gift-walk.gif" alt="" className="gift-walk" />
            <h1 style={{ fontSize: 40 }}>Ready to find out who you drew?</h1>
            <p className="ink-2">Make sure nobody’s peeking over your shoulder.</p>
            <Button
              variant="red"
              size="lg"
              onClick={() => {
                setShown(true);
                burst();
              }}
            >
              Reveal my person
            </Button>
          </>
        ) : (
          <>
            <div className="gift-tag">
              <Scribble radius={26} />
              <span className="eyebrow">Your person is:</span>
              <Avatar name={match.name} src={match.avatar} focus={match.avatarFocus} size={84} />
              <div className="match-name">{match.name}</div>
              <span className="ink-2" style={{ fontWeight: 700 }}>
                {money(view.budget)} budget · {longDate(view.date)}
              </span>
            </div>
            <p className="ink-2">Shh, keep it secret. Their wishlist is on your dashboard.</p>
            <button
              type="button"
              className="btn btn-primary arrow-btn shine-hover"
              disabled={leaving}
              onClick={async () => {
                setLeaving(true);
                try {
                  await onDone();
                } catch {
                  setLeaving(false);
                }
              }}
            >
              <span className="btn-label">
                <span className="shine-text">
                  Take me to my dashboard
                  <Shine spread="around" onHover scale={0.07} />
                </span>
                <span className="loop-target">
                  <Icon name="arrow" size={18} />
                  <Loop pad={[-2, -2]} light />
                </span>
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
