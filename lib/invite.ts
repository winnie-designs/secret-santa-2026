import { longDate, money } from "./format";

export function inviteSubject(eventName: string) {
  return `you’re invited: ${eventName}`;
}

export function inviteBody(o: { eventName: string; date: string; budget: number; description?: string; host: string; link: string }) {
  return [
    "hi everyone !",
    "",
    `you’re invited to ${o.eventName}, our secret santa this year.`,
    "",
    `exchange day: ${longDate(o.date).toLowerCase()}`,
    `budget: ${money(o.budget)} per gift`,
    ...(o.description ? ["", o.description] : []),
    "",
    "here’s how it works:",
    "1. open the link below and set up your profile, using this email address.",
    "2. find out who you drew. keep it secret !",
    "3. add a few things to your wishlist so your santa has ideas.",
    "",
    `join here: ${o.link}`,
    "",
    "merry crisis,",
    o.host,
  ].join("\n");
}

export function mailto(o: { to?: string[]; bcc?: string[]; subject: string; body: string }) {
  const params = new URLSearchParams();
  if (o.bcc?.length) params.set("bcc", o.bcc.join(","));
  params.set("subject", o.subject);
  params.set("body", o.body);
  // URLSearchParams uses "+" for spaces, which mail apps show literally.
  const query = params.toString().replace(/\+/g, "%20");
  return `mailto:${(o.to ?? []).map(encodeURIComponent).join(",")}?${query}`;
}
