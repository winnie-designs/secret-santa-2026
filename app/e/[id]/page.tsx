"use client";

import { useParams } from "next/navigation";
import { useEvent } from "@/lib/useEvent";
import { Dashboard } from "@/components/Dashboard";
import { JoinForm } from "@/components/JoinForm";
import { Reveal } from "@/components/Reveal";
import { LinkButton } from "@/components/ui";

export default function EventPage() {
  const { id } = useParams<{ id: string }>();
  const { state, act, signIn, key, alreadyIn } = useEvent(id, { poll: true });

  if (state.status === "loading") return null;

  if (state.status === "missing")
    return (
      <main className="landing">
        <div className="landing-inner">
          <h2>We couldn’t find that exchange</h2>
          <p className="ink-2">Double-check the link from your invite.</p>
          <LinkButton href="/" variant="ghost">
            Go home
          </LinkButton>
        </div>
      </main>
    );

  if (state.status === "public") return <JoinForm pub={state.pub} keyRejected={state.keyRejected} alreadyIn={alreadyIn} onJoined={signIn} />;

  const view = state.view;
  return (
    <>
      <Dashboard view={view} act={act} myKey={key} />
      {view.me.participantId && !view.me.revealed && view.match && <Reveal view={view} onDone={() => act({ type: "revealed" })} />}
    </>
  );
}
