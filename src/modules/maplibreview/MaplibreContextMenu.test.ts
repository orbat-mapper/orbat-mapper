// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, inject, nextTick, ref, toRef } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import {
  activeLayerKey,
  activeScenarioKey,
  mapHellfireKey,
  mapOrbitKey,
  searchActionsKey,
  timeModalKey,
} from "@/components/injects";
import MaplibreContextMenu from "@/modules/maplibreview/MaplibreContextMenu.vue";
import { useMaplibreLayersStore } from "@/stores/maplibreLayersStore";
import { usePlaybackStore } from "@/stores/playbackStore";
import { useUiStore } from "@/stores/uiStore";
import { useSelectedItems } from "@/stores/selectedStore";
import { useRecordingStore } from "@/stores/recordingStore";
import { useMapSettingsStore } from "@/stores/mapSettingsStore";
import {
  canConvertViaPointToWaypoint,
  canConvertWaypointToViaPoint,
  findFollowingLocationState,
  getLegDepartureWindow,
} from "@/scenariostore/unitTrackConversions";

vi.mock("@/composables/mainToolbarData", () => ({
  useActiveSidc: () => ({
    sidc: ref("SFGPUCI----K"),
    symbolOptions: ref({}),
  }),
}));

vi.mock("@/stores/dragStore", () => ({
  useActiveUnitStore: () => ({
    activeParent: ref({
      id: "parent-1",
      subUnits: [],
    }),
  }),
}));

vi.mock("@/stores/mainToolbarStore.ts", () => ({
  useMainToolbarStore: () => ({
    currentDrawStyle: {},
  }),
}));

vi.mock("@/stores/timeFormatStore", () => ({
  useTimeFormatStore: () => ({
    scenarioFormatter: {
      format: (value: number) => `time:${value}`,
    },
  }),
}));

vi.mock("@/modules/scenarioeditor/featureLayerUtils", () => ({
  getGeometryIcon: vi.fn(() =>
    defineComponent({
      name: "GeometryIconStub",
      template: "<span />",
    }),
  ),
}));

const radioGroupKey = Symbol("radio-group");

const ContextMenuStub = defineComponent({
  name: "ContextMenu",
  template: "<div><slot /></div>",
});

const ContextMenuTriggerStub = defineComponent({
  name: "ContextMenuTrigger",
  template: "<div><slot /></div>",
});

const ContextMenuContentStub = defineComponent({
  name: "ContextMenuContent",
  template: "<div><slot /></div>",
});

const ContextMenuItemStub = defineComponent({
  name: "ContextMenuItem",
  emits: ["select"],
  setup(_, { emit, slots }) {
    return () =>
      h(
        "button",
        {
          type: "button",
          onClick: () => emit("select", new Event("select")),
        },
        slots.default?.(),
      );
  },
});

const ContextMenuCheckboxItemStub = defineComponent({
  name: "ContextMenuCheckboxItem",
  props: {
    modelValue: {
      type: Boolean,
      required: true,
    },
  },
  emits: ["update:modelValue", "select"],
  setup(props, { emit, slots }) {
    return () =>
      h(
        "button",
        {
          type: "button",
          onClick: () => {
            emit("update:modelValue", !props.modelValue);
            emit("select", new Event("select"));
          },
        },
        slots.default?.(),
      );
  },
});

const ContextMenuSeparatorStub = defineComponent({
  name: "ContextMenuSeparator",
  template: "<div />",
});

const ContextMenuShortcutStub = defineComponent({
  name: "ContextMenuShortcut",
  template: "<span><slot /></span>",
});

const ContextMenuSubStub = defineComponent({
  name: "ContextMenuSub",
  template: "<div><slot /></div>",
});

const ContextMenuSubContentStub = defineComponent({
  name: "ContextMenuSubContent",
  template: "<div><slot /></div>",
});

const ContextMenuSubTriggerStub = defineComponent({
  name: "ContextMenuSubTrigger",
  template: "<div><slot /></div>",
});

const ContextMenuRadioGroupStub = defineComponent({
  name: "ContextMenuRadioGroup",
  props: {
    modelValue: {
      type: String,
      required: true,
    },
  },
  emits: ["update:modelValue"],
  setup(props, { emit, slots }) {
    const group = {
      modelValue: toRef(props, "modelValue"),
      setValue: (value: string) => emit("update:modelValue", value),
    };
    return () => h("div", { "data-testid": "radio-group" }, [slots.default?.()]);
  },
  provide() {
    return {
      [radioGroupKey]: {
        modelValue: toRef(this.$props, "modelValue"),
        setValue: (value: string) => this.$emit("update:modelValue", value),
      },
    };
  },
});

const ContextMenuRadioItemStub = defineComponent({
  name: "ContextMenuRadioItem",
  props: {
    value: {
      type: String,
      required: true,
    },
  },
  emits: ["select"],
  setup(props, { emit, slots }) {
    const group = inject<{ setValue: (value: string) => void }>(radioGroupKey)!;
    return () =>
      h(
        "button",
        {
          type: "button",
          "data-value": props.value,
          onClick: () => {
            group.setValue(props.value);
            emit("select", new Event("select"));
          },
        },
        slots.default?.(),
      );
  },
});

describe("MaplibreContextMenu", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.useRealTimers();
    useSelectedItems().clear();
    const mapSettings = useMapSettingsStore();
    mapSettings.coordinateFormat = "DecimalDegrees";
    mapSettings.showLocation = true;
    mapSettings.showScaleLine = true;
    mapSettings.showFeatureTooltip = true;
    mapSettings.mapLibreUnitRotationMode = "screen";
    const playback = usePlaybackStore();
    playback.playbackRunning = false;
    playback.playbackLooping = false;
    playback.clearMarkers();
  });

  function mountMenu(props?: Record<string, unknown>) {
    const feature = {
      id: "feature-1",
      name: "Feature 1",
    };
    const unit = {
      id: "unit-1",
      sidc: "SFGPUCI----K",
      name: "Unit 1",
      location: [0, 0],
      state: [{ id: "state-1", t: 1000, location: [2, 0], via: [[1, 0]] }],
    } as any;
    const getUnit = (id: string) => (id === "unit-1" ? unit : undefined);
    const scenario = {
      store: {
        state: {
          currentTime: 123,
          info: { timeZone: "UTC" },
        },
        groupUpdate: (fn: () => void) => fn(),
      },
      unitActions: {
        getCombinedSymbolOptions: vi.fn(() => ({})),
        isUnitLocked: vi.fn(() => false),
        createSubordinateUnit: vi.fn(() => "unit-2"),
        // Delegate to the real rules, so the menu's enablement stays in sync
        // with what the store actions actually allow.
        canConvertViaPointToWaypoint: vi.fn(
          (id: string, stateIndex: number, viaIndex: number) => {
            const u = getUnit(id);
            return !!u && canConvertViaPointToWaypoint(u, stateIndex, viaIndex);
          },
        ),
        canConvertWaypointToViaPoint: vi.fn((id: string, stateIndex: number) => {
          const u = getUnit(id);
          return !!u && canConvertWaypointToViaPoint(u, stateIndex);
        }),
        convertViaPointToWaypoint: vi.fn(),
        convertWaypointToViaPoint: vi.fn(),
        getLegDepartureWindow: vi.fn((id: string, stateIndex: number) => {
          const u = getUnit(id);
          return u ? getLegDepartureWindow(u, stateIndex) : null;
        }),
        getLegAfterWaypoint: vi.fn((id: string, stateIndex: number) => {
          const u = getUnit(id);
          const following = u && findFollowingLocationState(u, stateIndex);
          const window = following && getLegDepartureWindow(u, following.index);
          return window ? { stateIndex: following.index, window } : null;
        }),
        setLegDepartureTime: vi.fn(() => true),
      },
      geo: {
        addUnitPosition: vi.fn(),
        addFeature: vi.fn(),
        getLayerById: vi.fn(() => ({ id: "layer-1", items: [] })),
        getGeometryLayerItemById: vi.fn((id: string) => ({
          layerItem: id === "feature-1" ? feature : undefined,
        })),
        layerItemsLayers: ref([{ id: "layer-1", items: [] }]),
      },
      helpers: {
        getUnitById: vi.fn(getUnit),
      },
    } as any;
    const searchHooks = {
      onScenarioActionHook: {
        trigger: vi.fn(),
      },
    } as any;
    const timeModal = { getModalTimestamp: vi.fn(async () => 500 as number | undefined) };

    const wrapper = mount(MaplibreContextMenu, {
      props,
      slots: {
        default: "<div data-testid='trigger'>Trigger</div>",
      },
      global: {
        provide: {
          [activeScenarioKey as symbol]: scenario,
          [activeLayerKey as symbol]: ref("layer-1"),
          [searchActionsKey as symbol]: searchHooks,
          [mapOrbitKey as symbol]: {
            isOrbiting: ref(false),
            startOrbit: vi.fn(),
            stopOrbit: vi.fn(),
          },
          [mapHellfireKey as symbol]: { launch: vi.fn() },
          [timeModalKey as symbol]: timeModal,
        },
        stubs: {
          ContextMenu: ContextMenuStub,
          ContextMenuTrigger: ContextMenuTriggerStub,
          ContextMenuContent: ContextMenuContentStub,
          ContextMenuItem: ContextMenuItemStub,
          ContextMenuCheckboxItem: ContextMenuCheckboxItemStub,
          ContextMenuSeparator: ContextMenuSeparatorStub,
          ContextMenuShortcut: ContextMenuShortcutStub,
          ContextMenuSub: ContextMenuSubStub,
          ContextMenuSubContent: ContextMenuSubContentStub,
          ContextMenuSubTrigger: ContextMenuSubTriggerStub,
          ContextMenuRadioGroup: ContextMenuRadioGroupStub,
          ContextMenuRadioItem: ContextMenuRadioItemStub,
          MilitarySymbol: true,
          UnitSymbol: true,
          TerrainMenu: true,
          UnitHaloMenu: true,
        },
      },
    });

    return { wrapper, scenario, searchHooks, timeModal };
  }

  it("updates the bound maplibre basemap when a basemap is selected", async () => {
    const maplibreLayersStore = useMaplibreLayersStore();
    const selectedBasemap = ref("osm");

    maplibreLayersStore.layers = [
      {
        name: "osm",
        title: "OSM",
        sourceType: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      },
      {
        name: "imagery",
        title: "Imagery",
        sourceType: "raster",
        tiles: ["https://tiles.example.com/{z}/{x}/{y}.png"],
      },
    ];

    const { wrapper } = mountMenu({
      baseMapId: selectedBasemap.value,
      "onUpdate:baseMapId": async (value: string) => {
        selectedBasemap.value = value;
        await wrapper.setProps({ baseMapId: value });
      },
    });

    await wrapper.get("[data-value='imagery']").trigger("click");

    expect(selectedBasemap.value).toBe("imagery");
  });

  it("re-dispatches captured contextmenu events through the trigger", async () => {
    const { wrapper } = mountMenu();

    const triggerWrapper = wrapper.get(".h-full.w-full");
    const dispatchSpy = vi.spyOn(triggerWrapper.element, "dispatchEvent");

    await triggerWrapper.trigger("contextmenu", {
      button: 2,
      buttons: 2,
      clientX: 10,
      clientY: 20,
    });

    expect(dispatchSpy).toHaveBeenCalled();
  });

  it("opens the context menu on touch long press", async () => {
    vi.useFakeTimers();

    const { wrapper } = mountMenu();

    const triggerWrapper = wrapper.get(".h-full.w-full");
    const dispatchSpy = vi.spyOn(triggerWrapper.element, "dispatchEvent");

    const pointerDownEvent = new Event("pointerdown", {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperties(pointerDownEvent, {
      pointerId: { value: 1 },
      pointerType: { value: "touch" },
      clientX: { value: 10 },
      clientY: { value: 20 },
    });

    triggerWrapper.element.dispatchEvent(pointerDownEvent);

    vi.advanceTimersByTime(600);

    expect(dispatchSpy).toHaveBeenCalled();
  });

  it("defaults to an empty basemap selection until the parent resolves one", () => {
    const { wrapper } = mountMenu();

    expect(wrapper.exists()).toBe(true);
    expect((wrapper.props("baseMapId") as string | undefined) ?? "").toBe("");
  });

  it("renders unit rotation presets and updates the shared map setting", async () => {
    const mapSettings = useMapSettingsStore();
    const { wrapper } = mountMenu();

    expect(wrapper.text()).toContain("Unit rotation");
    expect(wrapper.text()).toContain("Screen-aligned");
    expect(wrapper.text()).toContain("Mixed");
    expect(wrapper.text()).toContain("Map-aligned");

    await wrapper.get("[data-value='mixed']").trigger("click");
    expect(mapSettings.mapLibreUnitRotationMode).toBe("mixed");

    await wrapper.get("[data-value='map']").trigger("click");
    expect(mapSettings.mapLibreUnitRotationMode).toBe("map");
  });

  it("toggles shared UI controls from the maplibre context menu", async () => {
    const uiStore = useUiStore();
    uiStore.showToolbar = true;
    uiStore.showTimeline = true;
    uiStore.showOrbatBreadcrumbs = true;
    const mapSettings = useMapSettingsStore();
    mapSettings.showDayNightTerminator = false;

    const { wrapper } = mountMenu();
    const buttons = wrapper.findAll("button");

    await buttons.find((button) => button.text() === "Map toolbar")?.trigger("click");
    await buttons.find((button) => button.text() === "Timeline")?.trigger("click");
    await buttons
      .find((button) => button.text() === "Unit breadcrumbs")
      ?.trigger("click");
    await buttons
      .find((button) => button.text() === "Day/night terminator")
      ?.trigger("click");

    expect(uiStore.showToolbar).toBe(false);
    expect(uiStore.showTimeline).toBe(false);
    expect(uiStore.showOrbatBreadcrumbs).toBe(false);
    expect(mapSettings.showDayNightTerminator).toBe(true);
  });

  it("controls playback from the maplibre context menu", async () => {
    const playback = usePlaybackStore();
    playback.playbackRunning = false;
    playback.playbackLooping = false;
    const increaseSpy = vi.spyOn(playback, "increaseSpeed");
    const decreaseSpy = vi.spyOn(playback, "decreaseSpeed");

    const { wrapper } = mountMenu();
    const buttons = wrapper.findAll("button");

    await buttons.find((button) => button.text().includes("Play"))?.trigger("click");
    await buttons.find((button) => button.text().includes("Speed up"))?.trigger("click");
    await buttons.find((button) => button.text().includes("Slow down"))?.trigger("click");
    await buttons.find((button) => button.text() === "Loop playback")?.trigger("click");
    await buttons
      .find((button) => button.text().includes("Add marker"))
      ?.trigger("click");
    await buttons.find((button) => button.text() === "Clear markers")?.trigger("click");

    expect(playback.playbackRunning).toBe(true);
    expect(increaseSpy).toHaveBeenCalled();
    expect(decreaseSpy).toHaveBeenCalled();
    expect(playback.playbackLooping).toBe(true);
    expect(playback.startMarker).toBeUndefined();
    expect(playback.endMarker).toBeUndefined();
  });

  it("shows clicked units and features from the maplibre map hit test", async () => {
    const mapRef = {
      getContainer: () => ({
        getBoundingClientRect: () => ({ left: 0, top: 0 }),
      }),
      unproject: () => ({ lng: 10, lat: 20 }),
      getZoom: () => 7,
      getLayer: () => undefined,
      queryRenderedFeatures: () => [
        {
          layer: { id: "unitLayer-moving" },
          properties: { id: "unit-1" },
        },
        {
          layer: { id: "scenario-feature-layer-1-fill" },
          properties: { featureId: "feature-1", layerId: "layer-1" },
        },
      ],
    };

    const { wrapper } = mountMenu({ mapRef });

    await wrapper.get(".h-full.w-full").trigger("contextmenu", {
      button: 2,
      clientX: 10,
      clientY: 20,
    });

    expect(wrapper.text()).toContain("Unit 1");
    expect(wrapper.text()).toContain("Feature 1");
    expect(wrapper.text()).toContain("Open in");
    expect(wrapper.text()).toContain("Map as image");
  });

  it("marks the right clicked spot with a target only when the menu opens", async () => {
    const mapRef = createTrackMapRef({});
    const { wrapper } = mountMenu({ mapRef });
    const trigger = wrapper.get(".h-full.w-full");

    // MapLibre cancels the native event, and drops it if the press becomes a drag.
    const nativeEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      button: 2,
      clientX: 10,
      clientY: 20,
    });
    nativeEvent.preventDefault();
    trigger.element.dispatchEvent(nativeEvent);
    await nextTick();
    expect(wrapper.find(".text-yellow-500").exists()).toBe(false);

    await trigger.trigger("contextmenu", { button: 2, clientX: 10, clientY: 20 });
    expect(wrapper.find(".text-yellow-500").exists()).toBe(true);
  });

  function createTrackMapRef(hits: Record<string, any[]>) {
    return {
      getContainer: () => ({
        getBoundingClientRect: () => ({ left: 0, top: 0 }),
      }),
      unproject: () => ({ lng: 10, lat: 20 }),
      getZoom: () => 7,
      project: () => ({ x: 10, y: 20 }),
      getLayer: (id: string) => (hits[id] ? { id } : undefined),
      queryRenderedFeatures: (_point: unknown, options?: { layers?: string[] }) =>
        options?.layers?.flatMap((id) => hits[id] ?? []) ?? [],
    };
  }

  it("converts a right clicked via point into a waypoint", async () => {
    const mapRef = createTrackMapRef({
      unitHistoryViaLayer: [
        {
          layer: { id: "unitHistoryViaLayer" },
          geometry: { type: "Point", coordinates: [1, 0] },
          properties: { unitId: "unit-1", stateIndex: 0, viaIndex: 0 },
        },
      ],
    });

    const { wrapper, scenario } = mountMenu({ mapRef });
    await wrapper.get(".h-full.w-full").trigger("contextmenu", {
      button: 2,
      clientX: 10,
      clientY: 20,
    });

    const item = wrapper
      .findAll("button")
      .find((button) => button.text() === "Convert via point to waypoint");
    expect(item).toBeDefined();
    await item?.trigger("click");

    expect(scenario.unitActions.convertViaPointToWaypoint).toHaveBeenCalledWith(
      "unit-1",
      0,
      0,
    );
  });

  it("disables the waypoint conversion when there is no leg to merge into", async () => {
    const mapRef = createTrackMapRef({
      unitHistoryWaypointLayer: [
        {
          layer: { id: "unitHistoryWaypointLayer" },
          geometry: { type: "Point", coordinates: [2, 0] },
          properties: { unitId: "unit-1", stateIndex: 0, waypointId: "state-1" },
        },
      ],
    });

    const { wrapper } = mountMenu({ mapRef });
    await wrapper.get(".h-full.w-full").trigger("contextmenu", {
      button: 2,
      clientX: 10,
      clientY: 20,
    });

    // unit-1's only waypoint ends the path, so it cannot become a via point.
    const item = wrapper
      .findAll("button")
      .find((button) => button.text() === "Convert waypoint to via point");
    expect(item?.attributes("disabled")).toBeDefined();
    expect(wrapper.text()).not.toContain("Convert via point to waypoint");
  });

  function createWaypointMapRef(stateIndex: number) {
    return createTrackMapRef({
      unitHistoryWaypointLayer: [
        {
          layer: { id: "unitHistoryWaypointLayer" },
          geometry: { type: "Point", coordinates: [0, 0] },
          properties: { unitId: "unit-1", stateIndex },
        },
      ],
    });
  }

  function findButton(wrapper: ReturnType<typeof mountMenu>["wrapper"], text: string) {
    return wrapper.findAll("button").find((button) => button.text() === text);
  }

  it("holds a unit at a right clicked waypoint until the picked time", async () => {
    // The initial location sets off on the leg that ends at state 0.
    const { wrapper, scenario, timeModal } = mountMenu({
      mapRef: createWaypointMapRef(-1),
    });
    await wrapper.get(".h-full.w-full").trigger("contextmenu", {
      button: 2,
      clientX: 10,
      clientY: 20,
    });

    await findButton(wrapper, "Hold here until…")?.trigger("click");
    await flushPromises();

    // The current time falls on the leg, so the picker starts there.
    expect(timeModal.getModalTimestamp).toHaveBeenCalledWith(
      123,
      expect.objectContaining({ title: "Hold here until" }),
    );
    expect(scenario.unitActions.setLegDepartureTime).toHaveBeenCalledWith(
      "unit-1",
      0,
      500,
    );
    expect(wrapper.text()).not.toContain("Clear hold");
  });

  it("disables the hold at the last waypoint of a path", async () => {
    const { wrapper } = mountMenu({ mapRef: createWaypointMapRef(0) });
    await wrapper.get(".h-full.w-full").trigger("contextmenu", {
      button: 2,
      clientX: 10,
      clientY: 20,
    });

    expect(findButton(wrapper, "Hold here until…")?.attributes("disabled")).toBeDefined();
  });

  it("triggers the shared export action from the maplibre context menu", async () => {
    const { wrapper, searchHooks } = mountMenu();

    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Map as image")
      ?.trigger("click");

    expect(searchHooks.onScenarioActionHook.trigger).toHaveBeenCalledWith({
      action: "exportToImage",
    });
  });
});
