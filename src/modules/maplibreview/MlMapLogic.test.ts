// @vitest-environment jsdom
import { createEventHook } from "@vueuse/core";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { computed, nextTick, reactive, ref, shallowRef } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MlMapLogic from "@/modules/maplibreview/MlMapLogic.vue";
import {
  activeScenarioMapEngineKey,
  scenarioDrawKey,
  searchActionsKey,
} from "@/components/injects";
import { useSelectedItems } from "@/stores/selectedStore";
import { useMapSelectStore } from "@/stores/mapSelectStore";
import { useUnitSettingsStore } from "@/stores/geoStore";
import { useRecordingStore } from "@/stores/recordingStore";
import { useMapSettingsStore } from "@/stores/mapSettingsStore";
import { useSymbolSettingsStore } from "@/stores/settingsStore";
import { usePlaybackStore } from "@/stores/playbackStore";
import { useUiStore } from "@/stores/uiStore";
import { TAB_TOOLS } from "@/types/constants";
import {
  DAY_NIGHT_TERMINATOR_OVERLAY_ID,
  DAY_NIGHT_TERMINATOR_OVERLAY_OPTIONS,
  getDayNightTerminatorGeoJson,
} from "@/geo/dayNightTerminator";
import { symbolGenerator } from "@/symbology/milsymbwrapper";
import { getSymbolImageSource } from "@/modules/maplibreview/symbolImageRegistry";
import { setUnitHitBox } from "@/geo/engines/maplibre/unitHitBox";

const { saveMapLibreMapAsPng } = vi.hoisted(() => ({
  saveMapLibreMapAsPng: vi.fn(),
}));

vi.mock("@/modules/maplibreview/useMaplibreMapDrop.ts", () => ({
  useMaplibreMapDrop: () => ({
    isDragging: ref(false),
    formattedPosition: ref(""),
  }),
}));

vi.mock("@/symbology/milsymbwrapper.ts", () => ({
  symbolGenerator: vi.fn(() => ({
    getSize: () => ({ width: 1, height: 1 }),
    getAnchor: () => ({ x: 0.5, y: 0.5 }),
    asCanvas: () => ({
      getContext: () => ({
        drawImage: vi.fn(),
        getImageData: () => ({ width: 2, height: 2, data: new Uint8ClampedArray(16) }),
      }),
    }),
  })),
}));

vi.mock("@vueuse/core", async () => {
  const actual = await vi.importActual<typeof import("@vueuse/core")>("@vueuse/core");
  return {
    ...actual,
    useRafFn: () => ({
      pause: vi.fn(),
      resume: vi.fn(),
      isActive: ref(false),
    }),
  };
});

vi.mock("@/modules/maplibreview/imageExport/mapLibreExport", () => ({
  saveMapLibreMapAsPng,
}));

vi.mock("@/geo/dayNightTerminatorClient", async () => {
  const { getDayNightTerminatorGeoJson } = await import("@/geo/dayNightTerminator");
  return {
    requestDayNightTerminator: (time: number | string | Date) => {
      const epoch =
        time instanceof Date ? time.getTime() : new Date(time as any).getTime();
      return Promise.resolve(getDayNightTerminatorGeoJson(epoch));
    },
  };
});

function createSearchActions() {
  return {
    onUnitSelectHook: createEventHook<any>(),
    onLayerSelectHook: createEventHook<any>(),
    onImageLayerSelectHook: createEventHook<any>(),
    onFeatureSelectHook: createEventHook<any>(),
    onEventSelectHook: createEventHook<any>(),
    onPlaceSelectHook: createEventHook<any>(),
    onScenarioActionHook: createEventHook<any>(),
  };
}

function createMockMap() {
  const listeners = new Map<string, Set<(event?: unknown) => void>>();
  let missingStyleImageResolver: ((id: string) => void | Promise<void>) | null = null;
  const sources = new Map<string, { setData: ReturnType<typeof vi.fn> }>();
  const layers = new Map<string, unknown>();
  const canvas = document.createElement("canvas");
  canvas.style.cursor = "";
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 100,
    bottom: 100,
    width: 100,
    height: 100,
    toJSON: () => ({}),
  });
  const canvasContainer = document.createElement("div");
  let dragPanEnabled = true;
  let touchZoomRotateEnabled = true;

  const dragPan = {
    enable: vi.fn(() => {
      dragPanEnabled = true;
    }),
    disable: vi.fn(() => {
      dragPanEnabled = false;
    }),
    isEnabled: vi.fn(() => dragPanEnabled),
  };

  let boxZoomEnabled = true;
  const boxZoom = {
    enable: vi.fn(() => {
      boxZoomEnabled = true;
    }),
    disable: vi.fn(() => {
      boxZoomEnabled = false;
    }),
    isEnabled: vi.fn(() => boxZoomEnabled),
  };

  const touchZoomRotate = {
    enable: vi.fn(() => {
      touchZoomRotateEnabled = true;
    }),
    disable: vi.fn(() => {
      touchZoomRotateEnabled = false;
    }),
    isEnabled: vi.fn(() => touchZoomRotateEnabled),
  };

  const map = {
    on: vi.fn(
      (
        event: string,
        layerOrHandler: string | ((event?: unknown) => void),
        maybeHandler?: (event?: unknown) => void,
      ) => {
        const handler =
          typeof layerOrHandler === "function" ? layerOrHandler : maybeHandler;
        if (!handler) return;
        const handlers = listeners.get(event) ?? new Set();
        handlers.add(handler);
        listeners.set(event, handlers);
      },
    ),
    off: vi.fn(
      (
        event: string,
        layerOrHandler: string | ((event?: unknown) => void),
        maybeHandler?: (event?: unknown) => void,
      ) => {
        const handler =
          typeof layerOrHandler === "function" ? layerOrHandler : maybeHandler;
        if (!handler) return;
        listeners.get(event)?.delete(handler);
      },
    ),
    getSource: vi.fn((id: string) => sources.get(id)),
    isSourceLoaded: vi.fn(() => true),
    addSource: vi.fn((id: string) => {
      sources.set(id, { setData: vi.fn() });
    }),
    getLayer: vi.fn((id: string) => layers.get(id)),
    getStyle: vi.fn(() => ({ layers: [...layers.values()] })),
    addLayer: vi.fn((layer: { id: string }) => {
      layers.set(layer.id, layer);
    }),
    setLayoutProperty: vi.fn(),
    setPaintProperty: vi.fn(),
    setFeatureState: vi.fn(),
    removeFeatureState: vi.fn(),
    hasImage: vi.fn(() => false),
    addImage: vi.fn(),
    removeImage: vi.fn(),
    setMissingStyleImageResolver: vi.fn(
      (resolver: ((id: string) => void | Promise<void>) | null) => {
        missingStyleImageResolver = resolver;
      },
    ),
    queryRenderedFeatures: vi.fn(() => []),
    // The interactive query scopes itself to the live style's layer ids.
    getLayersOrder: vi.fn(() => [...layers.keys()]),
    getCanvas: vi.fn(() => canvas),
    getCanvasContainer: vi.fn(() => canvasContainer),
    dragPan,
    touchZoomRotate,
    boxZoom,
    setCenter: vi.fn(),
    removeLayer: vi.fn((id: string) => {
      layers.delete(id);
    }),
    removeSource: vi.fn((id: string) => {
      sources.delete(id);
    }),
  };

  return {
    map: map as any,
    canvas,
    canvasContainer,
    dragPan,
    touchZoomRotate,
    boxZoom,
    getSource(id: string) {
      return sources.get(id);
    },
    emit(event: string, payload?: unknown) {
      listeners.get(event)?.forEach((handler) => handler(payload));
    },
    resolveMissingImage(id: string) {
      return missingStyleImageResolver?.(id);
    },
  };
}

function mockLoadedImage(width = 20, height = 10) {
  const previousImage = globalThis.Image;
  class MockImage {
    crossOrigin = "";
    naturalWidth = width;
    naturalHeight = height;
    width = width;
    height = height;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_value: string) {
      setTimeout(() => this.onload?.(), 0);
    }
  }
  vi.stubGlobal("Image", MockImage as any);
  return () => {
    vi.stubGlobal("Image", previousImage);
  };
}

/** MapLibre reports that the static unit source has loaded its new data. */
function emitUnitSourceLoaded(mockMap: ReturnType<typeof createMockMap>) {
  mockMap.emit("sourcedata", { sourceId: "unitSource", sourceDataType: "content" });
}

function getAddedLayerSpec(mockMap: ReturnType<typeof createMockMap>, id: string) {
  return mockMap.map.addLayer.mock.calls
    .map(([layer]: [{ id: string }]) => layer)
    .find((layer: { id: string }) => layer.id === id);
}

function getAddedUnitLayers(mockMap: ReturnType<typeof createMockMap>) {
  return mockMap.map.addLayer.mock.calls
    .map(([layer]: [{ id: string; source?: string }]) => layer)
    .filter(
      (layer: { id: string; source?: string }) =>
        layer.source === "unitSource" && layer.id.startsWith("unitLayer"),
    );
}

function createHoverScenario(
  getGeometryLayerItemById: (id: string) => { layerItem?: { name?: string } },
) {
  return {
    store: {
      getMutationCount: () => 0,
      state: {
        id: "scenario-hover",
        currentTime: 0,
        featureStateCounter: 0,
      },
    },
    unitActions: {
      isUnitHidden: vi.fn(() => false),
      getCombinedSymbolOptions: vi.fn(() => ({})),
    },
    geo: {
      everyVisibleUnit: computed(() => []),
      getGeometryLayerItemById: vi.fn(getGeometryLayerItemById),
    },
    time: {
      setCurrentTime: vi.fn(),
    },
    helpers: {
      getUnitById: vi.fn(),
    },
  } as any;
}

/** A scenario with one unit drawn with a custom symbol, at map symbol size 30. */
function createCustomSymbolScenario() {
  return {
    store: {
      getMutationCount: () => 0,
      state: {
        id: "scenario-maplibre-custom-symbol-scale",
        currentTime: 0,
        featureStateCounter: 0,
        customSymbolMap: {
          "custom-1": {
            id: "custom-1",
            name: "Custom",
            src: "data:image/png;base64,custom",
            sidc: "10031000000000000000",
          },
        },
      },
    },
    unitActions: {
      isUnitHidden: vi.fn(() => false),
      getCombinedSymbolOptions: vi.fn(() => ({})),
    },
    geo: {
      everyVisibleUnit: computed(() => [
        {
          id: "unit-custom-scale",
          sidc: "custom1:10031000000000000000:custom-1",
          shortName: "C1",
          name: "Custom 1",
          style: { mapSymbolSize: 30 },
          _state: {
            location: [10, 20],
          },
        },
      ]),
    },
    time: {
      setCurrentTime: vi.fn(),
    },
  } as any;
}

function mountMlMapLogic({
  mockMap,
  activeScenario,
  pinia = createPinia(),
  refreshScenarioFeatureLayers = vi.fn(),
  searchActions = createSearchActions(),
}: {
  mockMap: ReturnType<typeof createMockMap>;
  activeScenario: any;
  pinia?: ReturnType<typeof createPinia>;
  refreshScenarioFeatureLayers?: ReturnType<typeof vi.fn>;
  searchActions?: ReturnType<typeof createSearchActions>;
}) {
  setActivePinia(pinia);
  return mount(MlMapLogic, {
    props: {
      mlMap: mockMap.map,
      activeScenario,
    },
    global: {
      plugins: [pinia],
      provide: {
        [activeScenarioMapEngineKey as symbol]: shallowRef({
          map: {},
          layers: { refreshScenarioFeatureLayers },
        } as any),
        [searchActionsKey as symbol]: searchActions,
      },
    },
  });
}

describe("MlMapLogic", () => {
  beforeEach(() => {
    // Map and symbol settings persist in localStorage, so keep tests independent.
    localStorage.clear();
    setActivePinia(createPinia());
    saveMapLibreMapAsPng.mockReset();
    vi.mocked(symbolGenerator).mockClear();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      fillRect: vi.fn(),
      getImageData: (_x: number, _y: number, width: number, height: number) => ({
        width,
        height,
        data: new Uint8ClampedArray(width * height * 4),
      }),
    } as any);
    useMapSettingsStore().mapLibreUnitRotationMode = "screen";
    useMapSettingsStore().showFeatureTooltip = true;
    useMapSelectStore().hoverEnabled = true;
  });

  it("creates the unit layer immediately when mounted after the initial map load", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-1",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-1",
            sidc: "SFGPUCI----K",
            shortName: "A1",
            name: "Alpha 1",
            _state: {
              location: [10, 20],
            },
          },
        ]),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [createPinia()],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    expect(mockMap.map.addSource).toHaveBeenCalledWith(
      "unitSource",
      expect.objectContaining({ type: "geojson" }),
    );
    expect(mockMap.map.addLayer).toHaveBeenCalledWith(
      expect.objectContaining({ id: "unitLayer", source: "unitSource" }),
    );
    expect(getAddedLayerSpec(mockMap, "unitLayer")?.layout).toMatchObject({
      "icon-rotation-alignment": "viewport",
      "text-rotation-alignment": "viewport",
      "text-offset": ["get", "textOffset"],
    });
    expect(mockMap.getSource("unitSource")?.setData).toHaveBeenCalled();
    expect(mockMap.map.setCenter).toHaveBeenCalledWith([10, 20]);
    expect(refreshScenarioFeatureLayers).toHaveBeenCalled();
  });

  it("uses the map symbol size when generating MapLibre unit images", () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    useMapSettingsStore(pinia).mapIconSize = 44;
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-maplibre-symbol-size",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({ size: 12, fillColor: "#112233" })),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-sized",
            sidc: "SFGPUCI----K",
            shortName: "A1",
            name: "Alpha 1",
            _state: {
              location: [10, 20],
            },
          },
        ]),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario, pinia });

    const setDataCalls = mockMap.getSource("unitSource")?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    const symbolKey = unitData.features[0].properties.symbolKey;
    mockMap.resolveMissingImage(symbolKey);

    expect(symbolGenerator).toHaveBeenCalledWith(
      "SFGPUCI----K",
      expect.objectContaining({
        size: 44,
        fillColor: "#112233",
      }),
    );
  });

  it("offsets cropped unit icons so the symbol anchor sits on the unit", () => {
    vi.mocked(symbolGenerator).mockImplementation(
      () =>
        ({
          getSize: () => ({ width: 100, height: 40 }),
          getAnchor: () => ({ x: 20, y: 30 }),
        }) as unknown as ReturnType<typeof symbolGenerator>,
    );
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: { id: "scenario-maplibre-icon-offset", currentTime: 0 },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          { id: "unit-offset", sidc: "SFGPUCI----K", _state: { location: [10, 20] } },
        ]),
      },
      time: { setCurrentTime: vi.fn() },
    };

    mountMlMapLogic({ mockMap, activeScenario, pinia });
    vi.mocked(symbolGenerator).mockRestore();

    const unitData = mockMap.getSource("unitSource")?.setData.mock.lastCall?.[0];
    // The image center lies 30 px right of and 10 px above the anchor.
    expect(unitData.features[0].properties.iconOffset).toEqual([30, -10]);
  });

  it("renders the symbol projected for the current scenario time", () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-maplibre-state-sidc",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-sunk",
            sidc: "10031000000000000000",
            shortName: "A1",
            name: "Alpha 1",
            _state: {
              location: [10, 20],
              sidc: "10031000001100000000",
            },
          },
        ]),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario, pinia });

    const setDataCalls = mockMap.getSource("unitSource")?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    expect(unitData.features[0].properties.sidc).toBe("10031000001100000000");
    mockMap.resolveMissingImage(unitData.features[0].properties.symbolKey);

    expect(symbolGenerator).toHaveBeenCalledWith(
      "10031000001100000000",
      expect.anything(),
    );
  });

  it("registers a symbol image source that re-rasterizes icons at an export render scale", async () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-maplibre-symbol-source",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-source",
            sidc: "SFGPUCI----K",
            shortName: "A1",
            name: "Alpha 1",
            _state: { location: [10, 20] },
          },
        ]),
      },
      time: { setCurrentTime: vi.fn() },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario, pinia });

    const setDataCalls = mockMap.getSource("unitSource")?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    const symbolKey = unitData.features[0].properties.symbolKey;
    // Bake the on-screen sprite, which records the id as in-use.
    mockMap.resolveMissingImage(symbolKey);

    const source = getSymbolImageSource(mockMap.map);
    expect(source).toBeDefined();
    expect([...source!.usedImageIds()]).toContain(symbolKey);

    vi.mocked(symbolGenerator).mockClear();
    const result = await source!.renderImage(symbolKey, 4);
    // Regenerated from milsymbol at the requested scale, not copied.
    expect(symbolGenerator).toHaveBeenCalledTimes(1);
    expect(result?.pixelRatio).toBe(4);
    expect(result?.data).toMatchObject({
      width: expect.any(Number),
      height: expect.any(Number),
    });
  });

  it("uses per-unit map symbol size overrides for MapLibre unit images", () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    useMapSettingsStore(pinia).mapIconSize = 44;
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-maplibre-symbol-size-override",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-sized-override",
            sidc: "SFGPUCI----K",
            shortName: "A1",
            name: "Alpha 1",
            style: {
              mapSymbolSize: 32,
            },
            _state: {
              location: [10, 20],
            },
          },
        ]),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario, pinia });

    const setDataCalls = mockMap.getSource("unitSource")?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    const symbolKey = unitData.features[0].properties.symbolKey;
    mockMap.resolveMissingImage(symbolKey);

    expect(symbolGenerator).toHaveBeenCalledWith(
      "SFGPUCI----K",
      expect.objectContaining({ size: 32 }),
    );
  });

  it("places MapLibre unit labels below the bottom edge of the symbol", () => {
    // A status bar or mobility indicator extends the symbol below its frame.
    vi.mocked(symbolGenerator).mockImplementation(
      () =>
        ({
          getSize: () => ({ width: 80, height: 60 }),
          getAnchor: () => ({ x: 40, y: 26 }),
        }) as unknown as ReturnType<typeof symbolGenerator>,
    );
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    useMapSettingsStore(pinia).mapUnitLabelBelow = true;
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-maplibre-label-offset-size-override",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-label-offset",
            sidc: "SFGPUCI----K",
            shortName: "A1",
            name: "Alpha 1",
            style: {
              mapSymbolSize: 60,
            },
            _state: {
              location: [10, 20],
            },
          },
        ]),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario, pinia });
    vi.mocked(symbolGenerator).mockRestore();

    const setDataCalls = mockMap.getSource("unitSource")?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    expect(unitData.features[0].properties).toMatchObject({
      label: "A1",
      textOffset: [0, 3],
    });
  });

  function createLabelScenario(id: string) {
    return {
      store: {
        getMutationCount: () => 0,
        state: { id, currentTime: 0, featureStateCounter: 0 },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-label",
            sidc: "SFGPUCI----K",
            name: "Alpha Bravo Charlie",
            _state: { location: [10, 20] },
          },
        ]),
      },
      time: { setCurrentTime: vi.fn() },
    } as any;
  }

  function getLastUnitFeature(mockMap: ReturnType<typeof createMockMap>) {
    const setDataCalls = mockMap.getSource("unitSource")?.setData.mock.calls ?? [];
    return setDataCalls[setDataCalls.length - 1]?.[0].features[0];
  }

  it("applies the simple status modifier setting to map symbols", async () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    const symbolSettings = useSymbolSettingsStore(pinia);
    mountMlMapLogic({
      mockMap,
      activeScenario: createLabelScenario("scenario-simple-status"),
      pinia,
    });
    const before = getLastUnitFeature(mockMap).properties.symbolKey;

    symbolSettings.simpleStatusModifier = true;
    await nextTick();

    const symbolKey = getLastUnitFeature(mockMap).properties.symbolKey;
    expect(symbolKey).not.toBe(before);
    mockMap.resolveMissingImage(symbolKey);
    expect(symbolGenerator).toHaveBeenLastCalledWith(
      "SFGPUCI----K",
      expect.objectContaining({ simpleStatusModifier: true }),
    );
  });

  it("wraps MapLibre unit labels by the label wrap settings", async () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    const mapSettings = useMapSettingsStore(pinia);
    mapSettings.mapUnitLabelBelow = true;
    mapSettings.mapWrapUnitLabels = false;
    mountMlMapLogic({
      mockMap,
      activeScenario: createLabelScenario("scenario-label-wrap"),
      pinia,
    });
    expect(getLastUnitFeature(mockMap).properties.label).toBe("Alpha Bravo Charlie");

    mapSettings.mapWrapLabelWidth = 6;
    mapSettings.mapWrapUnitLabels = true;
    await nextTick();

    expect(getLastUnitFeature(mockMap).properties.label).toBe("Alpha\nBravo\nCharlie");
  });

  it("applies the unit label size setting to the label layer and offset", async () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    const mapSettings = useMapSettingsStore(pinia);
    mapSettings.mapUnitLabelBelow = true;
    mountMlMapLogic({
      mockMap,
      activeScenario: createLabelScenario("scenario-label-size"),
      pinia,
    });
    const [, offsetBefore] = getLastUnitFeature(mockMap).properties.textOffset;

    mockMap.map.setLayoutProperty.mockClear();
    mapSettings.mapLabelSize = mapSettings.mapLabelSize * 2;
    await nextTick();

    expect(mockMap.map.setLayoutProperty).toHaveBeenCalledWith(
      "unitLayer",
      "text-size",
      mapSettings.mapLabelSize,
    );
    const [, offsetAfter] = getLastUnitFeature(mockMap).properties.textOffset;
    expect(offsetAfter).toBeCloseTo(offsetBefore / 2);
  });

  it("keeps the custom symbol label spacing when the label size changes", async () => {
    const restoreImage = mockLoadedImage();
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    const mapSettings = useMapSettingsStore(pinia);
    mapSettings.mapUnitLabelBelow = true;
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-custom-label-size",
          currentTime: 0,
          featureStateCounter: 0,
          customSymbolMap: {
            "custom-1": {
              id: "custom-1",
              name: "Custom",
              src: "data:image/png;base64,custom",
              sidc: "10031000000000000000",
            },
          },
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-custom",
            sidc: "custom1:10031000000000000000:custom-1",
            name: "Custom 1",
            _state: { location: [10, 20] },
          },
        ]),
      },
      time: { setCurrentTime: vi.fn() },
    } as any;
    mountMlMapLogic({ mockMap, activeScenario, pinia });
    const [, offsetBefore] = getLastUnitFeature(mockMap).properties.textOffset;

    mapSettings.mapLabelSize = mapSettings.mapLabelSize * 2;
    await nextTick();

    const [, offsetAfter] = getLastUnitFeature(mockMap).properties.textOffset;
    expect(offsetAfter).toBeCloseTo(offsetBefore / 2);
    restoreImage();
  });

  it("registers custom MapLibre unit symbols without generating milsymbols", async () => {
    const restoreImage = mockLoadedImage();
    const mockMap = createMockMap();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-maplibre-custom-symbol",
          currentTime: 0,
          featureStateCounter: 0,
          customSymbolMap: {
            "custom-1": {
              id: "custom-1",
              name: "Custom",
              src: "data:image/png;base64,custom",
              sidc: "10031000000000000000",
              anchor: [0.25, 0.75],
            },
          },
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({ fillColor: "#112233" })),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-custom",
            sidc: "custom1:10031000000000000000:custom-1",
            shortName: "C1",
            name: "Custom 1",
            _state: {
              location: [10, 20],
            },
          },
        ]),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario });

    const setDataCalls = mockMap.getSource("unitSource")?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    const symbolKey = unitData.features[0].properties.symbolKey;
    mockMap.resolveMissingImage(symbolKey);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(symbolGenerator).not.toHaveBeenCalled();
    expect(mockMap.map.addImage).toHaveBeenCalledWith(
      symbolKey,
      expect.objectContaining({ width: expect.any(Number), height: expect.any(Number) }),
      { pixelRatio: 2 },
    );
    restoreImage();
  });

  it("registers selected custom MapLibre unit symbols", async () => {
    const restoreImage = mockLoadedImage();
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    useSelectedItems().selectedUnitIds.value.add("unit-custom-selected");
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-maplibre-selected-custom-symbol",
          currentTime: 0,
          featureStateCounter: 0,
          customSymbolMap: {
            "custom-1": {
              id: "custom-1",
              name: "Custom",
              src: "data:image/png;base64,custom",
              sidc: "10031000000000000000",
            },
          },
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-custom-selected",
            sidc: "custom1:10031000000000000000:custom-1",
            shortName: "C1",
            name: "Custom 1",
            _state: {
              location: [10, 20],
            },
          },
        ]),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario, pinia });

    const setDataCalls = mockMap.getSource("unitSource")?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    const symbolKey = unitData.features[0].properties.symbolKey;
    expect(symbolKey).toMatch(/^sel-/);
    mockMap.resolveMissingImage(symbolKey);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(symbolGenerator).not.toHaveBeenCalled();
    expect(mockMap.map.addImage).toHaveBeenCalledWith(symbolKey, expect.any(Object), {
      pixelRatio: 2,
    });
    restoreImage();
  });

  it("uses scaled custom symbol size and refreshes when custom scale changes", async () => {
    const restoreImage = mockLoadedImage();
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    const mapSettings = useMapSettingsStore(pinia);
    mapSettings.mapIconSize = 40;
    mapSettings.mapCustomIconScale = 2;
    mapSettings.mapUnitHaloStyle = "none";
    const activeScenario = createCustomSymbolScenario();

    mountMlMapLogic({ mockMap, activeScenario, pinia });

    const source = mockMap.getSource("unitSource");
    const initialCallCount = source?.setData.mock.calls.length ?? 0;
    const setDataCalls = source?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    const symbolKey = unitData.features[0].properties.symbolKey;
    mockMap.resolveMissingImage(symbolKey);
    await new Promise((resolve) => setTimeout(resolve, 0));

    const addImageCalls = mockMap.map.addImage.mock.calls;
    expect(addImageCalls[addImageCalls.length - 1]?.[1]).toMatchObject({
      width: 120,
      height: 120,
    });

    mapSettings.mapCustomIconScale = 3;
    await nextTick();

    expect(source?.setData.mock.calls.length).toBeGreaterThan(initialCallCount);
    restoreImage();
  });

  it.each([
    ["hard", 129],
    ["soft", 120],
  ] as const)(
    "pads a custom symbol image for a %s halo to %i px",
    async (style, expectedSize) => {
      const restoreImage = mockLoadedImage();
      const mockMap = createMockMap();
      const pinia = createPinia();
      setActivePinia(pinia);
      const mapSettings = useMapSettingsStore(pinia);
      mapSettings.mapIconSize = 40;
      mapSettings.mapCustomIconScale = 2;
      mapSettings.mapUnitHaloStyle = style;
      const activeScenario = createCustomSymbolScenario();

      mountMlMapLogic({ mockMap, activeScenario, pinia });

      const source = mockMap.getSource("unitSource");
      const setDataCalls = source?.setData.mock.calls ?? [];
      const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
      const symbolKey = unitData.features[0].properties.symbolKey;
      mockMap.resolveMissingImage(symbolKey);
      await new Promise((resolve) => setTimeout(resolve, 0));

      const addImageCalls = mockMap.map.addImage.mock.calls;
      // The 60 px image at pixel ratio 2, with a 2.1 px hard halo on each side.
      expect(addImageCalls[addImageCalls.length - 1]?.[1]).toMatchObject({
        width: expectedSize,
        height: expectedSize,
      });
      restoreImage();
    },
  );

  it("scales MapLibre unit label offset with custom icon scale", () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    const mapSettings = useMapSettingsStore(pinia);
    mapSettings.mapUnitLabelBelow = true;
    mapSettings.mapIconSize = 40;
    mapSettings.mapCustomIconScale = 2;
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-maplibre-custom-label-offset",
          currentTime: 0,
          featureStateCounter: 0,
          customSymbolMap: {
            "custom-1": {
              id: "custom-1",
              name: "Custom",
              src: "data:image/png;base64,custom",
              sidc: "10031000000000000000",
            },
          },
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-custom-label-offset",
            sidc: "custom1:10031000000000000000:custom-1",
            shortName: "C1",
            name: "Custom 1",
            _state: {
              location: [10, 20],
            },
          },
        ]),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario, pinia });

    const setDataCalls = mockMap.getSource("unitSource")?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    expect(unitData.features[0].properties).toMatchObject({
      label: "C1",
      textOffset: [0, 4],
    });
  });

  it("refreshes MapLibre units when unitStateCounter changes after a size override", async () => {
    const mockMap = createMockMap();
    const unitStateCounter = ref(0);
    const visibleUnits = ref<any[]>([
      {
        id: "unit-live-size-override",
        sidc: "SFGPUCI----K",
        shortName: "A1",
        name: "Alpha 1",
        _state: {
          location: [10, 20],
        },
      },
    ]);
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-live-maplibre-symbol-size-override",
          currentTime: 0,
          featureStateCounter: 0,
          get unitStateCounter() {
            return unitStateCounter.value;
          },
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => visibleUnits.value),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario });

    const source = mockMap.getSource("unitSource");
    const initialCallCount = source?.setData.mock.calls.length ?? 0;

    visibleUnits.value[0].style = { mapSymbolSize: 52 };
    unitStateCounter.value++;
    await nextTick();

    expect(source?.setData.mock.calls.length).toBeGreaterThan(initialCallCount);
    const setDataCalls = source?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    const symbolKey = unitData.features[0].properties.symbolKey;
    mockMap.resolveMissingImage(symbolKey);

    expect(symbolGenerator).toHaveBeenCalledWith(
      "SFGPUCI----K",
      expect.objectContaining({ size: 52 }),
    );
  });

  it("skips MapLibre unit setData when a time change leaves the units unchanged", async () => {
    const mockMap = createMockMap();
    const currentTime = ref(0);
    const visibleUnits = ref<any[]>([
      {
        id: "unit-static-playback",
        sidc: "SFGPUCI----K",
        shortName: "A1",
        name: "Alpha 1",
        _state: {
          location: [10, 20],
        },
      },
    ]);
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-maplibre-static-playback",
          get currentTime() {
            return currentTime.value;
          },
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => visibleUnits.value),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario });

    const source = mockMap.getSource("unitSource");
    const initialCallCount = source?.setData.mock.calls.length ?? 0;
    expect(initialCallCount).toBeGreaterThan(0);

    currentTime.value += 1000;
    await nextTick();
    currentTime.value += 1000;
    await nextTick();

    expect(source?.setData.mock.calls.length).toBe(initialCallCount);

    visibleUnits.value[0]._state = { location: [11, 21] };
    currentTime.value += 1000;
    await nextTick();

    expect(source?.setData.mock.calls.length).toBe(initialCallCount + 1);
    const setDataCalls = source?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    expect(unitData.features[0].geometry.coordinates).toEqual([11, 21]);
  });

  it("rebuilds only units with a new _state when the time changes without edits", async () => {
    const mockMap = createMockMap();
    const currentTime = ref(0);
    let mutationCount = 0;
    const visibleUnits = ref<any[]>([
      {
        id: "unit-a",
        sidc: "SFGPUCI----K",
        name: "Alpha",
        _state: { location: [10, 20] },
      },
      {
        id: "unit-b",
        sidc: "SFGPUCI----K",
        name: "Bravo",
        _state: { location: [11, 21] },
      },
    ]);
    const getCombinedSymbolOptions = vi.fn(() => ({}));
    const activeScenario = {
      store: {
        state: {
          id: "scenario-maplibre-feature-cache",
          get currentTime() {
            return currentTime.value;
          },
          featureStateCounter: 0,
        },
        getMutationCount: () => mutationCount,
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions,
      },
      geo: {
        everyVisibleUnit: computed(() => visibleUnits.value),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario });
    const source = mockMap.getSource("unitSource");
    const lastFeatures = () => source?.setData.mock.calls.at(-1)?.[0].features;
    getCombinedSymbolOptions.mockClear();

    currentTime.value += 1000;
    await nextTick();
    expect(getCombinedSymbolOptions).not.toHaveBeenCalled();

    visibleUnits.value[1]._state = { location: [12, 22] };
    currentTime.value += 1000;
    await nextTick();
    expect(getCombinedSymbolOptions).toHaveBeenCalledTimes(1);
    expect(lastFeatures()[1].geometry.coordinates).toEqual([12, 22]);

    // An edit keeps `_state` but must still reach the map.
    getCombinedSymbolOptions.mockClear();
    visibleUnits.value[0].sidc = "SHGPUCI----K";
    mutationCount++;
    currentTime.value += 1000;
    await nextTick();
    expect(getCombinedSymbolOptions).toHaveBeenCalledTimes(2);
    expect(lastFeatures()[0].properties.sidc).toBe("SHGPUCI----K");
  });

  it("rebuilds unit features when a timed hierarchy change applies", async () => {
    const mockMap = createMockMap();
    const scenarioState = reactive({
      id: "scenario-maplibre-feature-cache-hierarchy",
      currentTime: 0,
      featureStateCounter: 0,
      hierarchyProjectionBucket: 0,
    });
    const visibleUnits = ref<any[]>([
      {
        id: "unit-a",
        sidc: "SFGPUCI----K",
        name: "Alpha",
        _state: { location: [10, 20] },
      },
    ]);
    const getCombinedSymbolOptions = vi.fn(() => ({}));
    const activeScenario = {
      store: { state: scenarioState, getMutationCount: () => 0 },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions,
      },
      geo: {
        everyVisibleUnit: computed(() => visibleUnits.value),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario });
    getCombinedSymbolOptions.mockClear();

    scenarioState.currentTime += 1000;
    await nextTick();
    expect(getCombinedSymbolOptions).not.toHaveBeenCalled();

    // The unit moved to a group with other symbol options, keeping its `_state`.
    scenarioState.hierarchyProjectionBucket = 1;
    scenarioState.currentTime += 1000;
    await nextTick();
    expect(getCombinedSymbolOptions).toHaveBeenCalledTimes(1);
  });

  it("keeps moving units in their own source only while playback runs", async () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    const playback = usePlaybackStore(pinia);
    const currentTime = ref(0);
    const visibleUnits = ref<any[]>([
      {
        id: "unit-static",
        sidc: "SFGPUCI----K",
        shortName: "S1",
        name: "Static 1",
        _state: { location: [10, 20], type: "initial" },
      },
      {
        id: "unit-moving",
        sidc: "SFGPUCI----K",
        shortName: "M1",
        name: "Moving 1",
        _state: { location: [11, 21], type: "interpolated" },
      },
    ]);
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-maplibre-moving-source",
          get currentTime() {
            return currentTime.value;
          },
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => visibleUnits.value),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario, pinia });

    const staticSource = mockMap.getSource("unitSource");
    const movingSource = mockMap.getSource("movingUnitSource");
    const lastIds = (source: typeof staticSource) =>
      source?.setData.mock.lastCall?.[0].features.map((f: any) => f.properties.id);
    // Paused: every unit shares one layer, which keeps the regular draw order.
    expect(lastIds(staticSource)).toEqual(["unit-static", "unit-moving"]);
    expect(lastIds(movingSource)).toEqual([]);

    playback.playbackRunning = true;
    await nextTick();
    currentTime.value += 1000;
    await nextTick();

    expect(lastIds(staticSource)).toEqual(["unit-static"]);
    expect(lastIds(movingSource)).toEqual(["unit-moving"]);
    expect(getAddedLayerSpec(mockMap, "unitLayer-moving")).toMatchObject({
      source: "movingUnitSource",
    });
    const staticCallCount = staticSource?.setData.mock.calls.length ?? 0;
    const movingCallCount = movingSource?.setData.mock.calls.length ?? 0;

    visibleUnits.value[1]._state = { location: [12, 22], type: "interpolated" };
    currentTime.value += 1000;
    await nextTick();

    expect(staticSource?.setData.mock.calls.length).toBe(staticCallCount);
    expect(movingSource?.setData.mock.calls.length).toBe(movingCallCount + 1);

    // A unit that stops moving moves back to the static source.
    visibleUnits.value[1]._state = { location: [13, 23], type: "initial" };
    currentTime.value += 1000;
    await nextTick();

    expect(lastIds(staticSource)).toEqual(["unit-static", "unit-moving"]);
    // The moving source keeps drawing the unit until the static source has it.
    expect(lastIds(movingSource)).toEqual(["unit-moving"]);
    emitUnitSourceLoaded(mockMap);
    expect(lastIds(movingSource)).toEqual([]);

    // Pausing moves units that are still moving back into the shared layer.
    visibleUnits.value[1]._state = { location: [14, 24], type: "interpolated" };
    currentTime.value += 1000;
    await nextTick();
    expect(lastIds(movingSource)).toEqual(["unit-moving"]);

    playback.playbackRunning = false;
    await nextTick();

    expect(lastIds(staticSource)).toEqual(["unit-static", "unit-moving"]);
    emitUnitSourceLoaded(mockMap);
    expect(lastIds(movingSource)).toEqual([]);
  });

  it("keeps moving units in their own source while the timeline is scrubbed", async () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    const playback = usePlaybackStore(pinia);
    const currentTime = ref(0);
    const visibleUnits = ref<any[]>([
      {
        id: "unit-static",
        sidc: "SFGPUCI----K",
        name: "Static 1",
        _state: { location: [10, 20], type: "initial" },
      },
      {
        id: "unit-moving",
        sidc: "SFGPUCI----K",
        name: "Moving 1",
        style: { limitVisibility: true, minZoom: 5, maxZoom: 24 },
        _state: { location: [11, 21], type: "interpolated" },
      },
    ]);
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-maplibre-scrubbing",
          get currentTime() {
            return currentTime.value;
          },
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => visibleUnits.value),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario, pinia });

    const staticSource = mockMap.getSource("unitSource");
    const movingSource = mockMap.getSource("movingUnitSource");
    const lastIds = (source: typeof staticSource) =>
      source?.setData.mock.lastCall?.[0].features.map((f: any) => f.properties.id);
    const movingVisibilityLayer = () =>
      mockMap.map.addLayer.mock.calls
        .map(([layer]: [{ id: string; source?: string; minzoom?: number }]) => layer)
        .find(
          (layer: { id: string; source?: string }) =>
            layer.source === "movingUnitSource" && layer.id !== "unitLayer-moving",
        );
    expect(lastIds(movingSource)).toEqual([]);
    expect(movingVisibilityLayer()).toBeUndefined();

    playback.timeScrubbing = true;
    currentTime.value += 1000;
    await nextTick();

    expect(lastIds(staticSource)).toEqual(["unit-static"]);
    expect(lastIds(movingSource)).toEqual(["unit-moving"]);
    // The zoom limits of a moving unit apply to its layer in the moving source.
    const layer = movingVisibilityLayer();
    expect(layer).toMatchObject({ minzoom: 5 });

    playback.timeScrubbing = false;
    await nextTick();

    expect(lastIds(staticSource)).toEqual(["unit-static", "unit-moving"]);
    emitUnitSourceLoaded(mockMap);
    expect(lastIds(movingSource)).toEqual([]);
    expect(mockMap.map.removeLayer).toHaveBeenCalledWith(layer.id);
  });

  it("refreshes MapLibre units when undo/redo flips unitStateCounter", async () => {
    // Undo/redo of addUnitPosition reverts unitStateCounter (the bump is part of
    // the patch), which drives the redraw via the unitStateCounter watcher.
    const mockMap = createMockMap();
    const unitStateCounter = ref(1);
    const visibleUnits = ref<any[]>([
      {
        id: "unit-undo-redraw",
        sidc: "SFGPUCI----K",
        shortName: "A1",
        name: "Alpha 1",
        _state: {
          location: [11, 21],
        },
      },
    ]);
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-maplibre-undo-redraw",
          currentTime: 0,
          featureStateCounter: 0,
          get unitStateCounter() {
            return unitStateCounter.value;
          },
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => visibleUnits.value),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario });

    const source = mockMap.getSource("unitSource");
    const initialCallCount = source?.setData.mock.calls.length ?? 0;

    // Simulate undo: the position reverts and the counter flips back.
    visibleUnits.value[0]._state.location = [10, 20];
    unitStateCounter.value--;
    await nextTick();

    expect(source?.setData.mock.calls.length).toBeGreaterThan(initialCallCount);
    const setDataCalls = source?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    expect(unitData.features[0].geometry.coordinates).toEqual([10, 20]);
  });

  it("refreshes MapLibre units when unitStateCounter changes after text amplifier updates", async () => {
    const mockMap = createMockMap();
    const unitStateCounter = ref(0);
    const visibleUnits = ref<any[]>([
      {
        id: "unit-live-text-amplifier",
        sidc: "SFGPUCI----K",
        shortName: "A1",
        name: "Alpha 1",
        textAmplifiers: {},
        _state: {
          location: [10, 20],
        },
      },
    ]);
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-live-maplibre-text-amplifier",
          currentTime: 0,
          featureStateCounter: 0,
          get unitStateCounter() {
            return unitStateCounter.value;
          },
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => visibleUnits.value),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario });

    const source = mockMap.getSource("unitSource");
    const initialCallCount = source?.setData.mock.calls.length ?? 0;

    visibleUnits.value[0].textAmplifiers = { additionalInformation: "Ready" };
    unitStateCounter.value++;
    await nextTick();

    expect(source?.setData.mock.calls.length).toBeGreaterThan(initialCallCount);
    const setDataCalls = source?.setData.mock.calls ?? [];
    const unitData = setDataCalls[setDataCalls.length - 1]?.[0];
    const symbolKey = unitData.features[0].properties.symbolKey;
    mockMap.resolveMissingImage(symbolKey);

    expect(symbolGenerator).toHaveBeenCalledWith(
      "SFGPUCI----K",
      expect.objectContaining({ additionalInformation: "Ready" }),
    );
  });

  it("updates unit rotation alignment live when the map setting changes", async () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const pinia = createPinia();
    setActivePinia(pinia);
    const mapSettings = useMapSettingsStore(pinia);
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-unit-rotation-mode",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
      helpers: {
        getUnitById: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [pinia],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.setLayoutProperty.mockClear();
    mapSettings.mapLibreUnitRotationMode = "mixed";
    await nextTick();

    expect(mockMap.map.setLayoutProperty).toHaveBeenCalledWith(
      "unitLayer",
      "icon-rotation-alignment",
      "map",
    );
    expect(mockMap.map.setLayoutProperty).toHaveBeenCalledWith(
      "unitLayer",
      "text-rotation-alignment",
      "viewport",
    );
  });

  it("updates rotation alignment for all unit visibility layers", async () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const pinia = createPinia();
    setActivePinia(pinia);
    const mapSettings = useMapSettingsStore(pinia);
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-unit-rotation-mode-groups",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-1",
            sidc: "SFGPUCI----K",
            shortName: "A1",
            name: "Alpha 1",
            style: {
              limitVisibility: true,
              minZoom: 6,
              maxZoom: 10,
            },
            _state: {
              location: [10, 20],
            },
          },
        ]),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
      helpers: {
        getUnitById: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [pinia],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    const extraUnitLayer = getAddedUnitLayers(mockMap).find(
      (layer: { id: string }) => layer.id !== "unitLayer",
    );
    expect(extraUnitLayer).toBeDefined();

    mockMap.map.setLayoutProperty.mockClear();
    mapSettings.mapLibreUnitRotationMode = "mixed";
    await nextTick();

    expect(mockMap.map.setLayoutProperty).toHaveBeenCalledWith(
      "unitLayer",
      "icon-rotation-alignment",
      "map",
    );
    expect(mockMap.map.setLayoutProperty).toHaveBeenCalledWith(
      extraUnitLayer!.id,
      "icon-rotation-alignment",
      "map",
    );
    expect(mockMap.map.setLayoutProperty).toHaveBeenCalledWith(
      extraUnitLayer!.id,
      "text-rotation-alignment",
      "viewport",
    );
  });

  it("re-applies the current rotation preset when the MapLibre style reloads", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const pinia = createPinia();
    setActivePinia(pinia);
    const mapSettings = useMapSettingsStore(pinia);
    mapSettings.mapLibreUnitRotationMode = "map";
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-style-reload-rotation-mode",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
      helpers: {
        getUnitById: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [pinia],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.removeLayer("unitLayer");
    mockMap.map.removeSource("unitSource");
    mockMap.map.addLayer.mockClear();

    mockMap.emit("style.load");

    expect(getAddedLayerSpec(mockMap, "unitLayer")?.layout).toMatchObject({
      "icon-rotation-alignment": "map",
      "text-rotation-alignment": "map",
    });
  });

  it("syncs the day/night terminator overlay with MapLibre map settings and time", async () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const addGeoJsonOverlay = vi.fn();
    const removeGeoJsonOverlay = vi.fn();
    const pinia = createPinia();
    setActivePinia(pinia);
    const mapSettings = useMapSettingsStore(pinia);
    mapSettings.showDayNightTerminator = true;
    const currentTime = ref(Date.parse("2025-01-01T00:00:00Z"));
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-day-night-overlay",
          get currentTime() {
            return currentTime.value;
          },
          set currentTime(value: number) {
            currentTime.value = value;
          },
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
      helpers: {
        getUnitById: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [pinia],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {
              addGeoJsonOverlay,
              removeGeoJsonOverlay,
            },
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    await flushPromises();

    expect(addGeoJsonOverlay).toHaveBeenCalledWith(
      DAY_NIGHT_TERMINATOR_OVERLAY_ID,
      getDayNightTerminatorGeoJson(currentTime.value),
      DAY_NIGHT_TERMINATOR_OVERLAY_OPTIONS,
    );

    currentTime.value = Date.parse("2025-06-01T12:00:00Z");
    await flushPromises();

    expect(addGeoJsonOverlay).toHaveBeenLastCalledWith(
      DAY_NIGHT_TERMINATOR_OVERLAY_ID,
      getDayNightTerminatorGeoJson(currentTime.value),
      DAY_NIGHT_TERMINATOR_OVERLAY_OPTIONS,
    );

    const updateCount = addGeoJsonOverlay.mock.calls.length;
    currentTime.value = Date.parse("2025-06-01T12:00:30Z");
    await flushPromises();

    expect(addGeoJsonOverlay).toHaveBeenCalledTimes(updateCount);

    currentTime.value = Date.parse("2025-06-01T12:01:00Z");
    await flushPromises();

    expect(addGeoJsonOverlay).toHaveBeenCalledTimes(updateCount + 1);
    expect(addGeoJsonOverlay).toHaveBeenLastCalledWith(
      DAY_NIGHT_TERMINATOR_OVERLAY_ID,
      getDayNightTerminatorGeoJson(currentTime.value),
      DAY_NIGHT_TERMINATOR_OVERLAY_OPTIONS,
    );

    mapSettings.showDayNightTerminator = false;
    await flushPromises();

    expect(removeGeoJsonOverlay).toHaveBeenCalledWith(DAY_NIGHT_TERMINATOR_OVERLAY_ID);

    mapSettings.showDayNightTerminator = true;
    await flushPromises();

    expect(addGeoJsonOverlay).toHaveBeenCalledTimes(updateCount + 2);
  });

  it("renders units that become visible right after mount without needing further interaction", async () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const visibleUnits = ref<any[]>([]);
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-late-visible-units",
          currentTime: 0,
          featureStateCounter: 0,
          unitStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => visibleUnits.value),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [createPinia()],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    const source = mockMap.getSource("unitSource");
    expect(source?.setData).toHaveBeenCalled();
    const initialCallCount = source?.setData.mock.calls.length ?? 0;

    visibleUnits.value = [
      {
        id: "unit-late",
        sidc: "SFGPUCI----K",
        shortName: "B1",
        name: "Bravo 1",
        _state: {
          location: [12, 34],
        },
      },
    ];

    await nextTick();

    const updatedSource = mockMap.getSource("unitSource");
    expect(updatedSource?.setData).toBeDefined();
    expect(updatedSource!.setData.mock.calls.length).toBeGreaterThan(initialCallCount);
  });

  it("creates zoom-bounded MapLibre unit layers for units with visibility limits", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-unit-visibility-groups",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => [
          {
            id: "unit-default",
            sidc: "SFGPUCI----K",
            shortName: "A1",
            name: "Alpha 1",
            _state: {
              location: [10, 20],
            },
          },
          {
            id: "unit-limited",
            sidc: "SFGPUCI----K",
            shortName: "B1",
            name: "Bravo 1",
            style: {
              limitVisibility: true,
              minZoom: 6,
              maxZoom: 10,
            },
            _state: {
              location: [11, 21],
            },
          },
        ]),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [createPinia()],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    const unitLayers = getAddedUnitLayers(mockMap);
    expect(unitLayers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "unitLayer", source: "unitSource" }),
        expect.objectContaining({
          source: "unitSource",
          minzoom: 6,
          maxzoom: 10,
        }),
      ]),
    );

    const extraUnitLayer = unitLayers.find(
      (layer: { id: string }) => layer.id !== "unitLayer",
    );
    expect(extraUnitLayer?.filter).toEqual([
      "==",
      ["get", "visibilityGroup"],
      expect.any(String),
    ]);

    expect(mockMap.getSource("unitSource")?.setData).toHaveBeenCalledWith(
      expect.objectContaining({
        features: expect.arrayContaining([
          expect.objectContaining({
            properties: expect.objectContaining({
              id: "unit-default",
              visibilityGroup: "always",
            }),
          }),
          expect.objectContaining({
            properties: expect.objectContaining({
              id: "unit-limited",
              visibilityGroup: expect.any(String),
            }),
          }),
        ]),
      }),
    );
  });

  it("selects a rendered maplibre feature on click", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const featureSelectSpy = vi.spyOn(searchActions.onFeatureSelectHook, "trigger");
    const refreshScenarioFeatureLayers = vi.fn();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-2",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [createPinia()],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "scenario-feature-layer-1-line" },
        properties: {
          featureId: "feature-1",
          layerId: "layer-1",
        },
      },
    ]);

    mockMap.emit("click", {
      point: { x: 12, y: 20 },
      originalEvent: { shiftKey: false },
    });

    expect(featureSelectSpy).toHaveBeenCalledWith({
      featureId: "feature-1",
      layerId: "layer-1",
      options: { noZoom: true },
    });
  });

  /**
   * Unscoped, the hover query made MapLibre evaluate every layer in the style — the
   * basemap and the whole tactical-draw stack included — only for the collector to
   * discard everything but these four families. It also surfaced as a warning from the
   * adapter's per-feature style expressions on every mouse move.
   */
  it("queries only the layers whose hits it keeps", () => {
    const mockMap = createMockMap();
    mockMap.map.getLayersOrder.mockReturnValue([
      "background",
      "positron-water",
      "unitLayer",
      "scenario-feature-layer-1-line",
      "scenario-kml-layer-kml-1-point-circle",
      "tactical-draw-graphics-group-1-circle",
    ]);
    mountMlMapLogic({
      mockMap,
      activeScenario: createHoverScenario(() => ({ layerItem: undefined })),
    });

    mockMap.emit("mousemove", { point: { x: 12, y: 20 }, originalEvent: {} });

    const [, options] = mockMap.map.queryRenderedFeatures.mock.calls.at(-1)!;
    expect(options?.layers).toEqual([
      "unitLayer",
      "scenario-feature-layer-1-line",
      "scenario-kml-layer-kml-1-point-circle",
    ]);
  });

  it("opens rendered KML features as reference feature details on click", () => {
    const mockMap = createMockMap();
    useMapSelectStore().unitSelectEnabled = false;
    useMapSelectStore().featureSelectEnabled = false;
    mountMlMapLogic({
      mockMap,
      activeScenario: createHoverScenario(() => ({ layerItem: undefined })),
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        id: "rendered-kml-feature",
        layer: { id: "scenario-kml-layer-kml-1-point-circle" },
        properties: {
          __kmlLayerId: "kml-1",
          __kmlLayerName: "KML Layer",
          __kmlFeatureId: "feature-1",
          __kmlName: "KML point",
          description: "<p>Description</p>",
          category: "reference",
        },
      },
    ]);

    mockMap.emit("click", {
      point: { x: 12, y: 20 },
      originalEvent: { shiftKey: false },
    });

    expect(useSelectedItems().activeReferenceFeature.value).toEqual({
      layerId: "kml-1",
      layerName: "KML Layer",
      featureId: "feature-1",
      name: "KML point",
      properties: {
        description: "<p>Description</p>",
        category: "reference",
      },
    });
  });

  it("shows hover tooltip for a named rendered scenario feature", async () => {
    vi.useFakeTimers();
    const mockMap = createMockMap();
    const wrapper = mountMlMapLogic({
      mockMap,
      activeScenario: createHoverScenario((id) => ({
        layerItem: id === "feature-1" ? { name: "Bridge Alpha" } : undefined,
      })),
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "scenario-feature-layer-1-line" },
        properties: {
          featureId: "feature-1",
          layerId: "layer-1",
        },
      },
    ]);

    mockMap.emit("mousemove", {
      point: { x: 100, y: 200 },
      lngLat: { lng: 10, lat: 20 },
    });
    await nextTick();
    vi.advanceTimersByTime(200);
    await nextTick();

    const tooltip = wrapper.find("[data-test='hover-feature-tooltip']");
    expect(tooltip.exists()).toBe(true);
    expect(tooltip.text()).toBe("Bridge Alpha");
    expect(tooltip.attributes("style")).toContain("left: 112px");
    expect(tooltip.attributes("style")).toContain("top: 212px");
    vi.useRealTimers();
  });

  it("hides hover tooltip for unnamed rendered scenario features", async () => {
    vi.useFakeTimers();
    const mockMap = createMockMap();
    const wrapper = mountMlMapLogic({
      mockMap,
      activeScenario: createHoverScenario(() => ({ layerItem: { name: "" } })),
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "scenario-feature-layer-1-line" },
        properties: {
          featureId: "feature-empty",
          layerId: "layer-1",
        },
      },
    ]);

    mockMap.emit("mousemove", {
      point: { x: 100, y: 200 },
      lngLat: { lng: 10, lat: 20 },
    });
    await nextTick();
    vi.advanceTimersByTime(200);
    await nextTick();

    expect(wrapper.find("[data-test='hover-feature-tooltip']").exists()).toBe(false);
    vi.useRealTimers();
  });

  it("uses the first named rendered scenario feature and ignores unit hits", async () => {
    vi.useFakeTimers();
    const mockMap = createMockMap();
    const wrapper = mountMlMapLogic({
      mockMap,
      activeScenario: createHoverScenario((id) => {
        if (id === "feature-empty") return { layerItem: { name: "" } };
        if (id === "feature-1") return { layerItem: { name: "Bridge Alpha" } };
        return { layerItem: undefined };
      }),
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer" },
        properties: { id: "unit-1" },
      },
      {
        layer: { id: "scenario-feature-layer-1-line" },
        properties: {
          featureId: "feature-empty",
          layerId: "layer-1",
        },
      },
      {
        layer: { id: "scenario-feature-layer-1-line" },
        properties: {
          featureId: "feature-1",
          layerId: "layer-1",
        },
      },
    ]);

    mockMap.emit("mousemove", {
      point: { x: 100, y: 200 },
      lngLat: { lng: 10, lat: 20 },
    });
    await nextTick();
    vi.advanceTimersByTime(200);
    await nextTick();

    const tooltip = wrapper.find("[data-test='hover-feature-tooltip']");
    expect(tooltip.exists()).toBe(true);
    expect(tooltip.text()).toBe("Bridge Alpha");
    vi.useRealTimers();
  });

  it("does not show hover tooltip when feature tooltips or hover mode are disabled", async () => {
    vi.useFakeTimers();
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    useMapSettingsStore(pinia).showFeatureTooltip = false;
    const wrapper = mountMlMapLogic({
      mockMap,
      pinia,
      activeScenario: createHoverScenario(() => ({
        layerItem: { name: "Bridge Alpha" },
      })),
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "scenario-feature-layer-1-line" },
        properties: {
          featureId: "feature-1",
          layerId: "layer-1",
        },
      },
    ]);

    mockMap.emit("mousemove", {
      point: { x: 100, y: 200 },
      lngLat: { lng: 10, lat: 20 },
    });
    await nextTick();
    vi.advanceTimersByTime(200);
    await nextTick();
    expect(wrapper.find("[data-test='hover-feature-tooltip']").exists()).toBe(false);

    useMapSettingsStore(pinia).showFeatureTooltip = true;
    useMapSelectStore(pinia).hoverEnabled = false;
    mockMap.emit("mousemove", {
      point: { x: 100, y: 200 },
      lngLat: { lng: 10, lat: 20 },
    });
    await nextTick();
    vi.advanceTimersByTime(200);
    await nextTick();
    expect(wrapper.find("[data-test='hover-feature-tooltip']").exists()).toBe(false);
    vi.useRealTimers();
  });

  it("clears hover tooltip during unit drag and when the pointer leaves the map", async () => {
    vi.useFakeTimers();
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    const unitSettings = useUnitSettingsStore(pinia);
    const unit = {
      id: "unit-1",
      sidc: "SFGPUCI----K",
      shortName: "A1",
      name: "Alpha 1",
      _state: {
        location: [10, 20],
      },
    };
    const wrapper = mountMlMapLogic({
      mockMap,
      pinia,
      activeScenario: {
        ...createHoverScenario((id) => ({
          layerItem: id === "feature-1" ? { name: "Bridge Alpha" } : undefined,
        })),
        store: {
          getMutationCount: () => 0,
          state: {
            id: "scenario-hover-clear",
            currentTime: 0,
            featureStateCounter: 0,
          },
          groupUpdate: (fn: () => void) => fn(),
        },
        unitActions: {
          isUnitHidden: vi.fn(() => false),
          getCombinedSymbolOptions: vi.fn(() => ({})),
          isUnitLocked: vi.fn(() => false),
        },
        geo: {
          everyVisibleUnit: computed(() => [unit]),
          addUnitPosition: vi.fn(),
          getGeometryLayerItemById: vi.fn((id: string) => ({
            layerItem: id === "feature-1" ? { name: "Bridge Alpha" } : undefined,
          })),
        },
        helpers: {
          getUnitById: vi.fn((id: string) => (id === unit.id ? unit : undefined)),
        },
        time: {
          setCurrentTime: vi.fn(),
        },
      } as any,
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "scenario-feature-layer-1-line" },
        properties: {
          featureId: "feature-1",
          layerId: "layer-1",
        },
      },
    ]);
    mockMap.emit("mousemove", {
      point: { x: 100, y: 200 },
      lngLat: { lng: 10, lat: 20 },
    });
    await nextTick();
    vi.advanceTimersByTime(200);
    await nextTick();
    expect(wrapper.find("[data-test='hover-feature-tooltip']").exists()).toBe(true);

    unitSettings.moveUnitEnabled = true;
    await nextTick();
    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer" },
        properties: { id: "unit-1" },
      },
    ]);
    mockMap.emit("mousedown", {
      point: { x: 1, y: 2 },
      lngLat: { lng: 10, lat: 20 },
      preventDefault: vi.fn(),
      originalEvent: {
        shiftKey: false,
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
      },
    });
    mockMap.emit("mousemove", {
      point: { x: 2, y: 3 },
      lngLat: { lng: 11, lat: 21 },
    });
    await nextTick();
    expect(wrapper.find("[data-test='hover-feature-tooltip']").exists()).toBe(false);

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "scenario-feature-layer-1-line" },
        properties: {
          featureId: "feature-1",
          layerId: "layer-1",
        },
      },
    ]);
    mockMap.emit("mouseup", {
      lngLat: { lng: 11, lat: 21 },
    });
    unitSettings.moveUnitEnabled = false;
    await nextTick();
    mockMap.emit("mousemove", {
      point: { x: 100, y: 200 },
      lngLat: { lng: 10, lat: 20 },
    });
    await nextTick();
    vi.advanceTimersByTime(200);
    await nextTick();
    expect(wrapper.find("[data-test='hover-feature-tooltip']").exists()).toBe(true);

    mockMap.emit("mouseleave");
    await nextTick();
    expect(wrapper.find("[data-test='hover-feature-tooltip']").exists()).toBe(false);
    vi.useRealTimers();
  });

  it("keeps unit clicks above feature clicks and updates the pointer cursor for hits", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const unitSelectSpy = vi.spyOn(searchActions.onUnitSelectHook, "trigger");
    const featureSelectSpy = vi.spyOn(searchActions.onFeatureSelectHook, "trigger");
    const refreshScenarioFeatureLayers = vi.fn();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-3",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [createPinia()],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer" },
        properties: { id: "unit-1" },
      },
      {
        layer: { id: "scenario-feature-layer-1-line" },
        properties: {
          featureId: "feature-1",
          layerId: "layer-1",
        },
      },
    ]);

    mockMap.emit("mousemove", { point: { x: 1, y: 2 } });
    mockMap.emit("click", {
      point: { x: 1, y: 2 },
      originalEvent: { shiftKey: false },
    });

    expect(mockMap.canvas.style.cursor).toBe("pointer");
    expect(unitSelectSpy).toHaveBeenCalledWith({
      unitId: "unit-1",
      options: { noZoom: true, revealInOrbat: false },
    });
    expect(featureSelectSpy).not.toHaveBeenCalled();
  });

  it("leaves the cursor owned by an interaction while selection is suppressed", () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-suppressed-hover-cursor",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [pinia],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers: vi.fn() },
          } as any),
          [searchActionsKey as symbol]: createSearchActions(),
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer" },
        properties: { id: "unit-1" },
      },
    ]);
    mockMap.canvas.style.cursor = "crosshair";
    const releaseSuppression = useMapSelectStore(pinia).suppressSelection();

    mockMap.emit("mousemove", { point: { x: 1, y: 2 } });

    expect(mockMap.canvas.style.cursor).toBe("crosshair");
    releaseSuppression();
  });

  it("treats zoom-bounded unit layers as interactive unit hits", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const unitSelectSpy = vi.spyOn(searchActions.onUnitSelectHook, "trigger");
    const refreshScenarioFeatureLayers = vi.fn();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-unit-layer-prefix-hit",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [createPinia()],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer-visibility-group" },
        properties: { id: "unit-1" },
      },
    ]);

    mockMap.emit("click", {
      point: { x: 1, y: 2 },
      originalEvent: { shiftKey: false },
    });

    expect(unitSelectSpy).toHaveBeenCalledWith({
      unitId: "unit-1",
      options: { noZoom: true, revealInOrbat: false },
    });
  });

  it("keeps the crosshair cursor while map placement mode is active", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const pinia = createPinia();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-placement-cursor",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    setActivePinia(pinia);
    const mapSelectStore = useMapSelectStore(pinia);
    mapSelectStore.hoverEnabled = false;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [pinia],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer" },
        properties: { id: "unit-1" },
      },
    ]);

    mockMap.emit("mousemove", { point: { x: 1, y: 2 } });

    expect(mockMap.canvas.style.cursor).toBe("crosshair");
  });

  it("moves a unit when maplibre move mode is enabled", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const addUnitPosition = vi.fn();
    const unit = {
      id: "unit-1",
      sidc: "SFGPUCI----K",
      shortName: "A1",
      name: "Alpha 1",
      _state: {
        location: [10, 20],
      },
    };
    const pinia = createPinia();
    setActivePinia(pinia);
    useUnitSettingsStore(pinia).moveUnitEnabled = true;

    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-move-unit",
          currentTime: 0,
          featureStateCounter: 0,
        },
        groupUpdate: (fn: () => void) => fn(),
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
        isUnitLocked: vi.fn(() => false),
      },
      geo: {
        everyVisibleUnit: computed(() => [unit]),
        addUnitPosition,
      },
      helpers: {
        getUnitById: vi.fn((id: string) => (id === unit.id ? unit : undefined)),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [pinia],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer" },
        properties: { id: "unit-1" },
      },
    ]);

    mockMap.emit("mousedown", {
      point: { x: 1, y: 2 },
      lngLat: { lng: 10, lat: 20 },
      preventDefault: vi.fn(),
      originalEvent: {
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
      },
    });
    mockMap.emit("mousemove", {
      point: { x: 2, y: 3 },
      lngLat: { lng: 12, lat: 23 },
    });
    mockMap.emit("mouseup", {
      lngLat: { lng: 12, lat: 23 },
    });

    expect(addUnitPosition).toHaveBeenCalledWith("unit-1", [12, 23]);
    expect(mockMap.canvas.style.cursor).toBe("");
  });

  it("previews a unit drag in the moving source once per frame", async () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const runFrame = () => frames.splice(0).forEach((callback) => callback(0));
    const mockMap = createMockMap();
    const unitStateCounter = ref(0);
    const units = [
      {
        id: "unit-1",
        sidc: "SFGPUCI----K",
        name: "Alpha 1",
        _state: { location: [10, 20] },
      },
      {
        id: "unit-2",
        sidc: "SFGPUCI----K",
        name: "Alpha 2",
        _state: { location: [30, 40] },
      },
    ];
    const pinia = createPinia();
    setActivePinia(pinia);
    useUnitSettingsStore(pinia).moveUnitEnabled = true;
    const activeScenario = {
      store: {
        getMutationCount: () => unitStateCounter.value,
        state: {
          id: "scenario-drag-preview",
          currentTime: 0,
          featureStateCounter: 0,
          get unitStateCounter() {
            return unitStateCounter.value;
          },
        },
        groupUpdate: (fn: () => void) => fn(),
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
        isUnitLocked: vi.fn(() => false),
      },
      geo: {
        everyVisibleUnit: computed(() => units),
        addUnitPosition: vi.fn((id: string, location: number[]) => {
          units.find((unit) => unit.id === id)!._state = { location };
          unitStateCounter.value++;
        }),
      },
      helpers: {
        getUnitById: vi.fn((id: string) => units.find((unit) => unit.id === id)),
      },
      time: { setCurrentTime: vi.fn() },
    } as any;

    mountMlMapLogic({ mockMap, activeScenario, pinia });

    const staticSource = mockMap.getSource("unitSource");
    const movingSource = mockMap.getSource("movingUnitSource");
    const lastFeatures = (source: typeof staticSource) =>
      source?.setData.mock.lastCall?.[0].features.map((f: any) => ({
        id: f.properties.id,
        coordinates: f.geometry.coordinates,
      }));
    mockMap.map.queryRenderedFeatures.mockReturnValue([
      { layer: { id: "unitLayer" }, properties: { id: "unit-1" } },
    ]);

    mockMap.emit("mousedown", {
      point: { x: 1, y: 2 },
      lngLat: { lng: 10, lat: 20 },
      preventDefault: vi.fn(),
      originalEvent: { preventDefault: vi.fn(), stopPropagation: vi.fn() },
    });
    mockMap.emit("mousemove", { point: { x: 2, y: 3 }, lngLat: { lng: 11, lat: 21 } });
    mockMap.emit("mousemove", { point: { x: 3, y: 4 }, lngLat: { lng: 12, lat: 22 } });
    expect(frames).toHaveLength(1);
    runFrame();

    // Only the latest pointer position of the frame is drawn.
    expect(lastFeatures(staticSource)).toEqual([{ id: "unit-2", coordinates: [30, 40] }]);
    expect(lastFeatures(movingSource)).toEqual([{ id: "unit-1", coordinates: [12, 22] }]);
    const staticCallCount = staticSource?.setData.mock.calls.length;

    mockMap.emit("mousemove", { point: { x: 4, y: 5 }, lngLat: { lng: 13, lat: 23 } });
    runFrame();

    // Later previews leave the static source alone.
    expect(staticSource?.setData.mock.calls.length).toBe(staticCallCount);
    expect(lastFeatures(movingSource)).toEqual([{ id: "unit-1", coordinates: [13, 23] }]);

    mockMap.emit("mouseup", { lngLat: { lng: 13, lat: 23 } });
    await nextTick();

    expect(lastFeatures(staticSource)).toEqual([
      { id: "unit-1", coordinates: [13, 23] },
      { id: "unit-2", coordinates: [30, 40] },
    ]);
    // The dropped unit stays in the moving source until the static source has it.
    expect(lastFeatures(movingSource)).toEqual([{ id: "unit-1", coordinates: [13, 23] }]);
    emitUnitSourceLoaded(mockMap);
    expect(lastFeatures(movingSource)).toEqual([]);
    vi.unstubAllGlobals();
  });

  it("moves a unit on touch drag and restores map gestures afterwards", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const addUnitPosition = vi.fn();
    const unit = {
      id: "unit-1",
      sidc: "SFGPUCI----K",
      shortName: "A1",
      name: "Alpha 1",
      _state: {
        location: [10, 20],
      },
    };
    const pinia = createPinia();
    setActivePinia(pinia);
    useUnitSettingsStore(pinia).moveUnitEnabled = true;

    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-move-touch-unit",
          currentTime: 0,
          featureStateCounter: 0,
        },
        groupUpdate: (fn: () => void) => fn(),
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
        isUnitLocked: vi.fn(() => false),
      },
      geo: {
        everyVisibleUnit: computed(() => [unit]),
        addUnitPosition,
      },
      helpers: {
        getUnitById: vi.fn((id: string) => (id === unit.id ? unit : undefined)),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [pinia],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer" },
        properties: { id: "unit-1" },
      },
    ]);

    mockMap.emit("touchstart", {
      point: { x: 1, y: 2 },
      lngLat: { lng: 10, lat: 20 },
      preventDefault: vi.fn(),
      originalEvent: {
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
      },
    });
    expect(mockMap.dragPan.disable).toHaveBeenCalledTimes(1);
    expect(mockMap.touchZoomRotate.disable).toHaveBeenCalledTimes(1);

    mockMap.emit("touchmove", {
      point: { x: 2, y: 3 },
      lngLat: { lng: 12, lat: 23 },
    });
    mockMap.emit("touchend", {
      lngLat: { lng: 12, lat: 23 },
    });

    expect(addUnitPosition).toHaveBeenCalledWith("unit-1", [12, 23]);
    expect(mockMap.dragPan.enable).toHaveBeenCalledTimes(1);
    expect(mockMap.touchZoomRotate.enable).toHaveBeenCalledTimes(1);
  });

  it("shows a move cursor over movable units while maplibre move mode is enabled", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const unit = {
      id: "unit-1",
      sidc: "SFGPUCI----K",
      shortName: "A1",
      name: "Alpha 1",
      _state: {
        location: [10, 20],
      },
    };
    const pinia = createPinia();
    setActivePinia(pinia);
    useUnitSettingsStore(pinia).moveUnitEnabled = true;

    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-move-hover",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
        isUnitLocked: vi.fn(() => false),
      },
      geo: {
        everyVisibleUnit: computed(() => [unit]),
        addUnitPosition: vi.fn(),
      },
      helpers: {
        getUnitById: vi.fn((id: string) => (id === unit.id ? unit : undefined)),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [pinia],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer" },
        properties: { id: "unit-1" },
      },
    ]);

    mockMap.emit("mousemove", {
      point: { x: 1, y: 2 },
      lngLat: { lng: 10, lat: 20 },
    });

    expect(mockMap.canvas.style.cursor).toBe("move");

    activeScenario.unitActions.isUnitLocked.mockReturnValue(true);

    mockMap.emit("mousemove", {
      point: { x: 1, y: 2 },
      lngLat: { lng: 10, lat: 20 },
    });

    expect(mockMap.canvas.style.cursor).toBe("");
  });

  it("selects a unit on click while maplibre move mode is enabled", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const unitSelectSpy = vi.spyOn(searchActions.onUnitSelectHook, "trigger");
    const refreshScenarioFeatureLayers = vi.fn();
    const unit = {
      id: "unit-1",
      sidc: "SFGPUCI----K",
      shortName: "A1",
      name: "Alpha 1",
      _state: {
        location: [10, 20],
      },
    };
    const pinia = createPinia();
    setActivePinia(pinia);
    useUnitSettingsStore(pinia).moveUnitEnabled = true;

    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-move-select",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
        isUnitLocked: vi.fn(() => false),
      },
      geo: {
        everyVisibleUnit: computed(() => [unit]),
        addUnitPosition: vi.fn(),
      },
      helpers: {
        getUnitById: vi.fn((id: string) => (id === unit.id ? unit : undefined)),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [pinia],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer" },
        properties: { id: "unit-1" },
      },
    ]);

    mockMap.emit("mousedown", {
      point: { x: 1, y: 2 },
      lngLat: { lng: 10, lat: 20 },
      preventDefault: vi.fn(),
      originalEvent: {
        shiftKey: false,
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
      },
    });
    mockMap.emit("mouseup", {
      lngLat: { lng: 10, lat: 20 },
    });

    expect(unitSelectSpy).toHaveBeenCalledWith({
      unitId: "unit-1",
      options: { noZoom: true, revealInOrbat: false },
    });
  });

  it("selects a unit only on its symbol, and deselects on its text amplifiers", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const unitSelectSpy = vi.spyOn(searchActions.onUnitSelectHook, "trigger");

    mountMlMapLogic({
      mockMap,
      activeScenario: createHoverScenario(() => ({})),
      searchActions,
    });

    // The unit sits at (100, 100) with a 40 x 30 px symbol and amplifier text far
    // to its right. MapLibre reports a hit anywhere on the symbol image.
    Object.assign(mockMap.map, {
      project: vi.fn(() => ({ x: 100, y: 100 })),
      getBearing: vi.fn(() => 0),
      getLayoutProperty: vi.fn(() => "viewport"),
    });
    setUnitHitBox(mockMap.map, "symbol-1", [-20, -15, 20, 15]);
    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer" },
        geometry: { type: "Point", coordinates: [10, 20] },
        properties: { id: "unit-1", symbolKey: "symbol-1", symbolRotation: 0 },
      },
    ]);
    const click = (x: number, y: number) =>
      mockMap.emit("click", { point: { x, y }, originalEvent: { shiftKey: false } });

    const { selectedUnitIds } = useSelectedItems();
    selectedUnitIds.value.clear();
    selectedUnitIds.value.add("unit-1");

    // A click on the amplifier text is a click on the empty map, which deselects.
    click(220, 100);
    expect(unitSelectSpy).not.toHaveBeenCalled();
    expect(selectedUnitIds.value.size).toBe(0);

    // Still within the click tolerance of the symbol.
    click(135, 100);
    expect(unitSelectSpy).toHaveBeenCalledTimes(1);

    click(105, 95);
    expect(unitSelectSpy).toHaveBeenCalledTimes(2);
    expect(unitSelectSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ unitId: "unit-1" }),
    );
  });

  it("toggles unit selection on shift+click instead of replacing it", async () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const unitSelectSpy = vi.spyOn(searchActions.onUnitSelectHook, "trigger");
    const refreshScenarioFeatureLayers = vi.fn();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-shift",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    const { selectedUnitIds } = useSelectedItems();
    selectedUnitIds.value.clear();
    selectedUnitIds.value.add("unit-existing");

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [createPinia()],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer" },
        properties: { id: "unit-1" },
      },
    ]);

    const firstMouseDown = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      shiftKey: true,
      button: 0,
      clientX: 1,
      clientY: 2,
    });
    const firstClick = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      shiftKey: true,
      clientX: 1,
      clientY: 2,
    });
    mockMap.canvasContainer.dispatchEvent(firstMouseDown);
    mockMap.canvasContainer.dispatchEvent(firstClick);

    expect(firstMouseDown.defaultPrevented).toBe(true);
    expect(firstClick.defaultPrevented).toBe(true);
    expect(unitSelectSpy).not.toHaveBeenCalled();
    expect(selectedUnitIds.value.has("unit-existing")).toBe(true);
    expect(selectedUnitIds.value.has("unit-1")).toBe(true);

    mockMap.emit("click", {
      point: { x: 1, y: 2 },
      originalEvent: { shiftKey: true },
    });

    expect(selectedUnitIds.value.has("unit-1")).toBe(true);
    expect(selectedUnitIds.value.has("unit-existing")).toBe(true);

    const secondMouseDown = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      shiftKey: true,
      button: 0,
      clientX: 1,
      clientY: 2,
    });
    const secondClick = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      shiftKey: true,
      clientX: 1,
      clientY: 2,
    });
    mockMap.canvasContainer.dispatchEvent(secondMouseDown);
    mockMap.canvasContainer.dispatchEvent(secondClick);

    expect(secondMouseDown.defaultPrevented).toBe(true);
    expect(secondClick.defaultPrevented).toBe(true);
    expect(selectedUnitIds.value.has("unit-1")).toBe(false);
    expect(selectedUnitIds.value.has("unit-existing")).toBe(true);

    mockMap.emit("click", {
      point: { x: 1, y: 2 },
      originalEvent: { shiftKey: true },
    });

    expect(unitSelectSpy).not.toHaveBeenCalled();
    expect(selectedUnitIds.value.has("unit-existing")).toBe(true);
    expect(selectedUnitIds.value.has("unit-1")).toBe(false);

    mockMap.canvasContainer.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        shiftKey: true,
        button: 0,
        clientX: 1,
        clientY: 2,
      }),
    );
    window.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        cancelable: true,
        shiftKey: true,
        button: 0,
        clientX: 1,
        clientY: 2,
      }),
    );
    await new Promise((resolve) => window.setTimeout(resolve, 0));

    const unrelatedClick = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      clientX: 1,
      clientY: 2,
    });
    mockMap.canvasContainer.dispatchEvent(unrelatedClick);

    expect(unrelatedClick.defaultPrevented).toBe(false);
  });

  it("clears the selection when clicking empty map area", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-empty-click",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    const { selectedUnitIds, selectedFeatureIds } = useSelectedItems();
    selectedUnitIds.value.clear();
    selectedFeatureIds.value.clear();
    selectedUnitIds.value.add("unit-existing");
    selectedFeatureIds.value.add("feature-existing");

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [createPinia()],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([]);

    mockMap.emit("click", {
      point: { x: 1, y: 2 },
      originalEvent: { shiftKey: false },
    });

    expect(selectedUnitIds.value.size).toBe(0);
    expect(selectedFeatureIds.value.size).toBe(0);
  });

  it("clears the selection when clicking empty map area in move mode", () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    useUnitSettingsStore(pinia).moveUnitEnabled = true;
    useRecordingStore(pinia).isRecordingLocation = true;
    const { selectedUnitIds } = useSelectedItems();
    selectedUnitIds.value.clear();
    selectedUnitIds.value.add("unit-existing");

    mountMlMapLogic({ mockMap, activeScenario: createHoverScenario(() => ({})), pinia });
    mockMap.map.queryRenderedFeatures.mockReturnValue([]);

    mockMap.emit("click", { point: { x: 1, y: 2 }, originalEvent: { shiftKey: true } });
    expect(selectedUnitIds.value.has("unit-existing")).toBe(true);

    mockMap.emit("click", { point: { x: 1, y: 2 }, originalEvent: { shiftKey: false } });
    expect(selectedUnitIds.value.size).toBe(0);
  });

  it("preserves the selection when shift+clicking empty map area", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-empty-shift-click",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    const { selectedUnitIds, selectedFeatureIds } = useSelectedItems();
    selectedUnitIds.value.clear();
    selectedFeatureIds.value.clear();
    selectedUnitIds.value.add("unit-existing");

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [createPinia()],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([]);

    mockMap.emit("click", {
      point: { x: 1, y: 2 },
      originalEvent: { shiftKey: true },
    });

    expect(selectedUnitIds.value.has("unit-existing")).toBe(true);
  });

  it("does not add a unit to the selection on shift+click when features are selected", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const unitSelectSpy = vi.spyOn(searchActions.onUnitSelectHook, "trigger");
    const refreshScenarioFeatureLayers = vi.fn();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-cross-type",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    const { selectedUnitIds, selectedFeatureIds } = useSelectedItems();
    selectedUnitIds.value.clear();
    selectedFeatureIds.value.clear();
    selectedFeatureIds.value.add("feature-existing");

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [createPinia()],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "unitLayer" },
        properties: { id: "unit-1" },
      },
    ]);

    mockMap.emit("click", {
      point: { x: 1, y: 2 },
      originalEvent: { shiftKey: true },
    });

    expect(unitSelectSpy).not.toHaveBeenCalled();
    expect(selectedUnitIds.value.has("unit-1")).toBe(false);
    expect(selectedFeatureIds.value.has("feature-existing")).toBe(true);
  });

  it("toggles feature selection on shift+click instead of replacing it", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const featureSelectSpy = vi.spyOn(searchActions.onFeatureSelectHook, "trigger");
    const refreshScenarioFeatureLayers = vi.fn();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-shift-feature",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    const { selectedFeatureIds } = useSelectedItems();
    selectedFeatureIds.value.clear();
    selectedFeatureIds.value.add("feature-existing");

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [createPinia()],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "scenario-feature-layer-1-line" },
        properties: {
          featureId: "feature-1",
          layerId: "layer-1",
        },
      },
    ]);

    // MapLibre's box-zoom handler swallows the synthetic `click` for shift+click,
    // so feature selection must be driven by the native canvas mousedown, exactly
    // like units. Emitting the synthetic click is not enough in the real app.
    const firstMouseDown = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      shiftKey: true,
      button: 0,
      clientX: 1,
      clientY: 2,
    });
    const firstClick = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      shiftKey: true,
      clientX: 1,
      clientY: 2,
    });
    mockMap.canvasContainer.dispatchEvent(firstMouseDown);
    mockMap.canvasContainer.dispatchEvent(firstClick);

    expect(firstMouseDown.defaultPrevented).toBe(true);
    expect(firstClick.defaultPrevented).toBe(true);
    expect(featureSelectSpy).not.toHaveBeenCalled();
    expect(selectedFeatureIds.value.has("feature-existing")).toBe(true);
    expect(selectedFeatureIds.value.has("feature-1")).toBe(true);

    // A synthetic shift+click that does slip through must not double-toggle the
    // feature the native mousedown already handled.
    mockMap.emit("click", {
      point: { x: 1, y: 2 },
      originalEvent: { shiftKey: true },
    });

    expect(featureSelectSpy).not.toHaveBeenCalled();
    expect(selectedFeatureIds.value.has("feature-1")).toBe(true);

    const secondMouseDown = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      shiftKey: true,
      button: 0,
      clientX: 1,
      clientY: 2,
    });
    const secondClick = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      shiftKey: true,
      clientX: 1,
      clientY: 2,
    });
    mockMap.canvasContainer.dispatchEvent(secondMouseDown);
    mockMap.canvasContainer.dispatchEvent(secondClick);

    expect(secondMouseDown.defaultPrevented).toBe(true);
    expect(secondClick.defaultPrevented).toBe(true);
    expect(selectedFeatureIds.value.has("feature-1")).toBe(false);
    expect(selectedFeatureIds.value.has("feature-existing")).toBe(true);
  });

  it("ignores feature shift+click when feature selection is disabled", () => {
    const mockMap = createMockMap();
    const pinia = createPinia();
    setActivePinia(pinia);
    useMapSelectStore().featureSelectEnabled = false;

    const { selectedFeatureIds } = useSelectedItems();
    selectedFeatureIds.value.clear();

    mountMlMapLogic({
      mockMap,
      activeScenario: createHoverScenario(() => ({ layerItem: undefined })),
      pinia,
    });

    mockMap.map.queryRenderedFeatures.mockReturnValue([
      {
        layer: { id: "scenario-feature-layer-1-line" },
        properties: {
          featureId: "feature-1",
          layerId: "layer-1",
        },
      },
    ]);

    const mouseDown = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      shiftKey: true,
      button: 0,
      clientX: 1,
      clientY: 2,
    });
    mockMap.canvasContainer.dispatchEvent(mouseDown);

    expect(mouseDown.defaultPrevented).toBe(false);
    expect(selectedFeatureIds.value.size).toBe(0);
  });

  it("opens the export tool panel when the export scenario action is triggered", async () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const pinia = createPinia();
    const uiStore = useUiStore(pinia);
    uiStore.showLeftPanel = false;
    uiStore.mobilePanelOpen = false;
    uiStore.activeTabIndex = 0;
    uiStore.requestExportTool = false;
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-export",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [pinia],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    await searchActions.onScenarioActionHook.trigger({ action: "exportToImage" });
    await flushPromises();

    // The action now opens the sidebar's Tools tab rather than performing a
    // direct PNG save, so the quick-save helper must not be called automatically.
    expect(uiStore.showLeftPanel).toBe(true);
    expect(uiStore.mobilePanelOpen).toBe(true);
    expect(uiStore.activeTabIndex).toBe(TAB_TOOLS);
    expect(uiStore.requestExportTool).toBe(true);
    expect(saveMapLibreMapAsPng).not.toHaveBeenCalled();
  });

  it("does not throw when history waypoint layers are temporarily missing during style reload", () => {
    const mockMap = createMockMap();
    const searchActions = createSearchActions();
    const refreshScenarioFeatureLayers = vi.fn();
    const activeScenario = {
      store: {
        getMutationCount: () => 0,
        state: {
          id: "scenario-missing-history-layer",
          currentTime: 0,
          featureStateCounter: 0,
        },
      },
      unitActions: {
        isUnitHidden: vi.fn(() => false),
        getCombinedSymbolOptions: vi.fn(() => ({})),
      },
      geo: {
        everyVisibleUnit: computed(() => []),
      },
      time: {
        setCurrentTime: vi.fn(),
      },
      helpers: {
        getUnitById: vi.fn(),
      },
    } as any;

    mount(MlMapLogic, {
      props: {
        mlMap: mockMap.map,
        activeScenario,
      },
      global: {
        plugins: [createPinia()],
        provide: {
          [activeScenarioMapEngineKey as symbol]: shallowRef({
            map: {},
            layers: { refreshScenarioFeatureLayers },
          } as any),
          [searchActionsKey as symbol]: searchActions,
        },
      },
    });

    mockMap.map.queryRenderedFeatures.mockImplementation(
      (_point: unknown, options?: any) => {
        if (
          options?.layers?.includes("unitHistoryWaypointLayer") &&
          !mockMap.map.getLayer("unitHistoryWaypointLayer")
        ) {
          throw new Error(
            "The layer 'unitHistoryWaypointLayer' does not exist in the map's style and cannot be queried for features.",
          );
        }
        return [];
      },
    );

    mockMap.map.removeLayer("unitHistoryWaypointLayer");

    expect(() => {
      mockMap.emit("click", {
        point: { x: 10, y: 12 },
        lngLat: { lng: 1, lat: 2 },
        originalEvent: {
          shiftKey: false,
          ctrlKey: false,
          metaKey: false,
          altKey: false,
        },
      });
    }).not.toThrow();
  });

  describe("control measure selection", () => {
    function createControlMeasureHarness(
      ownsPixel: boolean,
      // A plain shape sitting directly under the control measure, unless the caller
      // wants something else under there (e.g. a unit).
      renderedFeatures: unknown[] = [
        {
          layer: { id: "scenario-feature-layer-1-line" },
          properties: { featureId: "feature-1", layerId: "layer-1" },
        },
      ],
      scenarioDraw?: {
        startControlMeasureEdit: (featureId: string) => void;
        controlMeasureEditFeatureId?: { value: string | null };
        controlMeasureSelectedPart?: { value: number | undefined };
      },
    ) {
      const mockMap = createMockMap();
      const searchActions = createSearchActions();
      const featureSelectSpy = vi.spyOn(searchActions.onFeatureSelectHook, "trigger");
      const unitSelectSpy = vi.spyOn(searchActions.onUnitSelectHook, "trigger");
      const refreshScenarioFeatureLayers = vi.fn();
      const ownsInteractionAt = vi.fn(() =>
        ownsPixel ? { layer: "graphics", feature: {}, measureId: "cm-1" } : null,
      );
      const pointSymbolAt = vi.fn((): string | null => null);
      const activeScenario = {
        store: {
          getMutationCount: () => 0,
          state: {
            id: "scenario-control-measure-pick",
            currentTime: 0,
            featureStateCounter: 0,
          },
        },
        unitActions: {
          isUnitHidden: vi.fn(() => false),
          getCombinedSymbolOptions: vi.fn(() => ({})),
        },
        geo: {
          everyVisibleUnit: computed(() => []),
          getLayerItemById: vi.fn((id: string) => ({
            layerItem: { id, kind: "tacticalGraphic" },
            layer: { id: "layer-1" },
          })),
        },
        time: { setCurrentTime: vi.fn() },
      } as any;

      mount(MlMapLogic, {
        props: { mlMap: mockMap.map, activeScenario },
        global: {
          plugins: [createPinia()],
          provide: {
            [activeScenarioMapEngineKey as symbol]: shallowRef({
              map: {},
              layers: { refreshScenarioFeatureLayers },
              draw: {
                ownsInteractionAt,
                pointSymbolAt,
                consumedPointerCycle: () => false,
              },
            } as any),
            [searchActionsKey as symbol]: searchActions,
            ...(scenarioDraw ? { [scenarioDrawKey as symbol]: scenarioDraw } : {}),
          },
        },
      });

      mockMap.map.queryRenderedFeatures.mockReturnValue(renderedFeatures);

      return {
        mockMap,
        featureSelectSpy,
        unitSelectSpy,
        ownsInteractionAt,
        pointSymbolAt,
      };
    }

    it("selects a point symbol clicked anywhere on its drawn footprint", () => {
      // Geometry is only the anchor, so `ownsInteractionAt` misses the body.
      const h = createControlMeasureHarness(false);
      h.pointSymbolAt.mockReturnValue("ps-1");

      h.mockMap.emit("click", {
        point: { x: 1, y: 2 },
        originalEvent: { shiftKey: false },
      });

      expect(h.pointSymbolAt).toHaveBeenCalledWith([1, 2], { above: undefined });
      expect(h.featureSelectSpy).toHaveBeenCalledWith({
        featureId: "ps-1",
        layerId: "layer-1",
        options: { noZoom: true },
      });
    });

    it("selects a point symbol drawn over the control measure whose geometry was hit", () => {
      const h = createControlMeasureHarness(true);
      h.pointSymbolAt.mockReturnValue("ps-1");

      h.mockMap.emit("click", {
        point: { x: 1, y: 2 },
        originalEvent: { shiftKey: false },
      });

      expect(h.pointSymbolAt).toHaveBeenCalledWith([1, 2], { above: "cm-1" });
      expect(h.featureSelectSpy).toHaveBeenCalledWith({
        featureId: "ps-1",
        layerId: "layer-1",
        options: { noZoom: true },
      });
    });

    it("leaves an edit handle hit to the session, without testing footprints", () => {
      const h = createControlMeasureHarness(true);
      h.ownsInteractionAt.mockReturnValue({
        layer: "handles",
        feature: {},
        measureId: "cm-1",
      } as never);
      h.pointSymbolAt.mockReturnValue("ps-1");

      h.mockMap.emit("click", {
        point: { x: 1, y: 2 },
        originalEvent: { shiftKey: false },
      });

      expect(h.pointSymbolAt).not.toHaveBeenCalled();
    });

    it.each([false, true])(
      "selects the control measure instead of the plain shape under it (move mode: %s)",
      (moveMode) => {
        const h = createControlMeasureHarness(true);
        useUnitSettingsStore().moveUnitEnabled = moveMode;

        h.mockMap.emit("click", {
          point: { x: 1, y: 2 },
          originalEvent: { shiftKey: false },
        });

        expect(h.ownsInteractionAt).toHaveBeenCalledWith([1, 2], {
          originalEvent: { shiftKey: false },
        });
        expect(h.featureSelectSpy).toHaveBeenCalledWith({
          featureId: "cm-1",
          layerId: "layer-1",
          options: { noZoom: true },
        });
        // Topmost wins: the plain shape underneath is unreachable until stage two
        // unifies the renderers (ADR-0006). This is the accepted, documented cost.
        expect(h.featureSelectSpy).not.toHaveBeenCalledWith(
          expect.objectContaining({ featureId: "feature-1" }),
        );
      },
    );

    it.each([false, true])(
      "enters edit mode when clicking the selected control measure again (move mode: %s)",
      (moveMode) => {
        const startControlMeasureEdit = vi.fn();
        const { selectedFeatureIds } = useSelectedItems();
        selectedFeatureIds.value = new Set(["cm-1"]);
        const h = createControlMeasureHarness(true, [], {
          startControlMeasureEdit,
        });
        useUnitSettingsStore().moveUnitEnabled = moveMode;

        h.mockMap.emit("click", {
          point: { x: 1, y: 2 },
          originalEvent: { shiftKey: false },
        });

        expect(startControlMeasureEdit).toHaveBeenCalledWith("cm-1");
        expect(h.featureSelectSpy).not.toHaveBeenCalled();
      },
    );

    it("shows the pointer cursor when hovering a control measure", () => {
      const h = createControlMeasureHarness(true, []);
      const originalEvent = { type: "mousemove" };

      h.mockMap.emit("mousemove", {
        point: { x: 1, y: 2 },
        originalEvent,
      });

      expect(h.ownsInteractionAt).toHaveBeenCalledWith([1, 2], {
        tolerance: 6,
        originalEvent,
      });
      expect(h.mockMap.canvas.style.cursor).toBe("pointer");
    });

    it("shows the grab cursor over control-measure edit handles", () => {
      const h = createControlMeasureHarness(true, []);
      h.ownsInteractionAt.mockReturnValue({
        layer: "handles",
        feature: {},
        measureId: "cm-1",
      });

      h.mockMap.emit("mousemove", {
        point: { x: 1, y: 2 },
        originalEvent: { type: "mousemove" },
      });

      expect(h.mockMap.canvas.style.cursor).toBe("grab");
    });

    it("keeps a unit under a control measure selectable", () => {
      // ADR-0006 scopes the short-circuit to the plain-feature query. Units outrank
      // everything drawn over them (see `collectInteractiveFeatures`), so an area
      // graphic covering a formation must not swallow clicks on its units.
      const h = createControlMeasureHarness(true, [
        { layer: { id: "unitLayer" }, properties: { id: "unit-1" } },
        {
          layer: { id: "scenario-feature-layer-1-line" },
          properties: { featureId: "feature-1", layerId: "layer-1" },
        },
      ]);

      h.mockMap.emit("click", {
        point: { x: 1, y: 2 },
        originalEvent: { shiftKey: false },
      });

      expect(h.unitSelectSpy).toHaveBeenCalledWith({
        unitId: "unit-1",
        options: { noZoom: true, revealInOrbat: false },
      });
      expect(h.featureSelectSpy).not.toHaveBeenCalled();
    });

    it("keeps unit hover above a control measure", () => {
      const h = createControlMeasureHarness(true, [
        { layer: { id: "unitLayer" }, properties: { id: "unit-1" } },
      ]);

      h.mockMap.emit("mousemove", {
        point: { x: 1, y: 2 },
        originalEvent: { type: "mousemove" },
      });

      expect(h.mockMap.canvas.style.cursor).toBe("pointer");
      expect(h.ownsInteractionAt).not.toHaveBeenCalled();
    });

    it("keeps a unit under a control measure shift-selectable", () => {
      const h = createControlMeasureHarness(true, [
        { layer: { id: "unitLayer" }, properties: { id: "unit-1" } },
      ]);
      const { selectedUnitIds, selectedFeatureIds } = useSelectedItems();
      selectedUnitIds.value.clear();
      selectedFeatureIds.value.clear();

      h.mockMap.canvasContainer.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          shiftKey: true,
          button: 0,
          clientX: 1,
          clientY: 2,
        }),
      );

      expect(selectedUnitIds.value.has("unit-1")).toBe(true);
      expect(selectedFeatureIds.value.has("cm-1")).toBe(false);
    });

    it("falls through to the plain query when tactical-draw owns nothing", () => {
      const h = createControlMeasureHarness(false);

      h.mockMap.emit("click", {
        point: { x: 1, y: 2 },
        originalEvent: { shiftKey: false },
      });

      expect(h.featureSelectSpy).toHaveBeenCalledWith({
        featureId: "feature-1",
        layerId: "layer-1",
        options: { noZoom: true },
      });
    });

    it("short-circuits the native shift+click path too", () => {
      const h = createControlMeasureHarness(true);
      const { selectedFeatureIds, selectedUnitIds } = useSelectedItems();
      selectedFeatureIds.value.clear();
      // Additive feature selection is refused while units are selected, and the
      // selection stores are module-global across tests.
      selectedUnitIds.value.clear();

      // Shift+mousedown, not the synthetic click: MapLibre's box-zoom handler eats
      // the click, so additive selection runs off the native event.
      h.mockMap.canvasContainer.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          shiftKey: true,
          button: 0,
          clientX: 1,
          clientY: 2,
        }),
      );

      expect(selectedFeatureIds.value.has("cm-1")).toBe(true);
      expect(selectedFeatureIds.value.has("feature-1")).toBe(false);
    });

    describe("shift on the body of the graphic under edit", () => {
      function shiftPressCm1(
        editedId: string,
        selectedPart: number | undefined,
        { suppressed = false } = {},
      ) {
        const h = createControlMeasureHarness(true, [], {
          startControlMeasureEdit: vi.fn(),
          controlMeasureEditFeatureId: { value: editedId },
          controlMeasureSelectedPart: { value: selectedPart },
        });
        // A toolbar-armed edit holds map selection off for as long as it is open.
        if (suppressed) useMapSelectStore().suppressSelection();
        const { selectedFeatureIds, selectedUnitIds } = useSelectedItems();
        selectedFeatureIds.value.clear();
        selectedUnitIds.value.clear();
        selectedFeatureIds.value.add("cm-1");
        const down = new MouseEvent("mousedown", {
          bubbles: true,
          cancelable: true,
          shiftKey: true,
          button: 0,
          clientX: 1,
          clientY: 2,
        });
        h.mockMap.canvasContainer.dispatchEvent(down);
        return { h, down, selectedFeatureIds };
      }

      it("leaves a flow click to the engine, with box zoom held so the click arrives", () => {
        // Toggling selection here would drop the arrow out of the edit being extended.
        const { h, down, selectedFeatureIds } = shiftPressCm1("cm-1", 0, {
          suppressed: true,
        });

        expect(selectedFeatureIds.value.has("cm-1")).toBe(true);
        expect(down.defaultPrevented).toBe(false);
        expect(h.mockMap.boxZoom.isEnabled()).toBe(false);
        window.dispatchEvent(new MouseEvent("mouseup"));
        expect(h.mockMap.boxZoom.isEnabled()).toBe(true);
      });

      it("still toggles a graphic under edit that has no flows", () => {
        const { selectedFeatureIds } = shiftPressCm1("cm-1", undefined);
        expect(selectedFeatureIds.value.has("cm-1")).toBe(false);
      });

      it("still toggles a graphic other than the one under edit", () => {
        const { selectedFeatureIds } = shiftPressCm1("cm-2", 0);
        expect(selectedFeatureIds.value.has("cm-1")).toBe(false);
      });
    });

    it("leaves shift on an edit handle to tactical-draw's angle constraint", () => {
      // Toggling selection here would drop the graphic out of its own edit.
      const h = createControlMeasureHarness(true);
      h.ownsInteractionAt.mockReturnValue({
        layer: "handles",
        feature: {},
        measureId: "cm-1",
      });
      const { selectedFeatureIds, selectedUnitIds } = useSelectedItems();
      selectedFeatureIds.value.clear();
      selectedUnitIds.value.clear();
      selectedFeatureIds.value.add("cm-1");

      const down = new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        shiftKey: true,
        button: 0,
        clientX: 1,
        clientY: 2,
      });
      h.mockMap.canvasContainer.dispatchEvent(down);

      expect(selectedFeatureIds.value.has("cm-1")).toBe(true);
      expect(down.defaultPrevented).toBe(false);
      // MapLibre's Shift box zoom is held for the press, then handed back.
      expect(h.mockMap.boxZoom.isEnabled()).toBe(false);
      window.dispatchEvent(new MouseEvent("mouseup"));
      expect(h.mockMap.boxZoom.isEnabled()).toBe(true);
    });
  });
});
