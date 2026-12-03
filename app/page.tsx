"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { type Remembered, forget, rememberedEvents } from "@/lib/client";
import { Friends, Lights, LinkButton, Loop, Shine, Sketch } from "@/components/ui";
import { Icon } from "@/components/Icon";

export default function Home() {
  const [mine, setMine] = useState<Remembered[]>([]);

  // Only list exchanges that still exist (and drop any that were deleted).
  useEffect(() => {
    const remembered = rememberedEvents();
    Promise.all(
      remembered.map((e) =>
        fetch(`/api/events/${e.id}`, { cache: "no-store" })
          .then((r) => (r.ok ? e : (forget(e.id), null)))
          .catch(() => null),
      ),
    ).then((list) => setMine(list.filter((e): e is Remembered => !!e)));
  }, []);

  return (
    <main className="landing">
      <div className="landing-inner">
        <Lights className="lights" />
        <Friends className="friends" />
        <h1>it’s secret santa time !</h1>
        <div style={{ marginTop: 8 }}>
          <LinkButton href="/new" icon="gift">
            + Start an exchange
          </LinkButton>
        </div>

        {mine.length > 0 && (
          <Sketch className="card" style={{ width: "100%", marginTop: 26, textAlign: "left" }}>
            <div className="eyebrow" style={{ marginBottom: 10 }}>
              Your exchanges
            </div>
            <div className="stack exchange-list">
              {mine.map((e) => (
                <Link key={e.id} href={`/e/${e.id}`} className="guest shine-hover" style={{ textDecoration: "none" }}>
                  <Icon name="gift" />
                  <span className="exchange-text shine-text">
                    <span className="guest-name">{e.name}</span>
                    <span className="guest-meta" style={{ display: "block" }}>
                      {e.role === "organizer" ? "You’re the host" : "You’re a guest"}
                    </span>
                    <Shine spread="around" onHover scale={0.07} />
                  </span>
                  <span className="loop-target" style={{ marginLeft: "auto" }}>
                    <Icon name="arrow" size={18} />
                    <Loop pad={[-2, -2]} light />
                  </span>
                </Link>
              ))}
            </div>
          </Sketch>
        )}
      </div>
    </main>
  );
}
