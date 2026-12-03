"use client";

import { useMemo, useState } from "react";
import { makeDraw } from "@/lib/draw";
import { Icon } from "./Icon";
import { Avatar, Check, DrawnIcon, Field, Loop, Modal, Scribble, Sketch, TextArea } from "./ui";

export type RuleDraft = { a: string; b: string; mutual: boolean };
type Person = { id: string; name: string };

/** Who can't draw whom, as one-way pairs ("a>b" means a can't draw b). */
function toPairs(rules: RuleDraft[]) {
  const pairs = new Set<string>();
  for (const r of rules) {
    pairs.add(`${r.a}>${r.b}`);
    if (r.mutual) pairs.add(`${r.b}>${r.a}`);
  }
  return pairs;
}

/** Back to rules, folding two one-way pairs into one "each other" rule. */
function toRules(pairs: Set<string>, people: Person[]): RuleDraft[] {
  const rules: RuleDraft[] = [];
  const done = new Set<string>();
  for (const a of people) {
    for (const b of people) {
      const key = `${a.id}>${b.id}`;
      if (!pairs.has(key) || done.has(key)) continue;
      const back = `${b.id}>${a.id}`;
      const mutual = pairs.has(back);
      rules.push({ a: a.id, b: b.id, mutual });
      done.add(key);
      if (mutual) done.add(back);
    }
  }
  return rules;
}

const plainName = (name: string) => name.replace(/\s*\(you\)$/, "");

function listNames(names: string[]) {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

/** Every guest in a list; the pencil opens a checklist of who they can't draw. */
export function RulesEditor({
  people,
  rules,
  onChange,
}: {
  people: Person[];
  rules: RuleDraft[];
  onChange: (rules: RuleDraft[]) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const pairs = useMemo(() => toPairs(rules), [rules]);
  const blockedFor = (id: string) => people.filter((p) => p.id !== id && pairs.has(`${id}>${p.id}`));

  const possible = useMemo(
    () =>
      people.length < 2 ||
      makeDraw(
        people.map((p) => p.id),
        rules,
      ) !== null,
    [people, rules],
  );

  function toggle(a: string, b: string, blocked: boolean) {
    const next = new Set(pairs);
    if (blocked) next.add(`${a}>${b}`);
    else next.delete(`${a}>${b}`);
    onChange(toRules(next, people));
  }

  const person = people.find((p) => p.id === editing);
  const impossible = !possible && (
    <Sketch className="error-note" stroke="var(--red-ink)">
      With these rules there’s no way to match everyone. Try unchecking someone.
    </Sketch>
  );

  return (
    <div className="stack" style={{ gap: 22 }}>
      <div className="row ink-2" style={{ gap: 10, fontWeight: 600 }}>
        <Icon name="check" />
        Nobody can draw themselves. That’s handled for you.
      </div>

      <Sketch className="rule-list">
        {people.map((p, i) => {
          const blocked = blockedFor(p.id);
          return (
            <div key={p.id} className="rule-person">
              {i < people.length - 1 && <Scribble shape="line" stroke="var(--faint)" roughness={0.9} inset={0} />}
              <Avatar name={plainName(p.name)} size={34} />
              <span className="rule-person-text">
                <span className="guest-name">{p.name}</span>
                <span className="guest-meta">
                  {blocked.length ? `can’t draw ${listNames(blocked.map((b) => plainName(b.name)))}` : "can draw anyone"}
                </span>
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Change who ${plainName(p.name)} can’t draw`}
                title="Edit"
                onClick={() => setEditing(p.id)}
              >
                <Loop pad={[-1, -3]} />
                <DrawnIcon name="pencil" size={21} />
              </button>
            </div>
          );
        })}
      </Sketch>

      {!person && impossible}

      <Modal
        open={!!person}
        onClose={() => setEditing(null)}
        onBack={() => setEditing(null)}
        title={`${plainName(person?.name ?? "")} cannot draw…`}
        sub="They can’t gift to the people you select."
      >
        {person && (
          <div className="stack" style={{ gap: 14 }}>
            {people
              .filter((p) => p.id !== person.id)
              .map((p) => (
                <Check key={p.id} checked={pairs.has(`${person.id}>${p.id}`)} onChange={(v) => toggle(person.id, p.id, v)}>
                  {p.name}
                </Check>
              ))}
            {impossible}
          </div>
        )}
      </Modal>
    </div>
  );
}

export type DetailsDraft = { name: string; date: string; budget: string; description: string };

export function DetailsFields({
  value,
  onChange,
  errors = {},
}: {
  value: DetailsDraft;
  onChange: (v: DetailsDraft) => void;
  errors?: Partial<Record<keyof DetailsDraft, string>>;
}) {
  const set = (k: keyof DetailsDraft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChange({ ...value, [k]: e.target.value });
  return (
    <div className="stack" style={{ gap: 24 }}>
      <Field label="Exchange name" value={value.name} onChange={set("name")} placeholder="The Cheng family Secret Santa" error={errors.name} />
      <div className="grid-2">
        <Field label="Exchange date" type="date" value={value.date} onChange={set("date")} error={errors.date} />
        <Field
          label="Budget per gift"
          prefix="$"
          inputMode="decimal"
          value={value.budget}
          onChange={set("budget")}
          placeholder="50"
          error={errors.budget}
        />
      </div>
      <TextArea
        label="Description"
        optional
        value={value.description}
        onChange={set("description")}
        placeholder="Dinner at Grandma’s, gifts after dessert. Wrap it nicely !"
        rows={4}
      />
    </div>
  );
}

export function validateDetails(v: DetailsDraft) {
  const errors: Partial<Record<keyof DetailsDraft, string>> = {};
  if (!v.name.trim()) errors.name = "Give the exchange a name.";
  if (!v.date) errors.date = "Pick a date.";
  const n = Number(v.budget.replace(/[^0-9.]/g, ""));
  if (!v.budget.trim() || !Number.isFinite(n)) errors.budget = "Set a budget.";
  return errors;
}
