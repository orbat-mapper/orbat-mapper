import { describe, expect, it } from "vitest";
import ms, { type Symbol as MilSymbol } from "milsymbol";
import {
  customSymbolGlowLayout,
  customSymbolGlowSvg,
  softGlowReach,
  softGlowSvg,
  HARD_HALO_WIDTH,
  hardHaloWidthPx,
  haloOutlineOptions,
  normalizeHardHaloSettings,
  HARD_HALO_DEFAULTS,
  normalizeSoftHaloSettings,
  SOFT_HALO_DEFAULTS,
  softHaloOutlineOptions,
  softHaloPadding,
} from "@/symbology/unitHalo";

const SOFT = SOFT_HALO_DEFAULTS;

const SIDC = "10031000151211000000";
const BASE = { size: 25, uniqueDesignation: "1/2" };

describe("hard unit halo", () => {
  it.each([HARD_HALO_WIDTH, 15])(
    "reaches as far past a custom symbol as milsymbol's outline %i wide does",
    (width) => {
      const plain = new ms.Symbol(SIDC, { ...BASE, outlineWidth: 0 });
      const hard = new ms.Symbol(SIDC, {
        ...BASE,
        ...haloOutlineOptions({ style: "hard", hard: { ...HARD_HALO_DEFAULTS, width } }),
      });
      const reach = (hard.getSize().width - plain.getSize().width) / 2;
      expect(hardHaloWidthPx(BASE.size, width)).toBeCloseTo(reach, 1);
    },
  );

  it("draws the outline and text outline in its color and opacity", () => {
    expect(haloOutlineOptions(undefined)).toMatchObject({
      outlineColor: "rgba(255, 255, 255, 1)",
      infoOutlineColor: "rgba(255, 255, 255, 1)",
    });
    expect(
      haloOutlineOptions({
        style: "hard",
        hard: { width: 12, color: "#000000", opacity: 0.5 },
      }),
    ).toEqual({
      outlineWidth: 12,
      outlineColor: "rgba(0, 0, 0, 0.5)",
      infoOutlineColor: "rgba(0, 0, 0, 0.5)",
    });
  });

  it("keeps stored settings whole and in range", () => {
    expect(normalizeHardHaloSettings(undefined)).toEqual(HARD_HALO_DEFAULTS);
    expect(
      normalizeHardHaloSettings({ width: 99, color: "#ABCDEF", opacity: 3 }),
    ).toEqual({ width: 20, color: "#abcdef", opacity: 1 });
    expect(normalizeHardHaloSettings({ color: "red", opacity: "x" })).toEqual(
      HARD_HALO_DEFAULTS,
    );
  });
});

describe("soft unit halo", () => {
  it("measures the symbol as the hard halo does, and pads it evenly for the glow", () => {
    const hard = new ms.Symbol(SIDC, { ...BASE, outlineWidth: HARD_HALO_WIDTH });
    const soft = new ms.Symbol(SIDC, { ...BASE, ...softHaloOutlineOptions(SOFT) });
    expect(soft.getSize()).toEqual(hard.getSize());

    const padded = new ms.Symbol(SIDC, {
      ...BASE,
      ...softHaloOutlineOptions(SOFT),
      padding: softHaloPadding(BASE.size, SOFT),
    });
    const offset = (s: MilSymbol) => s.getSize().width / 2 - s.getAnchor().x;
    expect(offset(padded)).toBeCloseTo(offset(soft));
  });

  it("pads small symbols more, in symbol units, since the glow is sized in px", () => {
    expect(softHaloPadding(25, SOFT)).toBeGreaterThan(softHaloPadding(100, SOFT));
  });

  it("pads a wider glow more", () => {
    const wide = { ...SOFT, blur: SOFT.blur * 2 };
    expect(softHaloPadding(25, wide)).toBeGreaterThan(softHaloPadding(25, SOFT));
  });

  it("casts the glow from the frame and icon only, and leaves the symbol out", () => {
    const symbol = new ms.Symbol(SIDC, { ...BASE, ...softHaloOutlineOptions(SOFT) });
    const { width, height } = symbol.getSize();
    const svg = symbol.asSVG();
    const result = softGlowSvg(svg, width, height, SOFT);

    expect(result).toContain('<filter id="soft-halo"');
    expect(result).toContain('<g filter="url(#soft-halo)">');
    expect(result).not.toContain("<text");
    // Only the filtered copy: the crisp symbol is the unit layer's own image.
    expect(result.split("<path").length).toBe(
      svg.replace(/<text\b[\s\S]*?<\/text>/g, "").split("<path").length,
    );
  });

  it("draws the text halo in the glow color and opacity", () => {
    const options = softHaloOutlineOptions({
      ...SOFT,
      color: "#ff8000",
      textHaloOpacity: 0.5,
    });
    expect(options.infoOutlineColor).toBe("rgba(255, 128, 0, 0.5)");
  });

  it("fills in missing and bad stored settings with defaults, and clamps the rest", () => {
    expect(normalizeSoftHaloSettings(undefined)).toEqual(SOFT);
    expect(
      normalizeSoftHaloSettings({ blur: 99, spread: "x", color: "red", opacity: -1 }),
    ).toEqual({ ...SOFT, blur: 30, opacity: 0 });
    expect(normalizeSoftHaloSettings({ color: "#ABCDEF" }).color).toBe("#abcdef");
  });

  it("places a custom symbol image in its glow with the anchor at the center", () => {
    const reach = softGlowReach(SOFT);
    const centered = customSymbolGlowLayout(40, [0.5, 0.5], SOFT);
    expect(centered).toEqual({
      width: 40 + 2 * reach,
      height: 40 + 2 * reach,
      x: reach,
      y: reach,
    });

    // Anchored at the bottom center: the image sits above the center.
    const bottom = customSymbolGlowLayout(40, [0.5, 1], SOFT);
    expect(bottom).toEqual({
      width: 40 + 2 * reach,
      height: 80 + 2 * reach,
      x: reach,
      y: reach,
    });

    // A fractional size is rounded up evenly, so the anchor stays centered.
    const odd = customSymbolGlowLayout(40.5, [0.5, 0.5], SOFT);
    expect(odd.x + 40.5 / 2).toBeCloseTo(odd.width / 2);
  });

  it("escapes the custom symbol's data URI in the glow SVG", () => {
    const layout = customSymbolGlowLayout(40, [0.5, 0.5], SOFT);
    const svg = customSymbolGlowSvg(
      'data:image/svg+xml,<svg a="1&2"/>',
      40,
      layout,
      SOFT,
    );
    expect(svg).toContain('href="data:image/svg+xml,&lt;svg a=&quot;1&amp;2&quot;/&gt;"');
  });
});
