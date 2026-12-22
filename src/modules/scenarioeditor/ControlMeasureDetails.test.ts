// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { defineComponent, nextTick, ref, shallowRef } from "vue";
import { CONTROL_MEASURE_METADATA } from "@orbat-mapper/control-measures";

import ControlMeasureExtendedStyleSettings from "@/modules/scenarioeditor/ControlMeasureExtendedStyleSettings.vue";
import ControlMeasureSizeSettings from "@/modules/scenarioeditor/ControlMeasureSizeSettings.vue";
import ControlMeasureDetails from "@/modules/scenarioeditor/ControlMeasureDetails.vue";
import {
  activeScenarioKey,
  activeScenarioMapEngineKey,
  scenarioDrawKey,
} from "@/components/injects";
import { useTabStore } from "@/stores/tabStore";
import { useUiStore } from "@/stores/uiStore";
import type { NTacticalGraphicLayerItem } from "@/types/scenarioLayerItems";
import { useSelectedItems } from "@/stores/selectedStore";

let pinia: ReturnType<typeof createPinia>;

const ScrollTabsStub = defineComponent({
  name: "ScrollTabs",
  props: { items: { type: Array, required: true }, modelValue: String },
  emits: ["update:modelValue"],
  template: "<div data-test='tabs'><slot /></div>",
});

const ControlMeasureStyleSettingsStub = defineComponent({
  name: "ControlMeasureStyleSettings",
  props: [
    "graphicKind",
    "measureStyle",
    "standardIdentity",
    "colorMode",
    "status",
    "options",
    "showHeading",
  ],
  emits: ["update"],
  template: "<div data-test='style-settings' />",
});

const ControlMeasureAmplifiersStub = defineComponent({
  name: "ControlMeasureAmplifiers",
  props: ["graphicKind", "textAmplifiers", "options"],
  emits: ["update", "update-options"],
  template: "<div data-test='amplifier-settings' />",
});

const ControlMeasureEchelonSelectStub = defineComponent({
  name: "ControlMeasureEchelonSelect",
  props: {
    graphicKind: String,
    options: Object,
    inline: Boolean,
  },
  emits: ["update"],
  template: "<div data-test='echelon-select' />",
});

const baseStubs = {
  DetailsPanelHeader: {
    template:
      "<header><slot name='leading' /><slot name='title' /><slot name='subtitle' /><slot name='trailing' /><slot name='actions' /></header>",
  },
  EditableLabel: true,
  PanelTitle: true,
  PanelDataGrid: { template: "<div><slot /></div>" },
  ScrollTabs: ScrollTabsStub,
  TabsContent: { template: "<section><slot /></section>" },
  ControlMeasureExtendedStyleSettings: {
    props: ["graphicKind", "options", "getResolution"],
    emits: ["update"],
    template: "<div data-test='extended-settings' />",
  },
  ControlMeasureSizeSettings: {
    props: ["targets", "getResolution"],
    emits: ["update"],
    template: "<div data-test='size-settings' />",
  },
  ControlMeasureStyleSettings: ControlMeasureStyleSettingsStub,
  ControlMeasureAmplifiers: ControlMeasureAmplifiersStub,
  ControlMeasureEchelonSelect: ControlMeasureEchelonSelectStub,
  ScenarioLayerItemState: true,
  EditMetaForm: true,
  IconButton: {
    props: ["title", "disabled"],
    template:
      "<button :title='title' :disabled='disabled' @click='$emit(\"click\")'><slot /></button>",
  },
  Button: {
    emits: ["click"],
    template: "<button @click='$emit(\"click\")'><slot /></button>",
  },
  Switch: true,
};

function controlMeasure(
  overrides: Partial<NTacticalGraphicLayerItem> = {},
): NTacticalGraphicLayerItem {
  return {
    id: "cm-1",
    _pid: "layer-1",
    kind: "tacticalGraphic",
    graphicKind: "phase-line",
    controlPoints: [
      [10, 60],
      [11, 61],
    ],
    name: "Phase Line Alpha",
    style: {},
    state: [{ id: "state-1", t: 100, patch: { controlPoints: [[12, 62]] } }],
    ...overrides,
  };
}

function mountDetails(
  itemOverrides: Partial<NTacticalGraphicLayerItem> = {},
  editingShape = false,
  additionalItems: NTacticalGraphicLayerItem[] = [],
) {
  const item = controlMeasure(itemOverrides);
  const updateControlMeasure = vi.fn();
  const scenarioDraw = {
    updateControlMeasure,
    updateControlMeasureSizes: vi.fn(),
    controlMeasureEditFeatureId: ref<string | number | null>(
      editingShape ? item.id : null,
    ),
    controlMeasureLiveShape: ref<object | null>(null),
    controlMeasureLabelDrag: ref(false),
    controlMeasureWidthGrips: ref(false),
    controlMeasureSupportsWidthGrips: ref(item.graphicKind === "main-attack"),
    controlMeasureCanResetVertexWidths: ref(false),
    setControlMeasureWidthGrips: vi.fn(),
    resetControlMeasureVertexWidths: vi.fn(),
    controlMeasureCanReverse: ref(false),
    reverseControlMeasure: vi.fn(),
    setControlMeasureLabelDrag: vi.fn(),
    cancel: vi.fn(),
    startControlMeasureEdit: vi.fn(),
    deleteSelected: vi.fn(),
    duplicateSelected: vi.fn(),
  };

  const wrapper = mount(ControlMeasureDetails, {
    props: { selectedIds: new Set([item.id, ...additionalItems.map(({ id }) => id)]) },
    global: {
      plugins: [pinia],
      provide: {
        [activeScenarioKey as symbol]: {
          geo: {
            getLayerItemById: vi.fn((id) => ({
              layerItem: [item, ...additionalItems].find((item) => item.id === id),
            })),
            updateLayerItem: vi.fn(),
          },
        },
        [activeScenarioMapEngineKey as symbol]: shallowRef({
          draw: { adapter: { getResolution: () => 10 } },
          layers: { zoomToFeature: vi.fn() },
        }),
        [scenarioDrawKey as symbol]: scenarioDraw,
      },
      stubs: baseStubs,
    },
  });

  return { wrapper, updateControlMeasure, scenarioDraw };
}

describe("ControlMeasureDetails tabs", () => {
  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
    useSelectedItems().clear();
  });

  it("offers width grips and reset only for an active supported edit", async () => {
    const { wrapper, scenarioDraw } = mountDetails({ graphicKind: "main-attack" }, true);
    await wrapper.get('[aria-label="Toggle width grips"]').trigger("click");
    expect(scenarioDraw.setControlMeasureWidthGrips).toHaveBeenCalledWith(true);
    expect(wrapper.text()).not.toContain("Reset arrow widths");
    scenarioDraw.controlMeasureCanResetVertexWidths.value = true;
    await nextTick();
    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Reset arrow widths")!
      .trigger("click");
    expect(scenarioDraw.resetControlMeasureVertexWidths).toHaveBeenCalledOnce();
    scenarioDraw.controlMeasureSupportsWidthGrips.value = false;
    await nextTick();
    expect(wrapper.find('[aria-label="Toggle width grips"]').exists()).toBe(false);
  });

  it("offers Reverse direction only when the edit can run the other way", async () => {
    const { wrapper, scenarioDraw } = mountDetails({ graphicKind: "main-attack" }, true);
    expect(wrapper.find('[aria-label="Reverse direction"]').exists()).toBe(false);
    scenarioDraw.controlMeasureCanReverse.value = true;
    await nextTick();
    await wrapper.get('[aria-label="Reverse direction"]').trigger("click");
    expect(scenarioDraw.reverseControlMeasure).toHaveBeenCalledOnce();
  });

  it("shows styling, amplifier, details and state tabs, with Debug gated by debug mode", async () => {
    const uiStore = useUiStore();
    const tabStore = useTabStore();
    const { wrapper } = mountDetails();
    const tabs = wrapper.findComponent(ScrollTabsStub);

    expect(tabs.props("items")).toEqual([
      { label: "Style", value: "0" },
      { label: "Text labels", value: "2" },
      { label: "Details", value: "3" },
      { label: "State", value: "4" },
    ]);

    uiStore.debugMode = true;
    await nextTick();
    expect(tabs.props("items")).toEqual([
      { label: "Style", value: "0" },
      { label: "Text labels", value: "2" },
      { label: "Details", value: "3" },
      { label: "State", value: "4" },
      { label: "Debug", value: "5" },
    ]);

    tabStore.controlMeasureDetailsTab = 5;
    uiStore.debugMode = false;
    await nextTick();
    expect(tabStore.controlMeasureDetailsTab).toBe(0);
  });

  it("builds option edits on the open edit's options, not the stored ones", async () => {
    const { wrapper, scenarioDraw } = mountDetails(
      { graphicKind: "ellipse", options: { radiusX: 1000 } },
      true,
    );
    scenarioDraw.controlMeasureLiveShape.value = {
      controlPoints: [[10, 60]],
      options: { radiusX: 2500 },
    };
    await nextTick();
    expect(wrapper.findComponent(ControlMeasureAmplifiersStub).props("options")).toEqual({
      radiusX: 2500,
    });
  });

  it("falls back from a remembered Debug tab when mounting outside debug mode", () => {
    const tabStore = useTabStore();
    tabStore.controlMeasureDetailsTab = 5;

    mountDetails();

    expect(tabStore.controlMeasureDetailsTab).toBe(0);
  });

  it("shows the control measure metadata description in the Details tab", () => {
    const { wrapper } = mountDetails();

    expect(wrapper.get("[data-test='control-measure-kind-description']").text()).toBe(
      CONTROL_MEASURE_METADATA["phase-line"].description,
    );
  });

  it("shows only the requested catalog metadata in the Details tab", () => {
    const { wrapper } = mountDetails();
    const text = wrapper.text().replace(/\s+/g, "");

    expect(text).toContain("KindPhaseline");
    expect(text).toContain("EntityManeuverLines");
    expect(text).toContain("TypePhaseLine");
    expect(text).not.toContain("Geometry");
    expect(text).not.toContain("Requiredpoints");
    expect(text).not.toContain("Symbolcode");
    expect(text).not.toContain("Currentpoints");
  });

  // Duplication goes through the armed-tool owner, which owns settling the open
  // shape session. The behaviour itself is covered by useScenarioDraw.test.ts.
  it("duplicates the selected control measure from the details toolbar", async () => {
    const { wrapper, scenarioDraw } = mountDetails();

    await wrapper.find("button[title='Duplicate control measure']").trigger("click");

    expect(scenarioDraw.duplicateSelected).toHaveBeenCalled();
  });

  it("does not show a metadata description for an unsupported kind", () => {
    const { wrapper } = mountDetails({
      graphicKind:
        "phase-line-from-the-future" as NTacticalGraphicLayerItem["graphicKind"],
    });

    expect(wrapper.find("[data-test='control-measure-kind-description']").exists()).toBe(
      false,
    );
  });

  it("uses independent tab state for the palette and edit-data actions", async () => {
    const tabStore = useTabStore();
    tabStore.featureDetailsTab = 2;
    tabStore.controlMeasureDetailsTab = 3;
    const { wrapper } = mountDetails();

    await wrapper.find("button[title='Change control measure style']").trigger("click");
    expect(tabStore.controlMeasureDetailsTab).toBe(0);
    expect(tabStore.featureDetailsTab).toBe(2);

    await wrapper.find("button[title='Edit data']").trigger("click");
    expect(tabStore.controlMeasureDetailsTab).toBe(3);
  });

  it("writes text amplifiers through the settle-first control-measure path", async () => {
    const { wrapper, updateControlMeasure } = mountDetails({
      textAmplifiers: { T: "ALPHA" },
    });
    const settings = wrapper.findComponent(ControlMeasureAmplifiersStub);

    expect(settings.props("graphicKind")).toBe("phase-line");
    expect(settings.props("textAmplifiers")).toEqual({ T: "ALPHA" });
    await settings.vm.$emit("update", { T: "BRAVO" });
    expect(updateControlMeasure).toHaveBeenCalledWith("cm-1", {
      textAmplifiers: { T: "BRAVO" },
    });
  });

  it("writes generic text options through the amplifiers tab", async () => {
    const { wrapper, updateControlMeasure } = mountDetails({
      graphicKind: "text",
      options: { text: "ALPHA", textAlign: "center" },
    });
    const settings = wrapper.findComponent(ControlMeasureAmplifiersStub);

    expect(settings.props("graphicKind")).toBe("text");
    expect(settings.props("options")).toEqual({ text: "ALPHA", textAlign: "center" });
    await settings.vm.$emit("update-options", {
      text: "BRAVO",
      textAlign: "center",
    });

    expect(updateControlMeasure).toHaveBeenCalledWith("cm-1", {
      options: { text: "BRAVO", textAlign: "center" },
    });
  });

  it("writes echelon options through the settle-first control-measure path", async () => {
    const { wrapper, updateControlMeasure } = mountDetails({
      graphicKind: "boundary",
      options: { echelon: "battalion" },
    });
    const settings = wrapper.findComponent(ControlMeasureEchelonSelectStub);

    expect(settings.props("graphicKind")).toBe("boundary");
    expect(settings.props("options")).toEqual({ echelon: "battalion" });
    expect(settings.props("inline")).toBe(true);
    await settings.vm.$emit("update", { echelon: "brigade" });

    expect(updateControlMeasure).toHaveBeenCalledWith("cm-1", {
      options: { echelon: "brigade" },
    });
  });

  it("keeps style writes on the settle-first control-measure path", async () => {
    const { wrapper, updateControlMeasure } = mountDetails();
    const settings = wrapper.findComponent(ControlMeasureStyleSettingsStub);

    expect(settings.props("showHeading")).toBe(false);
    await settings.vm.$emit("update", { status: "planned" });
    expect(updateControlMeasure).toHaveBeenCalledWith("cm-1", { status: "planned" });
  });

  it("resets ground sizes for the current zoom from the Style tab", async () => {
    const { wrapper, updateControlMeasure } = mountDetails({
      graphicKind: "boundary",
      options: { echelonSize: 9999 },
    });

    await wrapper
      .get("button[aria-label='Reset size for current zoom']")
      .trigger("click");

    expect(updateControlMeasure).toHaveBeenCalledWith("cm-1", {
      options: expect.objectContaining({ echelonSize: 160 }),
    });
  });

  it("resets custom label positions through the settle-first update path", async () => {
    const { wrapper, updateControlMeasure } = mountDetails(
      {
        amplifierPlacements: { T: { position: [10.5, 60.5] } },
      },
      true,
    );
    const button = wrapper.find(
      "button[title='Reset label positions to their default placement']",
    );

    expect(wrapper.text()).toContain("Move labels");
    await button.trigger("click");

    expect(updateControlMeasure).toHaveBeenCalledWith("cm-1", {
      amplifierPlacements: {},
    });
  });

  it("passes authored options and live construction resolution into individual size editing", async () => {
    const { wrapper, updateControlMeasure } = mountDetails({
      graphicKind: "destroy",
      options: { sizeMeters: 123 },
    });
    const settings = wrapper.findComponent(ControlMeasureExtendedStyleSettings);
    expect(settings.props("options")).toEqual({ sizeMeters: 123 });
    expect(settings.props("getResolution")!()).toBe(10);
    await settings.vm.$emit("update", { sizePixels: 12.3 });
    expect(updateControlMeasure).toHaveBeenCalledWith("cm-1", {
      options: { sizePixels: 12.3 },
    });
  });

  it("passes each selected graphic to batch sizing and forwards complete records", async () => {
    const { wrapper, scenarioDraw } = mountDetails(
      { graphicKind: "destroy", options: { sizePixels: 80, crossAngle: 60 } },
      false,
      [
        controlMeasure({
          id: "cm-2",
          graphicKind: "defeat",
          options: { sizeMeters: 700, crossAngle: 80 },
        }),
      ],
    );
    const settings = wrapper.findComponent(ControlMeasureSizeSettings);
    expect(settings.props("targets")).toEqual([
      { id: "cm-1", graphicKind: "destroy", options: { sizePixels: 80, crossAngle: 60 } },
      { id: "cm-2", graphicKind: "defeat", options: { sizeMeters: 700, crossAngle: 80 } },
    ]);
    const updates = [
      { id: "cm-1", options: { sizeMeters: 800, crossAngle: 60 } },
      { id: "cm-2", options: { sizeMeters: 700, crossAngle: 80 } },
    ];
    await settings.vm.$emit("update", updates);
    expect(scenarioDraw.updateControlMeasureSizes).toHaveBeenCalledWith(updates);
  });

  it("only shows label reset with the active label-movement controls", () => {
    const { wrapper } = mountDetails();

    expect(
      wrapper
        .find("button[title='Reset label positions to their default placement']")
        .exists(),
    ).toBe(false);
  });
});
