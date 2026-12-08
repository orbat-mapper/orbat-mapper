import type { StyleSpecification } from "maplibre-gl";
import { layers as protomapsLayers, namedFlavor } from "@protomaps/basemaps";
import { DEFAULT_MAPLIBRE_BASEMAP_ID } from "@/config/constants";
import {
  DEFAULT_BASEMAP_FLAVOR,
  PHOSPHOR_FLAVOR_PALETTES,
  rasterBasemapLayerId,
  type BasemapFlavor,
  PROTOMAPS_FLAVORS,
  type ProtomapsFlavor,
  type MlAtlasLayerConfig,
  type MlLayerConfig,
  type MlPmtilesLayerConfig,
  type MlRasterLayerConfig,
  type MlStyleLayerConfig,
} from "@/geo/maplibreLayerConfigTypes";
import { createAtlasStyle } from "@/geo/atlasStyle";
import { phosphorBasemap, type PhosphorPaletteName } from "@/geo/phosphorBasemap";
import { registerBasemapProtocols } from "@/geo/basemapArchive";
import { archiveTileUrl } from "@/geo/pmtilesProtocol";
import { protomapsSpriteUrl } from "@/geo/protomapsSprite";

// Global MapLibre protocols — registered once, here rather than in main.ts. This module is the
// only source of `pmtiles://` and `pmsprite://` URLs and it loads lazily with the map, so a URL
// cannot exist before its protocol does. Registering in the app entry instead pulled maplibre-gl
// (~1 MB) into the initial chunk for every visitor. Both registrations are idempotent.
registerBasemapProtocols();

export const MAPLIBRE_VECTOR_BASEMAP_ID = DEFAULT_MAPLIBRE_BASEMAP_ID;
export const MAPLIBRE_LIBERTY_BASEMAP_ID = "openFreeMapLiberty";
export const MAPLIBRE_BRIGHT_BASEMAP_ID = "openFreeMapBright";
export const MAPLIBRE_DARK_BASEMAP_ID = "versaTilesEclipse";
export const NO_BASEMAP_ID = "None";

const DEFAULT_GLYPHS_URL = "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf";

export type MaplibreBasemapStyle = string | StyleSpecification;

export interface MaplibreBasemapOption {
  id: string;
  title: string;
  style: MaplibreBasemapStyle;
}

function resolveBasemapTitle(layer: MlLayerConfig): string {
  return layer.title || layer.name;
}

function createRasterStyle(layer: MlRasterLayerConfig): StyleSpecification {
  return {
    version: 8,
    glyphs: DEFAULT_GLYPHS_URL,
    sources: {
      [layer.name]: {
        type: "raster",
        tiles: layer.tiles,
        tileSize: layer.tileSize ?? 256,
        attribution: layer.attribution,
        maxzoom: layer.maxZoom,
        minzoom: layer.minZoom,
        scheme: layer.scheme,
        bounds: layer.bounds,
      },
    },
    layers: [
      {
        id: rasterBasemapLayerId(layer.name),
        type: "raster",
        source: layer.name,
        paint: {
          "raster-opacity": layer.opacity ?? 1,
        },
      },
    ],
  };
}

/**
 * The "No base map" style. `glyphs` is left unset so MapLibre rasterises the scenario labels
 * locally with TinySDF instead of reaching out to a remote font server — this is the only style a
 * standalone (`file://`) install has, and it must not contact a third party. See ADR 0003.
 */
function createEmptyStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {},
    layers: [],
  };
}

function createAtlasBasemapStyle(layer: MlAtlasLayerConfig): StyleSpecification {
  return createAtlasStyle({
    vector: layer.vectorUrl ? { type: "vector", url: layer.vectorUrl } : undefined,
    glyphs: layer.glyphs,
  });
}

function resolveStyleSource(layer: MlStyleLayerConfig): MaplibreBasemapStyle | null {
  if (layer.styleUrl) return layer.styleUrl;
  if (layer.style) return layer.style;
  return null;
}

/**
 * Style for a raster PMTiles archive. Generic — any raster archive works, and no glyphs, sprite
 * or extra assets are needed.
 */
function createPmtilesRasterStyle(layer: MlPmtilesLayerConfig): StyleSpecification {
  const archive = layer.archive!;
  return {
    version: 8,
    sources: {
      [layer.name]: {
        type: "raster",
        tiles: [archiveTileUrl(layer.name)],
        tileSize: 256,
        minzoom: archive.minZoom,
        maxzoom: archive.maxZoom,
        bounds: archive.bounds,
        attribution: archive.attribution,
      },
    },
    layers: [
      {
        id: rasterBasemapLayerId(layer.name),
        type: "raster",
        source: layer.name,
        paint: { "raster-opacity": layer.opacity ?? 1 },
      },
    ],
  };
}

/** The sprite and layers of one flavour, reading every feature from `source`. */
type FlavorStyle = (
  source: string,
  lang: string,
) => Pick<StyleSpecification, "sprite" | "layers">;

const protomapsStyle =
  (flavor: ProtomapsFlavor): FlavorStyle =>
  (source, lang) => ({
    sprite: protomapsSpriteUrl(flavor),
    layers: protomapsLayers(source, namedFlavor(flavor), { lang }),
  });

const phosphorStyle =
  (palette: PhosphorPaletteName): FlavorStyle =>
  (source, lang) =>
    phosphorBasemap(source, { palette, lang });

/** How each flavour is drawn. */
const FLAVOR_STYLES: Record<BasemapFlavor, FlavorStyle> = {
  ...(Object.fromEntries(PROTOMAPS_FLAVORS.map((f) => [f, protomapsStyle(f)])) as Record<
    ProtomapsFlavor,
    FlavorStyle
  >),
  phosphor: phosphorStyle(PHOSPHOR_FLAVOR_PALETTES.phosphor),
  "phosphor-amber": phosphorStyle(PHOSPHOR_FLAVOR_PALETTES["phosphor-amber"]),
};

/**
 * Style for a vector PMTiles archive. The archive holds tiles only, so the sprite and layers come
 * from the flavour: a `@protomaps/basemaps` preset or a Phosphor look. Both assume the Protomaps
 * schema.
 *
 * `glyphs` is deliberately left unset unless the config opts in, which makes MapLibre rasterise
 * labels locally with TinySDF. See docs/adr/0003-vector-pmtiles-styling.md.
 */
function createPmtilesVectorStyle(layer: MlPmtilesLayerConfig): StyleSpecification {
  const archive = layer.archive!;
  const flavor = layer.flavor ?? DEFAULT_BASEMAP_FLAVOR;
  const look = FLAVOR_STYLES[flavor](layer.name, layer.lang ?? "en");
  const style: StyleSpecification = {
    version: 8,
    sprite: look.sprite,
    sources: {
      [layer.name]: {
        type: "vector",
        tiles: [archiveTileUrl(layer.name)],
        minzoom: archive.minZoom,
        maxzoom: archive.maxZoom,
        bounds: archive.bounds,
        attribution: archive.attribution,
      },
    },
    layers: look.layers,
  };
  if (layer.glyphs) style.glyphs = layer.glyphs;
  return style;
}

/**
 * Style for a basemap archive. Raster or vector is decided by the archive header, read into
 * `layer.archive` by the basemap-archive seam — never by the file name.
 *
 * Returns null while the archive has not been opened yet, which is the normal state after a
 * reload for an archive the user picked from disk.
 */
export function createPmtilesStyle(
  layer: MlPmtilesLayerConfig,
): StyleSpecification | null {
  if (!layer.archive) return null;
  return layer.archive.kind === "vector"
    ? createPmtilesVectorStyle(layer)
    : createPmtilesRasterStyle(layer);
}

/** Whether the Layers panel should offer an opacity control for this basemap. */
export function basemapSupportsOpacity(layer: MlLayerConfig | undefined): boolean {
  if (!layer) return false;
  if (layer.sourceType === "raster") return true;
  return layer.sourceType === "pmtiles" && layer.archive?.kind === "raster";
}

/**
 * Whether the Layers panel should offer a flavour select for this basemap. Only a vector PMTiles
 * archive has flavours; raster archives and mapbundles do not.
 */
export function basemapSupportsFlavor(
  layer: MlLayerConfig | undefined,
): layer is MlPmtilesLayerConfig {
  return layer?.sourceType === "pmtiles" && layer.archive?.kind === "vector";
}

/** Whether the UI should offer the elevation bands and layer groups of the Atlas basemap. */
export function basemapSupportsAtlasOptions(layer: MlLayerConfig | undefined): boolean {
  return layer?.sourceType === "atlas";
}

/**
 * Whether the UI should offer to remove this basemap. Only what the user added qualifies: an
 * archive opened from disk, or a basemap added by address. A config-declared archive carries a
 * `url`, and everything else comes from maplibreConfig.json or the built-in fallbacks, which the
 * user did not add and cannot remove.
 */
export function basemapIsRemovable(layer: MlLayerConfig | undefined): boolean {
  if (!layer) return false;
  // Either the user opened it from disk, or the user typed its address. Both are the user's own.
  if (layer.custom) return true;
  return layer.sourceType === "pmtiles" && !layer.url;
}

/** The flavour currently in effect for a basemap, or undefined when it has none. */
export function basemapFlavor(
  layer: MlLayerConfig | undefined,
): BasemapFlavor | undefined {
  return basemapSupportsFlavor(layer)
    ? (layer.flavor ?? DEFAULT_BASEMAP_FLAVOR)
    : undefined;
}

function configToBasemapOption(layer: MlLayerConfig): MaplibreBasemapOption | null {
  switch (layer.sourceType) {
    case "style": {
      const style = resolveStyleSource(layer);
      if (!style) return null;
      return { id: layer.name, title: resolveBasemapTitle(layer), style };
    }
    case "raster": {
      if (!layer.tiles || layer.tiles.length === 0) return null;
      return {
        id: layer.name,
        title: resolveBasemapTitle(layer),
        style: createRasterStyle(layer),
      };
    }
    case "atlas":
      return {
        id: layer.name,
        title: resolveBasemapTitle(layer),
        style: createAtlasBasemapStyle(layer),
      };
    case "pmtiles": {
      const style = createPmtilesStyle(layer);
      if (!style) return null;
      return { id: layer.name, title: resolveBasemapTitle(layer), style };
    }
    case "mapbundle": {
      // TODO(mapbundle): render the style the bundle carries once the protocol is available.
      return null;
    }
  }
}

export function getSupportedMaplibreBasemaps(
  layers: MlLayerConfig[],
): MaplibreBasemapOption[] {
  const options: MaplibreBasemapOption[] = [];
  for (const layer of layers) {
    const option = configToBasemapOption(layer);
    if (option) options.push(option);
  }

  options.push({
    id: NO_BASEMAP_ID,
    title: "No base map",
    style: createEmptyStyle(),
  });

  return options;
}

/**
 * Basemap ids that were renamed, mapped to their new id. Scenarios and device settings saved
 * before a rename still carry the old id, and would otherwise fall back to the first basemap.
 */
const RENAMED_BASEMAP_IDS: Readonly<Record<string, string>> = {
  naval: "phosphor",
};

export function resolveMaplibreBasemap(
  basemapId: string | undefined,
  layers: MlLayerConfig[],
): MaplibreBasemapOption {
  const options = getSupportedMaplibreBasemaps(layers);
  const find = (id: string | undefined) => options.find((option) => option.id === id);
  // The exact id first: a config may still declare a basemap under its old id.
  return (
    find(basemapId) ??
    (basemapId ? find(RENAMED_BASEMAP_IDS[basemapId]) : undefined) ??
    options[0]
  );
}
