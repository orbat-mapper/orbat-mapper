import { describe, expect, it } from "vitest";
import {
  COLOR_GRADE_PRESETS,
  NEUTRAL_COLOR_GRADE,
  colorGradePreset,
  isAnimatedColorGrade,
  isNeutralColorGrade,
  readColorGrade,
  sameColorGrade,
  type ColorGrade,
} from "./index";

const night: ColorGrade = {
  ...NEUTRAL_COLOR_GRADE,
  brightness: -0.42,
  contrast: 0.1,
  saturation: -0.6,
  gamma: 0.9,
  tint: "#6f8cff",
  tintAmount: 0.6,
  vignette: 0.35,
};

describe("a color grade", () => {
  it("leaves the image alone when neutral", () => {
    expect(isNeutralColorGrade(NEUTRAL_COLOR_GRADE)).toBe(true);
    expect(isNeutralColorGrade(night)).toBe(false);
  });

  it("treats differences below a slider step as the same grade", () => {
    expect(sameColorGrade(night, { ...night, brightness: -0.421 })).toBe(true);
    expect(sameColorGrade(night, { ...night, brightness: -0.4 })).toBe(false);
  });

  it("ignores the tint color while no tint is applied", () => {
    expect(isNeutralColorGrade({ ...NEUTRAL_COLOR_GRADE, tint: "#ff0000" })).toBe(true);
    expect(sameColorGrade(night, { ...night, tint: "#ff0000" })).toBe(false);
  });

  it("animates only while it has grain, glitch or wobble", () => {
    expect(isAnimatedColorGrade(night)).toBe(false);
    expect(isAnimatedColorGrade({ ...night, grain: 0.2 })).toBe(true);
    expect(isAnimatedColorGrade({ ...night, glitch: 0.2 })).toBe(true);
    expect(isAnimatedColorGrade({ ...night, wobble: 0.2 })).toBe(true);
    expect(isAnimatedColorGrade({ ...night, vhs: 0.5 })).toBe(true);
    expect(isAnimatedColorGrade({ ...night, halftone: 1, crt: 1, paper: 1 })).toBe(false);
  });
});

describe("reading a color grade", () => {
  it("reads back a grade unchanged", () => {
    expect(readColorGrade(night)).toEqual(night);
  });

  it("reads nothing from a value that is not a grade", () => {
    expect(readColorGrade(null)).toBeNull();
    expect(readColorGrade("night")).toBeNull();
    expect(readColorGrade([1, 2])).toBeNull();
  });

  it("fills a missing or unreadable setting with its neutral value", () => {
    expect(readColorGrade({ brightness: -0.5, contrast: "lots" })).toEqual({
      ...NEUTRAL_COLOR_GRADE,
      brightness: -0.5,
    });
  });

  it("keeps each setting within its range", () => {
    const read = readColorGrade({ brightness: 4, gamma: 0, vignette: -1, tintAmount: 2 });
    expect(read).toMatchObject({ brightness: 1, gamma: 0.3, vignette: 0, tintAmount: 1 });
    expect(readColorGrade({ paper: 3 })?.paper).toBe(1);
  });

  it("reads a tint as a lowercase hex color, or none", () => {
    expect(readColorGrade({ tint: "#6F8CFF" })?.tint).toBe("#6f8cff");
    expect(readColorGrade({ tint: "blue" })?.tint).toBeNull();
  });
});

describe("the color grade presets", () => {
  it("start with the original, which changes nothing", () => {
    expect(COLOR_GRADE_PRESETS[0]!.id).toBe("original");
    expect(isNeutralColorGrade(COLOR_GRADE_PRESETS[0]!.grade)).toBe(true);
  });

  it("have unique ids and read back as themselves", () => {
    const ids = COLOR_GRADE_PRESETS.map((preset) => preset.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const preset of COLOR_GRADE_PRESETS)
      expect(readColorGrade(preset.grade)).toEqual(preset.grade);
  });

  it("are told apart from one another", () => {
    for (const preset of COLOR_GRADE_PRESETS)
      expect(colorGradePreset(preset.grade)?.id).toBe(preset.id);
  });

  it.each([
    ["old-paper", "paper"],
    ["vhs", "vhs"],
  ] as const)("offer the %s look, built on its own effect", (id, setting) => {
    const look = COLOR_GRADE_PRESETS.find((preset) => preset.id === id);
    expect(look?.kind).toBe("fun");
    expect(look?.grade[setting]).toBeGreaterThan(0);
  });

  it("name no preset for a grade tuned by hand", () => {
    expect(colorGradePreset({ ...night, brightness: 0.3 })).toBeUndefined();
  });
});
