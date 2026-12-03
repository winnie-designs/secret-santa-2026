"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api, remember, setKey } from "@/lib/client";
import { defaultDay, isEmail } from "@/lib/format";
import { ME, type CreatePayload, type Focus } from "@/lib/types";
import { DetailsFields, type DetailsDraft, type RuleDraft, RulesEditor, validateDetails } from "@/components/editors";
import { SetupTop } from "@/components/SetupChrome";
import { BackButton, Button, Check, Field, IconButton, ImagePicker, Sketch } from "@/components/ui";

type PersonDraft = { id: string; name: string; email: string };
type Draft = {
  step: number;
  name: string;
  image?: string;
  imageFocus?: Focus;
  me: { name: string; email: string; included: boolean };
  people: PersonDraft[];
  rules: RuleDraft[];
  details: Omit<DetailsDraft, "name">;
};

const DRAFT_KEY = "santa:draft";
const blankPerson = (): PersonDraft => ({ id: Math.random().toString(36).slice(2, 9), name: "", email: "" });
const fresh = (): Draft => ({
  step: 0,
  name: "",
  me: { name: "", email: "", included: true },
  people: [blankPerson(), blankPerson(), blankPerson()],
  rules: [],
  details: { date: defaultDay(), budget: "", description: "" },
});

export default function NewExchange() {
  const router = useRouter();
  const [d, setD] = useState<Draft>(fresh);
  const [loaded, setLoaded] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  // Keep the draft if the page is refreshed halfway through.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) setD({ ...fresh(), ...JSON.parse(saved) });
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch {}
  }, [d, loaded]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [d.step]);

  const update = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const filled = d.people.filter((p) => p.name.trim() || p.email.trim());

  const drawPeople = useMemo(
    () => [
      ...(d.me.included ? [{ id: ME, name: d.me.name.trim() ? `${d.me.name.trim()} (you)` : "You" }] : []),
      ...filled.map((p) => ({ id: p.id, name: p.name.trim() || p.email })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d.me.included, d.me.name, d.people],
  );

  function checkGuests() {
    const e: Record<string, string> = {};
    if (!d.me.name.trim()) e["me.name"] = "Add your name.";
    if (!isEmail(d.me.email)) e["me.email"] = "Add your email so you get the invite too.";
    const seen = new Map<string, string>();
    if (d.me.included && isEmail(d.me.email)) seen.set(d.me.email.trim().toLowerCase(), "me");
    for (const p of filled) {
      if (!p.name.trim()) e[`${p.id}.name`] = "Add a name.";
      const mail = p.email.trim().toLowerCase();
      if (!isEmail(mail)) e[`${p.id}.email`] = "Add a valid email.";
      else if (seen.has(mail)) e[`${p.id}.email`] = "This email is already on the list.";
      else seen.set(mail, p.id);
    }
    const count = filled.length + (d.me.included ? 1 : 0);
    if (count < 3) e.count = "You need at least three people for a Secret Santa.";
    return e;
  }

  function next() {
    let e: Record<string, string> = {};
    if (d.step === 0 && !d.name.trim()) e.name = "Give your exchange a name.";
    if (d.step === 1) e = checkGuests();
    if (d.step === 3) e = validateDetails({ ...d.details, name: d.name }) as Record<string, string>;
    setErrors(e);
    if (Object.keys(e).length) return;
    if (d.step === 1) {
      // Drop blank rows and rules that point at removed people.
      const ids = new Set([ME, ...filled.map((p) => p.id)]);
      update({ people: filled, rules: d.rules.filter((r) => ids.has(r.a) && ids.has(r.b) && (d.me.included || (r.a !== ME && r.b !== ME))) });
    }
    if (d.step === 3) return create();
    update({ step: d.step + 1 });
  }

  async function create() {
    setBusy(true);
    setServerError(null);
    const payload: CreatePayload = {
      name: d.name,
      image: d.image,
      imageFocus: d.imageFocus,
      organizer: d.me,
      participants: filled,
      restrictions: d.rules,
      date: d.details.date,
      budget: Number(d.details.budget.replace(/[^0-9.]/g, "")),
      description: d.details.description,
    };
    try {
      const res = await api<{ id: string; key: string }>("/api/events", { body: payload });
      setKey(res.id, res.key);
      remember({ id: res.id, name: d.name, role: "organizer" });
      localStorage.removeItem(DRAFT_KEY);
      router.push(`/e/${res.id}/share`);
    } catch (err) {
      setServerError((err as Error).message);
      setBusy(false);
    }
  }

  const addRow = () => {
    const row = blankPerson();
    setFocusId(row.id);
    update({ people: [...d.people, row] });
  };

  const setPerson = (id: string, patch: Partial<PersonDraft>) =>
    update({ people: d.people.map((p) => (p.id === id ? { ...p, ...patch } : p)) });

  if (!loaded) return null;

  return (
    <main className="setup">
      <SetupTop step={d.step} />
      <div className="setup-body">
        {d.step === 0 && (
          <section className="setup-step">
            <div className="setup-head">
              <h1>Let’s name your exchange</h1>
              <p>Pick a name everyone will recognise. A picture is a nice touch, but it’s optional.</p>
            </div>
            <Field
              label="Exchange name"
              value={d.name}
              onChange={(e) => update({ name: e.target.value })}
              placeholder="The Cheng family Secret Santa"
              error={errors.name}
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && next()}
            />
            <div className="field">
              <span className="field-label">
                Picture<em>optional</em>
              </span>
              <ImagePicker
                value={d.image}
                onChange={(image) => update({ image })}
                label="Add a family photo or anything festive"
                max={1400}
                aspect={4 / 3}
                focus={d.imageFocus}
                onFocusChange={(imageFocus) => update({ imageFocus })}
              />
            </div>
          </section>
        )}

        {d.step === 1 && (
          <section className="setup-step">
            <div className="setup-head">
              <h1>Who’s in?</h1>
              <p>Add everyone taking part. Each person gets an invite at the email you enter here.</p>
            </div>

            <Sketch className="me-box" stroke="var(--ink)">
              <Check checked={d.me.included} onChange={(included) => update({ me: { ...d.me, included } })}>
                Include me in the draw
              </Check>
              <div className="person-row" style={{ gridTemplateColumns: "1fr 1.3fr" }}>
                <Field
                  label="Your name"
                  value={d.me.name}
                  onChange={(e) => update({ me: { ...d.me, name: e.target.value } })}
                  placeholder="Winnie"
                  error={errors["me.name"]}
                />
                <Field
                  label="Your email"
                  type="email"
                  value={d.me.email}
                  onChange={(e) => update({ me: { ...d.me, email: e.target.value } })}
                  placeholder="you@email.com"
                  error={errors["me.email"]}
                />
              </div>
              <p className="small muted">
                {d.me.included
                  ? "You’ll draw a name and have a wishlist, like everyone else. Only you can see the full draw."
                  : "You’ll run the exchange without drawing a name."}
              </p>
            </Sketch>

            <div className="stack" style={{ gap: 20 }}>
              <div className="eyebrow">Guests</div>
              {d.people.map((p, i) => (
                <div key={p.id} className="person-row">
                  <Field
                    label={i === 0 ? "Name" : undefined}
                    aria-label="Name"
                    autoFocus={p.id === focusId}
                    value={p.name}
                    onChange={(e) => setPerson(p.id, { name: e.target.value })}
                    placeholder="Name"
                    error={errors[`${p.id}.name`]}
                  />
                  <div className="email-cell">
                    <Field
                      label={i === 0 ? "Email" : undefined}
                      aria-label="Email"
                      type="email"
                      value={p.email}
                      onChange={(e) => setPerson(p.id, { email: e.target.value })}
                      placeholder="name@email.com"
                      error={errors[`${p.id}.email`]}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && i === d.people.length - 1) addRow();
                      }}
                    />
                  </div>
                  <IconButton
                    icon="x"
                    label={`Remove ${p.name || "this guest"}`}
                    size={18}
                    onClick={() => update({ people: d.people.filter((x) => x.id !== p.id) })}
                  />
                </div>
              ))}
              <div>
                <Button variant="ghost" size="sm" icon="plus" onClick={addRow}>
                  Add another person
                </Button>
              </div>
              {errors.count && <span className="field-error">{errors.count}</span>}
            </div>
          </section>
        )}

        {d.step === 2 && (
          <section className="setup-step">
            <div className="setup-head">
              <h1>Any drawing rules?</h1>
              <p>Keep partners, siblings or housemates from drawing each other. Skip this if there’s nothing to add.</p>
            </div>
            <RulesEditor people={drawPeople} rules={d.rules} onChange={(rules) => update({ rules })} />
          </section>
        )}

        {d.step === 3 && (
          <section className="setup-step">
            <div className="setup-head">
              <h1>The exchange details</h1>
              <p>When are you swapping gifts, and how much should everyone spend?</p>
            </div>
            <DetailsFields
              value={{ ...d.details, name: d.name }}
              onChange={({ name, ...details }) => update({ name, details })}
              errors={errors}
            />
            {serverError && (
              <Sketch className="error-note" stroke="var(--red-ink)">
                {serverError}
              </Sketch>
            )}
          </section>
        )}

        <nav className="setup-nav">
          {d.step > 0 ? (
            <BackButton onClick={() => update({ step: d.step - 1 })} />
          ) : (
            <span />
          )}
          <Button onClick={next} disabled={busy} icon={d.step === 3 ? "gift" : undefined}>
            {d.step === 3 ? (busy ? "Drawing names…" : "Draw names") : "Continue"}
          </Button>
        </nav>
      </div>
    </main>
  );
}
