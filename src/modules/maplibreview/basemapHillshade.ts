import {
  phosphorFlavorPalette,
  rasterBasemapLayerId,
  type MlLayerConfig,
} from "@/geo/maplibreLayerConfigTypes";
// The palettes alone: the style builder would pull `@protomaps/basemaps` in.
import {
  PHOSPHOR_PALETTES,
  type PhosphorPaletteName,
} from "@/geo/phosphorBasemap/palette";
import { DEFAULT_HILLSHADE_SETTINGS, type HillshadeSettings } from "./hillshadeSettings";

/**
 * Where a basemap wants its shading, where the generic placement (below the first line or label
 * above its rasters and elevation tints) is poor: before one of its layers, or blended into one of
 * its rasters. Ignored when the layer it names isn't placed as it expects.
 */
export type HillshadePlacement = { before: string } | { blendInto: string };

/** Layers a style basemap's shading goes before, keyed by basemap name. */
const HILLSHADE_BEFORE: Readonly<Record<string, string>> = {
  // Its land fills (hospitals, schools, pitches, sand) would hide the relief.
  openFreeMapLiberty: "waterway_tunnel",
};

/** Raster basemaps whose shading is blended in: translucent shading laid over imagery greys
 *  it; blended, the imagery keeps its colour. */
const BLENDED_IMAGERY = new Set(["esriWorldImagery"]);

export function hillshadePlacement(
  layer: MlLayerConfig | undefined,
): HillshadePlacement | undefined {
  if (!layer) return undefined;
  if (layer.sourceType === "raster" && BLENDED_IMAGERY.has(layer.name)) {
    return { blendInto: rasterBasemapLayerId(layer.name) };
  }
  const before = HILLSHADE_BEFORE[layer.name];
  return before ? { before } : undefined;
}

/** The hosted basemaps drawn with a Phosphor palette. */
const PHOSPHOR_BASEMAP_PALETTES: Readonly<Record<string, PhosphorPaletteName>> = {
  phosphor: "green",
  phosphorAmber: "amber",
};

/**
 * The palette whose hillshade look a basemap suggests: a vector archive's Phosphor flavour, else
 * a hosted Phosphor basemap's. Only Phosphor suggests one; elsewhere the plain default's grey and
 * white relief suits.
 */
export function hillshadePalette(
  layer: MlLayerConfig | undefined,
): PhosphorPaletteName | undefined {
  if (!layer) return undefined;
  if (layer.sourceType === "pmtiles") {
    return layer.archive?.kind === "vector" && layer.flavor
      ? phosphorFlavorPalette(layer.flavor)
      : undefined;
  }
  return PHOSPHOR_BASEMAP_PALETTES[layer.name];
}

/**
 * The hillshade drawn while the user follows the basemap: highlight and accent in the palette's
 * `lineDim` over a soft black shadow, so relief glows faintly, or else the plain default.
 * Strength and direction stay at the default.
 */
export function suggestedHillshadeSettings(
  palette?: PhosphorPaletteName,
): HillshadeSettings {
  if (!palette) return { ...DEFAULT_HILLSHADE_SETTINGS };
  const { lineDim } = PHOSPHOR_PALETTES[palette];
  return {
    ...DEFAULT_HILLSHADE_SETTINGS,
    shadowColor: "#000000",
    shadowOpacity: 0.8,
    highlightColor: lineDim,
    highlightOpacity: 0.35,
    accentColor: lineDim,
    accentOpacity: 0.15,
  };
}
