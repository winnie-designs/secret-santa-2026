"use client";

import rough from "roughjs";
import { useId, useMemo } from "react";
import { guessCategory } from "@/lib/category";
import { PEN, Scribble } from "./ui";

/**
 * Stand-in art for a wish without a photo (no link, or a shop that won't share its picture):
 * a hand-drawn category icon on light and dark pink candy cane stripes.
 * The category is a best guess from the wish's words and the shop's address.
 */

const gen = rough.generator();

export function CategoryArt({ title, link }: { title: string; link?: string }) {
  const category = guessCategory(title, link);
  const seed = Math.abs([...useId()].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7)) + 1;
  const paths = useMemo(
    () =>
      category.icon.flatMap((d) =>
        gen.toPaths(gen.path(d, { roughness: 0.5, bowing: 0.4, stroke: "#000", strokeWidth: 1.6, seed, disableMultiStroke: true })),
      ),
    [category, seed],
  );
  return (
    <div className="category-art" role="img" aria-label={category.label}>
      <span className="category-badge">
        <Scribble shape="circle" roughness={1.2} inset={1} width={PEN * 0.65} stroke="var(--ink)" />
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {paths.map((p, i) => (
            <path key={i} d={p.d} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </svg>
      </span>
    </div>
  );
}
