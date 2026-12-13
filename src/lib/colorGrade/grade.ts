/** A color grade: an adjustment of the colors a map draws, plus optional
 *  effects. Every setting is neutral at 0, except gamma, which is neutral at 1. */
export interface ColorGrade {
  /** Gain, -1 to 1: the image is multiplied by 1 + brightness. */
  brightness: number;
  /** -1 to 1: the spread around mid-grey is multiplied by 1 + contrast. */
  contrast: number;
  /** -1 to 1: -1 is grey, 1 doubles the saturation. */
  saturation: number;
  /** 0.3 to 3: output = input^(1/gamma), so above 1 lifts the shadows. */
  gamma: number;
  /** A lowercase `#rrggbb` the luminance is washed toward, or null for none. */
  tint: string | null;
  /** 0 to 1: how far toward the tinted monochrome. */
  tintAmount: number;
  /** 0 to 1: unsharp-mask strength. */
  sharpen: number;
  /** 0 to 1: how dark the corners go. */
  vignette: number;
  /** 0 to 1: animated film grain, strongest in the shadows. */
  grain: number;
  /** 0 to 1: how far toward a white-hot false-color palette of luminance. */
  thermal: number;
  /** 0 to 1: scanlines, a phosphor-dot mask, color fringing and glow. */
  crt: number;
  /** 0 to 1: comic-book halftone ink dots. */
  halftone: number;
  /** 0 to 1: an old printed map, sepia ink on stained paper. */
  paper: number;
  /** 0 to 1: a worn videotape, smeared color and a rolling tracking band. */
  vhs: number;
  /** 0 to 1: animated torn bands, split color and flashes. Moves the image. */
  glitch: number;
  /** 0 to 1: an animated heat-haze shimmer. Moves the image. */
  wobble: number;
}

type NumericSetting = Exclude<keyof ColorGrade, "tint">;

/** The range of each numeric setting. */
export const COLOR_GRADE_RANGES: Readonly<
  Record<NumericSetting, readonly [number, number]>
> = {
  brightness: [-1, 1],
  contrast: [-1, 1],
  saturation: [-1, 1],
  gamma: [0.3, 3],
  tintAmount: [0, 1],
  sharpen: [0, 1],
  vignette: [0, 1],
  grain: [0, 1],
  thermal: [0, 1],
  crt: [0, 1],
  halftone: [0, 1],
  paper: [0, 1],
  vhs: [0, 1],
  glitch: [0, 1],
  wobble: [0, 1],
};

export const NEUTRAL_COLOR_GRADE: Readonly<ColorGrade> = Object.freeze({
  brightness: 0,
  contrast: 0,
  saturation: 0,
  gamma: 1,
  tint: null,
  tintAmount: 0,
  sharpen: 0,
  vignette: 0,
  grain: 0,
  thermal: 0,
  crt: 0,
  halftone: 0,
  paper: 0,
  vhs: 0,
  glitch: 0,
  wobble: 0,
});

const NUMERIC_SETTINGS = Object.keys(COLOR_GRADE_RANGES) as NumericSetting[];
/** Half the finest slider step: closer than this reads as the same grade. */
const TOLERANCE = 0.005;
const HEX = /^#[0-9a-f]{6}$/i;

/** Whether two grades look the same: equal within a slider step, and a tint
 *  color that is not applied does not count. */
export function sameColorGrade(a: ColorGrade, b: ColorGrade): boolean {
  if (NUMERIC_SETTINGS.some((key) => Math.abs(a[key] - b[key]) >= TOLERANCE))
    return false;
  return a.tintAmount < TOLERANCE || a.tint === b.tint;
}

/** Whether the grade leaves the image as it is. */
export function isNeutralColorGrade(grade: ColorGrade): boolean {
  return sameColorGrade(grade, NEUTRAL_COLOR_GRADE);
}

/** The settings that change the image over time: any of them on keeps the map
 *  redrawing. */
export const ANIMATED_SETTINGS = [
  "grain",
  "glitch",
  "wobble",
  "vhs",
] as const satisfies readonly NumericSetting[];

/** Whether the grade changes over time, so the map must keep redrawing. */
export function isAnimatedColorGrade(grade: ColorGrade): boolean {
  return ANIMATED_SETTINGS.some((key) => grade[key] > 0);
}

/**
 * Read a grade from saved data, or null when `value` is not one. A setting
 * that is missing or unreadable is neutral, and each is kept in its range, so
 * a grade saved by a later version with more settings still reads.
 */
export function readColorGrade(value: unknown): ColorGrade | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const grade: ColorGrade = { ...NEUTRAL_COLOR_GRADE };
  for (const key of NUMERIC_SETTINGS) {
    const read = record[key];
    if (typeof read !== "number" || !Number.isFinite(read)) continue;
    const [min, max] = COLOR_GRADE_RANGES[key];
    grade[key] = Math.min(max, Math.max(min, read));
  }
  const tint = record.tint;
  grade.tint = typeof tint === "string" && HEX.test(tint) ? tint.toLowerCase() : null;
  return grade;
}
