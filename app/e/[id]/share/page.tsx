"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { copy, inviteLink, isLocalhost, personalLink } from "@/lib/client";
import { inviteBody, inviteSubject, mailto } from "@/lib/invite";
import { useEvent } from "@/lib/useEvent";
import { SetupTop } from "@/components/SetupChrome";
import { Button, IconButton, IconLink, LinkButton, Sketch, TextArea, useToast } from "@/components/ui";

export default function SharePage() {
  const { id } = useParams<{ id: string }>();
  const { state } = useEvent(id);
  const toast = useToast();
  const [body, setBody] = useState("");
  const [local, setLocal] = useState(false);

  const view = state.status === "view" ? state.view : null;
  useEffect(() => {
    setLocal(isLocalhost());
  }, []);
  useEffect(() => {
    if (view && !body)
      setBody(
        inviteBody({
          eventName: view.name,
          date: view.date,
          budget: view.budget,
          description: view.description,
          host: view.organizerName,
          link: inviteLink(view.id),
        }),
      );
  }, [view, body]);

  if (state.status === "loading") return null;
  if (!view || !view.host)
    return (
      <main className="landing">
        <div className="landing-inner">
          <h2>Only the host can send invites</h2>
          <LinkButton href={`/e/${id}`}>Go to the dashboard</LinkButton>
        </div>
      </main>
    );

  const host = view.host;
  const guests = view.participants.filter((p) => !p.isOrganizer).map((p) => p.email!).filter(Boolean);
  const hostEmail = view.me.email;
  const subject = inviteSubject(view.name);
  const hostLink = personalLink(view.id, host.token);

  return (
    <main className="setup">
      <SetupTop step={4} />
      <div className="setup-body">
        <section className="setup-step">
          <div className="setup-head">
            <h1>Names are drawn. Send the invite !</h1>
            <p>
              Everyone gets the same email. They’ll open the link, set up a profile with their email, and see who they drew.
              You’re on it too, so you’ll get a copy.
            </p>
          </div>

          {local && (
            <Sketch className="notice-line" stroke="var(--red-ink)">
              Heads up: these links point to this computer, so they’ll only work here until the app is put online.
            </Sketch>
          )}

          <Sketch className="email-preview" stroke="var(--ink)">
            <dl className="email-meta" style={{ margin: 0 }}>
              <dt>To</dt>
              <dd>{hostEmail}</dd>
              <dt>Bcc</dt>
              <dd>{guests.join(", ")}</dd>
              <dt>Subject</dt>
              <dd>{subject}</dd>
            </dl>
            <TextArea aria-label="Email message" value={body} onChange={(e) => setBody(e.target.value)} rows={body.split("\n").length + 1} />
          </Sketch>

          <div className="row wrap" style={{ gap: 14 }}>
            <LinkButton
              href={mailto({ to: [hostEmail], bcc: guests, subject, body })}
              icon="mail"
              onClick={() => toast("Opening your email app…")}
            >
              Open in my email
            </LinkButton>
            <Button
              variant="ghost"
              icon="copy"
              onClick={async () => toast((await copy(`${subject}\n\n${body}`)) ? "Message copied." : "Couldn’t copy. Select the text instead.")}
            >
              Copy message
            </Button>
          </div>

          <div className="stack" style={{ gap: 10, marginTop: 10 }}>
            <div className="eyebrow">Your host link</div>
            <p className="ink-2 small">
              This is how you get back to the host dashboard from any device. Keep it to yourself, it shows the full draw.
            </p>
            <Sketch className="linkbox">
              <code>{hostLink}</code>
              <IconButton
                icon="copy"
                label="Copy host link"
                size={18}
                onClick={async () => toast((await copy(hostLink)) ? "Host link copied." : "Couldn’t copy.")}
              />
              <IconLink
                icon="mail"
                label="Email it to myself"
                size={18}
                href={mailto({ to: [hostEmail], subject: `host link: ${view.name}`, body: `your host link for ${view.name}:\n\n${hostLink}` })}
              />
            </Sketch>
            <p className="small muted">
              Someone can’t get in later? You can copy each person’s private link from <b>Guests</b> on your dashboard.
            </p>
          </div>
        </section>

        <nav className="setup-nav">
          <span />
          <LinkButton href={`/e/${id}`} icon="arrow">
            Go to my dashboard
          </LinkButton>
        </nav>
      </div>
    </main>
  );
}
