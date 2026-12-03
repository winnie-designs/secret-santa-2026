"use client";

import qrcode from "qrcode-generator";
import { useMemo } from "react";

/**
 * A QR code for a link, drawn as crisp ink squares on the paper colour.
 * Kept plain (no wobble) so phone cameras can read it.
 */
export function QrCode({ value, size = 176, label }: { value: string; size?: number; label: string }) {
  const { d, count } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    let path = "";
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${c} ${r}h1v1h-1z`;
    return { d: path, count: n };
  }, [value]);
  const quiet = 3; // blank border cameras need around the code
  const box = count + quiet * 2;
  return (
    <svg
      className="qr-code"
      width={size}
      height={size}
      viewBox={`${-quiet} ${-quiet} ${box} ${box}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect x={-quiet} y={-quiet} width={box} height={box} fill="var(--paper)" />
      <path d={d} fill="var(--ink)" />
    </svg>
  );
}
