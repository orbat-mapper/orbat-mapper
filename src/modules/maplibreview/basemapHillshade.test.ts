import { describe, expect, it } from "vitest";
import { rasterBasemapLayerId, type MlLayerConfig } from "@/geo/maplibreLayerConfigTypes";
import { PHOSPHOR_PALETTES } from "@/geo/phosphorBasemap/palette";
import { DEFAULT_HILLSHADE_SETTINGS } from "./hillshadeSettings";
import {
  hillshadePalette,
  hillshadePlacement,
  suggestedHillshadeSettings,
} from "./basemapHillshade";

const vectorArchive = (flavor?: string) =>
  ({
    name: "norway",
    sourceType: "pmtiles",
    flavor,
    archive: { kind: "vector" },
  }) as unknown as MlLayerConfig;

describe("basemap hillshade", () => {
  it("suggests a Phosphor look for Phosphor basemaps and archives only", () => {
    expect(
      hillshadePalette({ name: "phosphor", sourceType: "style" } as MlLayerConfig),
    ).toBe("green");
    expect(
      hillshadePalette({ name: "phosphorAmber", sourceType: "style" } as MlLayerConfig),
    ).toBe("amber");
    expect(hillshadePalette(vectorArchive("phosphor-amber"))).toBe("amber");
    expect(hillshadePalette(vectorArchive("light"))).toBeUndefined();
    expect(hillshadePalette(vectorArchive())).toBeUndefined();
    expect(hillshadePalette(undefined)).toBeUndefined();
  });

  it("draws Phosphor relief in the palette's dim line colour over a soft shadow", () => {
    expect(suggestedHillshadeSettings()).toEqual(DEFAULT_HILLSHADE_SETTINGS);
    expect(suggestedHillshadeSettings("amber")).toMatchObject({
      shadowColor: "#000000",
      highlightColor: PHOSPHOR_PALETTES.amber.lineDim,
      accentColor: PHOSPHOR_PALETTES.amber.lineDim,
      strength: DEFAULT_HILLSHADE_SETTINGS.strength,
    });
  });

  it("names placements for Liberty and imagery", () => {
    const layer = (name: string, sourceType: string) =>
      ({ name, sourceType }) as unknown as MlLayerConfig;
    expect(hillshadePlacement(layer("openFreeMapLiberty", "style"))).toEqual({
      before: "waterway_tunnel",
    });
    expect(hillshadePlacement(layer("esriWorldImagery", "raster"))).toEqual({
      blendInto: rasterBasemapLayerId("esriWorldImagery"),
    });
    expect(hillshadePlacement(layer("osm", "raster"))).toBeUndefined();
    expect(hillshadePlacement(undefined)).toBeUndefined();
  });
});
