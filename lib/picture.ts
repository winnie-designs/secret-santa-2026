import type { CSSProperties } from "react";
import type { Focus } from "./types";

/**
 * How a cover-fitted picture sits in its frame: slid to the focus point and zoomed in around it.
 * Used everywhere the exchange picture shows, so the frame in settings matches the dashboard.
 * Zooming makes the picture bigger than its frame and slides it so the focus point stays put
 * (the frame needs position: relative and overflow: hidden).
 */
export function focusStyle(f?: Focus): CSSProperties {
  const x = f?.x ?? 50;
  const y = f?.y ?? 50;
  const z = f?.z ?? 1;
  if (z <= 1) return { objectPosition: `${x}% ${y}%` };
  return {
    objectPosition: `${x}% ${y}%`,
    position: "absolute",
    width: `${z * 100}%`,
    height: `${z * 100}%`,
    maxWidth: "none",
    left: `${-(z - 1) * x}%`,
    top: `${-(z - 1) * y}%`,
  };
}
