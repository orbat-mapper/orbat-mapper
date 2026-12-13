import { watch, type ShallowRef } from "vue";
import type { Map as MlMap } from "maplibre-gl";
import type { AttachedColorGrade } from "@/lib/colorGrade/maplibre";
import {
  useMapColorGradeStore,
  type MapColorGradeScope,
} from "@/stores/mapColorGradeStore";
import { underlayAnchor } from "@/modules/maplibreview/mapTerrain";

/** The viewshed observers, ranges and pins, which keep themselves on top of everything. */
const isTopReadout = (id: string) => id.startsWith("orbat-viewshed-");

/**
 * The layer the grade goes beneath, given the style's layers bottom to top (the grade's own left
 * out). For the basemap: beneath the first layer over the basemap, its raster overlays and shading,
 * so analysis overlays and the scenario keep their colors. For the whole map: beneath the viewshed
 * readouts on top, or at the very top. Null while the basemap's layers are not known.
 */
export function colorGradePlacement(
  map: MlMap,
  order: readonly string[],
  scope: MapColorGradeScope,
  basemapIds: ReadonlySet<string> | null,
): string | undefined | null {
  if (!basemapIds) return null;
  if (scope === "basemap") return underlayAnchor(map, basemapIds, { layerOrder: order });
  let first = order.length;
  while (first > 0 && isTopReadout(order[first - 1]!)) first--;
  return order[first];
}

/**
 * Draws the Labs map color over the map. Until a color is picked the map carries none of it: the
 * shader module is loaded, and the grade attached, only once one is.
 *
 * The basemap's own layers, which the basemap scope grades, are noted at each style load. The grade
 * is placed after the other `style.load` handlers have noted theirs, so they never count it as part
 * of the basemap.
 */
export function useMapColorGrade(mapRef: ShallowRef<MlMap | undefined>) {
  const store = useMapColorGradeStore();
  watch(
    mapRef,
    (map, _, onCleanup) => {
      if (!map) return;
      // The map arrives after its `load`, with its style in place.
      let basemapIds: Set<string> | null = new Set(map.getLayersOrder());
      let attached: AttachedColorGrade | null = null;
      let loading: Promise<void> | null = null;
      let disposed = false;

      const shown = () => (store.comparing || !store.active ? null : store.grade);

      function show() {
        if (attached) return attached.setGrade(shown());
        if (!shown() || loading) return;
        loading = import("@/lib/colorGrade/maplibre").then(({ attachColorGrade }) => {
          if (disposed) return;
          attached = attachColorGrade(map!, {
            placement: (order) =>
              colorGradePlacement(map!, order, store.scope, basemapIds),
          });
          attached.setGrade(shown());
        });
      }

      function onStyleLoading() {
        basemapIds = null;
      }

      function onStyleLoad() {
        basemapIds = new Set(map!.getLayersOrder());
        queueMicrotask(() => attached?.place());
      }

      map.on("styledataloading", onStyleLoading);
      map.on("style.load", onStyleLoad);
      const stopGrade = watch(() => [store.grade, store.comparing], show, {
        immediate: true,
      });
      const stopScope = watch(
        () => store.scope,
        () => attached?.place(),
      );
      onCleanup(() => {
        disposed = true;
        stopGrade();
        stopScope();
        map.off("styledataloading", onStyleLoading);
        map.off("style.load", onStyleLoad);
        attached?.detach();
        attached = null;
      });
    },
    { flush: "sync" },
  );
}
