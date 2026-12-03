/** "2026-12-24" -> Date at local midnight. */
export function dayToDate(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export const longDate = (day: string) =>
  dayToDate(day).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

export const shortDate = (day: string) =>
  dayToDate(day).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export function money(n: number | undefined) {
  if (n === undefined || n === null) return "";
  return n % 1 === 0 ? `$${n}` : `$${n.toFixed(2)}`;
}

export function countdown(day: string, now = Date.now()) {
  const ms = dayToDate(day).getTime() - now;
  if (ms <= 0) {
    const daysPast = Math.floor(-ms / 86_400_000);
    return { done: true, today: daysPast === 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return {
    done: false,
    today: false,
    days: Math.floor(minutes / 1440),
    hours: Math.floor((minutes % 1440) / 60),
    minutes: minutes % 60,
    seconds: seconds % 60,
  };
}

export function timeAgo(t: number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

export const possessive = (name: string) => (name.endsWith("s") ? `${name}’` : `${name}’s`);

export function hostFromUrl(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** A date 3 weeks out, as yyyy-mm-dd, for a sensible default. */
export function defaultDay() {
  const d = new Date();
  const dec24 = new Date(d.getFullYear(), 11, 24);
  const target = dec24.getTime() > d.getTime() + 3 * 86_400_000 ? dec24 : new Date(d.getTime() + 21 * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
}
