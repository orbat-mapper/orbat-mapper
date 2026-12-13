import type { Map, RasterDEMSourceSpecification } from "maplibre-gl";
import {
  DEFAULT_HILLSHADE_SETTINGS,
  hillshadePaint,
  type HillshadeSettings,
} from "./hillshadeSettings";
import type { HillshadePlacement } from "./basemapHillshade";

export const TERRAIN_EXAGGERATION_DEFAULT = 1;
export const TERRAIN_EXAGGERATION_MIN = 1;
export const TERRAIN_EXAGGERATION_MAX = 5;
export const TERRAIN_EXAGGERATION_STEP = 0.25;

/** Online elevation data, the default source of a build that may use the internet. */
export const MAPTERHORN_ELEVATION_SOURCE: Readonly<RasterDEMSourceSpecification> = {
  type: "raster-dem",
  url: "https://tiles.mapterhorn.com/tilejson.json",
  encoding: "terrarium",
  tileSize: 512,
  // Mapterhorn is global only to z12; deeper tiles 404 outside high-resolution regions, which
  // MapLibre renders as flat ground with cliffs at the tile edges. Capping at z12 avoids that
  // but loses the extra detail where it exists.
  // maxzoom: 12,
  attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>',
};

export const TERRAIN_SOURCE_ID = "orbat-terrain";
export const HILLSHADE_SOURCE_ID = "orbat-hillshade-dem";
export const HILLSHADE_LAYER_ID = "orbat-hillshade";
/** The flat ground under shading blended into imagery, which neither lightens nor darkens it. */
export const HILLSHADE_GROUND_LAYER_ID = "orbat-hillshade-ground";

/** The Labs map color's layer; it places itself, so other layers are placed as if it were not there. */
export const COLOR_GRADE_LAYER_ID = "color-grade";

/**
 * The app's own layers among the basemap's: the shading and, when blended, its ground, and the
 * map color grade over them.
 */
const isShadingLayer = (id: string) =>
  id === HILLSHADE_LAYER_ID ||
  id === HILLSHADE_GROUND_LAYER_ID ||
  id === COLOR_GRADE_LAYER_ID;

/** Prefix of the analysis overlays, such as viewsheds, drawn over the shading and under the scenario. */
export const ANALYSIS_LAYER_PREFIX = "orbat-analysis-";

/**
 * Where a layer under the scenario goes, given the basemap's own layers: before the first layer
 * above the basemap that is neither the shading nor a raster overlay. The stack runs basemap,
 * raster overlays, shading, analysis overlays, scenario. The shading goes under the analysis
 * overlays, and an analysis overlay `overAnalysis` goes over the others.
 */
export function underlayAnchor(
  map: Map,
  basemapIds: ReadonlySet<string>,
  {
    overAnalysis = false,
    layerOrder = map.getLayersOrder(),
  }: { overAnalysis?: boolean; layerOrder?: readonly string[] } = {},
): string | undefined {
  // getStyle() serializes the whole style, and this runs on each tick of a slider drag, so ask
  // only for the layer order.
  return layerOrder.find((id) => {
    if (basemapIds.has(id) || isShadingLayer(id)) return false;
    if (id.startsWith(ANALYSIS_LAYER_PREFIX)) return !overAnalysis;
    return map.getLayer(id)?.type !== "raster";
  });
}

/** Where the shading goes: before which layer, and the basemap raster it is blended into, if any. */
interface ShadingPlace {
  before: string | undefined;
  blendInto?: string;
}

/**
 * Where the shading goes among the basemap's layers, given the map's `layerOrder`. Shaded relief,
 * elevation tints and imagery would cover it, so it goes above the topmost of those, and below the
 * first line or label above them, so steep slopes don't dim roads, borders, coastlines and labels.
 * A raster overlay shown over the basemap keeps it above the overlay instead.
 */
function placeShading(
  map: Map,
  layerOrder: readonly string[],
  basemapIds: ReadonlySet<string>,
  placement: HillshadePlacement | undefined,
): ShadingPlace {
  const anchor = underlayAnchor(map, basemapIds, { layerOrder });
  const ids = layerOrder.filter((id) => !isShadingLayer(id));
  const basemap = ids.filter((id) => basemapIds.has(id));
  if (!basemap.length) return { before: anchor };
  const typeOf = (id: string) => map.getLayer(id)?.type;
  const above = ids.indexOf(basemap.at(-1)!) + 1;
  const end = anchor ? ids.indexOf(anchor) : ids.length;
  const overlayShown = ids
    .slice(above, end)
    .some(
      (id) =>
        typeOf(id) === "raster" && map.getLayoutProperty(id, "visibility") !== "none",
    );
  if (overlayShown) return { before: anchor };
  // Right above the basemap, below any hidden raster overlays.
  const overBasemap = ids[above];
  // A hint for a renamed or removed layer falls back to the generic rule.
  if (placement && "before" in placement && basemap.includes(placement.before)) {
    return { before: placement.before };
  }
  let before = overBasemap;
  let index = basemap.length - 1;
  for (; index >= 0; index--) {
    const type = typeOf(basemap[index]!);
    if (type === "raster" || type === "color-relief" || type === "hillshade") break;
    if (type === "line" || type === "symbol") before = basemap[index];
  }
  // Blend where the walk stopped at the requested raster with nothing but lines and labels above
  // it, and only backgrounds below it for the ground to hide.
  const raster = basemap[index];
  if (
    placement &&
    "blendInto" in placement &&
    raster === placement.blendInto &&
    typeOf(raster) === "raster" &&
    (basemap[index + 1] ?? overBasemap) === before &&
    basemap.slice(0, index).every((id) => typeOf(id) === "background")
  ) {
    return { before: raster, blendInto: raster };
  }
  return { before };
}

/** The raster each map's shading is blended into right now. */
const blendedLayers = new WeakMap<Map, string>();

/** Mid-grey is neutral under overlay, so flat ground leaves the imagery as it is. */
const GROUND_COLOR = "#808080";

/** Ground under the shading, and the raster above it overlay-blended onto both. Touches only what
 *  differs, as styledata bursts call this repeatedly. */
function blendInto(map: Map, raster: string, groundInPlace: boolean): void {
  const previous = blendedLayers.get(map);
  if (previous !== undefined && previous !== raster) restoreBlendedLayer(map, previous);
  if (!map.getLayer(HILLSHADE_GROUND_LAYER_ID)) {
    map.addLayer(
      {
        id: HILLSHADE_GROUND_LAYER_ID,
        type: "background",
        paint: { "background-color": GROUND_COLOR },
      },
      HILLSHADE_LAYER_ID,
    );
  } else if (!groundInPlace) {
    map.moveLayer(HILLSHADE_GROUND_LAYER_ID, HILLSHADE_LAYER_ID);
  }
  if (map.getPaintProperty(raster, "raster-layer-blend") !== "overlay") {
    map.setPaintProperty(raster, "raster-layer-blend", "overlay");
  }
  blendedLayers.set(map, raster);
}

function restoreBlendedLayer(map: Map, id: string): void {
  // Unset rather than "normal", so an exported style carries no trace of it.
  if (map.getLayer(id)) map.setPaintProperty(id, "raster-layer-blend", undefined);
}

/** Back to shading drawn over the basemap: no ground, and the raster unblended. */
function unblend(map: Map): void {
  if (map.getLayer(HILLSHADE_GROUND_LAYER_ID)) map.removeLayer(HILLSHADE_GROUND_LAYER_ID);
  const blended = blendedLayers.get(map);
  if (blended === undefined) return;
  restoreBlendedLayer(map, blended);
  blendedLayers.delete(map);
}

/**
 * Layers come and go above and among the basemap's; keep the shading at its place in the basemap,
 * below analysis overlays and scenario layers. `basemapIds` are the layers the basemap style came
 * with, and `placement` is where the basemap asks for its shading.
 */
export function syncHillshadeOrder(
  map: Map,
  basemapIds: ReadonlySet<string>,
  placement?: HillshadePlacement,
): void {
  if (!map.getLayer(HILLSHADE_LAYER_ID)) return;
  // The map color grade places itself next to the shading, so it does not count as a neighbour.
  const ids = map.getLayersOrder().filter((id) => id !== COLOR_GRADE_LAYER_ID);
  const { before, blendInto: raster } = placeShading(map, ids, basemapIds, placement);
  const at = ids.indexOf(HILLSHADE_LAYER_ID);
  const moved = ids[at + 1] !== before;
  if (moved) map.moveLayer(HILLSHADE_LAYER_ID, before);
  if (raster) blendInto(map, raster, !moved && ids[at - 1] === HILLSHADE_GROUND_LAYER_ID);
  else unblend(map);
}

/** Read natural elevation in metres, regardless of the display exaggeration. */
export function terrainElevationMeters(
  map: Map,
  position: readonly [number, number],
): number | null {
  const terrain = map.getTerrain();
  if (!terrain || !map.getSource(terrain.source) || !map.isSourceLoaded(terrain.source))
    return null;
  const exaggeration = terrain.exaggeration ?? 1;
  if (!Number.isFinite(exaggeration) || exaggeration <= 0) return null;
  const elevation = map.queryTerrainElevation([position[0], position[1]]);
  return elevation !== null && Number.isFinite(elevation)
    ? elevation / exaggeration
    : null;
}

/**
 * The source spec each map's DEM sources were added from. A source is replaced, not updated, when
 * the elevation source changes, because MapLibre cannot change a source's url or encoding in place.
 */
const appliedSources = new WeakMap<Map, Record<string, RasterDEMSourceSpecification>>();

function sourceIsCurrent(
  map: Map,
  id: string,
  source: RasterDEMSourceSpecification,
): boolean {
  return !!map.getSource(id) && appliedSources.get(map)?.[id] === source;
}

function addDemSource(map: Map, id: string, source: RasterDEMSourceSpecification) {
  map.addSource(id, source);
  appliedSources.set(map, { ...appliedSources.get(map), [id]: source });
}

function syncTerrainLayer(
  map: Map,
  enabled: boolean,
  exaggeration: number,
  source: RasterDEMSourceSpecification | null,
): void {
  if (!enabled || !source || !sourceIsCurrent(map, TERRAIN_SOURCE_ID, source)) {
    // Terrain releases the source before it can be removed.
    if (map.getTerrain()?.source === TERRAIN_SOURCE_ID) map.setTerrain(null);
    if (map.getSource(TERRAIN_SOURCE_ID)) map.removeSource(TERRAIN_SOURCE_ID);
    if (!enabled || !source) return;
    addDemSource(map, TERRAIN_SOURCE_ID, source);
  }
  const terrain = map.getTerrain();
  if (terrain?.source !== TERRAIN_SOURCE_ID || terrain.exaggeration !== exaggeration) {
    map.setTerrain({ source: TERRAIN_SOURCE_ID, exaggeration });
  }
}

function syncHillshadeLayer(
  map: Map,
  display: TerrainDisplay,
  source: RasterDEMSourceSpecification | null,
  basemapIds: ReadonlySet<string>,
): void {
  const enabled = display.hillshadeEnabled;
  if (!enabled || !source || !sourceIsCurrent(map, HILLSHADE_SOURCE_ID, source)) {
    unblend(map);
    if (map.getLayer(HILLSHADE_LAYER_ID)) map.removeLayer(HILLSHADE_LAYER_ID);
    if (map.getSource(HILLSHADE_SOURCE_ID)) map.removeSource(HILLSHADE_SOURCE_ID);
    if (!enabled || !source) return;
    addDemSource(map, HILLSHADE_SOURCE_ID, source);
  }
  const paint = hillshadePaint(display.hillshadeSettings);
  if (!map.getLayer(HILLSHADE_LAYER_ID)) {
    map.addLayer({
      id: HILLSHADE_LAYER_ID,
      type: "hillshade",
      source: HILLSHADE_SOURCE_ID,
      paint,
    });
  } else {
    for (const property of Object.keys(paint) as (keyof typeof paint)[]) {
      const value = paint[property];
      if (map.getPaintProperty(HILLSHADE_LAYER_ID, property) !== value)
        map.setPaintProperty(HILLSHADE_LAYER_ID, property, value);
    }
  }
  syncHillshadeOrder(map, basemapIds, display.hillshadePlacement);
}

/** Everything the map's elevation rendering is derived from, as one value: the
 *  two toggles are independent, so the next knob extends this instead of the
 *  call signature. */
export interface TerrainDisplay {
  /** Where elevation tiles come from. Null when the build has none and no archive is open. */
  source: Readonly<RasterDEMSourceSpecification> | null;
  enabled: boolean;
  exaggeration: number;
  hillshadeEnabled: boolean;
  hillshadeSettings: HillshadeSettings;
  /** Where the basemap wants its shading, where the generic placement is poor. */
  hillshadePlacement?: HillshadePlacement;
}

export const DEFAULT_TERRAIN_DISPLAY: Readonly<TerrainDisplay> = {
  source: MAPTERHORN_ELEVATION_SOURCE,
  enabled: false,
  exaggeration: TERRAIN_EXAGGERATION_DEFAULT,
  hillshadeEnabled: false,
  hillshadeSettings: DEFAULT_HILLSHADE_SETTINGS,
};

/**
 * Restore app-owned terrain after a basemap replaces the style. `basemapIds` are the layers the
 * basemap style came with; the shading is placed among them.
 */
export function syncMapTerrain(
  map: Map,
  display: TerrainDisplay,
  basemapIds: ReadonlySet<string> = new Set(),
): void {
  const source = display.source as RasterDEMSourceSpecification | null;
  // Separate sources are required: terrain and hillshade use different DEM tile scales.
  syncTerrainLayer(map, display.enabled, display.exaggeration, source);
  syncHillshadeLayer(map, display, source, basemapIds);
}
