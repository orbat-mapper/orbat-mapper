<script setup lang="ts">
import {
  computed,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  useAttrs,
  useTemplateRef,
  watch,
} from "vue";
import { useThrottleFn } from "@vueuse/core";
import {
  GlobeControl,
  type IControl,
  Map as MlMap,
  type MapProjectionEvent,
  ScaleControl,
  setWorkerUrl,
  type MapMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import maplibreWorkerUrl from "@/modules/maplibreview/maplibreWorkerUrl";
import { storeToRefs } from "pinia";
import type { MaplibreBasemapStyle } from "@/modules/maplibreview/maplibreBasemaps";
import type { MapProjection } from "@/stores/mapSettingsStore";
import { applyProjection } from "@/modules/maplibreview/maplibreProjection";
import { useMapSettingsStore } from "@/stores/mapSettingsStore";
import { useMeasurementsStore } from "@/stores/geoStore";
import { getCoordinateFormatFunction } from "@/utils/geoConvert";
import type { Position } from "geojson";
import {
  bearingDegreesToRadians,
  radiansToBearingDegrees,
  toLngLatPair,
  type ScenarioMapViewSnapshot,
} from "@/modules/scenarioeditor/scenarioMapViewSnapshot";

import { useTerrainStore } from "@/stores/terrainStore";
import { useAtlasBasemapOptions } from "./useAtlasBasemapOptions";
import { useMapTerrain } from "./useMapTerrain";
import { terrainElevationMeters, TERRAIN_SOURCE_ID } from "./mapTerrain";
import TerrainMapToggle from "./TerrainMapToggle.vue";
import { levelView, SplitResetNavigationControl } from "./splitCompassReset";
import { attachHeldKeyNavigation } from "./heldKeyNavigation";

setWorkerUrl(maplibreWorkerUrl);

defineOptions({
  inheritAttrs: false,
});

const props = defineProps<{
  basemapId: string;
  styleSpec: MaplibreBasemapStyle;
  projection: MapProjection;
  initialView?: ScenarioMapViewSnapshot;
}>();
const emit = defineEmits<{
  ready: [map: MlMap];
  "update:projection": [projection: MapProjection];
  "map-view-change": [snapshot: ScenarioMapViewSnapshot];
}>();
const attrs = useAttrs();

const mapContainerElement = useTemplateRef("mapContainerElement");
const formattedLocation = ref("");
let mlMap: MlMap;
const mapRef = shallowRef<MlMap>();
useMapTerrain(mapRef, () => props.basemapId);
useAtlasBasemapOptions(mapRef);
const terrainSettings = useTerrainStore();
const elevation = ref<number | null>(null);
const formattedElevation = computed(() => {
  if (elevation.value === null) return "";
  const imperial = measurementUnit.value === "imperial";
  return `${Math.round(elevation.value * (imperial ? 3.280839895 : 1))} ${imperial ? "ft" : "m"}`;
});
const ELEVATION_SAMPLE_INTERVAL_MS = 100;
let elevationTimer: ReturnType<typeof setTimeout> | undefined;
let lastElevationSampleTime = -Infinity;

function clearElevation() {
  clearTimeout(elevationTimer);
  elevationTimer = undefined;
  lastElevationSampleTime = -Infinity;
  elevation.value = null;
}

// Mouse movement and DEM tile events share one leading/trailing throttle.
// Coordinates keep their existing faster refresh; each sample uses the latest pointer.
function updateElevation() {
  if (
    !showLocation.value ||
    !terrainSettings.terrainEnabled ||
    terrainSettings.terrainError ||
    !lastPointerLocation ||
    !mlMap
  ) {
    clearElevation();
    return;
  }
  const remaining = ELEVATION_SAMPLE_INTERVAL_MS - (Date.now() - lastElevationSampleTime);
  if (remaining > 0) {
    elevationTimer ??= setTimeout(() => {
      elevationTimer = undefined;
      updateElevation();
    }, remaining);
    return;
  }
  clearTimeout(elevationTimer);
  elevationTimer = undefined;
  lastElevationSampleTime = Date.now();
  elevation.value = terrainElevationMeters(mlMap, [
    lastPointerLocation[0],
    lastPointerLocation[1],
  ]);
}
function handleTerrainData(event: { sourceId?: string }) {
  if (event.sourceId === TERRAIN_SOURCE_ID) updateElevation();
}
/** Terrain reads as flat when viewed straight down, so turning it on from the
 *  map button tilts a top-down camera (an already tilted view is left alone),
 *  and turning it off levels the camera again. */
const TERRAIN_TILT_PITCH = 50;

function tiltForTerrain(enabled: boolean) {
  if (!mlMap) return;
  if (!enabled) {
    if (mlMap.getPitch() > 0) levelView(mlMap);
    return;
  }
  if (mlMap.getPitch() >= 10) return;
  mlMap.easeTo({ pitch: TERRAIN_TILT_PITCH, duration: 800 });
}

/** MapLibre-style control that keeps the terrain and hillshade store settings
 *  together, unlike MapLibre's built-in TerrainControl which edits map state
 *  directly. The toggle is teleported in so it shares this app's stores. */
const terrainControlElement = shallowRef<HTMLElement>();
class TerrainHillshadeControl implements IControl {
  onAdd() {
    const container = document.createElement("div");
    container.className = "maplibregl-ctrl maplibregl-ctrl-group";
    terrainControlElement.value = container;
    return container;
  }

  onRemove() {
    terrainControlElement.value?.remove();
    terrainControlElement.value = undefined;
  }
}

let replayingContextMenu = false;
let scaleControl: ScaleControl | null = null;
let scaleControlAttached = false;
let lastPointerLocation: Position | null = null;
let mouseLeaveHandler: (() => void) | null = null;
let detachHeldKeyNavigation: (() => void) | undefined;
let mapContainerDomElement: HTMLElement | null = null;

const { showLocation, coordinateFormat, showScaleLine } =
  storeToRefs(useMapSettingsStore());
const { measurementUnit } = storeToRefs(useMeasurementsStore());

function applyFormattedLocation(position: Position | null) {
  updateElevation();
  if (!position) {
    formattedLocation.value = "";
    return;
  }
  formattedLocation.value = getCoordinateFormatFunction(coordinateFormat.value)(position);
}

const throttledApplyFormattedLocation = useThrottleFn(
  () => {
    if (!showLocation.value) return;
    applyFormattedLocation(lastPointerLocation);
  },
  16,
  true,
  true,
) as ReturnType<typeof useThrottleFn> & {
  cancel?: () => void;
};

function syncScaleControl() {
  if (!mlMap || !scaleControl) return;
  if (showScaleLine.value && !scaleControlAttached) {
    mlMap.addControl(scaleControl, "bottom-left");
    scaleControlAttached = true;
    scaleControl.setUnit(measurementUnit.value);
    return;
  }
  if (!showScaleLine.value && scaleControlAttached) {
    mlMap.removeControl(scaleControl);
    scaleControlAttached = false;
  }
}

function handleStyleLoad() {
  applyProjection(mlMap, props.projection);
}

function handleMapLoad() {
  emit("ready", mlMap);
}

function handleMouseMove(event: MapMouseEvent) {
  lastPointerLocation = [event.lngLat.lng, event.lngLat.lat];
  if (!showLocation.value) return;
  throttledApplyFormattedLocation();
}

function handleProjectionTransition(event: MapProjectionEvent) {
  const newProjection = event.newProjection as MapProjection;
  if (newProjection === "globe" || newProjection === "mercator") {
    emit("update:projection", newProjection);
  }
}

function emitMapViewChange() {
  const center = mlMap.getCenter();
  emit("map-view-change", {
    center: [center.lng, center.lat],
    zoom: mlMap.getZoom(),
    rotation: bearingDegreesToRadians(mlMap.getBearing()),
  });
}

function handleContextMenu(event: MapMouseEvent) {
  if (replayingContextMenu || !mapContainerElement.value) return;

  const originalEvent = event.originalEvent as MouseEvent;
  originalEvent.preventDefault();
  originalEvent.stopPropagation();

  replayingContextMenu = true;
  mapContainerElement.value.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      composed: true,
      button: 2,
      buttons: originalEvent.buttons,
      clientX: originalEvent.clientX,
      clientY: originalEvent.clientY,
      ctrlKey: originalEvent.ctrlKey,
      altKey: originalEvent.altKey,
      shiftKey: originalEvent.shiftKey,
      metaKey: originalEvent.metaKey,
      screenX: originalEvent.screenX,
      screenY: originalEvent.screenY,
    }),
  );
  replayingContextMenu = false;
}

onMounted(async () => {
  mlMap = new MlMap({
    container: mapContainerElement.value as HTMLElement,
    style: props.styleSpec,
    center: props.initialView ? toLngLatPair(props.initialView.center) : [0, 0],
    zoom: props.initialView?.zoom ?? 3,
    bearing: radiansToBearingDegrees(props.initialView?.rotation ?? 0),
    // Preserve v5 tile overscaling and queryRenderedFeatures behavior.
    zoomLevelsToOverscale: undefined,
    // Keyboard pan/zoom is handled by attachHeldKeyNavigation instead.
    keyboard: false,
    canvasContextAttributes: {
      preserveDrawingBuffer: true,
    },
  });
  mapRef.value = mlMap;
  detachHeldKeyNavigation = attachHeldKeyNavigation(mlMap);
  scaleControl = new ScaleControl({
    maxWidth: 100,
    unit: measurementUnit.value,
  });
  mlMap.addControl(new GlobeControl(), "top-left");
  mlMap.addControl(
    new SplitResetNavigationControl({
      visualizePitch: true,
      visualizeRoll: true,
      showZoom: true,
      showCompass: true,
    }),
    "top-left",
  );
  mlMap.addControl(new TerrainHillshadeControl(), "top-left");
  syncScaleControl();

  mlMap.on("style.load", handleStyleLoad);
  mlMap.on("projectiontransition", handleProjectionTransition);
  mlMap.on("load", handleMapLoad);
  mlMap.on("mousemove", handleMouseMove);
  mlMap.on("sourcedata", handleTerrainData);
  mlMap.on("moveend", emitMapViewChange);
  mlMap.on("contextmenu", handleContextMenu);

  mouseLeaveHandler = () => {
    lastPointerLocation = null;
    clearElevation();
    formattedLocation.value = "";
  };
  mapContainerDomElement = mapContainerElement.value;
  mapContainerDomElement?.addEventListener("mouseleave", mouseLeaveHandler);
});

watch(
  () => [props.basemapId, props.styleSpec] as const,
  () => {
    if (!mlMap) return;
    mlMap.setStyle(props.styleSpec, { diff: false });
  },
);

watch(
  () => props.projection,
  (projection) => {
    if (!mlMap) return;
    applyProjection(mlMap, projection);
  },
);

watch(
  () => [
    terrainSettings.terrainEnabled,
    terrainSettings.terrainError,
    terrainSettings.exaggeration,
  ],
  updateElevation,
  // Sample after the terrain watcher has applied the new source/exaggeration.
  { flush: "post" },
);

watch(coordinateFormat, () => {
  if (!showLocation.value) return;
  applyFormattedLocation(lastPointerLocation);
});

watch(measurementUnit, (unit) => {
  if (!scaleControlAttached) return;
  scaleControl?.setUnit(unit);
});

watch(showLocation, (enabled) => {
  if (enabled) {
    applyFormattedLocation(lastPointerLocation);
    return;
  }
  clearElevation();
  formattedLocation.value = "";
});

watch(showScaleLine, () => {
  syncScaleControl();
});

onUnmounted(() => {
  lastPointerLocation = null;
  clearElevation();
  if (mouseLeaveHandler && mapContainerDomElement) {
    mapContainerDomElement.removeEventListener("mouseleave", mouseLeaveHandler);
  }
  throttledApplyFormattedLocation.cancel?.();
  detachHeldKeyNavigation?.();
  mlMap?.off("style.load", handleStyleLoad);
  mlMap?.off("projectiontransition", handleProjectionTransition);
  mlMap?.off("load", handleMapLoad);
  mlMap?.off("mousemove", handleMouseMove);
  mlMap?.off("moveend", emitMapViewChange);
  mlMap?.off("contextmenu", handleContextMenu);
  mlMap?.off("sourcedata", handleTerrainData);
  mapRef.value = undefined;
  mlMap?.remove();
});
</script>
<template>
  <div
    ref="mapContainerElement"
    class="map-ui-root relative h-full w-full"
    v-bind="attrs"
  >
    <div
      v-if="showLocation && formattedLocation"
      class="location-control pointer-events-none z-10"
    >
      {{ formattedLocation }}
      <span
        v-if="formattedElevation"
        title="Approximate ground elevation above sea level, without terrain exaggeration"
      >
        · {{ formattedElevation }}
      </span>
    </div>
    <Teleport v-if="terrainControlElement" :to="terrainControlElement">
      <TerrainMapToggle @toggle="tiltForTerrain" />
    </Teleport>
  </div>
</template>

<style>
.maplibregl-ctrl-scale {
  background-color: var(--color-card);
  color: var(--color-foreground);
  border: 1px solid var(--color-border);
  font-weight: 500;
  box-shadow: none;
}

/* --- Refined navigation / globe controls --------------------------------- */
.map-ui-root .maplibregl-ctrl-top-left {
  top: 0.5rem;
  left: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.map-ui-root .maplibregl-ctrl-top-left .maplibregl-ctrl {
  margin: 0;
}

.map-ui-root .maplibregl-ctrl-group {
  background-color: color-mix(in oklab, var(--color-card) 85%, transparent);
  border: 1px solid var(--color-border);
  border-radius: calc(var(--radius) - 2px);
  box-shadow:
    0 1px 2px -1px oklch(0 0 0 / 0.18),
    0 4px 14px -6px oklch(0 0 0 / 0.25);
  backdrop-filter: blur(8px) saturate(1.1);
  -webkit-backdrop-filter: blur(8px) saturate(1.1);
  overflow: hidden;
}

.map-ui-root .maplibregl-ctrl-group:not(:empty) {
  /* Override MapLibre's default white shadow ring */
  box-shadow:
    0 1px 2px -1px oklch(0 0 0 / 0.18),
    0 4px 14px -6px oklch(0 0 0 / 0.25);
}

.map-ui-root .maplibregl-ctrl-group button {
  width: 2rem;
  height: 2rem;
  background-color: transparent;
  border: none;
  border-radius: 0;
  position: relative;
  transition:
    background-color 140ms ease,
    color 140ms ease;
}

.map-ui-root .maplibregl-ctrl-group button + button {
  border-top: 1px solid var(--color-border);
}

.map-ui-root .maplibregl-ctrl-group button:hover {
  background-color: var(--color-accent);
}

.map-ui-root .maplibregl-ctrl-group button:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 2px var(--color-ring);
}

.map-ui-root .maplibregl-ctrl-group button:active {
  background-color: color-mix(
    in oklab,
    var(--color-accent) 80%,
    var(--color-foreground) 10%
  );
}

.map-ui-root .maplibregl-ctrl-group button:disabled {
  opacity: 0.45;
}

.map-ui-root .maplibregl-ctrl-group button:disabled:hover {
  background-color: transparent;
}

/* Recolor MapLibre's dark SVG glyphs to follow the app foreground.
   The default icons are encoded as dark SVGs in CSS background-image,
   so we drop them through a filter that maps black -> currentColor. */
.map-ui-root .maplibregl-ctrl-group .maplibregl-ctrl-icon {
  filter: var(--ml-ctrl-icon-filter, none);
  opacity: 0.85;
  transition: opacity 140ms ease;
}

.map-ui-root .maplibregl-ctrl-group button:hover .maplibregl-ctrl-icon {
  opacity: 1;
}

/* Light theme: the default icons are already dark — leave them, just soften. */
:root .map-ui-root {
  --ml-ctrl-icon-filter: none;
}

/* Dark theme: invert the dark glyphs to light. */
.dark .map-ui-root {
  --ml-ctrl-icon-filter: invert(0.92) hue-rotate(180deg) brightness(1.05);
}

/* Compass needle: snappier rotation feedback. */
.map-ui-root .maplibregl-ctrl-compass .maplibregl-ctrl-icon {
  transition:
    opacity 140ms ease,
    transform 220ms cubic-bezier(0.2, 0.9, 0.25, 1);
}

/* Level view button: shown only while the view is tilted or rolled. */
.map-ui-root .maplibregl-ctrl-group button.maplibregl-ctrl-level-view {
  color: var(--color-foreground);
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.map-ui-root .maplibregl-ctrl-group button.maplibregl-ctrl-level-view[hidden] {
  display: none;
}

/* Scale control sits in bottom-left; keep its tighter look. */

/* --- Terrain and hillshade toggle ---------------------------------------- */
/* A Lucide icon rather than MapLibre's background-image glyphs, so center it
   and follow the foreground directly. On mirrors the globe control's blue. */
.map-ui-root .maplibregl-ctrl-group button.terrain-map-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-foreground);
}

.map-ui-root .terrain-map-toggle-icon {
  width: 1.125rem;
  height: 1.125rem;
  opacity: 0.85;
  transition: opacity 140ms ease;
}

.map-ui-root .terrain-map-toggle:hover .terrain-map-toggle-icon,
.map-ui-root .terrain-map-toggle[aria-pressed="true"] .terrain-map-toggle-icon {
  opacity: 1;
}

.map-ui-root .maplibregl-ctrl-group button.terrain-map-toggle[aria-pressed="true"] {
  color: #33b5e5;
}

.map-ui-root .maplibregl-ctrl-group button.terrain-map-toggle[data-unavailable] {
  color: var(--color-amber-500, #f59e0b);
}
</style>
