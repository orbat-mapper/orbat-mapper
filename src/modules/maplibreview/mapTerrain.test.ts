import { describe, expect, it, vi } from "vitest";
import type { Map, StyleSpecification } from "maplibre-gl";
import {
  syncMapTerrain,
  DEFAULT_TERRAIN_DISPLAY,
  TERRAIN_SOURCE_ID,
  HILLSHADE_LAYER_ID,
  HILLSHADE_SOURCE_ID,
  HILLSHADE_GROUND_LAYER_ID,
  MAPTERHORN_ELEVATION_SOURCE,
  syncHillshadeOrder,
  terrainElevationMeters,
} from "./mapTerrain";

type Layer = StyleSpecification["layers"][number];

function fixture(
  layers: Layer[] = [
    { id: "basemap", type: "background" },
    { id: "editor", type: "background" },
  ],
) {
  const style: StyleSpecification = { version: 8, sources: {}, layers };
  const map = {
    getLayer: (id: string) => style.layers.find((layer) => layer.id === id),
    getPaintProperty: (id: string, property: string) => {
      const layer = style.layers.find((layer) => layer.id === id);
      return (layer?.paint as Record<string, unknown> | undefined)?.[property];
    },
    setPaintProperty: (id: string, property: string, value: unknown) => {
      const layer = style.layers.find((layer) => layer.id === id)! as { paint?: object };
      const paint = (layer.paint ??= {}) as Record<string, unknown>;
      if (value === undefined) delete paint[property];
      else paint[property] = value;
    },
    getLayoutProperty: (id: string, property: string) => {
      const layer = style.layers.find((layer) => layer.id === id) as
        { layout?: Record<string, unknown> } | undefined;
      return layer?.layout?.[property];
    },
    getLayersOrder: () => style.layers.map((layer) => layer.id),
    addLayer: (layer: StyleSpecification["layers"][number], before?: string) => {
      if (style.layers.some((existing) => existing.id === layer.id))
        throw new Error("Duplicate layer");
      const index = before
        ? style.layers.findIndex((item) => item.id === before)
        : style.layers.length;
      style.layers.splice(index, 0, layer);
    },
    removeLayer: (id: string) => {
      style.layers = style.layers.filter((layer) => layer.id !== id);
    },
    moveLayer: (id: string, before?: string) => {
      const layer = style.layers.find((item) => item.id === id)!;
      style.layers = style.layers.filter((item) => item.id !== id);
      const index = before
        ? style.layers.findIndex((item) => item.id === before)
        : style.layers.length;
      style.layers.splice(index, 0, layer);
    },
    getStyle: () => style,
    getSource: (id: string) => style.sources[id],
    addSource: (id: string, source: StyleSpecification["sources"][string]) => {
      if (style.sources[id]) throw new Error("Duplicate source");
      style.sources[id] = source;
    },
    removeSource: (id: string) => {
      if (style.terrain?.source === id) throw new Error("Source still used by terrain");
      if (style.layers.some((layer) => "source" in layer && layer.source === id))
        throw new Error("Source still used by layer");
      delete style.sources[id];
    },
    getTerrain: () => style.terrain,
    setTerrain: (terrain: StyleSpecification["terrain"] | null) => {
      style.terrain = terrain ?? undefined;
    },
  } as unknown as Map;
  return { map, style };
}

describe("map terrain", () => {
  it("enables terrain and flat hillshading independently and releases unused sources", () => {
    const { map, style } = fixture();
    syncMapTerrain(map, { ...DEFAULT_TERRAIN_DISPLAY, hillshadeEnabled: true });
    expect(style.terrain).toBeUndefined();
    expect(map.getLayer(HILLSHADE_LAYER_ID)).toBeDefined();
    syncMapTerrain(map, {
      ...DEFAULT_TERRAIN_DISPLAY,
      enabled: true,
      exaggeration: 3,
      hillshadeEnabled: true,
    });
    expect(style.terrain).toEqual({ source: TERRAIN_SOURCE_ID, exaggeration: 3 });
    expect(Object.keys(style.sources)).toHaveLength(2);
    syncMapTerrain(map, { ...DEFAULT_TERRAIN_DISPLAY, enabled: true });
    expect(map.getLayer(HILLSHADE_LAYER_ID)).toBeUndefined();
    expect(style.sources[HILLSHADE_SOURCE_ID]).toBeUndefined();
    syncMapTerrain(map, DEFAULT_TERRAIN_DISPLAY);
    expect(style.terrain).toBeUndefined();
    expect(style.sources).toEqual({});
  });

  it("restores display after a style replacement and keeps shading below scenario features", () => {
    const { map, style } = fixture();
    const display = {
      ...DEFAULT_TERRAIN_DISPLAY,
      enabled: true,
      hillshadeEnabled: true,
      hillshadeSettings: {
        ...DEFAULT_TERRAIN_DISPLAY.hillshadeSettings,
        strength: 0.8,
        direction: 90,
        anchor: "viewport" as const,
        shadowColor: "#123456",
      },
    };
    const basemap = new Set(["basemap"]);
    syncMapTerrain(map, display, basemap);
    syncMapTerrain(map, display, basemap);
    expect(style.layers.map((l) => l.id)).toEqual([
      "basemap",
      HILLSHADE_LAYER_ID,
      "editor",
    ]);
    expect(map.getPaintProperty(HILLSHADE_LAYER_ID, "hillshade-exaggeration")).toBe(0.8);
    expect(
      map.getPaintProperty(HILLSHADE_LAYER_ID, "hillshade-illumination-anchor"),
    ).toBe("viewport");
    map.addLayer({ id: "raster-overlay", type: "raster", source: "raster" }, "editor");
    syncHillshadeOrder(map, basemap);
    expect(style.layers.map((l) => l.id)).toEqual([
      "basemap",
      "raster-overlay",
      HILLSHADE_LAYER_ID,
      "editor",
    ]);
    style.sources = {};
    style.layers = [{ id: "new-basemap", type: "background" }];
    delete style.terrain;
    syncMapTerrain(map, display, new Set(["new-basemap"]));
    expect(map.getTerrain()?.exaggeration).toBe(1);
    expect(map.getPaintProperty(HILLSHADE_LAYER_ID, "hillshade-shadow-color")).toBe(
      "rgba(18, 52, 86, 1)",
    );
  });

  it("reports natural elevation and omits values until the DEM is loaded", () => {
    const { map } = fixture();
    map.isSourceLoaded = vi.fn(() => false);
    map.queryTerrainElevation = vi.fn(() => 750);
    syncMapTerrain(map, { ...DEFAULT_TERRAIN_DISPLAY, enabled: true, exaggeration: 3 });
    expect(terrainElevationMeters(map, [10, 60])).toBeNull();
    vi.mocked(map.isSourceLoaded).mockReturnValue(true);
    expect(terrainElevationMeters(map, [10, 60])).toBe(250);
    vi.mocked(map.queryTerrainElevation).mockReturnValue(0);
    expect(terrainElevationMeters(map, [10, 60])).toBe(0);
    vi.mocked(map.queryTerrainElevation).mockReturnValue(-90);
    expect(terrainElevationMeters(map, [10, 60])).toBe(-30);
    vi.mocked(map.queryTerrainElevation).mockReturnValue(null);
    expect(terrainElevationMeters(map, [10, 60])).toBeNull();
  });

  it("replaces both DEM sources when the elevation source changes", () => {
    const { map, style } = fixture();
    const display = { ...DEFAULT_TERRAIN_DISPLAY, enabled: true, hillshadeEnabled: true };
    const basemap = new Set(["basemap"]);
    syncMapTerrain(map, display, basemap);
    expect(style.sources[TERRAIN_SOURCE_ID]).toEqual(MAPTERHORN_ELEVATION_SOURCE);

    const archive = {
      type: "raster-dem" as const,
      url: "pmtiles://archive:elevation:archive",
      encoding: "terrarium" as const,
      tileSize: 512,
    };
    syncMapTerrain(map, { ...display, source: archive }, basemap);
    expect(style.sources[TERRAIN_SOURCE_ID]).toBe(archive);
    expect(style.sources[HILLSHADE_SOURCE_ID]).toBe(archive);
    expect(style.terrain?.source).toBe(TERRAIN_SOURCE_ID);
    expect(style.layers.map((l) => l.id)).toEqual([
      "basemap",
      HILLSHADE_LAYER_ID,
      "editor",
    ]);
  });

  it("shows nothing while there is no elevation source", () => {
    const { map, style } = fixture();
    const display = { ...DEFAULT_TERRAIN_DISPLAY, enabled: true, hillshadeEnabled: true };
    syncMapTerrain(map, display);
    syncMapTerrain(map, { ...display, source: null });
    expect(style.terrain).toBeUndefined();
    expect(style.sources).toEqual({});
    expect(map.getLayer(HILLSHADE_LAYER_ID)).toBeUndefined();
  });

  describe("shading placement", () => {
    const shaded = { ...DEFAULT_TERRAIN_DISPLAY, hillshadeEnabled: true };
    const order = (style: StyleSpecification) => style.layers.map((layer) => layer.id);
    const ids = (layers: Layer[]) => new Set(layers.map((layer) => layer.id));

    it("goes below the basemap's first line or label above its rasters", () => {
      const basemap: Layer[] = [
        { id: "background", type: "background" },
        { id: "relief", type: "raster", source: "relief" },
        { id: "park", type: "fill", source: "v" },
        { id: "river", type: "line", source: "v" },
        { id: "water", type: "fill", source: "v" },
        { id: "label", type: "symbol", source: "v" },
      ];
      const { map, style } = fixture([
        ...basemap,
        { id: "editor", type: "circle", source: "s" },
      ]);
      syncMapTerrain(map, shaded, ids(basemap));
      expect(order(style)).toEqual([
        "background",
        "relief",
        "park",
        HILLSHADE_LAYER_ID,
        "river",
        "water",
        "label",
        "editor",
      ]);
    });

    it("goes before the layer a basemap names, and falls back when it is missing", () => {
      const basemap: Layer[] = [
        { id: "park", type: "fill", source: "v" },
        { id: "park_outline", type: "line", source: "v" },
        { id: "landuse_school", type: "fill", source: "v" },
        { id: "waterway_tunnel", type: "line", source: "v" },
      ];
      const { map, style } = fixture(basemap);
      syncMapTerrain(
        map,
        { ...shaded, hillshadePlacement: { before: "waterway_tunnel" } },
        ids(basemap),
      );
      expect(order(style).indexOf(HILLSHADE_LAYER_ID)).toBe(3);
      syncMapTerrain(
        map,
        { ...shaded, hillshadePlacement: { before: "gone" } },
        ids(basemap),
      );
      expect(order(style).indexOf(HILLSHADE_LAYER_ID)).toBe(1);
    });

    it("stays above a raster overlay shown over the basemap", () => {
      const basemap: Layer[] = [
        { id: "road", type: "line", source: "v" },
        { id: "label", type: "symbol", source: "v" },
      ];
      const overlay: Layer = {
        id: "overlay",
        type: "raster",
        source: "r",
        layout: { visibility: "none" },
      };
      const { map, style } = fixture([
        ...basemap,
        overlay,
        { id: "editor", type: "background" },
      ]);
      syncMapTerrain(map, shaded, ids(basemap));
      expect(order(style)).toEqual([
        HILLSHADE_LAYER_ID,
        "road",
        "label",
        "overlay",
        "editor",
      ]);
      overlay.layout = { visibility: "visible" };
      syncHillshadeOrder(map, ids(basemap));
      expect(order(style)).toEqual([
        "road",
        "label",
        "overlay",
        HILLSHADE_LAYER_ID,
        "editor",
      ]);
    });

    it("blends into imagery on a neutral ground, and undoes it when shading turns off", () => {
      const basemap: Layer[] = [{ id: "imagery", type: "raster", source: "r" }];
      const { map, style } = fixture([...basemap, { id: "editor", type: "background" }]);
      const blended = { ...shaded, hillshadePlacement: { blendInto: "imagery" } };
      syncMapTerrain(map, blended, ids(basemap));
      syncMapTerrain(map, blended, ids(basemap));
      expect(order(style)).toEqual([
        HILLSHADE_GROUND_LAYER_ID,
        HILLSHADE_LAYER_ID,
        "imagery",
        "editor",
      ]);
      expect(map.getPaintProperty("imagery", "raster-layer-blend")).toBe("overlay");

      syncMapTerrain(map, { ...blended, hillshadeEnabled: false }, ids(basemap));
      expect(order(style)).toEqual(["imagery", "editor"]);
      expect(map.getPaintProperty("imagery", "raster-layer-blend")).toBeUndefined();
    });

    it("draws over imagery as before when lines lie between it and the shading's place", () => {
      const basemap: Layer[] = [
        { id: "imagery", type: "raster", source: "r" },
        { id: "fill", type: "fill", source: "v" },
        { id: "road", type: "line", source: "v" },
      ];
      const { map, style } = fixture(basemap);
      syncMapTerrain(
        map,
        { ...shaded, hillshadePlacement: { blendInto: "imagery" } },
        ids(basemap),
      );
      expect(order(style)).toEqual(["imagery", "fill", HILLSHADE_LAYER_ID, "road"]);
      expect(map.getLayer(HILLSHADE_GROUND_LAYER_ID)).toBeUndefined();
    });
  });
});
