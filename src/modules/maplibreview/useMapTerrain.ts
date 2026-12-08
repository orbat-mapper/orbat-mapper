import { computed, toValue, watch, type MaybeRefOrGetter, type ShallowRef } from "vue";
import type { Map as MlMap } from "maplibre-gl";
import { useTerrainStore } from "@/stores/terrainStore";
import { useMaplibreLayersStore } from "@/stores/maplibreLayersStore";
import {
  HILLSHADE_LAYER_ID,
  HILLSHADE_SOURCE_ID,
  TERRAIN_SOURCE_ID,
  syncHillshadeOrder,
  syncMapTerrain,
  type TerrainDisplay,
} from "./mapTerrain";
import {
  hillshadePalette,
  hillshadePlacement,
  suggestedHillshadeSettings,
} from "./basemapHillshade";
import { installTerrainQueryCache } from "./terrainQueryCache";
import { installTerrainRttFilter } from "./terrainRttFilter";

/** The map owns listeners and sources; opening/closing Labs only edits preferences. */
export function useMapTerrain(
  mapRef: ShallowRef<MlMap | undefined>,
  basemapId: MaybeRefOrGetter<string>,
) {
  const settings = useTerrainStore();
  const layers = useMaplibreLayersStore();
  const basemap = computed(() => layers.getLayer(toValue(basemapId)));
  // A primitive, so a layer list change that keeps the palette rebuilds nothing downstream.
  const palette = computed(() => hillshadePalette(basemap.value));
  watch(
    palette,
    (value) => settings.setBasemapHillshade(suggestedHillshadeSettings(value)),
    {
      immediate: true,
      flush: "sync",
    },
  );
  const placement = computed(() => hillshadePlacement(basemap.value));
  const display = computed<TerrainDisplay>(() => ({
    ...settings.display,
    hillshadePlacement: placement.value,
  }));
  watch(
    mapRef,
    (map, _, onCleanup) => {
      if (!map) return;
      let ready = false;
      let frame: number | undefined;
      let basemapIds = new Set<string>();
      let lastSource = settings.elevationSource;
      const uninstallRttFilter = installTerrainRttFilter(map);
      const uninstallQueryCache = installTerrainQueryCache(map);
      function sync() {
        // MapLibre considers errored tiles loaded. Retain failures until a source
        // is replaced (style load) or explicitly retried by toggling it off/on.
        if (!settings.terrainEnabled) settings.terrainError = false;
        if (!settings.hillshadeEnabled) settings.hillshadeError = false;
        // Failures belong to the source that produced them.
        if (settings.elevationSource !== lastSource) {
          lastSource = settings.elevationSource;
          settings.terrainError = false;
          settings.hillshadeError = false;
        }
        if (ready) syncMapTerrain(map!, display.value, basemapIds);
      }
      function onStyleLoad() {
        basemapIds = new Set(map!.getLayersOrder());
        ready = true;
        settings.terrainError = false;
        settings.hillshadeError = false;
        sync();
      }
      function onStyleData() {
        if (!ready || frame !== undefined || !map!.getLayer(HILLSHADE_LAYER_ID)) return;
        frame = requestAnimationFrame(() => {
          frame = undefined;
          if (ready) syncHillshadeOrder(map!, basemapIds, placement.value);
        });
      }
      function onStyleLoading() {
        ready = false;
      }
      function onError(event: unknown) {
        if (!event || typeof event !== "object" || !("sourceId" in event)) return;
        if (event.sourceId === TERRAIN_SOURCE_ID) settings.terrainError = true;
        if (event.sourceId === HILLSHADE_SOURCE_ID) settings.hillshadeError = true;
      }
      map.on("styledataloading", onStyleLoading);
      map.on("style.load", onStyleLoad);
      map.on("styledata", onStyleData);
      map.on("error", onError);
      if (map.isStyleLoaded()) onStyleLoad();
      // `display` is a new object on every change, so watching it shallowly is enough.
      const stop = watch(display, sync);
      onCleanup(() => {
        stop();
        uninstallRttFilter();
        uninstallQueryCache();
        if (frame !== undefined) cancelAnimationFrame(frame);
        map.off("styledataloading", onStyleLoading);
        map.off("style.load", onStyleLoad);
        map.off("styledata", onStyleData);
        map.off("error", onError);
      });
    },
    { flush: "sync" },
  );
}
