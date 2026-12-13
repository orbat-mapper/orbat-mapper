/**
 * Color grading for maps: brightness, contrast, saturation, gamma and tint,
 * plus effects such as night vision, thermal, CRT and halftone, drawn by one
 * fragment shader over what a map has already drawn. This folder is the future
 * `@orbat-mapper/color-grade` package, shared with ORBAT Mapper, so it imports
 * nothing from the app, Vue or Pinia, and takes only types from MapLibre.
 * App code imports only this file.
 */
export {
  ANIMATED_SETTINGS,
  COLOR_GRADE_RANGES,
  NEUTRAL_COLOR_GRADE,
  isAnimatedColorGrade,
  isNeutralColorGrade,
  readColorGrade,
  sameColorGrade,
  type ColorGrade,
} from "./grade";
export { COLOR_GRADE_PRESETS, colorGradePreset, type ColorGradePreset } from "./presets";
export {
  createColorGradePass,
  type ColorGradeDrawOptions,
  type ColorGradePass,
} from "./pass";
export {
  COLOR_GRADE_LAYER_ID,
  attachColorGrade,
  type AttachColorGradeOptions,
  type AttachedColorGrade,
} from "./maplibre";
