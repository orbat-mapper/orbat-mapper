// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { nextTick } from "vue";
import { ELEVATION_UNAVAILABLE_MESSAGE, useTerrainStore } from "@/stores/terrainStore";
import { MAPTERHORN_ELEVATION_SOURCE } from "@/modules/maplibreview/mapTerrain";
import { DEFAULT_HILLSHADE_SETTINGS } from "@/modules/maplibreview/hillshadeSettings";
import { suggestedHillshadeSettings } from "@/modules/maplibreview/basemapHillshade";

describe("terrain store", () => {
  beforeEach(() => localStorage.clear());

  it("remembers terrain preferences between visits but not tile errors", async () => {
    setActivePinia(createPinia());
    const settings = useTerrainStore();
    settings.terrainEnabled = true;
    settings.hillshadeEnabled = true;
    settings.setExaggeration(2.5);
    settings.setHillshadeSettings({ direction: 90 });
    settings.terrainError = true;
    await nextTick();

    setActivePinia(createPinia());
    const reopened = useTerrainStore();
    expect(reopened.terrainEnabled).toBe(true);
    expect(reopened.hillshadeEnabled).toBe(true);
    expect(reopened.exaggeration).toBe(2.5);
    expect(reopened.hillshadeSettings.direction).toBe(90);
    expect(reopened.hillshadeSettings.strength).toBe(0.5);
    expect(reopened.terrainError).toBe(false);
  });

  it("follows the basemap's hillshade look until the user tunes it", () => {
    setActivePinia(createPinia());
    const settings = useTerrainStore();
    settings.setBasemapHillshade(suggestedHillshadeSettings("green"));
    expect(settings.hillshadeLook).toBe("basemap");
    expect(settings.hillshadeSettings).toEqual(suggestedHillshadeSettings("green"));

    // Moving one control keeps the suggested colours, so nothing jumps.
    settings.setHillshadeSettings({ strength: 0.7 });
    settings.setBasemapHillshade(suggestedHillshadeSettings());
    expect(settings.hillshadeSettings).toEqual({
      ...suggestedHillshadeSettings("green"),
      strength: 0.7,
    });

    settings.followBasemapHillshade();
    expect(settings.hillshadeSettings).toEqual(DEFAULT_HILLSHADE_SETTINGS);
  });

  it("keeps hillshade settings tuned before looks existed, drawing their colours opaque", () => {
    localStorage.setItem(
      "hillshadeSettings",
      JSON.stringify({ ...DEFAULT_HILLSHADE_SETTINGS, shadowColor: "#123456" }),
    );
    setActivePinia(createPinia());
    const settings = useTerrainStore();
    settings.setBasemapHillshade(suggestedHillshadeSettings("green"));
    expect(settings.hillshadeSettings).toMatchObject({
      shadowColor: "#123456",
      shadowOpacity: 1,
      highlightColor: "#ffffff",
    });
  });

  it("follows the basemap when settings stored before looks existed were untouched", () => {
    const old = {
      strength: 0.5,
      direction: 315,
      anchor: "map",
      shadowColor: "#000000",
      highlightColor: "#ffffff",
      accentColor: "#000000",
    };
    localStorage.setItem("hillshadeSettings", JSON.stringify(old));
    setActivePinia(createPinia());
    expect(useTerrainStore().hillshadeLook).toBe("basemap");
  });

  it("clamps a stored exaggeration outside the current bounds", () => {
    localStorage.setItem("terrainExaggeration", "40");
    setActivePinia(createPinia());
    expect(useTerrainStore().exaggeration).toBe(5);
  });

  it("uses an opened elevation archive instead of the online default", () => {
    setActivePinia(createPinia());
    const settings = useTerrainStore();
    expect(settings.elevationSource).toEqual(MAPTERHORN_ELEVATION_SOURCE);

    const source = { type: "raster-dem" as const, url: "pmtiles://archive:x" };
    settings.setArchiveSource({ kind: "file", fileName: "dem.pmtiles" }, source);
    expect(settings.elevationSource).toEqual(source);
    expect(settings.display.source).toEqual(source);

    settings.clearArchive();
    expect(settings.elevationSource).toEqual(MAPTERHORN_ELEVATION_SOURCE);
  });

  it("uses elevation data from the config instead of the online default", () => {
    setActivePinia(createPinia());
    const settings = useTerrainStore();
    const configured = { type: "raster-dem" as const, tiles: ["/dem/{z}/{x}/{y}.png"] };

    settings.setConfigElevation({ status: "loading" });
    expect(settings.elevationSource).toBeNull();

    settings.setConfigElevation({ status: "ready", elevation: { source: configured } });
    expect(settings.elevationSource).toEqual(configured);

    // An archive the user opens still wins, and removing it brings the config back.
    const archive = { type: "raster-dem" as const, url: "pmtiles://archive:x" };
    settings.setArchiveSource({ kind: "file", fileName: "dem.pmtiles" }, archive);
    expect(settings.elevationSource).toEqual(archive);
    settings.clearArchive();
    expect(settings.elevationSource).toEqual(configured);
  });

  it("does not fall back to the online default when the config elevation fails", () => {
    setActivePinia(createPinia());
    const settings = useTerrainStore();
    settings.setConfigElevation({ status: "failed" });
    expect(settings.elevationSource).toBeNull();

    settings.setConfigElevation({ status: "none" });
    expect(settings.elevationSource).toEqual(MAPTERHORN_ELEVATION_SOURCE);
  });

  it("builds the source of a tile server from what was kept, with nothing to open", () => {
    setActivePinia(createPinia());
    const settings = useTerrainStore();
    settings.setTiles({
      url: "https://dem.example.lan/{z}/{x}/{y}.png",
      encoding: "mapbox",
      tileSize: 256,
    });

    expect(settings.elevationOrigin).toBe("archive");
    expect(settings.elevationArchivePending).toBe(false);
    expect(settings.elevationSource).toEqual({
      type: "raster-dem",
      tiles: ["https://dem.example.lan/{z}/{x}/{y}.png"],
      encoding: "mapbox",
      tileSize: 256,
    });
    // A failing tile server is a connection problem, not an unreadable archive.
    expect(settings.elevationUnavailableMessage).toBe(ELEVATION_UNAVAILABLE_MESSAGE);
  });

  it("has no source for a remembered archive that is not open yet", async () => {
    setActivePinia(createPinia());
    useTerrainStore().setArchiveSource(
      { kind: "file", fileName: "dem.pmtiles" },
      { type: "raster-dem", url: "pmtiles://archive:x" },
    );
    await nextTick();

    setActivePinia(createPinia());
    const reopened = useTerrainStore();
    expect(reopened.elevationArchive).toEqual({ kind: "file", fileName: "dem.pmtiles" });
    expect(reopened.elevationSource).toBeNull();
    expect(reopened.elevationArchivePending).toBe(true);
  });
});
