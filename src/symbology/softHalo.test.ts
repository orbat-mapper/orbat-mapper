import { describe, expect, it } from "vitest";
import ms, { type Symbol as MilSymbol } from "milsymbol";
import {
  softGlowSvg,
  HARD_HALO_WIDTH,
  normalizeSoftHaloSettings,
  SOFT_HALO_DEFAULTS,
  softHaloOutlineOptions,
  softHaloPadding,
} from "@/symbology/softHalo";

const SOFT = SOFT_HALO_DEFAULTS;

const SIDC = "10031000151211000000";
const BASE = { size: 25, uniqueDesignation: "1/2" };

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
});
