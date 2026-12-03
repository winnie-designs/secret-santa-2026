"use client";

import { Logo, Scribble } from "./ui";

export const STEPS = ["Name", "Guests", "Rules", "Details", "Invite"];

export function SetupTop({ step }: { step: number }) {
  return (
    <header className="setup-top">
      <Logo />
      <div className="dots" aria-label={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
        {STEPS.map((s, i) => (
          <span key={s} className="dot" title={s}>
            {i < step ? (
              <span className="dot-fill" />
            ) : null}
            <Scribble
              shape="circle"
              stroke={i <= step ? "var(--red-muted)" : "var(--faint)"}
              roughness={1.2}
              inset={0.5}
            />
          </span>
        ))}
        <span style={{ marginLeft: 6 }}>
          {step + 1} of {STEPS.length}
        </span>
      </div>
    </header>
  );
}
