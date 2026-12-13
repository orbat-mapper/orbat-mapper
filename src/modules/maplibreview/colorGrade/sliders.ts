import {
  COLOR_GRADE_RANGES,
  NEUTRAL_COLOR_GRADE,
  type ColorGrade,
} from "@/lib/colorGrade/grade";

type SliderKey = Exclude<keyof ColorGrade, "tint">;

/** One slider of the Labs map color. */
export interface ColorGradeSlider {
  key: SliderKey;
  label: string;
  min: number;
  max: number;
  step: number;
  /** The value double-clicking the label puts back. */
  neutral: number;
  format: (value: number) => string;
  /** One line on what the setting does, shown as the label's title. */
  hint?: string;
}

const percent = (value: number) => `${Math.round(value * 100)}%`;
const signedPercent = (value: number) => {
  const rounded = Math.round(value * 100);
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
};

function slider(
  key: SliderKey,
  label: string,
  {
    step = 0.01,
    format = percent,
    hint,
  }: Partial<Pick<ColorGradeSlider, "step" | "format" | "hint">> = {},
): ColorGradeSlider {
  const [min, max] = COLOR_GRADE_RANGES[key];
  return { key, label, min, max, step, neutral: NEUTRAL_COLOR_GRADE[key], format, hint };
}

/** The sliders, in titled groups; the first group has no title. */
export const SLIDER_GROUPS: readonly {
  title?: string;
  sliders: readonly ColorGradeSlider[];
}[] = [
  {
    sliders: [
      slider("brightness", "Brightness", { format: signedPercent }),
      slider("contrast", "Contrast", { format: signedPercent }),
      slider("saturation", "Saturation", { format: signedPercent }),
      slider("gamma", "Gamma", {
        step: 0.05,
        format: (value) => value.toFixed(2),
        hint: "Above 1 lifts the shadows, below 1 deepens them",
      }),
      slider("tintAmount", "Tint", { step: 0.05 }),
    ],
  },
  {
    title: "Effects",
    sliders: [
      slider("sharpen", "Sharpen"),
      slider("vignette", "Vignette"),
      slider("grain", "Grain", {
        hint: "Animated, so the map keeps redrawing while it is on",
      }),
      slider("thermal", "Thermal"),
      slider("crt", "CRT"),
      slider("halftone", "Halftone"),
    ],
  },
  {
    title: "Just for fun",
    sliders: [
      slider("glitch", "Glitch", { hint: "Animated torn bands and flashes; for show" }),
      slider("wobble", "Wobble", { hint: "Animated heat-haze shimmer; for show" }),
      slider("paper", "Old paper"),
      slider("vhs", "VHS", { hint: "Animated tracking band and tape noise; for show" }),
    ],
  },
];

/** The tint color offered when a tint is first turned up. */
export const DEFAULT_TINT = "#5b7cff";
