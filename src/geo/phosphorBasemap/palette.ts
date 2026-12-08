// The Phosphor palettes. This module imports nothing, so code can read the colours without
// pulling in the style builder and `@protomaps/basemaps`.

/** The colours of the look. Pattern colour (`line`) must be hex; the rest any CSS colour. */
export interface PhosphorPalette {
  background: string;
  /** Coastlines, borders, and the sea dots and scanlines. */
  line: string;
  /** Rivers and state borders. */
  lineDim: string;
  /** Sea, country and town labels. */
  label: string;
  /** Region labels. */
  labelDim: string;
  /** Label halo when `glow` is on; translucent reads as phosphor bloom. */
  glow: string;
  glowDim: string;
}

export const PHOSPHOR_PALETTES = {
  /** P1 green phosphor, the hosted Phosphor look. */
  green: {
    background: "#000000",
    line: "#3dff5a",
    lineDim: "#22b83c",
    label: "#c8ffd0",
    labelDim: "#8ff09c",
    glow: "rgba(61, 255, 90, 0.25)",
    glowDim: "rgba(34, 184, 60, 0.22)",
  },
  /** P3 amber phosphor. */
  amber: {
    background: "#000000",
    line: "#ffb000",
    lineDim: "#c27c00",
    label: "#ffe4b0",
    labelDim: "#f5c46e",
    glow: "rgba(255, 176, 0, 0.25)",
    glowDim: "rgba(194, 124, 0, 0.22)",
  },
} as const satisfies Record<string, PhosphorPalette>;

export type PhosphorPaletteName = keyof typeof PHOSPHOR_PALETTES;
