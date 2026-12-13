import type { CustomLayerInterface, Map as MlMap } from "maplibre-gl";
import { isAnimatedColorGrade, isNeutralColorGrade, type ColorGrade } from "./grade";
import { createColorGradePass, type ColorGradePass } from "./pass";

/** The id of the grade's custom layer, for code that places other layers around it. */
export const COLOR_GRADE_LAYER_ID = "color-grade";
const LAYER_ID = COLOR_GRADE_LAYER_ID;
/** Animated effects redraw at about film rate, not every display frame. */
const ANIMATION_FRAME_MS = 1000 / 24;

export interface AttachColorGradeOptions {
  /**
   * Where the grade goes, given the style's layer ids bottom to top (the
   * grade's own left out): the id of the layer to grade beneath, undefined to
   * grade everything, or null to take the grade off the map. Everything below
   * the grade is graded; everything above draws afterwards and is not.
   */
  placement: (order: readonly string[]) => string | undefined | null;
  /** A fixed time in seconds, for a still image: the animated settings
   *  (`ANIMATED_SETTINGS`) then hold one frame and the map is not kept redrawing. Omitted, they
   *  animate. */
  time?: number;
}

export interface AttachedColorGrade {
  /** Show `grade`, or the map as drawn with null. */
  setGrade(grade: ColorGrade | null): void;
  /** Place the grade again, after what `placement` answers has changed. */
  place(): void;
  /** Take the grade off the map for good. */
  detach(): void;
}

/**
 * Grade a MapLibre map with a custom layer that copies what is drawn beneath
 * it and draws it back graded. Works for vector and raster basemaps alike and
 * refetches nothing, so a change shows on the next frame. The layer is placed
 * again after every style change, as `placement` says, and only while there is
 * a grade to draw.
 *
 * Layers MapLibre draws in its opaque pass (a fully opaque fill) are drawn
 * before any custom layer, so they are graded wherever they sit.
 */
export function attachColorGrade(
  map: MlMap,
  options: AttachColorGradeOptions,
): AttachedColorGrade {
  const still = options.time !== undefined;
  /** The grade to draw, or null while there is nothing to change. */
  let grade: ColorGrade | null = null;
  let animated = false;
  let pass: ColorGradePass | null = null;
  let frameTimer: ReturnType<typeof setTimeout> | undefined;
  const stopAnimation = () => {
    clearTimeout(frameTimer);
    frameTimer = undefined;
  };

  const layer: CustomLayerInterface = {
    id: LAYER_ID,
    type: "custom",
    renderingMode: "2d",
    onAdd(_map, gl) {
      pass = createColorGradePass(gl);
    },
    onRemove() {
      pass?.dispose();
      pass = null;
      stopAnimation();
    },
    render() {
      if (!pass || !grade) return;
      const time = options.time ?? performance.now() / 1000;
      pass.draw(grade, { pixelRatio: map.getPixelRatio(), time });
      // An animated grade needs frames of its own while the map is idle.
      if (animated && frameTimer === undefined) {
        frameTimer = setTimeout(() => {
          frameTimer = undefined;
          map.triggerRepaint();
        }, ANIMATION_FRAME_MS);
      }
    },
  };

  const place = () => {
    if (!map.style) return;
    // With nothing to draw the layer stays off the map: no shader is compiled
    // and the style is not searched on every change.
    if (!grade) {
      if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID);
      return;
    }
    const all = map.getLayersOrder();
    const at = all.indexOf(LAYER_ID);
    const before = options.placement(at < 0 ? all : all.filter((id) => id !== LAYER_ID));
    if (before === null) {
      if (at >= 0) map.removeLayer(LAYER_ID);
    } else if (at < 0) {
      try {
        map.addLayer(layer, before);
      } catch {
        // The style is still loading; its next styledata places the grade.
      }
    } else if (all[at + 1] !== before) {
      map.moveLayer(LAYER_ID, before);
    }
  };

  map.on("styledata", place);
  place();

  return {
    setGrade(next) {
      grade = next && !isNeutralColorGrade(next) ? next : null;
      animated = !still && grade !== null && isAnimatedColorGrade(grade);
      place();
      map.triggerRepaint();
    },
    place() {
      place();
      map.triggerRepaint();
    },
    detach() {
      map.off("styledata", place);
      stopAnimation();
      if (map.style && map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID);
    },
  };
}
