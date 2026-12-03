import type { DrawIssue, Restriction } from "./types";

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function blockedSet(rules: Pick<Restriction, "a" | "b" | "mutual">[]): Set<string> {
  const s = new Set<string>();
  for (const r of rules) {
    s.add(`${r.a}>${r.b}`);
    if (r.mutual) s.add(`${r.b}>${r.a}`);
  }
  return s;
}

export function canDraw(blocked: Set<string>, giver: string, receiver: string) {
  return giver !== receiver && !blocked.has(`${giver}>${receiver}`);
}

/**
 * Random assignment where nobody draws themselves and every rule is kept.
 * Returns null when the rules make a draw impossible.
 */
export function makeDraw(
  ids: string[],
  rules: Pick<Restriction, "a" | "b" | "mutual">[],
): Record<string, string> | null {
  if (ids.length < 2) return null;
  const blocked = blockedSet(rules);
  const options = new Map(ids.map((g) => [g, ids.filter((r) => canDraw(blocked, g, r))]));
  if ([...options.values()].some((o) => o.length === 0)) return null;

  // Most-constrained givers first keeps the search short.
  const givers = shuffle(ids).sort((x, y) => options.get(x)!.length - options.get(y)!.length);
  const used = new Set<string>();
  const result: Record<string, string> = {};
  let steps = 0;

  const place = (i: number): boolean => {
    if (i === givers.length) return true;
    if (++steps > 200_000) return false;
    const g = givers[i];
    for (const r of shuffle(options.get(g)!)) {
      if (used.has(r)) continue;
      used.add(r);
      result[g] = r;
      if (place(i + 1)) return true;
      used.delete(r);
    }
    return false;
  };

  return place(0) ? { ...result } : null;
}

export function drawIssue(
  ids: string[],
  rules: Pick<Restriction, "a" | "b" | "mutual">[],
  draw: Record<string, string> | null,
): DrawIssue {
  if (!draw) return "not-drawn";
  const idSet = new Set(ids);
  const blocked = blockedSet(rules);
  for (const [g, r] of Object.entries(draw)) {
    if (!idSet.has(g) || !idSet.has(r) || !canDraw(blocked, g, r)) return "broken";
  }
  if (ids.some((id) => !(id in draw))) return "missing";
  return null;
}
