"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { copy, deleteExchange, getKey, inviteLink, personalLink } from "@/lib/client";
import { inviteBody, inviteSubject, mailto } from "@/lib/invite";
import type { EventView, PersonView } from "@/lib/types";
import { DetailsFields, type DetailsDraft, type RuleDraft, RulesEditor, validateDetails } from "./editors";
import { Icon } from "./Icon";
import { Avatar, Button, Check, Chip, Field, ImagePicker, Loop, Modal, Quiet, Scribble, Sketch, useToast } from "./ui";

export type HostTab = "overview" | "details" | "guests" | "rules" | "draw";
type Act = (body: { type: string } & Record<string, unknown>) => Promise<EventView>;

const TABS: { id: HostTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "details", label: "Exchange details" },
  { id: "guests", label: "Guests" },
  { id: "rules", label: "Draw rules" },
  { id: "draw", label: "The draw" },
];

export function HostSettings({
  view,
  act,
  tab,
  setTab,
  onClose,
}: {
  view: EventView;
  act: Act;
  tab: HostTab;
  setTab: (t: HostTab) => void;
  onClose: () => void;
}) {
  return (
    <Modal open wide onClose={onClose} title="Host settings" sub="Only you can see this.">
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <Chip key={t.id} active={tab === t.id} onClick={() => setTab(t.id)} role="tab" aria-selected={tab === t.id}>
            {t.label}
            {t.id === "draw" && view.host?.drawIssue && <span className="issue-dot" />}
          </Chip>
        ))}
      </div>
      {tab === "overview" && <OverviewTab view={view} open={setTab} />}
      {tab === "details" && <DetailsTab view={view} act={act} />}
      {tab === "guests" && <GuestsTab view={view} act={act} goToDraw={() => setTab("draw")} />}
      {tab === "rules" && <RulesTab view={view} act={act} goToDraw={() => setTab("draw")} />}
      {tab === "draw" && <DrawTab view={view} act={act} />}
    </Modal>
  );
}

/* --- Overview (what used to be the host corner) ------------------- */

function OverviewTab({ view, open }: { view: EventView; open: (t: HostTab) => void }) {
  const host = view.host!;
  const total = view.participants.length;
  const joined = view.participants.filter((p) => p.joined).length;
  const revealed = view.participants.filter((p) => p.revealed).length;
  const issue = {
    "not-drawn": "Names haven’t been drawn yet.",
    missing: `${host.undrawn.length} ${host.undrawn.length === 1 ? "person isn’t" : "people aren’t"} in the draw yet.`,
    broken: "The draw needs fixing.",
  } as const;

  return (
    <div className="stack" style={{ gap: 22 }}>
      <div className="host-stats">
        <div className="fact">
          <span className="fact-value">
            {joined}/{total}
          </span>
          <span className="small muted">joined</span>
        </div>
        <div className="fact">
          <span className="fact-value">
            {revealed}/{total}
          </span>
          <span className="small muted">seen their match</span>
        </div>
        <div className="fact">
          <span className="fact-value">{view.wishes.length}</span>
          <span className="small muted">wishes added</span>
        </div>
      </div>
      {host.drawIssue && (
        <Sketch className="notice-line" stroke="var(--red-ink)">
          {issue[host.drawIssue]}
          <Quiet onClick={() => open("draw")}>Sort it out</Quiet>
        </Sketch>
      )}
      <div className="stack" style={{ gap: 6 }}>
        <span className="field-label">The invite email</span>
        <span className="small muted">See the message again, or send it to someone new.</span>
        <div>
          <Link href={`/e/${view.id}/share`} className="quiet">
            Open the invite email
            <Loop pad={[7, 4]} />
          </Link>
        </div>
      </div>
    </div>
  );
}

function useRun() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (done) toast(done);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

/* --- Details -------------------------------------------------------- */

function DetailsTab({ view, act }: { view: EventView; act: Act }) {
  const [image, setImage] = useState(view.image);
  const [imageFocus, setImageFocus] = useState(view.imageFocus ?? { x: 50, y: 50 });
  const [v, setV] = useState<DetailsDraft>({
    name: view.name,
    date: view.date,
    budget: String(view.budget),
    description: view.description ?? "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof DetailsDraft, string>>>({});
  const { busy, error, run } = useRun();

  return (
    <div className="stack" style={{ gap: 24 }}>
      <div className="field">
        <span className="field-label">
          Picture<em>optional</em>
        </span>
        <ImagePicker value={image} onChange={setImage} max={1400} aspect={4 / 3} focus={imageFocus} onFocusChange={setImageFocus} />
      </div>
      <DetailsFields value={v} onChange={setV} errors={errors} />
      {error && <span className="field-error">{error}</span>}
      <div className="sheet-actions" style={{ marginTop: 0 }}>
        <Button
          disabled={busy}
          onClick={() => {
            const e = validateDetails(v);
            setErrors(e);
            if (Object.keys(e).length) return;
            run(() => act({ type: "details.update", ...v, image: image ?? null, imageFocus }), "Details saved.");
          }}
        >
          Save details
        </Button>
      </div>
      <DeleteExchange view={view} />
    </div>
  );
}

function DeleteExchange({ view }: { view: EventView }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const { busy, error, run } = useRun();

  return (
    <div className="stack delete-exchange" style={{ gap: 10 }}>
      <span className="eyebrow">Delete this exchange</span>
      {confirming ? (
        <Sketch className="notice-line" stroke="var(--red-ink)">
          Delete “{view.name}” for everyone? Guests, wishlists, the draw and the community board all go, and this can’t be undone.
          <Quiet onClick={() => setConfirming(false)}>Cancel</Quiet>
          <Button
            size="sm"
            variant="red"
            icon="trash"
            disabled={busy}
            onClick={async () => {
              const ok = await run(() => deleteExchange(view.id, getKey(view.id) ?? ""), `“${view.name}” was deleted.`);
              if (ok) router.replace("/");
            }}
          >
            {busy ? "Deleting…" : "Yes, delete it"}
          </Button>
        </Sketch>
      ) : (
        <>
          <p className="small ink-2">Removes it for everyone, for good.</p>
          <div>
            <Quiet danger icon="trash" onClick={() => setConfirming(true)}>
              Delete exchange
            </Quiet>
          </div>
        </>
      )}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

/* --- Guests --------------------------------------------------------- */

function GuestsTab({ view, act, goToDraw }: { view: EventView; act: Act; goToDraw: () => void }) {
  const toast = useToast();
  const host = view.host!;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [justAdded, setJustAdded] = useState<{ name: string; email: string } | null>(null);
  const { busy, error, run } = useRun();

  const invite = (to: string) =>
    mailto({
      to: [to],
      subject: inviteSubject(view.name),
      body: inviteBody({
        eventName: view.name,
        date: view.date,
        budget: view.budget,
        description: view.description,
        host: view.organizerName,
        link: inviteLink(view.id),
      }),
    });

  return (
    <div className="stack" style={{ gap: 22 }}>
      <Check checked={host.included} onChange={(include) => run(() => act({ type: "host.include", include }))}>
        Include me in the draw
      </Check>

      <div className="guest-admin">
        {view.participants.map((p) => (
          <GuestRow key={p.id} p={p} view={view} act={act} />
        ))}
      </div>

      <Sketch className="card" style={{ padding: "18px 20px 20px" }}>
        <div className="eyebrow" style={{ marginBottom: 12 }}>
          Add a guest
        </div>
        <form
          className="person-row"
          style={{ gridTemplateColumns: "1fr 1.3fr auto" }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => act({ type: "guest.add", name, email }))) {
              setJustAdded({ name, email });
              setName("");
              setEmail("");
            }
          }}
        >
          <Field aria-label="Name" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Field aria-label="Email" placeholder="name@email.com" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" size="sm" icon="plus" disabled={busy || !name.trim() || !email.trim()}>
            Add
          </Button>
        </form>
        {error && (
          <p className="field-error" style={{ marginTop: 10 }}>
            {error}
          </p>
        )}
        {justAdded && (
          <div className="row wrap" style={{ marginTop: 14, gap: 6 }}>
            <span className="small ink-2">
              {justAdded.name} is on the list but not in the draw yet.
            </span>
            <Quiet icon="shuffle" onClick={goToDraw}>
              Fit them in
            </Quiet>
            <a className="quiet" href={invite(justAdded.email)} onClick={() => toast("Opening your email app…")}>
              <Icon name="mail" size={16} /> Send their invite
              <Loop pad={[7, 4]} />
            </a>
          </div>
        )}
      </Sketch>
    </div>
  );
}

function GuestRow({ p, view, act }: { p: PersonView; view: EventView; act: Act }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(p.name);
  const [email, setEmail] = useState(p.email ?? "");
  const [confirming, setConfirming] = useState<null | "remove" | "reset">(null);
  const { busy, error, run } = useRun();
  const wishCount = view.wishes.filter((w) => w.ownerId === p.id).length;

  const status = !p.joined ? "Invited, hasn’t joined yet" : p.revealed ? "Joined · has seen their match" : "Joined · hasn’t opened the reveal";

  if (editing)
    return (
      <div className="guest-admin-row guest-admin-edit">
        <Field aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <Field aria-label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} />
        <div className="guest-admin-actions">
          <Quiet onClick={() => setEditing(false)}>Cancel</Quiet>
          <Quiet
            disabled={busy}
            onClick={async () => {
              if (await run(() => act({ type: "guest.update", id: p.id, name, email }), "Guest updated.")) setEditing(false);
            }}
          >
            Save
          </Quiet>
        </div>
      </div>
    );

  return (
    <div className="guest-admin-row">
      <Scribble shape="line" stroke="var(--faint)" inset={0} />
      <Avatar name={p.name} src={p.avatar} focus={p.avatarFocus} size={38} />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 700 }}>
          {p.name}
          {p.isOrganizer && <span className="tag">you</span>}
        </div>
        <div className="small muted" style={{ overflowWrap: "anywhere" }}>
          <span className="guest-admin-email">{p.email}</span>
          <span className="guest-admin-sep"> · </span>
          {status} · {wishCount} {wishCount === 1 ? "wish" : "wishes"}
        </div>
        {error && <div className="field-error">{error}</div>}
      </div>
      <div className="guest-admin-actions">
        {confirming ? (
          <>
            <span className="small" style={{ fontWeight: 700 }}>
              {confirming === "remove" ? `Remove ${p.name}?` : `Let ${p.name} join again?`}
            </span>
            <Quiet onClick={() => setConfirming(null)}>No</Quiet>
            <Quiet
              danger
              disabled={busy}
              onClick={async () => {
                const ok = await run(
                  () => act({ type: confirming === "remove" ? "guest.remove" : "guest.reset", id: p.id }),
                  confirming === "remove" ? `${p.name} was removed.` : `${p.name} can join again. Their old link no longer works.`,
                );
                if (ok) setConfirming(null);
              }}
            >
              Yes
            </Quiet>
          </>
        ) : (
          <>
            {!p.isOrganizer && (
              <Quiet
                icon="link"
                onClick={async () =>
                  toast((await copy(personalLink(view.id, p.token!))) ? `${p.name}’s private link copied. Send it only to them.` : "Couldn’t copy.")
                }
              >
                Copy link
              </Quiet>
            )}
            <Quiet icon="edit" onClick={() => setEditing(true)}>
              Edit
            </Quiet>
            {p.joined && !p.isOrganizer && (
              <Quiet icon="refresh" onClick={() => setConfirming("reset")} title="Use if they switched devices or someone else joined with their email">
                Reset
              </Quiet>
            )}
            <Quiet danger icon="trash" onClick={() => setConfirming("remove")}>
              Remove
            </Quiet>
          </>
        )}
      </div>
    </div>
  );
}

/* --- Rules ---------------------------------------------------------- */

function RulesTab({ view, act, goToDraw }: { view: EventView; act: Act; goToDraw: () => void }) {
  const host = view.host!;
  const [rules, setRules] = useState<RuleDraft[]>(host.restrictions.map(({ a, b, mutual }) => ({ a, b, mutual })));
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useRun();

  return (
    <div className="stack" style={{ gap: 22 }}>
      <RulesEditor
        people={view.participants.map((p) => ({ id: p.id, name: p.isOrganizer ? `${p.name} (you)` : p.name }))}
        rules={rules}
        onChange={(r) => {
          setRules(r);
          setSaved(false);
        }}
      />
      {error && <span className="field-error">{error}</span>}
      {saved && view.host?.drawIssue === "broken" && (
        <Sketch className="notice-line" stroke="var(--red-ink)">
          The current draw breaks one of these rules.
          <Quiet icon="shuffle" onClick={goToDraw}>
            Fix the draw
          </Quiet>
        </Sketch>
      )}
      <div className="sheet-actions" style={{ marginTop: 0 }}>
        <Button
          disabled={busy}
          onClick={async () => {
            if (await run(() => act({ type: "rules.set", rules }), "Rules saved.")) setSaved(true);
          }}
        >
          Save rules
        </Button>
      </div>
    </div>
  );
}

/* --- The draw ------------------------------------------------------- */

function DrawTab({ view, act }: { view: EventView; act: Act }) {
  const host = view.host!;
  const [show, setShow] = useState(false);
  const [confirmRedo, setConfirmRedo] = useState(false);
  const { busy, error, run } = useRun();
  const name = (id: string) => view.participants.find((p) => p.id === id)?.name ?? "Someone who left";
  const pairs = Object.entries(host.draw ?? {});

  const issueText = {
    "not-drawn": "Names haven’t been drawn yet.",
    missing: `${host.undrawn.map(name).join(", ")} ${host.undrawn.length === 1 ? "isn’t" : "aren’t"} in the draw yet.`,
    broken: "The draw breaks a rule or includes someone who’s no longer on the list. Redo it to fix that.",
  } as const;

  return (
    <div className="stack" style={{ gap: 22 }}>
      {host.drawIssue ? (
        <Sketch className="notice-line" stroke="var(--red-ink)">
          {issueText[host.drawIssue]}
        </Sketch>
      ) : (
        <div className="row ink-2" style={{ fontWeight: 600, gap: 10 }}>
          <Icon name="check" /> Everyone has a match, and every rule is kept.
        </div>
      )}

      {host.drawIssue === "missing" && (
        <div className="stack" style={{ gap: 8 }}>
          <p className="small ink-2">
            Fitting someone in changes just one other person’s match. They’ll get a note to look again.
          </p>
          <div className="row wrap" style={{ gap: 10 }}>
            {host.undrawn.map((id) => (
              <Button
                key={id}
                variant="ghost"
                size="sm"
                icon="plus"
                disabled={busy}
                onClick={() => run(() => act({ type: "draw.slotIn", id }), `${name(id)} is in the draw.`)}
              >
                Fit in {name(id)}
              </Button>
            ))}
          </div>
        </div>
      )}

      {pairs.length > 0 && (
        <Sketch className="card">
          <div className="spread" style={{ marginBottom: 10 }}>
            <span className="eyebrow">Who has who</span>
            <Quiet icon={show ? "eyeOff" : "eye"} onClick={() => setShow(!show)}>
              {show ? "Hide" : "Show the full draw"}
            </Quiet>
          </div>
          {!show && host.included && <p className="small muted" style={{ marginBottom: 8 }}>Hidden so you don’t spoil your own surprise.</p>}
          <div className={`draw-list ${show ? "" : "blurred"}`} aria-hidden={!show}>
            {pairs.map(([g, r]) => (
              <div key={g} className="draw-pair">
                <span>{name(g)}</span>
                <span className="arrow">
                  <Icon name="arrow" size={18} />
                </span>
                <span>{name(r)}</span>
              </div>
            ))}
          </div>
        </Sketch>
      )}

      {error && <span className="field-error">{error}</span>}

      <div className="stack" style={{ gap: 10 }}>
        {confirmRedo ? (
          <Sketch className="notice-line" stroke="var(--ink)">
            Everyone gets a new match and sees the reveal again. Go ahead?
            <Quiet onClick={() => setConfirmRedo(false)}>Cancel</Quiet>
            <Button
              size="sm"
              icon="shuffle"
              disabled={busy}
              onClick={async () => {
                if (await run(() => act({ type: "draw.redo" }), "Names redrawn. Everyone’s been told.")) setConfirmRedo(false);
              }}
            >
              Redo the draw
            </Button>
          </Sketch>
        ) : (
          <div>
            <Button variant="ghost" size="sm" icon="shuffle" onClick={() => setConfirmRedo(true)}>
              {host.draw ? "Redo the whole draw" : "Draw names"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
