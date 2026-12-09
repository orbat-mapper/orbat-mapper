import { escape } from "es-toolkit";
import { isValidHexColor } from "@/components/colors";
import { customSymbolBox } from "@/symbology/helpers";
import { toRgbaColor } from "@/utils/cssColor";

/**
 * Unit halos: how a unit symbol is set off from the basemap. Hard is
 * milsymbol's crisp outline. Soft, ported from tactrace, is a blurred glow
 * behind the frame and icon, drawn as a separate image; text amplifiers keep
 * a thin crisp outline instead, since a blurred line of glyphs melts into a
 * plate. Glow lengths are in CSS px; outline widths and padding are in
 * milsymbol units (the symbol's `size` is 100 of them).
 */
export type UnitHaloStyle = "none" | "hard" | "soft";

export function isUnitHaloStyle(value: unknown): value is UnitHaloStyle {
  return value === "none" || value === "hard" || value === "soft";
}

/** A unit symbol's halo; unset draws the hard halo with its default settings. */
export type UnitHalo =
  | { style: "none" }
  | { style: "hard"; hard: HardHaloSettings }
  | { style: "soft"; soft: SoftHaloSettings };

/** The hard halo's default outline width, which the soft halo keeps (transparent)
 *  so both measure the same. */
export const HARD_HALO_WIDTH = 7;

/** The hard halo's width in CSS px, as far as milsymbol's outline of `width` units
 *  reaches past a symbol of milsymbol `size`. A custom symbol's hard halo is drawn
 *  this wide. */
export function hardHaloWidthPx(size: number, width: number): number {
  return (width * size) / 100;
}

/** The hard halo's adjustable settings. */
export type HardHaloSettings = {
  /** Outline width in milsymbol units, so it grows with the symbol. */
  width: number;
  /** Outline and text outline color, as `#rrggbb`. */
  color: string;
  opacity: number;
};

export const HARD_HALO_DEFAULTS: Readonly<HardHaloSettings> = {
  width: HARD_HALO_WIDTH,
  color: "#ffffff",
  opacity: 1,
};

export const HARD_HALO_RANGES = {
  width: { min: 0.5, max: 20, step: 0.5 },
  opacity: { min: 0, max: 1, step: 0.05 },
} as const satisfies Record<
  Exclude<keyof HardHaloSettings, "color">,
  { min: number; max: number; step: number }
>;

/** The hard halo's color as a CSS color, its opacity included. */
function hardHaloColor({ color, opacity }: HardHaloSettings): string {
  return toRgbaColor(color, opacity, HARD_HALO_DEFAULTS.color);
}

/** The milsymbol outline options that draw `halo`. */
export function haloOutlineOptions(halo: UnitHalo | undefined) {
  if (halo?.style === "soft") return softHaloOutlineOptions(halo.soft);
  if (halo?.style === "none") return { outlineWidth: 0, infoOutlineWidth: 0 };
  const hard = halo?.hard ?? HARD_HALO_DEFAULTS;
  const color = hardHaloColor(hard);
  return { outlineWidth: hard.width, outlineColor: color, infoOutlineColor: color };
}

/** The soft halo's adjustable settings. Lengths are in CSS px. */
export type SoftHaloSettings = {
  blur: number;
  spread: number;
  opacity: number;
  /** Glow, edge and text halo color, as `#rrggbb`. */
  color: string;
  /** Crisp edge hugging every stroke under the glow, so thin marks such as
   *  echelons stand out; 0 = none. */
  edge: number;
  /** Text amplifier outline width; 0 = none. */
  textHalo: number;
  textHaloOpacity: number;
};

export const SOFT_HALO_DEFAULTS: Readonly<SoftHaloSettings> = {
  blur: 8,
  spread: 3,
  opacity: 0.6,
  color: "#ffffff",
  edge: 2,
  textHalo: 4,
  textHaloOpacity: 0.7,
};

/** The ranges the settings are kept in, which the menu's sliders span. */
export const SOFT_HALO_RANGES = {
  blur: { min: 0, max: 30, step: 1 },
  spread: { min: 0, max: 20, step: 1 },
  opacity: { min: 0, max: 1, step: 0.05 },
  edge: { min: 0, max: 8, step: 1 },
  textHalo: { min: 0, max: 12, step: 1 },
  textHaloOpacity: { min: 0, max: 1, step: 0.05 },
} as const satisfies Record<
  Exclude<keyof SoftHaloSettings, "color">,
  { min: number; max: number; step: number }
>;

/** Stored settings made whole and in range: a missing or bad value is its default. */
function normalizeHaloSettings<T extends { color: string }>(
  value: unknown,
  defaults: Readonly<T>,
  ranges: Record<string, { min: number; max: number }>,
): T {
  const stored = (value && typeof value === "object" ? value : {}) as Record<
    string,
    unknown
  >;
  const settings: Record<string, unknown> = { ...defaults };
  for (const [key, { min, max }] of Object.entries(ranges)) {
    const n = stored[key];
    if (typeof n === "number" && Number.isFinite(n)) {
      settings[key] = Math.min(max, Math.max(min, n));
    }
  }
  if (typeof stored.color === "string" && isValidHexColor(stored.color)) {
    settings.color = stored.color.toLowerCase();
  }
  return settings as T;
}

export function normalizeSoftHaloSettings(value: unknown): SoftHaloSettings {
  return normalizeHaloSettings(value, SOFT_HALO_DEFAULTS, SOFT_HALO_RANGES);
}

export function normalizeHardHaloSettings(value: unknown): HardHaloSettings {
  return normalizeHaloSettings(value, HARD_HALO_DEFAULTS, HARD_HALO_RANGES);
}

const TRANSPARENT = "rgba(0,0,0,0)";
const TEXT_ELEMENT = /<text\b[^>]*>[\s\S]*?<\/text>/g;

/** How far the glow reaches past the strokes that cast it, in px: the bloom,
 *  or the edge and its light blur (stdDeviation 1.5, about 4.5 px). */
export function softGlowReach({ blur, spread, edge }: SoftHaloSettings): number {
  return Math.ceil(Math.max(spread + blur * 3, edge > 0 ? edge + 4.5 : 0));
}

/** The milsymbol options that draw a symbol for the soft halo, without the
 *  glow's padding: the symbol measures as it does with the hard halo. */
export function softHaloOutlineOptions(settings: SoftHaloSettings) {
  return {
    outlineWidth: HARD_HALO_WIDTH,
    outlineColor: TRANSPARENT,
    infoOutlineWidth: settings.textHalo,
    infoOutlineColor: toRgbaColor(
      settings.color,
      settings.textHaloOpacity,
      SOFT_HALO_DEFAULTS.color,
    ),
  };
}

/** The milsymbol padding, on each side, that fits the glow around a symbol of
 *  milsymbol `size`, beyond the hard halo's own outline. */
export function softHaloPadding(size: number, settings: SoftHaloSettings): number {
  const unitsPerPx = 100 / Math.max(size, 1);
  return Math.max(0, Math.ceil(softGlowReach(settings) * unitsPerPx - HARD_HALO_WIDTH));
}

/**
 * The glow alone of a milsymbol SVG of `width` × `height` px drawn with
 * `softHaloOutlineOptions()` and `softHaloPadding()`, cast by the frame and
 * icon only. Padded evenly, so it centers on the symbol's anchor as the
 * unpadded symbol image does.
 */
export function softGlowSvg(
  svg: string,
  width: number,
  height: number,
  settings: SoftHaloSettings,
): string {
  const { blur, spread, opacity, color, edge } = settings;
  const id = "soft-halo";
  // A wide blur spreads a thin stroke's little coverage too thin to see, so
  // the bloom alone barely marks echelons. The edge is a narrow halo that
  // keeps its strength around thin strokes, layered over the bloom.
  // SourceGraphic is drawn by the filter only through SourceAlpha, so the
  // symbol itself does not show in the glow image.
  const edgeLayer =
    edge > 0
      ? `<feMorphology in="SourceAlpha" operator="dilate" radius="${edge}" result="edge"/>` +
        `<feGaussianBlur in="edge" stdDeviation="1.5" result="edgeBlur"/>` +
        `<feComposite in="flood" in2="edgeBlur" operator="in" result="edgeHalo"/>` +
        `<feMerge><feMergeNode in="bloom"/><feMergeNode in="edgeHalo"/></feMerge>`
      : "";
  const filter =
    `<defs><filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}">` +
    `<feMorphology in="SourceAlpha" operator="dilate" radius="${spread}" result="spread"/>` +
    `<feGaussianBlur in="spread" stdDeviation="${blur}" result="blur"/>` +
    `<feComponentTransfer in="blur" result="glow"><feFuncA type="linear" slope="1.6"/></feComponentTransfer>` +
    `<feFlood flood-color="${color}" flood-opacity="${opacity}" result="flood"/>` +
    `<feComposite in="flood" in2="glow" operator="in" result="bloom"/>` +
    edgeLayer +
    `</filter></defs>`;
  const glowSource = svg.replace(TEXT_ELEMENT, "");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `${filter}<g filter="url(#${id})">${glowSource}</g></svg>`
  );
}

/** Where a custom symbol image of `size` CSS px goes in its glow: padded by the
 *  glow's reach, and rounded up evenly so its anchor stays at the center. */
export function customSymbolGlowLayout(
  size: number,
  anchor: readonly [number, number] | undefined,
  settings: SoftHaloSettings,
) {
  const box = customSymbolBox(size, anchor, softGlowReach(settings));
  const width = Math.ceil(box.width);
  const height = Math.ceil(box.height);
  return {
    width,
    height,
    x: box.x + (width - box.width) / 2,
    y: box.y + (height - box.height) / 2,
  };
}

/**
 * The glow alone of a custom symbol image of `size` CSS px, placed by
 * `customSymbolGlowLayout()`. `href` must be a data URI: an SVG loaded as an image
 * fetches nothing.
 */
export function customSymbolGlowSvg(
  href: string,
  size: number,
  { width, height, x, y }: ReturnType<typeof customSymbolGlowLayout>,
  settings: SoftHaloSettings,
): string {
  const image =
    `<image href="${escape(href)}" x="${x}" y="${y}" ` +
    `width="${size}" height="${size}" preserveAspectRatio="none"/>`;
  return softGlowSvg(image, width, height, settings);
}

/** Rasterize an SVG of `width` × `height` CSS px at `pixelRatio`. */
export function rasterizeSvg(
  svg: string,
  width: number,
  height: number,
  pixelRatio: number,
): Promise<ImageData | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(width * pixelRatio);
      canvas.height = Math.ceil(height * pixelRatio);
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(null);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      try {
        resolve(ctx.getImageData(0, 0, canvas.width, canvas.height));
      } catch {
        resolve(null);
      }
    };
    image.onerror = () => resolve(null);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}
