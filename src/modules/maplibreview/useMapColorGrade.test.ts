import { describe, expect, it } from "vitest";
import type { Map as MlMap } from "maplibre-gl";
import { COLOR_GRADE_LAYER_ID } from "@/lib/colorGrade";
import {
  COLOR_GRADE_LAYER_ID as TERRAIN_COLOR_GRADE_LAYER_ID,
  HILLSHADE_LAYER_ID,
} from "@/modules/maplibreview/mapTerrain";
import { colorGradePlacement } from "@/modules/maplibreview/useMapColorGrade";

const types: Record<string, string> = { imagery: "raster", overlay: "raster" };
const map = {
  getLayer: (id: string) => ({ id, type: types[id] ?? "fill" }),
} as unknown as MlMap;
const basemap = new Set(["background", "imagery", "roads"]);

describe("colorGradePlacement", () => {
  it("grades the basemap, its raster overlays and shading, below analysis and the scenario", () => {
    const order = [
      "background",
      "imagery",
      HILLSHADE_LAYER_ID,
      "roads",
      "overlay",
      "orbat-analysis-viewshed",
      "unitLayer",
    ];
    expect(colorGradePlacement(map, order, "basemap", basemap)).toBe(
      "orbat-analysis-viewshed",
    );
  });

  it("grades everything for the basemap when nothing is drawn over it", () => {
    expect(colorGradePlacement(map, ["background", "roads"], "basemap", basemap)).toBe(
      undefined,
    );
  });

  it("grades the whole map below the viewshed readouts on top", () => {
    const order = ["roads", "unitLayer", "orbat-viewshed-range", "orbat-viewshed-pin"];
    expect(colorGradePlacement(map, order, "map", basemap)).toBe("orbat-viewshed-range");
    expect(colorGradePlacement(map, ["roads", "unitLayer"], "map", basemap)).toBe(
      undefined,
    );
  });

  it("stays off the map while the basemap's layers are not known", () => {
    expect(colorGradePlacement(map, ["roads"], "map", null)).toBe(null);
  });

  it("names the grade's layer as the library does", () => {
    expect(TERRAIN_COLOR_GRADE_LAYER_ID).toBe(COLOR_GRADE_LAYER_ID);
  });
});
