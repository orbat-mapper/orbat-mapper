import type { Position } from "geojson";
import {
  getControlMeasureMetadata,
  project,
  roundToFixed,
  unwrapLongitudes,
  type ControlMeasureKind,
} from "@orbat-mapper/control-measures";

/** Labels stay on screen whatever the mode: text that scales with the map is
 *  unreadable once zoomed out. */
const SCREEN_ONLY_SIZES = new Set(["labelSize"]);

/** The largest share of a graphic's extent one decoration may take, so the
 *  teeth of a short fortified line never outgrow the line. */
const MAX_DECORATION_EXTENT = 0.1;

/** The diagonal of the points' bounds in Web Mercator meters, the units the
 *  engine draws decorations in. Unwrapped, so a graphic that crosses the
 *  antimeridian keeps its true extent. */
function mercatorExtent(points: Position[]): number {
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [lng, lat] of unwrapLongitudes(points)) {
    const [x, y] = project(lng!, lat!);
    [west, east] = [Math.min(west, x!), Math.max(east, x!)];
    [south, north] = [Math.min(south, y!), Math.max(north, y!)];
  }
  return points.length ? Math.hypot(east - west, north - south) : 0;
}

/**
 * A measure's options with its decorations, such as boundary echelons and
 * fortified-line teeth, sized on the ground. Each takes the meters its pixel
 * size covers at `metersPerPixel` (Web Mercator meters per CSS px), capped for
 * a graphic too small to carry it, or without a scale the engine's default
 * meters. The pixel form wins whenever it is present, so it is removed.
 */
export function groundSizedOptions(
  measure: {
    kind: ControlMeasureKind;
    controlPoints: Position[];
    options?: object;
  },
  metersPerPixel?: number,
): Record<string, unknown> {
  const options: Record<string, unknown> = { ...measure.options };
  const cap = mercatorExtent(measure.controlPoints) * MAX_DECORATION_EXTENT;
  for (const pair of getControlMeasureMetadata(measure.kind).sizePairs ?? []) {
    if (SCREEN_ONLY_SIZES.has(pair.meters)) continue;
    const pixels = options[pair.pixels];
    if (typeof pixels !== "number") continue;
    delete options[pair.pixels];
    if (metersPerPixel)
      options[pair.meters] = roundToFixed(Math.min(pixels * metersPerPixel, cap || Infinity), 1);
  }
  return options;
}
