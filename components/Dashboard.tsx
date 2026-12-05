"use client";

import Link from "next/link";
import { focusStyle } from "@/lib/picture";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { copy, personalLink } from "@/lib/client";
import { countdown, dayToDate, firstName, longDate, money, shortDate, timeAgo } from "@/lib/format";
import type { EventView } from "@/lib/types";
import { Board } from "./Board";
import { HostSettings, type HostTab } from "./HostSettings";
import { Icon } from "./Icon";
import { QrCode } from "./QrCode";
import { Avatar, BackButton, Button, Field, Friends, IconButton, ImagePicker, Logo, Modal, Quiet, Scribble, Shine, Sketch, useToast } from "./ui";
import { WishForm, Wishlist } from "./Wishlist";

type Act = (body: { type: string } & Record<string, unknown>) => Promise<EventView>;

/** On small screens the page is split into these, picked from the dock at the bottom. */
type DockTab = "home" | "countdown" | "guests" | "profile";
/** The middle item isn't a page: it opens the add-a-wish form over whichever page you're on. */
const DOCK: ({ tab: DockTab; label: string; icon: string } | { tab: "wish"; label: string; icon: string })[] = [
  { tab: "home", label: "Home", icon: "home" },
  { tab: "countdown", label: "Countdown", icon: "clock" },
  { tab: "wish", label: "Add a wish", icon: "giftAdd" },
  { tab: "guests", label: "Guests", icon: "partyHat" },
  { tab: "profile", label: "Profile", icon: "user" },
];

export function Dashboard({ view, act, myKey }: { view: EventView; act: Act; myKey: string | null }) {
  const greeting = useFitOneLine<HTMLHeadingElement>(view.me.name);
  const toast = useToast();
  const meId = view.me.participantId;
  const [selected, setSelected] = useState<string | null>(null);
  const [hostTab, setHostTab] = useState<HostTab | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [addRequest, setAddRequest] = useState(0);
  const [tab, setTab] = useState<DockTab>("home");
  // The add-a-wish form opened from the dock. Closing it leaves you on the page you were on.
  const [quickWish, setQuickWish] = useState(false);
  // Wider screens show everything at once; "pane-off" only hides a section on small screens.
  const pane = (t: DockTab) => (tab === t ? "pane" : "pane pane-off");

  function go(t: DockTab) {
    setTab(t);
    window.scrollTo({ top: 0 });
  }

  // Default wishlist: your person's; then your own; for a host outside the draw, the first guest.
  const ownerId =
    selected && view.participants.some((p) => p.id === selected)
      ? selected
      : view.match?.id ?? meId ?? view.participants[0]?.id ?? null;

  // Pop up anything new that arrives while the page is open.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!seen.current) {
      seen.current = new Set(view.notices.map((n) => n.id));
      return;
    }
    for (const n of view.notices) {
      if (!seen.current.has(n.id)) {
        seen.current.add(n.id);
        if (!n.read) toast(n.text);
      }
    }
  }, [view.notices, toast]);

  // Picking someone shows their wishlist. On small screens that may mean switching back to home first,
  // so the scroll waits until the page has redrawn.
  const [wishScroll, setWishScroll] = useState(0);
  useEffect(() => {
    if (wishScroll) document.getElementById("wishlist")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [wishScroll]);
  function pick(id: string) {
    setSelected(id);
    setTab("home");
    setWishScroll((n) => n + 1);
  }

  return (
    <>
      <LightsStrip />
      <main className={`dash tab-${tab}`}>
        <header className="topbar">
          <div className="row" style={{ gap: 14, minWidth: 0 }}>
            <Logo />
          </div>
          <div className="row" style={{ gap: 6 }}>
            <Notifications view={view} act={act} />
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              aria-label="Your profile"
              title="Your profile"
              className="profile-btn"
            >
              <span className="jingle">
                <Avatar name={view.me.name} src={view.me.avatar} focus={view.me.avatarFocus} size={38} />
              </span>
            </button>
          </div>
        </header>

        {/* A full name, or a long one, leaves no room for the friends beside the greeting on phones: they go underneath. */}
        <section className={`hero ${/\s/.test(view.me.name.trim()) || view.me.name.trim().length > 8 ? "hero-long-name" : ""}`}>
          <div className="hero-main">
            <div className={pane("home")}>
              <h1 ref={greeting}>
                merry crisis,<br className="greet-break" /> <em>{firstName(view.me.name)}</em> <span className="sparkle">✨</span>
              </h1>
            </div>
            <div className={pane("countdown")}>
              {/* Small screens only: a header, and the friends again centred over the countdown on its own tab. */}
              <h2 className="countdown-title">
                Countdown to
                <span className="countdown-event">{view.name}</span>
              </h2>
              <Friends className="countdown-friends" />
              <SleighCountdown start={view.createdAt} date={view.date} />
            </div>
          </div>
          <div className={pane("home")}>
            <Friends className="friends" />
          </div>
        </section>

        <div className="dash-grid">
          <div className="side-col">
            <div className={pane("home")}>
              <EventCard view={view} />
            </div>
            <div className={pane("guests")}>
              {/* Small screens only: the guests tab's header (the community board follows the guest list). */}
              <h2 className="guests-title">Guests</h2>
              <GuestList view={view} onPick={pick} onAdd={view.host ? () => setHostTab("guests") : undefined} />
              {view.host && (
                <div className="host-btn">
                  <Button variant="ghost" size="sm" onClick={() => setHostTab("overview")}>
                    Host settings
                    {view.host.drawIssue && <span className="issue-dot" aria-label="needs a look" />}
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className="main-col">
            <div className={pane("home")}>
              <DetailsCard
                view={view}
                onSeeList={() => view.match && pick(view.match.id)}
                onAddWish={() => {
                  if (!meId) return;
                  setSelected(meId);
                  setAddRequest((n) => n + 1);
                }}
              />
              <Wishlist view={view} act={act} ownerId={ownerId} onSelect={pick} addRequest={addRequest} />
            </div>
            <div className={pane("guests")}>
              <Board view={view} act={act} />
            </div>
            {/* Small screens only: the profile as its own page (wider screens open it from the top bar). */}
            {tab === "profile" && (
              <div className="pane pane-small-only">
                <Sketch as="section" className="profile-page" aria-label="Your profile">
                  <h2>Your profile</h2>
                  <ProfileForm view={view} act={act} myKey={myKey} />
                </Sketch>
              </div>
            )}
          </div>
        </div>
      </main>

      <nav className="dock" aria-label="Sections">
        {DOCK.map((d) =>
          d.tab === "wish" ? (
            // Only people in the draw have a wishlist.
            meId && (
              <button key={d.tab} type="button" className="dock-item" aria-haspopup="dialog" onClick={() => setQuickWish(true)}>
                <Icon name={d.icon} size={24} />
                <span className="dock-label">{d.label}</span>
              </button>
            )
          ) : (
            <button
              key={d.tab}
              type="button"
              className="dock-item"
              aria-current={tab === d.tab ? "page" : undefined}
              onClick={() => go(d.tab as DockTab)}
            >
              <Icon name={d.icon} size={24} />
              <span className="dock-label">{d.label}</span>
            </button>
          ),
        )}
      </nav>
      {/* Saving takes you to your wishlist to see it; closing leaves you where you were. */}
      {quickWish && meId && (
        <WishForm eventId={view.id} wish={null} act={act} onSaved={() => pick(meId)} onClose={() => setQuickWish(false)} />
      )}

      {hostTab && view.host && (
        <HostSettings view={view} act={act} tab={hostTab} setTab={setHostTab} onClose={() => setHostTab(null)} />
      )}
      {profileOpen && <ProfileModal view={view} act={act} myKey={myKey} onClose={() => setProfileOpen(false)} />}
    </>
  );
}

/** The string lights, tiled across the top. Every other copy is mirrored so the wire joins up. */
function LightsStrip() {
  return (
    <div className="dash-lights" aria-hidden="true">
      <div style={{ display: "flex", justifyContent: "center", position: "absolute", left: "50%", top: -10, transform: "translateX(-50%)" }}>
        {Array.from({ length: 8 }, (_, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src="/art/lights.webp"
            alt=""
            style={{ height: 100, width: "auto", position: "static", marginLeft: i ? -12 : 0, transform: i % 2 ? "scaleX(-1)" : undefined }}
          />
        ))}
      </div>
    </div>
  );
}

/* --- The exchange: picture, name, description --------------------- */

function EventCard({ view }: { view: EventView }) {
  const f = view.imageFocus ?? { x: 50, y: 50 };
  return (
    <Sketch as="section" className="event-card" aria-label="The exchange">
      {view.image && (
        <div className="event-card-img">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={view.image} alt="" style={focusStyle(f)} />
        </div>
      )}
      <div className="event-card-text">
        <div className="event-card-name">{view.name}</div>
        {view.description && <p className="event-card-desc">{view.description}</p>}
      </div>
      <BackButton href="/" className="event-card-back">
        Select a different exchange
      </BackButton>
    </Sketch>
  );
}

/* --- Guest list (left column) ------------------------------------- */

function GuestList({
  view,
  onPick,
  onAdd,
}: {
  view: EventView;
  onPick: (id: string) => void;
  onAdd?: () => void;
}) {
  const joined = view.participants.filter((p) => p.joined).length;
  // Small screens only: the card folds down to its header, so the community board below is a short scroll away.
  const [folded, setFolded] = useState(false);
  return (
    <Sketch as="aside" className={`guests ${folded ? "is-folded" : ""}`} aria-label="Guest list">
      <div className="spread guests-head" style={{ padding: "0 8px 10px" }}>
        <span className="eyebrow">Guest list</span>
        <span className="small muted">
          {joined}/{view.participants.length} joined
        </span>
      </div>
      <button type="button" className="spread guests-fold" aria-expanded={!folded} onClick={() => setFolded((f) => !f)}>
        <span className="eyebrow">Guest list</span>
        <span className="row" style={{ gap: 6 }}>
          <span className="small muted">
            {joined}/{view.participants.length} joined
          </span>
          <Icon name="caret" size={18} className="guests-fold-caret" />
        </span>
      </button>
      <div className="stack guest-stack" style={{ gap: 2 }}>
        {view.participants.map((p) => {
          const count = view.wishes.filter((w) => w.ownerId === p.id).length;
          const isMe = p.id === view.me.participantId;
          return (
            <button key={p.id} type="button" className={`guest ${p.joined ? "" : "guest-pending"}`} onClick={() => onPick(p.id)}>
              <Avatar name={p.name} src={p.avatar} focus={p.avatarFocus} size={36} />
              <span style={{ minWidth: 0 }}>
                <span className="guest-name">
                  <span className="guest-name-text">
                    {p.name}
                    <Scribble shape="underline" draw stroke="var(--red-muted)" />
                  </span>
                  {isMe && <span className="tag">(you)</span>}
                  {p.isOrganizer && !isMe && <span className="tag">(host)</span>}
                </span>
                <span className="guest-meta" style={{ display: "block" }}>
                  {p.joined ? `${count} ${count === 1 ? "wish" : "wishes"}` : "Invited"}
                </span>
                {!p.joined && <span className="guest-pending-note">Invited</span>}
              </span>
            </button>
          );
        })}
      </div>
      {onAdd && (
        <div className="guest-actions">
          <Quiet icon="plus" circleIcon onClick={onAdd}>
            Add a guest
          </Quiet>
        </div>
      )}
    </Sketch>
  );
}

/* --- Match + countdown -------------------------------------------- */

function Countdown({ date }: { date: string }) {
  const now = useNow();
  const c = countdown(date, now);
  if (c.done) return <div className="fact-value">{c.today ? "It’s gift day !" : "The exchange has happened"}</div>;
  return (
    <div className="countdown" aria-label={`${c.days} days, ${c.hours} hours, ${c.minutes} minutes, ${c.seconds} seconds to go`}>
      <div>
        <b>{c.days}</b>
        <span>{c.days === 1 ? "day" : "days"}</span>
      </div>
      <div>
        <b>{c.hours}</b>
        <span>hrs</span>
      </div>
      <div>
        <b>{c.minutes}</b>
        <span>min</span>
      </div>
      <div>
        <b>{c.seconds}</b>
        <span>sec</span>
      </div>
    </div>
  );
}

/** The time, ticking once a second. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/**
 * The countdown as a trip: the sleigh rides a hand-drawn line from the day the exchange
 * was set up to gift day, and the stretch behind it turns red.
 */
function SleighCountdown({ start, date }: { start: number; date: string }) {
  const now = useNow();
  const day = dayToDate(date);
  const end = day.getTime();
  // The ride starts on Dec 1 of the exchange's year (or when the exchange was made, if the swap is before then).
  const dec1 = new Date(day.getFullYear(), 11, 1).getTime();
  const from = dec1 < end ? dec1 : start;
  const total = Math.max(1, end - from);
  const progress = Math.min(1, Math.max(0, (now - from) / total));
  // Slide in from the start on first load.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setShown(progress), 80);
    return () => clearTimeout(t);
  }, [progress]);
  const pct = shown * 100;
  const seed = 4242;

  return (
    <div className="sleigh-countdown">
      <div className="sleigh-track" aria-hidden="true">
        <div className="sleigh-line">
          <Scribble shape="line" seed={seed} stroke="var(--faint)" roughness={1.2} inset={0} />
        </div>
        <div className="sleigh-line sleigh-line-done" style={{ clipPath: `inset(-10px ${100 - pct}% -10px -10px)` }}>
          <Scribble shape="line" seed={seed} stroke="var(--red-muted)" roughness={1.2} inset={0} />
        </div>
        <div className="sleigh-rider" style={{ left: `${pct}%`, transform: `translateX(-${pct}%)` }}>
          {progress < 1 && (
            <span className="sleigh-snow">
              {SNOW.map((f, i) => (
                <i
                  key={i}
                  style={
                    {
                      "--dx": `${f.dx}px`,
                      "--dy": `${f.dy}px`,
                      "--size": `${f.size}px`,
                      borderRadius: f.shape,
                      animationDelay: `${f.delay}s`,
                      animationDuration: `${f.duration}s`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </span>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/art/sleigh.png" alt="" className="sleigh" />
        </div>
        <div className="tree-end">
          <Tree />
          <span className="sleigh-end">
            {shortDate(date)}
            <Shine spread="below" scale={0.085} />
          </span>
        </div>
      </div>
      <Countdown date={date} />
    </div>
  );
}

/** Snow kicked up behind the runners: each flake arcs up and back, then drifts down and fades. */
const SNOW = Array.from({ length: 20 }, (_, i) => {
  const r = (n: number) => {
    const x = Math.sin((i + 1) * 12.9898 * n) * 43758.5453;
    return x - Math.floor(x);
  };
  return {
    dx: -(30 + r(1) * 70),
    dy: -(14 + r(2) * 34),
    size: 3 + Math.round(r(3) * 5),
    // Uneven little clumps, never perfect circles.
    shape: `${40 + Math.round(r(6) * 25)}% ${60 - Math.round(r(7) * 25)}% ${45 + Math.round(r(8) * 20)}% ${55 - Math.round(r(9) * 20)}% / ${50 + Math.round(r(10) * 20)}% ${45 + Math.round(r(11) * 20)}% ${55 - Math.round(r(12) * 20)}% ${50 - Math.round(r(13) * 15)}%`,
    delay: +(r(4) * 1.4).toFixed(2),
    duration: +(0.9 + r(5) * 0.7).toFixed(2),
  };
});

/** Where the sparkles sat in the drawing (percent of the tree picture), so they can twinkle. */
const SPARKLES = [
  { x: 44.3, y: 1.8, s: 2.3 },
  { x: 28.6, y: 36.1, s: 5.4 },
  { x: 71.2, y: 36.7, s: 5.7 },
  { x: 75.5, y: 42.4, s: 2.6 },
  { x: 26.7, y: 43.5, s: 3.1 },
  { x: 9.5, y: 46.3, s: 1.4 },
  { x: 90.3, y: 48.7, s: 1.4 },
  { x: 80.8, y: 58.6, s: 5.7 },
  { x: 19.6, y: 63.3, s: 2.5 },
  { x: 3.8, y: 70.7, s: 5.1 },
  { x: 92.6, y: 80.5, s: 3.3 },
  { x: 2.7, y: 83.1, s: 4.3 },
  { x: 96.5, y: 86.0, s: 5.1 },
];

function Tree() {
  return (
    <span className="tree">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/art/tree.png" alt="" />
      {SPARKLES.map((p, i) => (
        <svg
          key={i}
          className="twinkle"
          viewBox="-1 -1 2 2"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: `${p.s * 1.9}%`,
            animationDelay: `${((i * 0.37) % 1.9).toFixed(2)}s`,
            animationDuration: `${(1.6 + ((i * 0.53) % 1.2)).toFixed(2)}s`,
          }}
          aria-hidden="true"
        >
          {p.s < 2 ? (
            <circle r="0.55" />
          ) : (
            <path d="M0 -1 Q0.14 -0.14 1 0 Q0.14 0.14 0 1 Q-0.14 0.14 -1 0 Q-0.14 -0.14 0 -1Z" />
          )}
        </svg>
      ))}
    </span>
  );
}

function DetailsCard({ view, onSeeList, onAddWish }: { view: EventView; onSeeList: () => void; onAddWish: () => void }) {
  const inDraw = !!view.me.participantId;
  const joined = view.participants.filter((p) => p.joined).length;
  return (
    <Sketch as="section" className="details-card" aria-label="Exchange details">
      <h2>Exchange details</h2>
      <div className="details-grid">
        <div className="fact details-person">
          {inDraw && view.match ? (
            <>
              <span className="eyebrow">Your person is:</span>
              <div className="row" style={{ gap: 14, alignItems: "center" }}>
                <Avatar name={view.match.name} src={view.match.avatar} focus={view.match.avatarFocus} size={56} />
                <div className="match-name">{view.match.name}</div>
              </div>
              <div>
                <Quiet onClick={onSeeList}>See their wishlist</Quiet>
              </div>
            </>
          ) : inDraw ? (
            <>
              <span className="eyebrow">Your person is:</span>
              <div className="match-name" style={{ fontSize: 32 }}>
                On its way
              </div>
              <p className="small ink-2">{view.organizerName} is sorting out the draw. Check back soon.</p>
            </>
          ) : (
            <>
              <span className="eyebrow">You’re the host</span>
              <div className="match-name" style={{ fontSize: 32 }}>
                Running the show
              </div>
              <p className="small ink-2">
                {joined} of {view.participants.length} people have joined.
              </p>
            </>
          )}
        </div>
        <div className="details-facts">
          <div className="fact">
            <span className="eyebrow">Exchange day</span>
            <span className="fact-value">{longDate(view.date)}</span>
          </div>
          <div className="fact">
            <span className="eyebrow">Budget</span>
            <span className="fact-value">{money(view.budget)} per gift</span>
          </div>
          {inDraw && (
            <div className="details-cta">
              <Button variant="red" size="lg" onClick={onAddWish}>
                Add to my wishlist
              </Button>
            </div>
          )}
        </div>
      </div>
    </Sketch>
  );
}

/* --- Notifications ------------------------------------------------ */

function Notifications({ view, act }: { view: EventView; act: Act }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const unread = view.notices.filter((n) => !n.read).length;
  const list = view.notices.slice().reverse();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    // Phones: the page behind holds still while the list is open, so only the list scrolls.
    const root = document.documentElement;
    const lock = window.matchMedia("(max-width: 900px)").matches;
    if (lock) root.style.overflow = "hidden";
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      if (lock) root.style.overflow = "";
    };
  }, [open]);

  return (
    // Jingles every few seconds while there's something unread (and the list isn't open).
    <div className={`bell-wrap ${unread > 0 && !open ? "ringing" : ""}`} ref={wrap}>
      <IconButton
        icon="bell"
        redHover
        size={34}
        label={unread ? `Notifications, ${unread} new` : "Notifications"}
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next && unread) setTimeout(() => act({ type: "notices.read" }).catch(() => {}), 1200);
        }}
      />
      {unread > 0 && <span className="bell-count">{unread > 9 ? "9+" : unread}</span>}
      {open && (
        <div className="popover" role="dialog" aria-label="Notifications">
          <Scribble radius={18} stroke="var(--ink)" />
          <h3>Notifications</h3>
          {/* Only the list scrolls, so the outline and title stay put. */}
          <div className="popover-list">
            {list.length === 0 ? (
              <p className="muted small" style={{ padding: "4px 12px 12px" }}>
                Nothing yet. You’ll hear here when your match adds to their wishlist or someone posts on the board.
              </p>
            ) : (
              list.map((n) => (
                <div key={n.id} className={`notice ${n.read ? "" : "unread"}`}>
                  <span className={`pip ${n.read ? "" : "on"}`} />
                  <div>
                    <div>{n.text}</div>
                    <div className="small muted">{timeAgo(n.createdAt)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* --- Profile ------------------------------------------------------ */

function ProfileModal({ view, act, myKey, onClose }: { view: EventView; act: Act; myKey: string | null; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} title="Your profile">
      <ProfileForm view={view} act={act} myKey={myKey} onClose={onClose} />
    </Modal>
  );
}

/** Name, email, photo and private link. In the modal it has Cancel and closes on save; on its own page it stays. */
function ProfileForm({ view, act, myKey, onClose }: { view: EventView; act: Act; myKey: string | null; onClose?: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(view.me.name);
  const [email, setEmail] = useState(view.me.email);
  const [avatar, setAvatar] = useState(view.me.avatar);
  const [avatarFocus, setAvatarFocus] = useState(view.me.avatarFocus);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inDraw = !!view.me.participantId;
  const link = myKey ? personalLink(view.id, myKey) : null;
  // Under the private link: nothing, the link itself (after copying it), or its QR code.
  const [shown, setShown] = useState<"link" | "qr" | null>(null);

  return (
    <form
      className="stack"
      style={{ gap: 22 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await act({ type: "profile", name, email, avatar: inDraw ? avatar ?? null : undefined, avatarFocus });
          toast("Profile saved.");
          if (onClose) onClose();
          else setBusy(false);
        } catch (err) {
          setError((err as Error).message);
          setBusy(false);
        }
      }}
    >
      {inDraw && (
        <ImagePicker
          value={avatar}
          onChange={setAvatar}
          round
          height={104}
          label="Add a photo"
          max={500}
          focus={avatarFocus}
          onFocusChange={setAvatarFocus}
        />
      )}
      <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} />
      <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      {link && (
        <div className="stack" style={{ gap: 6 }}>
          <span className="field-label">{view.host ? "Your host link" : "Your private link"}</span>
          <span className="small muted">Open it on another device to get back in. Don’t share it.</span>
          <div className="row wrap" style={{ gap: 18 }}>
            <Quiet
              icon="copy"
              onClick={async () => {
                setShown("link");
                toast((await copy(link)) ? "Link copied." : "Couldn’t copy. Select the link instead.");
              }}
            >
              Copy link
            </Quiet>
            <Quiet icon="qr" aria-expanded={shown === "qr"} onClick={() => setShown(shown === "qr" ? null : "qr")}>
              {shown === "qr" ? "Hide QR code" : "Show QR code"}
            </Quiet>
          </div>
          {shown === "link" && (
            <Sketch className="linkbox linkbox-full">
              <code>{link}</code>
            </Sketch>
          )}
          {shown === "qr" && (
            <div className="qr-panel">
              <QrCode value={link} label={`QR code for your ${view.host ? "host" : "private"} link`} />
              <span className="small muted">
                Point your phone’s camera at this and tap the link that pops up. It opens secret santeddy there, signed
                in as you.
              </span>
            </div>
          )}
        </div>
      )}
      {error && <span className="field-error">{error}</span>}
      <div className="sheet-actions" style={{ marginTop: 0 }}>
        {onClose && (
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          Save
        </Button>
      </div>
    </form>
  );
}

/**
 * When a heading is kept to one line (on phones, by CSS), shrinks its text just enough to fit the width.
 * Does nothing where the heading is allowed to wrap.
 */
function useFitOneLine<T extends HTMLElement>(text: string) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.closest(".hero") ?? el?.parentElement;
    if (!el || !box) return;
    const fit = () => {
      el.style.fontSize = "";
      if (getComputedStyle(el).whiteSpace !== "nowrap") return;
      const over = el.scrollWidth / el.clientWidth;
      if (over > 1) el.style.fontSize = `${Math.floor((parseFloat(getComputedStyle(el).fontSize) / over) * 10) / 10}px`;
    };
    fit();
    document.fonts?.ready.then(fit);
    const watch = new ResizeObserver(fit);
    watch.observe(box);
    return () => watch.disconnect();
  }, [text]);
  return ref;
}
