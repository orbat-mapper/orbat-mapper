<script setup lang="ts">
import {
  type AddLayerObject,
  type FilterSpecification,
  type GeoJSONSource,
  type MapGeoJSONFeature,
  type MapMouseEvent,
  type MapSourceDataEvent,
  type MapTouchEvent,
  type Map as MlMap,
  type PointLike,
} from "maplibre-gl";
import type { TScenario } from "@/scenariostore";
import type { FeatureId } from "@/types/scenarioGeoModels";
import type { CustomSymbol, TextAmplifiers } from "@/types/scenarioModels";
import { computed, inject, onUnmounted, provide, toRaw, watch, watchEffect } from "vue";
import type { Feature, Position } from "geojson";
import { symbolGenerator } from "@/symbology/milsymbwrapper.ts";
import { featureCollection } from "@turf/helpers";
import { centerOfMass } from "@turf/turf";
import {
  activeScenarioKey,
  activeScenarioMapEngineKey,
  scenarioDrawKey,
  searchActionsKey,
} from "@/components/injects.ts";
import { getPlaybackStep, usePlaybackStore } from "@/stores/playbackStore.ts";
import { useMaplibreMapDrop } from "@/modules/maplibreview/useMaplibreMapDrop.ts";
import { useRafFn } from "@vueuse/core";
import { hashObject, haveSameItems, injectStrict, wordWrap } from "@/utils";
import {
  getFeatureIdFromRenderedFeature,
  getLayerIdFromRenderedFeature,
  isManagedScenarioFeatureLayerId,
} from "@/modules/maplibreview/maplibreScenarioFeatures";
import {
  isMapLibreKmlRenderedLayerId,
  toReferenceFeatureSelection,
} from "@/geo/kml/maplibre";
import {
  ALWAYS_VISIBLE_UNIT_GROUP_ID,
  findFirstUnitLayerId,
  getUnitGlowLayerId,
  getUnitVisibilityGroup,
  isUnitLayerId,
  UNIT_LAYER_ID,
  UNIT_LAYER_PREFIX,
  type UnitVisibilityGroup,
} from "@/geo/engines/maplibre/unitLayer";
import {
  clearUnitHitBoxes,
  deleteUnitHitBox,
  getMilSymbolHitBox,
  pointToXY,
  rankUnitHits,
  setUnitHitBox,
} from "@/geo/engines/maplibre/unitHitBox";
import { useSelectedItems } from "@/stores/selectedStore";
import { useSelectionActions } from "@/composables/selectionActions";
import { useUiStore } from "@/stores/uiStore";
import { useMapSelectStore } from "@/stores/mapSelectStore";
import { useMaplibreRangeRings } from "@/composables/maplibreRangeRings";
import {
  UNIT_HISTORY_LAYER_IDS,
  useMaplibreUnitHistory,
} from "@/composables/maplibreUnitHistory";
import { saveMapLibreMapAsPng } from "@/modules/maplibreview/imageExport/mapLibreExport";
import {
  registerSymbolImageSource,
  unregisterSymbolImageSource,
} from "@/modules/maplibreview/symbolImageRegistry";
import { getSpritePixelRatio } from "@/modules/maplibreview/spriteConfig";
import {
  customSymbolGlowLayout,
  customSymbolGlowSvg,
  haloOutlineOptions,
  hardHaloWidthPx,
  type HardHaloSettings,
  rasterizeSvg,
  softGlowSvg,
  softHaloPadding,
  type UnitHalo,
} from "@/symbology/unitHalo";
import { TAB_TOOLS } from "@/types/constants";
import { storeToRefs } from "pinia";
import { useUnitSettingsStore } from "@/stores/geoStore";
import { useRecordingStore } from "@/stores/recordingStore";
import { useMaplibreRotateInteraction } from "@/modules/maplibreview/useMaplibreRotateInteraction";
import { useMaplibreBoxSelect } from "@/composables/useMaplibreBoxSelect";
import {
  useMapSettingsStore,
  type MapLibreUnitRotationMode,
} from "@/stores/mapSettingsStore";
import { useRoutingStore } from "@/stores/routingStore";
import { useSymbolSettingsStore } from "@/stores/settingsStore";
import { useMaplibreDayNightTerminator } from "@/composables/maplibreDayNightTerminator";
import { provideMapHoverContext, type HoverFeatureLike } from "@/geo/mapHover";
import MapHoverFeatureTooltip from "@/components/MapHoverFeatureTooltip.vue";
import { customSymbolBox, getCustomSymbolId } from "@/symbology/helpers";
import { unitSymbolSize } from "@/symbology/echelonSize";
import { SID_INDEX } from "@/symbology/sidc";
import { registerMissingStyleImageResolver } from "@/modules/maplibreview/missingStyleImageResolver";

const NATIVE_CAPTURE_OPTIONS = { capture: true };
const NATIVE_CAPTURE_ONCE_OPTIONS = { capture: true, once: true };

// Hit-test tolerance (in pixels) used to buffer the click/hover point so thin
// features such as lines are easier to select. Touch devices get a wider box
// since fingertips are far less precise than a mouse cursor.
const MOUSE_HIT_TOLERANCE_PX = 20;
const TOUCH_HIT_TOLERANCE_PX = 26;
const HOVER_HIT_TOLERANCE_PX = 6;

const coarsePointerQuery =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(pointer: coarse)")
    : null;

import type { ScenarioMapViewSnapshot } from "@/modules/scenarioeditor/scenarioMapViewSnapshot";

const { mlMap, activeScenario, initialMapView } = defineProps<{
  mlMap: MlMap;
  activeScenario: TScenario;
  initialMapView?: ScenarioMapViewSnapshot;
}>();

provide(activeScenarioKey, activeScenario);

const { unitActions } = activeScenario;
const getUnitById = activeScenario.helpers?.getUnitById ?? (() => undefined);

type MilSymbolCacheEntry = {
  kind: "milsymbol";
  sidc: string;
  symbolOptions: ReturnType<typeof unitActions.getCombinedSymbolOptions>;
  textAmplifiers: Omit<TextAmplifiers, "uniqueDesignation">;
  uniqueDesignation: string;
  halo?: UnitHalo;
};

type CustomSymbolCacheEntry = {
  kind: "custom";
  customSymbol: CustomSymbol;
  size: number;
  color?: string;
  /** The hard halo, drawn around the image's alpha `widthPx` CSS px wide; unset for
   *  none. */
  hardHalo?: HardHaloSettings & { widthPx: number };
  /** Set only on a soft halo's glow entry; the symbol image itself has no soft halo. */
  halo?: Extract<UnitHalo, { style: "soft" }>;
};

type SymbolCacheEntry = MilSymbolCacheEntry | CustomSymbolCacheEntry;

// Wide enough that MapLibre never wraps unit labels itself; wrapping follows the
// label wrap settings instead (see getUnitLabel).
const UNIT_LABEL_MAX_WIDTH = 1000;
const DEFAULT_UNIT_LABEL_TEXT_SIZE = 12;
// Space (CSS px) between the bottom of a unit symbol and its label.
const UNIT_LABEL_GAP = 2;

const symbolCache: Map<string, SymbolCacheEntry> = new Map();
// MapLibre centers an icon on its point. Milsymbol images are cropped to the symbol,
// so each is shifted by `iconOffset` (CSS px) to put the symbol anchor on the point.
// `bottom` is the distance (CSS px) from the anchor to the bottom edge, which includes
// anything drawn below the frame such as a status bar or mobility indicator.
const milSymbolMetrics = new Map<
  string,
  { iconOffset: [number, number]; bottom: number }
>();
const usedImageIds = new Set<string>();
const unitLayerIds = new Set<string>([UNIT_LAYER_ID]);
// Soft unit halos: each unit layer has a glow layer, all of them under every unit
// layer, so one unit's glow never covers a neighbour. Kept apart from
// `unitLayerIds`, so glows are never hit-tested and never block a label.
const unitGlowLayerIds = new Set<string>();
const GLOW_IMAGE_PREFIX = "glow-";
// During playback and timeline scrubbing, units that are moving at the current time
// get their own source. Every `setData` makes MapLibre rebuild the icon atlas of each
// affected tile, so keeping the moving units apart lets the static units' tiles stay
// put. The split draws moving units above static ones, so it only applies while the
// time changes continuously and every unit shares one layer otherwise.
const UNIT_SOURCE_ID = "unitSource";
const MOVING_UNIT_SOURCE_ID = "movingUnitSource";
const MOVING_UNIT_LAYER_ID = `${UNIT_LAYER_PREFIX}moving`;
// Playback calls `addUnits` on every tick. Pushing unchanged data still makes
// MapLibre re-tile the source and redo symbol placement for every unit.
const lastUnitData = new Map<
  string,
  { source: GeoJSONSource; features: Feature[]; data: string }
>();
type CachedUnitFeature = {
  state: unknown;
  feature: Feature;
  imageId: string;
  visibilityGroup: UnitVisibilityGroup;
};
// Unit features keyed by unit id. While only the scenario time changes, a unit whose
// `_state` object is unchanged gets the same feature, so playback only rebuilds the
// features of units that move. Any edit, timed hierarchy change (which can change the
// side or group symbol options) or other `addUnits` call starts over.
const unitFeatureCache = new Map<string, CachedUnitFeature>();
let unitFeatureCacheGeneration: string | undefined;
// The static source re-tiles much slower than the small moving source. A unit that
// leaves the moving source for the static one (a dropped drag, a unit that stops
// moving during playback) keeps its old moving feature until the static source has
// loaded the new data, or it would blink out in between.
let movingUnitFeatures: Feature[] = [];
let handoffFeatures: Feature[] = [];
let handoffWait: "content" | "loaded" | undefined;
let handoffTimeout: ReturnType<typeof setTimeout> | undefined;
const HANDOFF_TIMEOUT_MS = 2000;
let shouldCenterOnNextStyleLoad = !initialMapView;

const playback = usePlaybackStore();
const uiStore = useUiStore();
const mapSettings = useMapSettingsStore();
const symbolSettings = useSymbolSettingsStore();
const engineRef = injectStrict(activeScenarioMapEngineKey);
const scenarioDraw = inject(scenarioDrawKey, null);
const { onUnitSelectHook, onFeatureSelectHook, onScenarioActionHook } =
  injectStrict(searchActionsKey);
const {
  selectedFeatureIds,
  selectedUnitIds,
  activeReferenceFeature,
  clear: clearSelectedItems,
} = useSelectedItems();
const { toggleUnitSelection, toggleFeatureSelection } = useSelectionActions();
const { unitSelectEnabled, featureSelectEnabled, hoverEnabled, selectionSuppressed } =
  storeToRefs(useMapSelectStore());
const { moveUnitEnabled, rotateUnitEnabled } = storeToRefs(useUnitSettingsStore());
const routingStore = useRoutingStore();
const { mapLibreUnitRotationMode } = storeToRefs(mapSettings);
const { setHoveredFeatures, clearHoveredFeatures } = provideMapHoverContext();
const rotateInteraction = useMaplibreRotateInteraction(mlMap, activeScenario, {
  onPreview: (overrides) => addUnits({ rotationOverrides: overrides }),
  onPreviewEnd: () => addUnits(),
});
const boxSelect = useMaplibreBoxSelect(mlMap, {
  getUnitLayerIds: () => [...unitLayerIds],
  onBoxStart: () => clearSelectedItems(),
  onBoxEnd: (ids) => ids.forEach((id) => selectedUnitIds.value.add(id)),
  isEnabled: () => !moveUnitEnabled.value && !rotateUnitEnabled.value,
  // Ctrl/⌘ + drag on an edit handle is tactical-draw's modifier drag (a Flow or
  // Split Arrow pulls a new flow out of a point), not a box select.
  isOwnedPress: (e) => isEditHandlePress(e),
  suspend: suspendMapDragInteractions,
  restore: restoreMapDragInteractions,
});
const doNotFilterLayers = computed(() => uiStore.forceLayersVisible);
const recordingStore = useRecordingStore();
let unitDragState: {
  clickedUnitId: string;
  additive: boolean;
  startPointer: Position;
  startPositions: Map<string, Position>;
  interactions: {
    dragPanEnabled: boolean;
    touchZoomRotateEnabled: boolean;
  };
  moved: boolean;
  // Pointer moves can arrive several times per frame, so the preview only follows
  // the latest one once per animation frame.
  pendingPointer?: Position;
  previewFrame?: number;
} | null = null;
let suppressNextNativeClick = false;
let suppressNextNativeClickTimer: number | undefined;

const { setupRangeRingLayers, drawRangeRings } = useMaplibreRangeRings(
  mlMap,
  activeScenario,
);

const {
  setupUnitHistoryLayers,
  drawHistory,
  handleMapClick: handleHistoryMapClick,
  dispose: disposeUnitHistory,
} = useMaplibreUnitHistory(mlMap, activeScenario);

const { isDragging, formattedPosition } = useMaplibreMapDrop(
  engineRef.value!.map,
  activeScenario,
  () => {
    addUnits();
    drawRangeRings();
    drawHistory();
  },
  scenarioDraw
    ? (placement, [lng, lat]) => {
        if (placement.type === "symbol") {
          scenarioDraw.placePointSymbol(placement, [lng, lat]);
          return;
        }
        // Sized for the view it is dropped into, the way a drawn measure is.
        scenarioDraw.placeControlMeasure(placement.graphicKind, [lng, lat], {
          zoom: mlMap.getZoom(),
          bearing: mlMap.getBearing(),
        });
      }
    : undefined,
);

function getUnitRotationAlignment(mode: MapLibreUnitRotationMode): {
  icon: "map" | "viewport";
  text: "map" | "viewport";
} {
  switch (mode) {
    case "map":
      return { icon: "map", text: "map" };
    case "mixed":
      return { icon: "map", text: "viewport" };
    case "screen":
    default:
      return { icon: "viewport", text: "viewport" };
  }
}

function getUnitLayerId(groupId: string, sourceId: string) {
  const baseId =
    sourceId === MOVING_UNIT_SOURCE_ID ? MOVING_UNIT_LAYER_ID : UNIT_LAYER_ID;
  return groupId === ALWAYS_VISIBLE_UNIT_GROUP_ID ? baseId : `${baseId}-${groupId}`;
}

function createUnitLayerSpec(
  layerId: string,
  sourceId: string,
  group: UnitVisibilityGroup,
  alignment: ReturnType<typeof getUnitRotationAlignment>,
): AddLayerObject {
  return {
    id: layerId,
    type: "symbol" as const,
    source: sourceId,
    filter: ["==", ["get", "visibilityGroup"], group.id] as any,
    layout: {
      "icon-image": ["get", "symbolKey"],
      "icon-offset": ["get", "iconOffset"],
      "icon-rotate": ["get", "symbolRotation"],
      "icon-rotation-alignment": alignment.icon,
      "text-rotate": ["get", "symbolRotation"],
      "text-rotation-alignment": alignment.text,
      "text-font": ["Noto Sans Italic"],
      "text-offset": ["get", "textOffset"],
      "text-anchor": "top",
      "text-size": getUnitLabelTextSize(),
      "text-max-width": UNIT_LABEL_MAX_WIDTH,
      "icon-allow-overlap": true,
      "text-allow-overlap": false,
      "text-overlap": "never",
      "text-ignore-placement": false,
      "text-optional": true,
      "icon-optional": false,
      "text-field": ["get", "label"],
    },
    paint: {
      "text-color": "#111827",
      "text-halo-color": "rgba(255, 255, 255, 0.9)",
      "text-halo-width": 1.75,
      "text-halo-blur": 0.6,
    },
    ...(typeof group.minzoom === "number" ? { minzoom: group.minzoom } : {}),
    ...(typeof group.maxzoom === "number" ? { maxzoom: group.maxzoom } : {}),
  };
}

function createUnitGlowLayerSpec(
  unitLayerId: string,
  sourceId: string,
  group: UnitVisibilityGroup,
  alignment: ReturnType<typeof getUnitRotationAlignment>,
): AddLayerObject {
  return {
    id: getUnitGlowLayerId(unitLayerId),
    type: "symbol" as const,
    source: sourceId,
    filter: [
      "all",
      ["==", ["get", "visibilityGroup"], group.id],
      ["has", "glowKey"],
    ] as FilterSpecification,
    layout: {
      "icon-image": ["get", "glowKey"],
      "icon-offset": ["get", "glowOffset"],
      "icon-rotate": ["get", "symbolRotation"],
      "icon-rotation-alignment": alignment.icon,
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
    ...(typeof group.minzoom === "number" ? { minzoom: group.minzoom } : {}),
    ...(typeof group.maxzoom === "number" ? { maxzoom: group.maxzoom } : {}),
  };
}

function syncUnitLayers(
  staticGroups: Iterable<UnitVisibilityGroup> = [],
  movingGroups: Iterable<UnitVisibilityGroup> = [],
) {
  const alignment = getUnitRotationAlignment(mapLibreUnitRotationMode.value);
  const desiredLayerIds = new Set<string>();
  for (const [sourceId, groups] of [
    [UNIT_SOURCE_ID, staticGroups],
    [MOVING_UNIT_SOURCE_ID, movingGroups],
  ] as const) {
    const desiredGroups = new Map<string, UnitVisibilityGroup>([
      [ALWAYS_VISIBLE_UNIT_GROUP_ID, { id: ALWAYS_VISIBLE_UNIT_GROUP_ID }],
    ]);
    for (const group of groups) {
      desiredGroups.set(group.id, group);
    }

    for (const group of desiredGroups.values()) {
      const layerId = getUnitLayerId(group.id, sourceId);
      desiredLayerIds.add(layerId);
      if (!mlMap.getLayer(layerId)) {
        mlMap.addLayer(createUnitLayerSpec(layerId, sourceId, group, alignment));
      }
      unitLayerIds.add(layerId);
      // Only with soft halos: an empty glow layer still filters every unit feature
      // whenever a tile is laid out.
      if (mapSettings.mapUnitHaloStyle !== "soft") continue;
      const glowLayerId = getUnitGlowLayerId(layerId);
      if (!mlMap.getLayer(glowLayerId)) {
        // Under the lowest unit layer, so under every unit.
        mlMap.addLayer(
          createUnitGlowLayerSpec(layerId, sourceId, group, alignment),
          findFirstUnitLayerId(mlMap),
        );
      }
      unitGlowLayerIds.add(glowLayerId);
    }
  }

  for (const layerId of [...unitLayerIds]) {
    if (desiredLayerIds.has(layerId)) continue;
    if (mlMap.getLayer(layerId)) {
      mlMap.removeLayer(layerId);
    }
    unitLayerIds.delete(layerId);
  }
  const desiredGlowLayerIds = new Set(
    mapSettings.mapUnitHaloStyle === "soft"
      ? [...desiredLayerIds].map(getUnitGlowLayerId)
      : [],
  );
  for (const glowLayerId of [...unitGlowLayerIds]) {
    if (desiredGlowLayerIds.has(glowLayerId)) continue;
    if (mlMap.getLayer(glowLayerId)) mlMap.removeLayer(glowLayerId);
    unitGlowLayerIds.delete(glowLayerId);
  }
}

function getUnitLabelTextSize() {
  const size = Number(mapSettings.mapLabelSize);
  return size > 0 ? size : DEFAULT_UNIT_LABEL_TEXT_SIZE;
}

function applyUnitLabelSize() {
  for (const layerId of unitLayerIds) {
    if (!mlMap.getLayer(layerId)) continue;
    mlMap.setLayoutProperty(layerId, "text-size", getUnitLabelTextSize());
  }
}

function getUnitLabel(unit: { name?: string; shortName?: string }) {
  if (!mapSettings.mapUnitLabelBelow) return "";
  const label = unit.shortName || unit.name || "Unnamed Unit";
  const width = mapSettings.mapWrapLabelWidth;
  return mapSettings.mapWrapUnitLabels && width > 0 ? wordWrap(label, { width }) : label;
}

function applyUnitLayerRotationAlignment() {
  const alignment = getUnitRotationAlignment(mapLibreUnitRotationMode.value);
  for (const layerId of unitLayerIds) {
    if (!mlMap.getLayer(layerId)) continue;
    mlMap.setLayoutProperty(layerId, "icon-rotation-alignment", alignment.icon);
    mlMap.setLayoutProperty(layerId, "text-rotation-alignment", alignment.text);
  }
  for (const layerId of unitGlowLayerIds) {
    if (!mlMap.getLayer(layerId)) continue;
    mlMap.setLayoutProperty(layerId, "icon-rotation-alignment", alignment.icon);
  }
}

function isHostileSidc(sidc: string) {
  return sidc[SID_INDEX] === "6";
}

// Returns the label offset in ems. Below milsymbols it is measured from the symbol's
// bottom edge, so the label clears a status bar or mobility indicator.
function getUnitLabelOffsetY(
  symbolKey: string,
  cachedSymbol: SymbolCacheEntry,
  sidc: string,
) {
  if (cachedSymbol.kind === "custom") {
    const frameMultiplier = isHostileSidc(sidc) ? 1.25 : 1;
    // Spacing tuned in ems at the default label size; kept in pixels so it does not
    // scale with the label size.
    const offsetEm = Math.max(1.5, (cachedSymbol.size / 20) * frameMultiplier);
    return (offsetEm * DEFAULT_UNIT_LABEL_TEXT_SIZE) / getUnitLabelTextSize();
  }
  // Measured without the selection outline, so the label stays put on selection.
  const { bottom } = getMilSymbolMetrics(symbolKey, cachedSymbol);
  return (bottom + UNIT_LABEL_GAP) / getUnitLabelTextSize();
}

// Draw `source`'s silhouette in `color` at `opacity`, grown by `radius` px: a crisp
// outline once `source` is drawn over it. Stamped over the disk in rings a pixel
// apart, so thin and small marks are outlined all round. Growing it step by step
// from the grown shape would be cheaper, but the antialiased edges then add up and
// it grows too far. The stamps overlap, so they go down opaque, are colored once,
// and are faded as a whole.
function drawSilhouetteOutline(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  x: number,
  y: number,
  { radius, color, opacity }: { radius: number; color: string; opacity: number },
) {
  const pad = Math.ceil(radius);
  const outline = document.createElement("canvas");
  outline.width = source.width + 2 * pad;
  outline.height = source.height + 2 * pad;
  const outlineCtx = outline.getContext("2d");
  if (!outlineCtx) return;
  for (let ring = 1; ring <= pad; ring++) {
    const r = Math.min(ring, radius);
    const steps = Math.max(8, Math.ceil(2 * Math.PI * r));
    for (let step = 0; step < steps; step++) {
      const angle = (2 * Math.PI * step) / steps;
      outlineCtx.drawImage(source, pad + r * Math.cos(angle), pad + r * Math.sin(angle));
    }
  }
  outlineCtx.globalCompositeOperation = "source-in";
  outlineCtx.fillStyle = color;
  outlineCtx.fillRect(0, 0, outline.width, outline.height);
  ctx.globalAlpha = opacity;
  ctx.drawImage(outline, x - pad, y - pad);
  ctx.globalAlpha = 1;
}

// Rasterize a loaded custom-symbol image (with optional selection highlight, hard
// halo and color tint) to a canvas at the given pixel ratio. Pure draw step shared by
// the live map and the export, which differ only in the target pixel ratio.
function drawCustomSymbolCanvas(
  image: HTMLImageElement,
  imageId: string,
  { customSymbol, size, color, hardHalo }: CustomSymbolCacheEntry,
  pixelRatio: number,
): HTMLCanvasElement | null {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!(width > 0 && height > 0)) return null;

  const isSelected = imageId.startsWith("sel-");
  // The selection outline takes the hard halo's place, as it does on milsymbols.
  const halo = isSelected ? undefined : hardHalo;
  const highlightPadding = isSelected ? Math.max(8, Math.ceil(size * 0.3)) : 0;
  const box = customSymbolBox(
    size,
    customSymbol.anchor,
    highlightPadding + (halo?.widthPx ?? 0),
  );
  const paddedWidth = Math.ceil(box.width * pixelRatio);
  const paddedHeight = Math.ceil(box.height * pixelRatio);
  const drawX = Math.round(box.x * pixelRatio);
  const drawY = Math.round(box.y * pixelRatio);
  const drawSize = Math.round(size * pixelRatio);

  const canvas = document.createElement("canvas");
  canvas.width = paddedWidth;
  canvas.height = paddedHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // The image, tinted on its own so the tint stays off the halo.
  const symbol = document.createElement("canvas");
  symbol.width = drawSize;
  symbol.height = drawSize;
  const symbolCtx = symbol.getContext("2d");
  if (!symbolCtx) return null;
  symbolCtx.drawImage(image, 0, 0, drawSize, drawSize);
  if (color) {
    symbolCtx.globalCompositeOperation = "source-atop";
    symbolCtx.fillStyle = color;
    symbolCtx.fillRect(0, 0, drawSize, drawSize);
  }
  if (halo && halo.widthPx > 0) {
    drawSilhouetteOutline(ctx, symbol, drawX, drawY, {
      radius: halo.widthPx * pixelRatio,
      color: halo.color,
      opacity: halo.opacity,
    });
  }
  if (isSelected) {
    drawSilhouetteOutline(ctx, symbol, drawX, drawY, {
      radius: Math.max(4, Math.round(size * 0.12 * pixelRatio)),
      color: "yellow",
      opacity: 1,
    });
    ctx.shadowColor = "yellow";
    ctx.shadowBlur = Math.max(10, Math.round(size * 0.35));
  }
  ctx.drawImage(symbol, drawX, drawY);
  return canvas;
}

function loadCustomSymbolImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function createCustomSymbolImage(imageId: string, entry: CustomSymbolCacheEntry) {
  void loadCustomSymbolImage(entry.customSymbol.src).then((image) => {
    if (!image || mlMap.hasImage(imageId)) return;
    const pixelRatio = getSpritePixelRatio();
    const canvas = drawCustomSymbolCanvas(image, imageId, entry, pixelRatio);
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    try {
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      if (data) {
        mlMap.addImage(imageId, data, { pixelRatio });
        usedImageIds.add(imageId);
      }
    } catch {
      mlMap.addImage(imageId, image);
      usedImageIds.add(imageId);
    }
  });
}

// Export variant: load and rasterize a custom symbol at an arbitrary pixel ratio,
// resolving to the raw ImageData rather than adding it to the live map.
async function buildCustomSymbolImageData(
  imageId: string,
  entry: CustomSymbolCacheEntry,
  pixelRatio: number,
): Promise<ImageData | null> {
  const image = await loadCustomSymbolImage(entry.customSymbol.src);
  if (!image) return null;
  const canvas = drawCustomSymbolCanvas(image, imageId, entry, pixelRatio);
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return null;
  try {
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    return null;
  }
}

function setupMapLayers() {
  for (const sourceId of [UNIT_SOURCE_ID, MOVING_UNIT_SOURCE_ID]) {
    !mlMap.getSource(sourceId) &&
      mlMap.addSource(sourceId, { type: "geojson", data: featureCollection([]) });
  }

  syncUnitLayers();

  setupRangeRingLayers(UNIT_LAYER_ID);
  setupUnitHistoryLayers(UNIT_LAYER_ID);
}

// Rasterize a milsymbol icon to ImageData at the given pixel ratio. Pure build
// step shared by the live map and the export.
function getMilSymbolArgs(imageId: string, cachedSymbol: SymbolCacheEntry | undefined) {
  const isSelected = imageId.startsWith("sel-");
  const {
    sidc = "xxxxxxx",
    symbolOptions = {},
    textAmplifiers = {},
    uniqueDesignation = "",
  } = cachedSymbol?.kind === "milsymbol" ? cachedSymbol : {};

  const outline = isSelected
    ? { outlineWidth: 20, outlineColor: "yellow" }
    : haloOutlineOptions(
        cachedSymbol?.kind === "milsymbol" ? cachedSymbol.halo : undefined,
      );
  return {
    sidc,
    options: { uniqueDesignation, ...outline, ...textAmplifiers, ...symbolOptions },
  };
}

/** The symbol id behind a unit image id: its selected and glow images share it. */
function getSymbolCode(imageId: string) {
  return imageId.replace(/^(sel-|glow-)/, "");
}

type SoftGlow = { width: number; height: number; svg: Promise<string | null> };

// The soft halo's glow of a symbol, padded evenly on every side so it shares the
// unpadded symbol's `iconOffset`. Null unless the symbol has a soft halo. Its size is
// known at once; a custom symbol's SVG waits for its image to load.
function getSoftGlow(cachedSymbol: SymbolCacheEntry | undefined): SoftGlow | null {
  if (cachedSymbol?.halo?.style !== "soft") return null;
  const { soft } = cachedSymbol.halo;
  if (cachedSymbol.kind === "custom") {
    const { customSymbol, size } = cachedSymbol;
    const layout = customSymbolGlowLayout(size, customSymbol.anchor, soft);
    const svg = getCustomSymbolDataUri(customSymbol.src).then(
      (href) => href && customSymbolGlowSvg(href, size, layout, soft),
    );
    return { width: layout.width, height: layout.height, svg };
  }
  const { sidc, options } = getMilSymbolArgs("", cachedSymbol);
  const padding = softHaloPadding(Number(options.size) || 100, soft);
  const symbol = symbolGenerator(sidc, { ...options, padding });
  const { width, height } = symbol.getSize();
  const svg = softGlowSvg(symbol.asSVG(), width, height, soft);
  return { width, height, svg: Promise.resolve(svg) };
}

// An SVG rasterized from an image load fetches nothing, so a custom symbol's image
// goes into the glow as a data URI. Null if it fails to load or taints the canvas.
// Each image is fetched and encoded once, however many glows it casts.
const customSymbolDataUris = new Map<string, Promise<string | null>>();

function getCustomSymbolDataUri(src: string): Promise<string | null> {
  if (src.startsWith("data:")) return Promise.resolve(src);
  let dataUri = customSymbolDataUris.get(src);
  if (!dataUri) {
    dataUri = loadCustomSymbolImage(src).then((image) => {
      const canvas = document.createElement("canvas");
      canvas.width = image?.naturalWidth || image?.width || 0;
      canvas.height = image?.naturalHeight || image?.height || 0;
      const ctx = canvas.getContext("2d");
      if (!image || !ctx || !canvas.width || !canvas.height) return null;
      ctx.drawImage(image, 0, 0);
      try {
        return canvas.toDataURL("image/png");
      } catch {
        return null;
      }
    });
    customSymbolDataUris.set(src, dataUri);
  }
  return dataUri;
}

// A glow is a blur, which looks the same at a low resolution. Each tile copies its
// units' images into its icon atlas, and a glow image is several times the symbol's
// size, so on high-DPI screens full resolution glows slow playback (38 fps against
// 60 in the Northern Storm demo), mostly re-tiling the moving units.
const SOFT_GLOW_PIXEL_RATIO = 1;

// The glow is an SVG filter, which only an image load can rasterize. A transparent
// stand-in of its final size goes in at once, so MapLibre never misses the image, and
// the glow replaces it when loaded.
function addSoftGlowImage(id: string, glow: SoftGlow) {
  const placeholder = new ImageData(Math.ceil(glow.width), Math.ceil(glow.height));
  mlMap.addImage(id, placeholder, { pixelRatio: SOFT_GLOW_PIXEL_RATIO });
  usedImageIds.add(id);
  void rasterizeSoftGlow(glow, SOFT_GLOW_PIXEL_RATIO).then((data) => {
    // Pruned, or the style reloaded, while it loaded.
    if (!data || !usedImageIds.has(id) || !mlMap.hasImage(id)) return;
    mlMap.updateImage(id, data);
  });
}

async function rasterizeSoftGlow(
  { svg, width, height }: SoftGlow,
  pixelRatio: number,
): Promise<ImageData | null> {
  const source = await svg;
  return source ? rasterizeSvg(source, width, height, pixelRatio) : null;
}

function buildMilSymbolImageData(
  imageId: string,
  cachedSymbol: SymbolCacheEntry | undefined,
  pixelRatio: number,
): ImageData | null {
  const { sidc, options } = getMilSymbolArgs(imageId, cachedSymbol);
  // Cropped to the symbol rather than padded to center its anchor: every map tile
  // copies the images of its units into an icon atlas, and playback rebuilds the
  // atlases of moving units on every tick. `getUnitIconOffset` places the anchor.
  const canvas = symbolGenerator(sidc, options).asCanvas(pixelRatio);
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return null;
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function getMilSymbolMetrics(imageId: string, cachedSymbol: MilSymbolCacheEntry) {
  let metrics = milSymbolMetrics.get(imageId);
  if (!metrics) {
    const { sidc, options } = getMilSymbolArgs(imageId, cachedSymbol);
    const symbol = symbolGenerator(sidc, options);
    const { width, height } = symbol.getSize();
    const anchor = symbol.getAnchor();
    metrics = {
      iconOffset: [width / 2 - anchor.x, height / 2 - anchor.y],
      bottom: height - anchor.y,
    };
    milSymbolMetrics.set(imageId, metrics);
  }
  return metrics;
}

function getUnitIconOffset(imageId: string, cachedSymbol: SymbolCacheEntry) {
  if (cachedSymbol.kind === "custom") return [0, 0];
  return getMilSymbolMetrics(imageId, cachedSymbol).iconOffset;
}

// Re-rasterize any programmatic symbol (milsymbol or custom) at an arbitrary
// pixel ratio for the image export, so supersampled exports get crisp icons
// instead of upscaled copies of the on-screen bitmap.
async function buildSymbolImageData(
  imageId: string,
  pixelRatio: number,
): Promise<ImageData | null> {
  const cachedSymbol = symbolCache.get(getSymbolCode(imageId));
  if (imageId.startsWith(GLOW_IMAGE_PREFIX)) {
    const glow = getSoftGlow(cachedSymbol);
    return glow ? rasterizeSoftGlow(glow, pixelRatio) : null;
  }
  if (cachedSymbol?.kind === "custom") {
    return buildCustomSymbolImageData(imageId, cachedSymbol, pixelRatio);
  }
  return buildMilSymbolImageData(imageId, cachedSymbol, pixelRatio);
}

function resolveMissingStyleImage(id: string) {
  if (usedImageIds.has(id) || mlMap.hasImage(id)) return;

  const cachedSymbol = symbolCache.get(getSymbolCode(id));
  // A request from a layout that started before its symbol was pruned. Adding a
  // placeholder would stick to the key once the symbol is in use again, so leave the
  // image out. MapLibre asks again when a later layout uses it.
  if (!cachedSymbol) return;
  if (id.startsWith(GLOW_IMAGE_PREFIX)) {
    const glow = getSoftGlow(cachedSymbol);
    if (glow) addSoftGlowImage(id, glow);
    return;
  }
  if (cachedSymbol.kind === "custom") {
    createCustomSymbolImage(id, cachedSymbol);
    return;
  }

  const pixelRatio = getSpritePixelRatio();
  const data = buildMilSymbolImageData(id, cachedSymbol, pixelRatio);
  if (data) {
    mlMap.addImage(id, data, { pixelRatio });
    usedImageIds.add(id);
    // Only the symbol itself is clickable, not its text amplifiers.
    const { sidc, options } = getMilSymbolArgs(id, cachedSymbol);
    setUnitHitBox(mlMap, id, getMilSymbolHitBox(sidc, options));
  }
}

function onStyleLoad() {
  usedImageIds.clear();
  clearUnitHitBoxes(mlMap);
  setupMapLayers();
  addUnits({ initial: shouldCenterOnNextStyleLoad });
  drawRangeRings();
  drawHistory();
  engineRef.value?.layers.refreshScenarioFeatureLayers({
    doClearCache: false,
    filterVisible: !doNotFilterLayers.value,
  });
  shouldCenterOnNextStyleLoad = false;
}

useMaplibreDayNightTerminator(engineRef, activeScenario);

const unregisterMissingStyleImageResolver = registerMissingStyleImageResolver(
  mlMap,
  resolveMissingStyleImage,
);
mlMap.on("style.load", onStyleLoad);
onStyleLoad();

// Let the image export re-rasterize symbols at its render scale (see
// symbolImageRegistry) so supersampled exports keep crisp icons.
registerSymbolImageSource(mlMap, {
  usedImageIds: () => usedImageIds,
  renderImage: async (id, pixelRatio) => {
    const data = await buildSymbolImageData(id, pixelRatio);
    return data ? { data, pixelRatio } : null;
  },
});
onUnmounted(() => unregisterSymbolImageSource(mlMap));

// A touch device, or an explicit touch-driven event, gets the wider tolerance.
// `originalEvent` is absent on the native MouseEvent passed by shift-click.
function getHitTolerance(e?: MapMouseEvent | MapTouchEvent | MouseEvent): number {
  const originalType =
    e && "originalEvent" in e
      ? e.originalEvent?.type
      : (e as MouseEvent | undefined)?.type;
  const isTouch =
    (originalType?.startsWith("touch") ?? false) ||
    (coarsePointerQuery?.matches ?? false);
  return isTouch ? TOUCH_HIT_TOLERANCE_PX : MOUSE_HIT_TOLERANCE_PX;
}

/** The four layer families this query is about. Also the shape of the `layers` filter. */
function isInteractiveLayerId(layerId: string): boolean {
  return (
    isUnitLayerId(layerId) ||
    UNIT_HISTORY_LAYER_IDS.includes(layerId) ||
    isMapLibreKmlRenderedLayerId(layerId) ||
    isManagedScenarioFeatureLayerId(layerId)
  );
}

/**
 * Read off the live style on every query rather than cached: scenario feature layers,
 * KML layers and unit layers all come and go, and a basemap swap rebuilds the whole
 * style. Filtering a few hundred strings is nothing beside the query it scopes.
 */
function interactiveLayerIds(): string[] {
  return mlMap.getLayersOrder().filter(isInteractiveLayerId);
}

function collectInteractiveFeatures(
  point: PointLike,
  tolerance = 0,
): MapGeoJSONFeature[] {
  const [x, y] = pointToXY(point);
  const geometry: PointLike | [PointLike, PointLike] =
    tolerance > 0
      ? [
          [x - tolerance, y - tolerance],
          [x + tolerance, y + tolerance],
        ]
      : point;
  const unitHits: MapGeoJSONFeature[] = [];
  const otherHits: MapGeoJSONFeature[] = [];
  // Scoped to the layers whose hits are kept. Unscoped, MapLibre evaluates every layer
  // in the style — the whole tactical-draw stack and the basemap included — on every
  // mouse move, only for the loop below to throw the results away. It also made the
  // adapter's per-feature style expressions warn (`Expected value to be of type
  // object, but found string instead`) from a hover, which is how this was noticed.
  for (const feature of mlMap.queryRenderedFeatures(geometry, {
    layers: interactiveLayerIds(),
  })) {
    const layerId = feature.layer.id;
    if (isUnitLayerId(layerId)) {
      unitHits.push(feature);
    } else {
      otherHits.push(feature);
    }
  }
  // Units must take precedence over reference layers (KML) even when those
  // layers happen to render above the unit symbols.
  return rankUnitHits(mlMap, unitHits, point, tolerance).concat(otherHits);
}

function queryInteractiveFeatures(
  point: PointLike,
  tolerance: number = MOUSE_HIT_TOLERANCE_PX,
) {
  // Prefer whatever sits directly under the pointer. Because unit precedence
  // promotes any unit ahead of other features, widening to the tolerance box
  // up front would let a unit up to `tolerance` px away swallow a click aimed
  // squarely at a feature/KML line. So we probe the exact point first and only
  // expand to the buffered box when nothing is directly under the pointer,
  // which is what makes thin features easier to grab.
  const exactHits = collectInteractiveFeatures(point);
  if (exactHits.length || tolerance <= 0) return exactHits;
  return collectInteractiveFeatures(point, tolerance);
}

function updateHoveredScenarioFeatures(
  renderedFeatures: MapGeoJSONFeature[],
  e: MapMouseEvent,
) {
  if (!hoverEnabled.value) {
    clearHoveredFeatures();
    return;
  }

  // A single feature can be returned more than once when its geometry is split
  // across tile boundaries (especially via the buffered hit-test box), so dedupe
  // by id to avoid highlighting the same feature multiple times.
  const seenIds = new Set<string>();
  const features = renderedFeatures
    .filter((feature) => isManagedScenarioFeatureLayerId(feature.layer.id))
    .flatMap((feature) => {
      const featureId = getFeatureIdFromRenderedFeature(feature);
      if (!featureId || seenIds.has(featureId)) return [];
      seenIds.add(featureId);
      return [
        {
          getId: () => featureId,
        } satisfies HoverFeatureLike,
      ];
    });

  setHoveredFeatures(features, [e.point.x, e.point.y]);
}

function getMovableUnitIds(clickedUnitId: string | undefined): string[] {
  if (!clickedUnitId || unitActions.isUnitLocked(clickedUnitId)) return [];

  const candidateIds = selectedUnitIds.value.has(clickedUnitId)
    ? [...selectedUnitIds.value]
    : [clickedUnitId];

  return candidateIds.filter((unitId) => {
    const unit = getUnitById(unitId);
    return !!unit?._state?.location && !unitActions.isUnitLocked(unitId);
  });
}

function suspendMapDragInteractions() {
  const dragPanEnabled = mlMap.dragPan.isEnabled();
  const touchZoomRotateEnabled = mlMap.touchZoomRotate.isEnabled();

  if (dragPanEnabled) mlMap.dragPan.disable();
  if (touchZoomRotateEnabled) mlMap.touchZoomRotate.disable();

  return {
    dragPanEnabled,
    touchZoomRotateEnabled,
  };
}

function restoreMapDragInteractions(interactions: {
  dragPanEnabled: boolean;
  touchZoomRotateEnabled: boolean;
}) {
  if (interactions.dragPanEnabled && !mlMap.dragPan.isEnabled()) {
    mlMap.dragPan.enable();
  }
  if (interactions.touchZoomRotateEnabled && !mlMap.touchZoomRotate.isEnabled()) {
    mlMap.touchZoomRotate.enable();
  }
}

function getEventPixel(e: MouseEvent): [number, number] {
  const rect = mlMap.getCanvas().getBoundingClientRect();
  return [e.clientX - rect.left, e.clientY - rect.top];
}

/**
 * A pixel tactical-draw owns, and the control measure it resolves to (if any).
 *
 * `undefined` means tactical-draw does not own the pixel and the plain-feature
 * selection branches should proceed. A returned object means it does own it and no
 * plain *feature* may be selected from that click, even when no control measure
 * resolves: control measures render in their own stack above every plain shape, so
 * topmost wins on selection. The accepted consequence (ADR-0006) is that **a plain
 * shape** lying under a control-measure fill is unclickable until stage two unifies
 * the renderers. This is deliberate; it is not fixed by merging the two hit tests.
 *
 * **Units are not part of that trade.** ADR-0006 scopes the short-circuit to "the
 * plain-feature query", and this map has a standing rule (see
 * `collectInteractiveFeatures`) that units outrank everything drawn over them. An
 * area graphic covering a formation must not swallow every click on the units inside
 * it, so callers resolve a unit hit *first* and only consult this when there is none.
 */
interface ControlMeasurePick {
  featureId?: FeatureId;
  layerId?: FeatureId;
}

/**
 * Ask the tactical-draw surface whether it owns a pixel.
 *
 * Uses the library's synchronous `ownsInteractionAt` rather than its `onGraphicPick`
 * notification, because a short-circuit has to be answerable *inside* our own click
 * handler and must not depend on listener ordering between the two pipelines.
 * Returns `undefined` until the tactical-draw surface is ready.
 */
function pickControlMeasureAt(
  pixel: [number, number],
  originalEvent?: unknown,
): ControlMeasurePick | undefined {
  const hit = tacticalDrawHitAt(pixel, originalEvent);
  // A point symbol is only geometry at its anchor; test its drawn footprint too, and
  // let it win over a committed graphic it is drawn above. Handles and edit previews
  // sit over every committed graphic, so they keep priority.
  const footprintId =
    !hit || hit.layer === "graphics"
      ? engineRef.value?.draw?.pointSymbolAt(pixel, { above: hit?.measureId })
      : null;
  const graphicId = footprintId ?? hit?.measureId;
  if (!hit && graphicId === undefined) return undefined;
  if (graphicId === undefined) return {};
  const { layerItem, layer } = activeScenario.geo.getLayerItemById(graphicId);
  if (!layerItem) return {};
  return { featureId: layerItem.id, layerId: layer?.id };
}

/**
 * Whether a press lands on an open edit's handles. An active edit handle owns modifier
 * presses before the map-level chords: tactical-draw reads Ctrl/⌘ (modifier drag),
 * Alt (delete a vertex, reset a grip) and Shift (constrain) off the same press.
 */
function isEditHandlePress(e: MouseEvent): boolean {
  return tacticalDrawHitAt(getEventPixel(e), e)?.layer === "handles";
}

function tacticalDrawHitAt(
  pixel: [number, number],
  originalEvent?: unknown,
  tolerance?: number,
) {
  const draw = engineRef.value?.draw;
  if (!draw) return null;
  return draw.ownsInteractionAt(
    pixel,
    tolerance === undefined ? { originalEvent } : { tolerance, originalEvent },
  );
}

type ShiftClickTarget =
  | { kind: "unit"; id: string }
  // `FeatureId`, not `string`: a control measure carries the layer item's own id
  // straight from the store, and the flat `selectedFeatureIds` set matches on identity.
  | { kind: "feature"; id: FeatureId };

// MapLibre's built-in box-zoom handler intercepts shift+mousedown, which prevents
// the synthetic `click` event additive selection would otherwise rely on. So both
// unit and feature shift-click selection are driven from the native mousedown
// instead (see onNativeCanvasMouseDown).
function getShiftClickTarget(e: MouseEvent): ShiftClickTarget | undefined {
  if (!e.shiftKey) return;
  if (e.button !== 0) return;
  if (routingStore.active) return;
  if (moveUnitEnabled.value) return;

  const pixel = getEventPixel(e);
  const topHit = queryInteractiveFeatures(pixel, getHitTolerance(e))[0];

  // Units first, exactly as onMapClick does: `collectInteractiveFeatures` promotes
  // any unit hit to the front, so a unit top hit means a unit is under the pointer.
  if (topHit && isUnitLayerId(topHit.layer.id)) {
    if (!unitSelectEnabled.value) return;
    const unitId = topHit.properties?.id;
    return unitId ? { kind: "unit", id: unitId } : undefined;
  }

  // Then control measures, ahead of the plain-feature branch — otherwise
  // shift-clicking a control measure would toggle whatever plain shape lies under it.
  const controlMeasure = pickControlMeasureAt(pixel, e);
  if (controlMeasure) {
    if (!featureSelectEnabled.value) return;
    return controlMeasure.featureId !== undefined
      ? { kind: "feature", id: controlMeasure.featureId }
      : undefined;
  }

  if (!topHit) return;

  if (isManagedScenarioFeatureLayerId(topHit.layer.id)) {
    if (!featureSelectEnabled.value) return;
    const featureId = getFeatureIdFromRenderedFeature(topHit);
    return featureId ? { kind: "feature", id: featureId } : undefined;
  }
}

function queueSuppressNextNativeClickReset() {
  if (suppressNextNativeClickTimer !== undefined) {
    window.clearTimeout(suppressNextNativeClickTimer);
  }
  suppressNextNativeClickTimer = window.setTimeout(() => {
    clearSuppressNextNativeClick();
  }, 0);
}

function clearSuppressNextNativeClick() {
  suppressNextNativeClick = false;
  if (suppressNextNativeClickTimer !== undefined) {
    window.clearTimeout(suppressNextNativeClickTimer);
    suppressNextNativeClickTimer = undefined;
  }
  window.removeEventListener("mouseup", queueSuppressNextNativeClickReset, true);
  window.removeEventListener("blur", clearSuppressNextNativeClick, true);
}

function onNativeCanvasClick(e: MouseEvent) {
  if (!suppressNextNativeClick) return;
  clearSuppressNextNativeClick();
  e.preventDefault();
  e.stopPropagation();
}

/**
 * Shift + drag on an edit handle is tactical-draw's angle constraint. MapLibre's
 * box zoom also starts on Shift + press, and the adapter only holds drag-pan and
 * drag-rotate during a handle drag, so hold box zoom until the press ends.
 */
function holdBoxZoomForPress() {
  if (!mlMap.boxZoom?.isEnabled()) return;
  mlMap.boxZoom.disable();
  const release = () => {
    window.removeEventListener("mouseup", release, true);
    window.removeEventListener("blur", release, true);
    mlMap.boxZoom.enable();
  };
  window.addEventListener("mouseup", release, true);
  window.addEventListener("blur", release, true);
}

/**
 * Whether a press lands on the body of an arrow under edit that has flows. A Shift-click
 * there extends the flow selection, which the engine reads from the click: box zoom
 * would swallow that click, and toggling the item would end the edit being extended.
 */
function isEditedFlowsPress(e: MouseEvent): boolean {
  const editedId = scenarioDraw?.controlMeasureEditFeatureId.value;
  if (editedId == null || scenarioDraw?.controlMeasureSelectedPart.value === undefined) {
    return false;
  }
  return pickControlMeasureAt(getEventPixel(e), e)?.featureId === editedId;
}

function onNativeCanvasMouseDown(e: MouseEvent) {
  if (e.shiftKey && e.button === 0 && (isEditHandlePress(e) || isEditedFlowsPress(e))) {
    holdBoxZoomForPress();
    return;
  }
  // Another interaction (e.g. an export-area box draw) owns selection; the
  // shift-click additive path must defer to it just like onMapClick does.
  if (selectionSuppressed.value) return;
  const target = getShiftClickTarget(e);
  if (!target) return;

  if (target.kind === "unit") {
    toggleUnitSelection(target.id);
  } else {
    toggleFeatureSelection(target.id);
  }
  suppressNextNativeClick = true;
  window.addEventListener(
    "mouseup",
    queueSuppressNextNativeClickReset,
    NATIVE_CAPTURE_ONCE_OPTIONS,
  );
  window.addEventListener(
    "blur",
    clearSuppressNextNativeClick,
    NATIVE_CAPTURE_ONCE_OPTIONS,
  );
  e.preventDefault();
  e.stopPropagation();
}

function onMapClick(e: MapMouseEvent) {
  // Another interaction (e.g. an export-area box draw) owns the clicks; don't
  // select underneath it.
  if (selectionSuppressed.value) return;
  if (routingStore.active) return;
  if (!moveUnitEnabled.value && handleHistoryMapClick(e)) return;
  const additive = e.originalEvent.shiftKey;

  const topHit = queryInteractiveFeatures(e.point, getHitTolerance(e))[0];
  const selectionEnabled = unitSelectEnabled.value || featureSelectEnabled.value;

  // Units outrank everything drawn over them, including the tactical-draw stack:
  // `collectInteractiveFeatures` promotes any unit hit to the front, so a unit top
  // hit means a unit is under the pointer. ADR-0006 scopes the control-measure
  // short-circuit to the *plain-feature* query; an area graphic covering a formation
  // must not make its units unselectable.
  if (topHit && isUnitLayerId(topHit.layer.id)) {
    // Move mode handles unit clicks on drag end.
    if (moveUnitEnabled.value || !unitSelectEnabled.value) return;
    const unitId = topHit.properties?.id;
    if (!unitId) return;
    if (additive) return;
    onUnitSelectHook.trigger({
      unitId,
      options: { noZoom: true, revealInOrbat: false },
    });
    return;
  }

  // Then control measures, ahead of every plain-feature branch: they render in a
  // separate tactical-draw stack above the plain scenario feature source, so a hit
  // test that consulted both would have no honest way to order them.
  const controlMeasure = pickControlMeasureAt([e.point.x, e.point.y], e.originalEvent);
  // A press can change what lies under the pointer before its click arrives:
  // Alt-clicking a vertex deletes it, and on a thin line the click then lands on
  // empty map. The engine reports that the edit kept the click.
  if (!controlMeasure && engineRef.value?.draw?.consumedPointerCycle()) return;
  if (controlMeasure) {
    if (!featureSelectEnabled.value) return;
    // Additive selection is owned by the native mousedown path (box-zoom eats the
    // synthetic click), exactly as for plain features.
    if (additive) return;
    if (controlMeasure.featureId === undefined) return;
    if (
      selectedFeatureIds.value.size === 1 &&
      selectedFeatureIds.value.has(controlMeasure.featureId)
    ) {
      scenarioDraw?.startControlMeasureEdit(controlMeasure.featureId);
      return;
    }
    onFeatureSelectHook.trigger({
      featureId: controlMeasure.featureId,
      layerId: controlMeasure.layerId,
      options: { noZoom: true },
    });
    return;
  }

  if (!topHit) {
    if (!additive && selectionEnabled) clearSelectedItems();
    return;
  }
  // Move mode leaves reference and plain features alone.
  if (moveUnitEnabled.value) return;
  if (isMapLibreKmlRenderedLayerId(topHit.layer.id)) {
    activeReferenceFeature.value = toReferenceFeatureSelection(topHit);
    return;
  }
  if (!featureSelectEnabled.value) return;
  const featureId = getFeatureIdFromRenderedFeature(topHit);
  const layerId = getLayerIdFromRenderedFeature(topHit);
  if (!(featureId && layerId)) return;
  // Additive (shift) feature selection is handled by the native mousedown path
  // (onNativeCanvasMouseDown); the synthetic click must not toggle it again.
  if (additive) return;
  onFeatureSelectHook.trigger({ featureId, layerId, options: { noZoom: true } });
}

function onMapMouseMove(e: MapMouseEvent) {
  // Drawing, box selection, and other map interactions acquire the shared selection
  // suppression token while they own pointer input. Their mousemove handlers also own
  // the cursor, so the general hover path must not overwrite (for example) a drawing
  // crosshair with a feature pointer immediately after the tool is armed.
  if (selectionSuppressed.value) {
    clearHoveredFeatures();
    return;
  }
  if (rotateInteraction.isRotating.value) {
    clearHoveredFeatures();
    return;
  }
  if (unitDragState) {
    clearHoveredFeatures();
    scheduleDragPreview([e.lngLat.lng, e.lngLat.lat]);
    mlMap.getCanvas().style.cursor = "grabbing";
    return;
  }
  if (rotateUnitEnabled.value) {
    clearHoveredFeatures();
    if (!unitSelectEnabled.value) return;
    const topHit = queryInteractiveFeatures(e.point, getHitTolerance(e))[0];
    const rotatableUnitIds = isUnitLayerId(topHit?.layer.id)
      ? rotateInteraction.getRotatableUnitIds(topHit.properties?.id)
      : [];
    mlMap.getCanvas().style.cursor = rotatableUnitIds.length ? "grab" : "";
    return;
  }
  if (moveUnitEnabled.value && recordingStore.isRecordingLocation) {
    clearHoveredFeatures();
    if (!unitSelectEnabled.value) return;
    const topHit = queryInteractiveFeatures(e.point, getHitTolerance(e))[0];
    const movableUnitIds = isUnitLayerId(topHit?.layer.id)
      ? getMovableUnitIds(topHit.properties?.id)
      : [];
    mlMap.getCanvas().style.cursor = movableUnitIds.length ? "move" : "";
    return;
  }
  if (!hoverEnabled.value) {
    clearHoveredFeatures();
    mlMap.getCanvas().style.cursor = "crosshair";
    return;
  }
  const features = queryInteractiveFeatures(e.point, HOVER_HIT_TOLERANCE_PX);
  const topHit = features[0];

  // Units keep their standing priority over everything drawn above them. Otherwise
  // tactical-draw owns the hover before a plain feature underneath, matching the click
  // path's topmost semantics without querying its internal MapLibre layers directly.
  const tacticalHit =
    topHit && isUnitLayerId(topHit.layer.id)
      ? null
      : tacticalDrawHitAt(
          [e.point.x, e.point.y],
          e.originalEvent,
          HOVER_HIT_TOLERANCE_PX,
        );
  if (tacticalHit) {
    mlMap.getCanvas().style.cursor = tacticalHit.layer === "handles" ? "grab" : "pointer";
    // A control measure renders above the plain-feature stack, so do not show the
    // tooltip/highlight of an ordinary feature hidden underneath it.
    updateHoveredScenarioFeatures([], e);
    return;
  }
  mlMap.getCanvas().style.cursor = features.length ? "pointer" : "";
  updateHoveredScenarioFeatures(features, e);
}

function onMapMouseLeave() {
  clearHoveredFeatures();
}

function onMapTouchMove(e: MapTouchEvent) {
  if (rotateInteraction.isRotating.value) return;
  if (!unitDragState) return;
  scheduleDragPreview([e.lngLat.lng, e.lngLat.lat]);
}

function onUnitDragStart(e: MapMouseEvent | MapTouchEvent) {
  if (!moveUnitEnabled.value || !recordingStore.isRecordingLocation) return;
  if (!unitSelectEnabled.value) return;

  const topHit = queryInteractiveFeatures(e.point, getHitTolerance(e))[0];
  if (!topHit || !isUnitLayerId(topHit.layer.id)) return;

  const clickedUnitId = topHit.properties?.id;
  const movableUnitIds = getMovableUnitIds(clickedUnitId);
  if (!movableUnitIds.length) return;
  const startPositions = new Map<string, Position>(
    movableUnitIds.flatMap((unitId) => {
      const location = getUnitById(unitId)?._state?.location;
      return location ? [[unitId, location]] : [];
    }),
  );
  if (!startPositions.size) return;

  unitDragState = {
    clickedUnitId,
    additive: Boolean(e.originalEvent.shiftKey),
    startPointer: [e.lngLat.lng, e.lngLat.lat],
    startPositions,
    interactions: suspendMapDragInteractions(),
    moved: false,
  };
  e.preventDefault();
  e.originalEvent.preventDefault();
  e.originalEvent.stopPropagation();
  mlMap.getCanvas().style.cursor = "grabbing";
}

function scheduleDragPreview(pointer: Position) {
  if (!unitDragState) return;
  unitDragState.pendingPointer = pointer;
  if (unitDragState.previewFrame !== undefined) return;
  unitDragState.previewFrame = requestAnimationFrame(() => {
    if (!unitDragState?.pendingPointer) return;
    const latest = unitDragState.pendingPointer;
    unitDragState.previewFrame = undefined;
    unitDragState.pendingPointer = undefined;
    previewDraggedUnits(latest);
  });
}

function previewDraggedUnits(pointer: Position) {
  if (!unitDragState) return;
  const dx = pointer[0] - unitDragState.startPointer[0];
  const dy = pointer[1] - unitDragState.startPointer[1];
  const positionOverrides = new Map<string, Position>();
  unitDragState.startPositions.forEach((position, unitId) => {
    positionOverrides.set(unitId, [position[0] + dx, position[1] + dy]);
  });
  unitDragState.moved = true;
  addUnits({ positionOverrides });
}

function onUnitDragEnd(e: MapMouseEvent | MapTouchEvent) {
  if (!unitDragState) return;
  const dragState = unitDragState;
  unitDragState = null;
  if (dragState.previewFrame !== undefined) cancelAnimationFrame(dragState.previewFrame);
  // A pointer move still waiting for its frame counts as a move.
  if (dragState.pendingPointer) dragState.moved = true;
  restoreMapDragInteractions(dragState.interactions);
  mlMap.getCanvas().style.cursor = "";

  if (!dragState.moved) {
    addUnits();
    if (dragState.additive) {
      toggleUnitSelection(dragState.clickedUnitId);
    } else {
      onUnitSelectHook.trigger({
        unitId: dragState.clickedUnitId,
        options: { noZoom: true, revealInOrbat: false },
      });
    }
    return;
  }

  const dx = e.lngLat.lng - dragState.startPointer[0];
  const dy = e.lngLat.lat - dragState.startPointer[1];
  const commitMove = () => {
    dragState.startPositions.forEach((position, unitId) => {
      activeScenario.geo.addUnitPosition(unitId, [position[0] + dx, position[1] + dy]);
    });
  };
  if (activeScenario.store.groupUpdate) {
    activeScenario.store.groupUpdate(commitMove);
  } else {
    commitMove();
  }
}

mlMap.on("click", onMapClick);
mlMap
  .getCanvasContainer()
  .addEventListener("mousedown", onNativeCanvasMouseDown, NATIVE_CAPTURE_OPTIONS);
mlMap
  .getCanvasContainer()
  .addEventListener("click", onNativeCanvasClick, NATIVE_CAPTURE_OPTIONS);
mlMap.on("mousedown", onUnitDragStart);
mlMap.on("touchstart", onUnitDragStart);
mlMap.on("mousemove", onMapMouseMove);
mlMap.on("mouseleave" as never, onMapMouseLeave);
mlMap.on("touchmove", onMapTouchMove);
mlMap.on("mouseup", onUnitDragEnd);
mlMap.on("touchend", onUnitDragEnd);
mlMap.on("touchcancel", onUnitDragEnd);
mlMap.on("sourcedata", onUnitSourceData);

if (activeScenario.store.state.id === "demo-falklands82") {
  // activeScenario.time.setCurrentTime(+new Date("1982-05-21T12:00:00-04:00"));
}

watch(
  [
    () => activeScenario.store.state.currentTime,
    () => activeScenario.store.state.unitStateCounter,
    () => activeScenario.geo.everyVisibleUnit.value.length,
  ],
  ([, unitStateCounter, visibleCount], previous) => {
    const onlyTimeChanged =
      previous !== undefined &&
      unitStateCounter === previous[1] &&
      visibleCount === previous[2];
    addUnits({ reuseFeatures: onlyTimeChanged });
    drawRangeRings();
  },
  { immediate: true },
);

watch(
  () => activeScenario.store.state.rangeRingStateCounter,
  () => drawRangeRings(),
);

watch(selectedUnitIds, () => addUnits(), { deep: true });

watch(
  [
    () => mapSettings.mapUnitLabelBelow,
    () => mapSettings.mapIconSize,
    () => mapSettings.mapSizeUnitsByEchelon,
    () => mapSettings.mapEchelonSizeRatios,
    () => mapSettings.mapCustomIconScale,
    () => symbolSettings.symbolOptions,
    () => mapSettings.mapWrapUnitLabels,
    () => mapSettings.mapWrapLabelWidth,
    () => mapSettings.mapUnitHaloStyle,
    () => mapSettings.mapSoftHalo,
    () => mapSettings.mapHardHalo,
  ],
  () => addUnits(),
);

// The label offset is in ems, so the features need rebuilding along with the layers.
watch(
  () => mapSettings.mapLabelSize,
  () => {
    applyUnitLabelSize();
    addUnits();
  },
);

watch(mapLibreUnitRotationMode, () => {
  applyUnitLayerRotationAlignment();
});

watch(
  [() => activeScenario.store.state.featureStateCounter, doNotFilterLayers],
  () => {
    engineRef.value?.layers.refreshScenarioFeatureLayers({
      doClearCache: false,
      filterVisible: !doNotFilterLayers.value,
    });
  },
  { immediate: true },
);

watch(
  () => [...selectedFeatureIds.value],
  () => {
    engineRef.value?.layers.refreshScenarioFeatureLayers({
      doClearCache: false,
      filterVisible: !doNotFilterLayers.value,
    });
  },
);

onScenarioActionHook.on(async ({ action }) => {
  if (action !== "exportToImage") return;
  // The image export now lives in the sidebar's Tools tab; open it and ask the
  // panel to expand the export form directly. Mobile renders the same tools in
  // the bottom panel, which is controlled separately from the desktop sidebar.
  uiStore.showLeftPanel = true;
  uiStore.mobilePanelOpen = true;
  uiStore.activeTabIndex = TAB_TOOLS;
  uiStore.requestExportTool = true;
});

function addUnits({
  initial = false,
  positionOverrides,
  rotationOverrides,
  reuseFeatures = false,
}: {
  initial?: boolean;
  positionOverrides?: ReadonlyMap<string, Position>;
  rotationOverrides?: ReadonlyMap<string, number>;
  reuseFeatures?: boolean;
} = {}) {
  const source = mlMap.getSource(UNIT_SOURCE_ID) as GeoJSONSource;
  const movingSource = mlMap.getSource(MOVING_UNIT_SOURCE_ID) as GeoJSONSource;
  if (!source || !movingSource) return;

  const visibleUnits = activeScenario.geo.everyVisibleUnit.value;
  const staticUnits = {
    features: [] as Feature[],
    groups: new Map<string, UnitVisibilityGroup>(),
  };
  const movingUnits = {
    features: [] as Feature[],
    groups: new Map<string, UnitVisibilityGroup>(),
  };
  const activeImageIds = new Set<string>();

  const generation = `${activeScenario.store.getMutationCount()}:${activeScenario.store.state.hierarchyProjectionBucket}`;
  // A drag or rotate preview only changes the units it overrides, so every other unit
  // keeps its cached feature and the static source does not change between previews.
  const hasOverrides = Boolean(positionOverrides?.size || rotationOverrides?.size);
  if (!(reuseFeatures || hasOverrides) || generation !== unitFeatureCacheGeneration) {
    unitFeatureCache.clear();
    unitFeatureCacheGeneration = generation;
  }
  for (const unit of visibleUnits) {
    const state = toRaw(unit._state);
    const isOverridden =
      positionOverrides?.has(unit.id) || rotationOverrides?.has(unit.id) || false;
    let cached = isOverridden ? undefined : unitFeatureCache.get(unit.id);
    if (!cached || cached.state !== state) {
      cached = {
        state,
        ...buildUnitFeature(unit, positionOverrides, rotationOverrides),
      };
      // Previewed features are short-lived and must not outlast the preview.
      if (!isOverridden) unitFeatureCache.set(unit.id, cached);
    }
    const { feature, imageId, visibilityGroup } = cached;
    // Previewed units get the moving source too, so each preview only re-tiles them.
    const bucket =
      isOverridden || (playback.timeAnimating && unit._state?.type === "interpolated")
        ? movingUnits
        : staticUnits;
    bucket.features.push(feature);
    bucket.groups.set(visibilityGroup.id, visibilityGroup);
    activeImageIds.add(imageId);
    const glowKey = feature.properties?.glowKey;
    if (typeof glowKey === "string") activeImageIds.add(glowKey);
  }
  syncUnitLayers(staticUnits.groups.values(), movingUnits.groups.values());
  if (initial) {
    const bbox = activeScenario.store.state.boundingBox;
    if (bbox && bbox.length === 4) {
      mlMap.fitBounds(bbox as [number, number, number, number], {
        padding: 20,
        duration: 0,
        maxZoom: 16,
      });
    } else if (visibleUnits.length > 0) {
      const center = centerOfMass(
        featureCollection([...staticUnits.features, ...movingUnits.features]),
      );
      mlMap.setCenter(center.geometry.coordinates as [number, number]);
    }
  }
  const staticChanged = setUnitSourceData(UNIT_SOURCE_ID, source, staticUnits.features);
  setMovingUnitData(movingSource, movingUnits.features, staticChanged);
  pruneSymbolImages(activeImageIds);
}

function setMovingUnitData(
  movingSource: GeoJSONSource,
  features: Feature[],
  staticChanged: boolean,
) {
  const movingIds = new Set(features.map((feature) => feature.properties?.id));
  const shown = lastUnitData.get(MOVING_UNIT_SOURCE_ID)?.features ?? [];
  if (staticChanged) {
    const leaving = shown.filter((feature) => !movingIds.has(feature.properties?.id));
    if (leaving.length) {
      handoffFeatures = leaving;
      handoffWait = "content";
      clearTimeout(handoffTimeout);
      handoffTimeout = setTimeout(finishMovingUnitHandoff, HANDOFF_TIMEOUT_MS);
    }
  }
  movingUnitFeatures = features;
  const kept = handoffFeatures.filter(
    (feature) => !movingIds.has(feature.properties?.id),
  );
  setUnitSourceData(
    MOVING_UNIT_SOURCE_ID,
    movingSource,
    kept.length ? [...features, ...kept] : features,
  );
}

function finishMovingUnitHandoff() {
  clearTimeout(handoffTimeout);
  handoffTimeout = undefined;
  handoffWait = undefined;
  if (!handoffFeatures.length) return;
  handoffFeatures = [];
  const movingSource = mlMap.getSource(MOVING_UNIT_SOURCE_ID) as
    GeoJSONSource | undefined;
  if (movingSource) {
    setUnitSourceData(MOVING_UNIT_SOURCE_ID, movingSource, movingUnitFeatures);
  }
}

function onUnitSourceData(e: MapSourceDataEvent) {
  if (!handoffWait || e.sourceId !== UNIT_SOURCE_ID) return;
  // The tile manager starts reloading the tiles before this event reaches the map, so
  // from here on `isSourceLoaded` reflects the new data.
  if (e.sourceDataType === "content") handoffWait = "loaded";
  if (handoffWait === "loaded" && mlMap.isSourceLoaded(UNIT_SOURCE_ID)) {
    finishMovingUnitHandoff();
  }
}

/** The halo for a milsymbol cache entry. Its settings are part of the symbol key, so
 *  a change gives every unit new images. */
function getUnitHalo(): Pick<MilSymbolCacheEntry, "halo"> {
  const style = mapSettings.mapUnitHaloStyle;
  if (style === "soft") return { halo: { style, soft: { ...mapSettings.mapSoftHalo } } };
  if (style === "none") return { halo: { style } };
  return { halo: { style, hard: { ...mapSettings.mapHardHalo } } };
}

// A soft halo's glow, in its own cache entry so its settings never change the symbol
// image's key. A milsymbol glow is cast by the frame and icon only, so it is built
// from the symbol without its text: units that share an icon share a glow image, and
// the image is not widened by text it leaves out. A custom symbol's glow is cast by
// its image's alpha, whatever its tint. Each has its own offset to match.
function getGlowCacheEntry(symbolData: SymbolCacheEntry): SymbolCacheEntry | null {
  if (symbolData.kind === "custom") {
    const { halo } = getUnitHalo();
    if (halo?.style !== "soft") return null;
    const { customSymbol, size } = symbolData;
    return { kind: "custom", customSymbol, size, halo };
  }
  if (symbolData.halo?.style !== "soft") return null;
  return { ...symbolData, uniqueDesignation: "", textAmplifiers: {} };
}

function getUnitGlowProperties(symbolData: SymbolCacheEntry) {
  const glowData = getGlowCacheEntry(symbolData);
  if (!glowData) return {};
  const glowSymbolKey = hashObject(glowData);
  if (!symbolCache.has(glowSymbolKey)) symbolCache.set(glowSymbolKey, glowData);
  return {
    glowKey: `${GLOW_IMAGE_PREFIX}${glowSymbolKey}`,
    glowOffset: getUnitIconOffset(glowSymbolKey, glowData),
  };
}

function buildUnitFeature(
  unit: (typeof activeScenario.geo.everyVisibleUnit.value)[number],
  positionOverrides?: ReadonlyMap<string, Position>,
  rotationOverrides?: ReadonlyMap<string, number>,
): Omit<CachedUnitFeature, "state"> {
  const visibilityGroup = getUnitVisibilityGroup(unit);
  const rawTextAmplifiers = unit.textAmplifiers || {};
  const hasOverriddenUniqueDesignation = Object.prototype.hasOwnProperty.call(
    rawTextAmplifiers,
    "uniqueDesignation",
  );
  const { uniqueDesignation, ...textAmplifiers } = rawTextAmplifiers;
  const resolvedUniqueDesignation =
    uniqueDesignation ?? unit.shortName ?? unit.name ?? "";
  const symbolUniqueDesignation =
    mapSettings.mapUnitLabelBelow && !hasOverriddenUniqueDesignation
      ? ""
      : resolvedUniqueDesignation;
  const { size: _symbolOptionSize, ...combinedSymbolOptions } =
    unitActions.getCombinedSymbolOptions(unit);
  // Use the symbol projected for the current scenario time, so symbol changes
  // in unit states/events are reflected on the map.
  const sidc = unit._state?.sidc ?? unit.sidc;
  const customSymbolId = getCustomSymbolId(sidc);
  const customSymbol = customSymbolId
    ? activeScenario.store.state.customSymbolMap[customSymbolId]
    : undefined;
  const baseSymbolSize = unitSymbolSize(unit.style?.mapSymbolSize, sidc, mapSettings);
  const renderedSymbolSize =
    customSymbol && customSymbolId
      ? baseSymbolSize * (mapSettings.mapCustomIconScale || 1.7)
      : baseSymbolSize;
  const symbolData: SymbolCacheEntry =
    customSymbol && customSymbolId
      ? {
          kind: "custom",
          customSymbol,
          size: renderedSymbolSize,
          color: combinedSymbolOptions.fillColor,
          // As wide as a milsymbol's hard halo at the size it would be drawn.
          ...(mapSettings.mapUnitHaloStyle === "hard"
            ? {
                hardHalo: {
                  ...mapSettings.mapHardHalo,
                  widthPx: hardHaloWidthPx(baseSymbolSize, mapSettings.mapHardHalo.width),
                },
              }
            : {}),
        }
      : {
          kind: "milsymbol",
          sidc,
          symbolOptions: {
            ...symbolSettings.symbolOptions,
            size: renderedSymbolSize,
            ...combinedSymbolOptions,
          },
          textAmplifiers,
          uniqueDesignation: symbolUniqueDesignation,
          ...getUnitHalo(),
        };
  const symbolKey = hashObject(symbolData);
  if (!symbolCache.has(symbolKey)) {
    symbolCache.set(symbolKey, symbolData);
  }
  const isSelected = selectedUnitIds.value.has(unit.id);
  const imageId = isSelected ? `sel-${symbolKey}` : symbolKey;
  const rotationOverride = rotationOverrides?.get(unit.id);
  const symbolRotation =
    rotationOverride !== undefined
      ? rotationOverride
      : (unit._state?.symbolRotation ?? 0);
  const feature = {
    type: "Feature",
    geometry: {
      type: "Point",
      coordinates: positionOverrides?.get(unit.id) ?? unit._state?.location,
    },
    properties: {
      id: unit.id,
      visibilityGroup: visibilityGroup.id,
      symbolKey: imageId,
      iconOffset: getUnitIconOffset(imageId, symbolData),
      sidc,
      label: getUnitLabel(unit),
      textOffset: [0, getUnitLabelOffsetY(symbolKey, symbolData, sidc)],
      symbolRotation,
      ...getUnitGlowProperties(symbolData),
    },
  } as Feature;
  return { feature, imageId, visibilityGroup };
}

/** Returns whether the source got new data. */
function setUnitSourceData(
  sourceId: string,
  source: GeoJSONSource,
  features: Feature[],
): boolean {
  const last = lastUnitData.get(sourceId);
  // A basemap swap replaces the source, which must be filled again.
  const sameSource = last?.source === source;
  // Cached features are never mutated, so the same objects mean the same data.
  if (sameSource && haveSameItems(last.features, features)) return false;
  const data = JSON.stringify(features);
  if (sameSource && last.data === data) {
    last.features = features;
    return false;
  }
  lastUnitData.set(sourceId, { source, features, data });
  source.setData(featureCollection(features));
  return true;
}

// Skip the scan when stale entries can't have grown past this many — keeps
// playback/keystroke-driven `addUnits` calls cheap; one big sweep amortizes.
const PRUNE_THRESHOLD = 32;

function pruneSymbolImages(activeImageIds: ReadonlySet<string>) {
  if (usedImageIds.size <= activeImageIds.size + PRUNE_THRESHOLD) return;
  for (const imageId of usedImageIds) {
    if (activeImageIds.has(imageId)) continue;
    if (mlMap.hasImage(imageId)) mlMap.removeImage(imageId);
    usedImageIds.delete(imageId);
    deleteUnitHitBox(mlMap, imageId);
  }
  const activeSymbolKeys = new Set<string>();
  for (const imageId of activeImageIds) {
    activeSymbolKeys.add(getSymbolCode(imageId));
  }
  for (const key of symbolCache.keys()) {
    if (!activeSymbolKeys.has(key)) symbolCache.delete(key);
  }
  for (const key of milSymbolMetrics.keys()) {
    // Keep a selected unit's unselected metrics, which place its label.
    if (!activeImageIds.has(key) && !activeSymbolKeys.has(key)) {
      milSymbolMetrics.delete(key);
    }
  }
}

onUnmounted(() => {
  if (!mlMap) return;
  if (unitDragState?.previewFrame !== undefined) {
    cancelAnimationFrame(unitDragState.previewFrame);
  }
  clearTimeout(handoffTimeout);
  mlMap.off("sourcedata", onUnitSourceData);
  clearSuppressNextNativeClick();
  boxSelect.cleanup();
  disposeUnitHistory();
  unregisterMissingStyleImageResolver();
  mlMap.off("style.load", onStyleLoad);
  mlMap.off("click", onMapClick);
  mlMap
    .getCanvasContainer()
    .removeEventListener("mousedown", onNativeCanvasMouseDown, NATIVE_CAPTURE_OPTIONS);
  mlMap
    .getCanvasContainer()
    .removeEventListener("click", onNativeCanvasClick, NATIVE_CAPTURE_OPTIONS);
  mlMap.off("mousedown", onUnitDragStart);
  mlMap.off("touchstart", onUnitDragStart);
  mlMap.off("mousemove", onMapMouseMove);
  mlMap.off("mouseleave" as never, onMapMouseLeave);
  mlMap.off("touchmove", onMapTouchMove);
  mlMap.off("mouseup", onUnitDragEnd);
  mlMap.off("touchend", onUnitDragEnd);
  mlMap.off("touchcancel", onUnitDragEnd);
});

const { pause, resume } = useRafFn(
  ({ delta }) => {
    if (
      playback.playbackLooping &&
      playback.endMarker !== undefined &&
      playback.startMarker !== undefined
    ) {
      if (activeScenario.store.state.currentTime >= playback.endMarker) {
        activeScenario.time.setCurrentTime(playback.startMarker);
        return;
      }
    }

    // Advance by elapsed real time, so playback keeps its speed when frames drop.
    const newTime =
      activeScenario.store.state.currentTime +
      getPlaybackStep(playback.playbackSpeed, delta);
    activeScenario.time.setCurrentTime(newTime);
  },
  { immediate: false, fpsLimit: 60 },
);

watch(
  () => playback.playbackRunning,
  (running) => {
    if (running) {
      resume();
    } else {
      pause();
    }
  },
  { immediate: true },
);

watch(
  () => playback.timeAnimating,
  (animating) => {
    // Moves the moving units back into the shared unit layer.
    if (!animating) addUnits();
  },
);

// Each `setData` on the moving source can give a moving unit's symbol a new identity
// in MapLibre's cross-tile index (after crossing a tile edge or moving more than a
// couple of pixels). Its label then starts hidden and only fades in after the next
// placement, so moving labels blink. Without fading, MapLibre places symbols on every
// frame and new labels show at once. `_fadeDuration` is private, but MapLibre reads it
// on every frame, unlike the `fadeDuration` constructor option.
const fadeMap = mlMap as unknown as { _fadeDuration: number };
const defaultFadeDuration = fadeMap._fadeDuration;
watch(
  () => playback.timeAnimating,
  (animating) => {
    fadeMap._fadeDuration = animating ? 0 : defaultFadeDuration;
  },
  { immediate: true },
);

watch(hoverEnabled, (enabled) => {
  if (!enabled) clearHoveredFeatures();
});
</script>
<template>
  <MapHoverFeatureTooltip :is-dragging="isDragging" />
  <div v-if="isDragging" class="pointer-events-none absolute inset-0 z-10">
    <p
      class="text-foreground bg-background absolute bottom-1 left-2 rounded px-1 text-base tracking-tighter tabular-nums"
    >
      {{ formattedPosition }}
    </p>
  </div>
</template>
