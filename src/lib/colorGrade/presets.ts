import { NEUTRAL_COLOR_GRADE, sameColorGrade, type ColorGrade } from "./grade";

export interface ColorGradePreset {
  id: string;
  label: string;
  /** One line on what the preset is for. */
  hint: string;
  /** `look` presets serve reading a map; `fun` ones are for show. */
  kind: "look" | "fun";
  grade: Readonly<ColorGrade>;
}

const preset = (
  id: string,
  label: string,
  hint: string,
  kind: ColorGradePreset["kind"],
  grade: Partial<ColorGrade>,
): ColorGradePreset => ({
  id,
  label,
  hint,
  kind,
  grade: Object.freeze({ ...NEUTRAL_COLOR_GRADE, ...grade }),
});

/** Night vision's look, which Night mode shows without its grain. */
const NIGHT_VISION: Partial<ColorGrade> = {
  brightness: -0.55,
  contrast: 0.3,
  saturation: -1,
  gamma: 1.1,
  tint: "#3dff5a",
  tintAmount: 1,
  sharpen: 0.2,
  vignette: 0.75,
};

/** A phosphor monitor, in the color its tint gives it. */
const CRT: Partial<ColorGrade> = {
  brightness: -0.2,
  contrast: 0.25,
  saturation: -1,
  gamma: 1.1,
  tintAmount: 0.85,
  vignette: 0.45,
  grain: 0.15,
  crt: 0.8,
};

/** The presets, the original first, then the looks, then the fun ones. */
export const COLOR_GRADE_PRESETS: readonly ColorGradePreset[] = [
  preset("original", "Original", "No adjustment", "look", {}),
  preset("muted", "Muted", "Pale and grey, so symbols stand out", "look", {
    brightness: 0.15,
    contrast: -0.35,
    saturation: -0.7,
    gamma: 1.15,
  }),
  preset("dusk", "Dusk", "Low warm light", "look", {
    brightness: -0.35,
    contrast: 0.1,
    saturation: -0.3,
    gamma: 0.85,
    tint: "#ff9a5a",
    tintAmount: 0.3,
    vignette: 0.25,
  }),
  preset("night", "Night", "Dark, desaturated, moonlit blue", "look", {
    brightness: -0.42,
    contrast: 0.1,
    saturation: -0.6,
    gamma: 0.9,
    tint: "#6f8cff",
    tintAmount: 0.6,
    vignette: 0.35,
  }),
  preset(
    "night-vision",
    "Night vision",
    "Green-phosphor image-intensifier look",
    "look",
    {
      ...NIGHT_VISION,
      grain: 0.35,
    },
  ),
  preset(
    "night-mode",
    "Night mode",
    "Green night-vision look without grain, so it stays still",
    "look",
    NIGHT_VISION,
  ),
  preset("thermal", "Thermal", "White-hot false color, like an infrared sight", "look", {
    contrast: 0.2,
    saturation: -1,
    sharpen: 0.25,
    vignette: 0.3,
    grain: 0.15,
    thermal: 1,
  }),
  preset(
    "red-light",
    "Red light",
    "Dim red only, to keep night vision while reading",
    "look",
    {
      brightness: -0.5,
      contrast: 0.2,
      saturation: -1,
      tint: "#ff0000",
      tintAmount: 1,
    },
  ),
  preset(
    "crt",
    "CRT",
    "Green-phosphor monitor with scanlines and a dark-edged tube",
    "fun",
    {
      ...CRT,
      tint: "#33ff66",
    },
  ),
  preset(
    "crt-amber",
    "Amber CRT",
    "Amber-phosphor monitor with scanlines and a dark-edged tube",
    "fun",
    {
      ...CRT,
      tint: "#ffb000",
    },
  ),
  preset(
    "comic",
    "Comic",
    "Comic-book print: punchy color and halftone ink dots",
    "fun",
    {
      brightness: 0.1,
      contrast: 0.4,
      saturation: 0.6,
      gamma: 1.1,
      sharpen: 0.4,
      halftone: 0.9,
    },
  ),
  preset(
    "old-paper",
    "Old paper",
    "An old printed map: sepia ink on stained paper",
    "fun",
    {
      contrast: 0.15,
      paper: 1,
    },
  ),
  preset(
    "vhs",
    "VHS",
    "A worn videotape: smeared color and a rolling tracking band",
    "fun",
    {
      contrast: -0.05,
      saturation: 0.2,
      vignette: 0.2,
      vhs: 1,
    },
  ),
  preset(
    "glitch",
    "Glitch",
    "A hacked feed: torn bands, split color and flashes",
    "fun",
    {
      contrast: 0.3,
      saturation: 0.4,
      grain: 0.2,
      crt: 0.35,
      glitch: 0.8,
    },
  ),
  preset(
    "heat-haze",
    "Heat haze",
    "Desert afternoon: warm light and shimmering air",
    "fun",
    {
      brightness: 0.05,
      contrast: 0.1,
      saturation: 0.1,
      gamma: 1.05,
      tint: "#ffb060",
      tintAmount: 0.15,
      wobble: 0.7,
    },
  ),
];

/** The preset `grade` matches, or undefined for a grade tuned by hand. */
export function colorGradePreset(grade: ColorGrade): ColorGradePreset | undefined {
  return COLOR_GRADE_PRESETS.find((candidate) => sameColorGrade(grade, candidate.grade));
}
