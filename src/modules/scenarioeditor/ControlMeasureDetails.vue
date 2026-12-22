<script setup lang="ts">
/**
 * The details panel for control measures — the `tacticalGraphic` branch of
 * `DetailsPanelContent`.
 *
 * It exists because the feature panel cannot describe one: every accessor there goes
 * through `getGeometryLayerItemById`, which returns nothing for a `tacticalGraphic`,
 * so a selected control measure used to render an empty header over four empty tabs.
 *
 * All the overlay / sidebar / pin / resize chrome comes from `MapEditorDetailsPanel`
 * by being a branch here — nothing of it is re-implemented, exactly as the feature
 * branch does it.
 *
 * Editing the shape is an **explicit gesture**: the Edit shape button arms `cmEdit`.
 * A click on the map only ever selects (ADR-0006), and the panel stays usable while
 * armed — which is the whole reason `useScenarioDraw` was hoisted out of the draw
 * toolbar, since that toolbar is usually closed.
 */
import { computed, ref, watch } from "vue";
import type { Position } from "geojson";
import {
  IconAlertOutline,
  IconContentCopy as DuplicateIcon,
  IconMagnifyExpand as ZoomIcon,
  IconPalette as StyleIcon,
  IconPencil as EditIcon,
  IconRestore as ResetIcon,
  IconVectorPolyline as ShapeIcon,
} from "@iconify-prerendered/vue-mdi";
import { ArrowLeftRight } from "@lucide/vue";
import { storeToRefs } from "pinia";
import { CONTROL_MEASURE_METADATA } from "@orbat-mapper/control-measures";
import type { ControlMeasureId } from "@orbat-mapper/control-measures";
import { injectStrict } from "@/utils";
import {
  activeScenarioKey,
  activeScenarioMapEngineKey,
  scenarioDrawKey,
} from "@/components/injects";
import { type SelectedScenarioFeatures, useSelectedItems } from "@/stores/selectedStore";
import { useUiStore } from "@/stores/uiStore";
import { useTabStore } from "@/stores/tabStore";
import { renderMarkdown } from "@/composables/formatting";
import { getGeometryIcon } from "@/modules/scenarioeditor/featureLayerUtils";
import {
  resolveControlMeasureControlPoints,
  resolveControlMeasureOptions,
  resolveControlMeasureStyle,
} from "@/geo/controlMeasures";
import { isSupportedGraphicKind } from "@/scenariostore/tacticalGraphics";
import {
  resetControlMeasureSizesForResolution,
  type ControlMeasureStyleUpdate,
} from "@/modules/scenarioeditor/controlMeasureStyleOptions";
import { isNTacticalGraphicLayerItem } from "@/types/scenarioLayerItems";
import type {
  NTacticalGraphicLayerItem,
  TacticalGraphicOptions,
} from "@/types/scenarioLayerItems";
import DetailsPanelHeader from "@/modules/scenarioeditor/DetailsPanelHeader.vue";
import PanelTitle from "@/modules/scenarioeditor/PanelTitle.vue";
import PanelDataGrid from "@/components/PanelDataGrid.vue";
import ControlMeasureExtendedStyleSettings from "@/modules/scenarioeditor/ControlMeasureExtendedStyleSettings.vue";
import ControlMeasureSizeSettings from "@/modules/scenarioeditor/ControlMeasureSizeSettings.vue";
import type { ControlMeasureSizeUpdate } from "@/modules/scenarioeditor/controlMeasureSizeOptions";
import ControlMeasureStyleSettings from "@/modules/scenarioeditor/ControlMeasureStyleSettings.vue";
import ControlMeasureEchelonSelect from "@/modules/scenarioeditor/ControlMeasureEchelonSelect.vue";
import ControlMeasureAmplifiers from "@/modules/scenarioeditor/ControlMeasureAmplifiers.vue";
import ControlMeasureFlows from "@/modules/scenarioeditor/ControlMeasureFlows.vue";
import ControlMeasureDimensionFields from "@/modules/scenarioeditor/ControlMeasureDimensionFields.vue";
import {
  drawnFlows,
  nextFlowSelection,
  type FlowSelection,
} from "@/modules/scenarioeditor/controlMeasureFlows";
import EditableLabel from "@/components/EditableLabel.vue";
import EditMetaForm from "@/modules/scenarioeditor/EditMetaForm.vue";
import IconButton from "@/components/IconButton.vue";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { Switch } from "@/components/ui/switch";
import { TabsContent } from "@/components/ui/tabs";
import ScrollTabs from "@/components/ScrollTabs.vue";
import ScenarioLayerItemState from "@/modules/scenarioeditor/ScenarioLayerItemState.vue";

interface Props {
  selectedIds: SelectedScenarioFeatures;
}

const props = defineProps<Props>();

const { geo } = injectStrict(activeScenarioKey);
const engineRef = injectStrict(activeScenarioMapEngineKey);
const scenarioDraw = injectStrict(scenarioDrawKey);
const { clear: clearSelection } = useSelectedItems();
const uiStore = useUiStore();
const { controlMeasureDetailsTab: selectedTab } = storeToRefs(useTabStore());

const tabList = computed(() => {
  const tabs = [
    { label: "Style", value: "0" },
    { label: "Text labels", value: "2" },
    { label: "Details", value: "3" },
    { label: "State", value: "4" },
  ];
  if (uiStore.debugMode) tabs.push({ label: "Debug", value: "5" });
  return tabs;
});

const selectedTabString = computed({
  get: () => selectedTab.value.toString(),
  set: (value: string) => {
    selectedTab.value = Number(value);
  },
});

watch(
  () => uiStore.debugMode,
  (debugMode) => {
    if (!debugMode && selectedTab.value === 5) selectedTab.value = 0;
  },
  { immediate: true },
);

const item = computed<NTacticalGraphicLayerItem | null>(() => {
  if (props.selectedIds.size !== 1) return null;
  const { layerItem } = geo.getLayerItemById(props.selectedIds.values().next().value!);
  return layerItem && isNTacticalGraphicLayerItem(layerItem) ? layerItem : null;
});

const isMultiMode = computed(() => props.selectedIds.size > 1);
const sizeTargets = computed(() =>
  [...props.selectedIds].flatMap((id) => {
    const { layerItem } = geo.getLayerItemById(id);
    return layerItem && isNTacticalGraphicLayerItem(layerItem)
      ? [
          {
            id,
            graphicKind: layerItem.graphicKind,
            options: resolveControlMeasureOptions(layerItem),
          },
        ]
      : [];
  }),
);

function constructionResolution() {
  return engineRef.value?.draw?.adapter?.getResolution?.();
}

function updateSizes(updates: ControlMeasureSizeUpdate[]) {
  scenarioDraw.updateControlMeasureSizes(updates);
}

const supported = computed(() =>
  item.value ? isSupportedGraphicKind(item.value.graphicKind) : false,
);

/**
 * Read-time, like the layer tree's icon tint: the same projection the map renders
 * with. Nothing derived is stored.
 */
const strokeColor = computed(() => {
  if (!item.value) return undefined;
  const style = resolveControlMeasureStyle(item.value);
  return style.strokeColor ?? style.color;
});

const kindName = computed(() => {
  const kind = item.value?.graphicKind;
  if (!kind) return "";
  if (!supported.value) return String(kind);
  return CONTROL_MEASURE_METADATA[kind as ControlMeasureId]?.name ?? String(kind);
});

const kindDescription = computed(() => {
  const kind = item.value?.graphicKind;
  if (!kind || !supported.value) return "";
  return CONTROL_MEASURE_METADATA[kind as ControlMeasureId]?.description ?? "";
});

const kindMetadata = computed(() => {
  const kind = item.value?.graphicKind;
  if (!kind || !supported.value) return undefined;
  return CONTROL_MEASURE_METADATA[kind as ControlMeasureId];
});

// Projected like `strokeColor` above: a recorded options patch is what the map is
// drawing with at the current time.
const resolvedOptions = computed(() =>
  item.value ? resolveControlMeasureOptions(item.value) : undefined,
);

/**
 * An arrow drawn as flows (Flow Arrow, Split Arrow) has its flows edited in a section
 * of its own. While the shape is under edit the flows follow the session's selected
 * parts, so a click on a flow on the map picks it here too.
 */
const flowKind = computed(() => {
  const kind = item.value?.graphicKind;
  return kind === "flow-arrow" || kind === "split-arrow" ? kind : undefined;
});
// While the shape is under edit its work has not reached the store yet, so points and
// options come from the open session. An option edit writes the whole bag, so one built
// on the stored options would undo a radius or width just dragged on the map.
const liveShape = computed(() =>
  isEditingShape.value ? scenarioDraw.controlMeasureLiveShape.value : null,
);
const shapeControlPoints = computed(
  () =>
    liveShape.value?.controlPoints ??
    (item.value ? resolveControlMeasureControlPoints(item.value) : []),
);
const shapeOptions = computed(
  () =>
    (liveShape.value?.options ?? resolvedOptions.value ?? {}) as TacticalGraphicOptions,
);
const TRUNK_ONLY: FlowSelection = { primary: 0, parts: [0] };
const panelFlows = ref<FlowSelection>(TRUNK_ONLY);
watch(
  () => item.value?.id,
  () => {
    panelFlows.value = TRUNK_ONLY;
  },
);
const selectedFlow = computed(() =>
  isEditingShape.value
    ? scenarioDraw.controlMeasureSelectedPart.value
    : panelFlows.value.primary,
);
const selectedFlows = computed(() =>
  isEditingShape.value
    ? scenarioDraw.controlMeasureSelectedParts.value
    : panelFlows.value.parts,
);

function selectFlow(part: number, extend: boolean) {
  if (isEditingShape.value) scenarioDraw.selectControlMeasurePart(part, { extend });
  else panelFlows.value = nextFlowSelection(panelFlows.value, part, extend);
}

function selectFlows(parts: number[], primary: number) {
  if (isEditingShape.value) scenarioDraw.selectControlMeasureParts(parts, primary);
  else panelFlows.value = { primary, parts };
}

function patchFlows(patch: object) {
  // Settles the open edit first, so the store then holds what `shapeOptions` showed.
  doControlMeasureOptionsUpdate({ ...shapeOptions.value, ...patch });
}

function applyTopologyEdit(edit: {
  controlPoints: Position[];
  options: TacticalGraphicOptions;
}) {
  if (item.value) scenarioDraw.applyControlMeasureTopologyEdit(item.value.id, edit);
}

const hDescription = computed(() => renderMarkdown(item.value?.description || ""));

const itemName = ref("");
watch(
  () => item.value?.name,
  (name) => {
    itemName.value = name ?? "";
  },
  { immediate: true },
);

const isEditMode = ref(false);
function toggleEditMode() {
  isEditMode.value = !isEditMode.value;
  selectedTab.value = 3;
}

function showStylePanel() {
  selectedTab.value = 0;
}

function updateName(name: string) {
  if (item.value) geo.updateLayerItem(item.value.id, { name });
}

/**
 * One undoable store write per settled control — no preview/rollback pair like the
 * plain-feature style tab needs, because nothing in the styling UI writes mid-gesture:
 * the selects are discrete and the colour picker only emits on settle (ADR-0006, where
 * that rule is a leak fix rather than polish).
 *
 * The write is deliberately ungated. The gate that keeps colour off doctrinal kinds
 * lives in `ControlMeasureStyleSettings`, in the UI only; `updateTacticalGraphic` and
 * `toControlMeasure` stay uniform over kinds.
 */
function doStyleUpdate(data: ControlMeasureStyleUpdate) {
  if (item.value) scenarioDraw.updateControlMeasure(item.value.id, data);
}

function doAmplifierUpdate(textAmplifiers: NTacticalGraphicLayerItem["textAmplifiers"]) {
  if (item.value) scenarioDraw.updateControlMeasure(item.value.id, { textAmplifiers });
}

/** The Split Arrow's trunk label is Field T: an emptied one is dropped, as in Text labels. */
function updateTrunkLabel(label: string) {
  const textAmplifiers: NonNullable<NTacticalGraphicLayerItem["textAmplifiers"]> = {
    ...item.value?.textAmplifiers,
    T: label,
  };
  if (!label.trim()) delete textAmplifiers.T;
  doAmplifierUpdate(textAmplifiers);
}

function doControlMeasureOptionsUpdate(options: TacticalGraphicOptions) {
  if (item.value) scenarioDraw.updateControlMeasure(item.value.id, { options });
}

const resetSizeOptions = computed(() =>
  item.value
    ? resetControlMeasureSizesForResolution(
        item.value.graphicKind,
        shapeOptions.value,
        engineRef.value?.draw?.adapter?.getResolution?.(),
      )
    : null,
);

function resetSizeForCurrentZoom() {
  if (item.value && resetSizeOptions.value) {
    scenarioDraw.updateControlMeasure(item.value.id, { options: resetSizeOptions.value });
  }
}

function resetLabelPositions() {
  if (item.value) {
    scenarioDraw.updateControlMeasure(item.value.id, { amplifierPlacements: {} });
  }
}

function doMetaUpdate(data: {
  name?: string;
  description?: string;
  externalUrl?: string;
}) {
  if (item.value && data) geo.updateLayerItem(item.value.id, data);
  isEditMode.value = false;
}

// Shape editing requires a ready tactical-draw surface and a supported graphic.
const canEditShape = computed(() => Boolean(engineRef.value?.draw) && supported.value);
const isEditingShape = computed(
  () => !!item.value && scenarioDraw.controlMeasureEditFeatureId.value === item.value.id,
);

const editingFlows = computed(() => !!flowKind.value && isEditingShape.value);
// The selection carries over both ways: an edit opens on the flows the panel was on,
// and the panel keeps what the edit, a click on the map included, left selected. In
// this order, so an edit that just opened has taken the panel's flows before they
// could be read back.
watch(editingFlows, (editing) => {
  if (!editing) return;
  const { parts, primary } = panelFlows.value;
  scenarioDraw.selectControlMeasureParts(parts, primary);
});
watch(
  () =>
    editingFlows.value
      ? {
          primary: scenarioDraw.controlMeasureSelectedPart.value,
          parts: scenarioDraw.controlMeasureSelectedParts.value,
        }
      : null,
  (session) => {
    if (session?.primary !== undefined) {
      panelFlows.value = { primary: session.primary, parts: session.parts };
    }
  },
);
// Flows are indices, and the ones after a removed flow shift, so a change in their
// number collapses the selection to its primary, as the engine's does.
watch(
  () =>
    flowKind.value ? drawnFlows(shapeControlPoints.value, shapeOptions.value).length : 0,
  (count) => {
    const { primary } = panelFlows.value;
    const part = primary < count ? primary : 0;
    panelFlows.value = { primary: part, parts: [part] };
  },
);

function toggleEditShape() {
  if (!item.value) return;
  if (isEditingShape.value) {
    // Disarming settles, and an edit settles by closing and keeping its work.
    scenarioDraw.cancel();
    return;
  }
  scenarioDraw.startControlMeasureEdit(item.value.id);
}

/**
 * Additive to reshape rather than a separate mode the panel swaps into: the handles and
 * the transform box stay live, so nothing is taken away by turning it on. The flag
 * lives on the session composable, not here, because it is sticky across edits — see
 * `useControlMeasureEditSession`.
 */
const labelDragModel = computed({
  get: () => scenarioDraw.controlMeasureLabelDrag.value,
  set: (value: boolean) => scenarioDraw.setControlMeasureLabelDrag(value),
});

const widthGripsModel = computed({
  get: () => scenarioDraw.controlMeasureWidthGrips.value,
  set: (value: boolean) => scenarioDraw.setControlMeasureWidthGrips(value),
});

function doZoom() {
  const [first] = [...props.selectedIds];
  if (first !== undefined) engineRef.value?.layers.zoomToFeature(first);
}

function doDuplicate() {
  // Goes through the armed-tool owner so any open shape session settles before the
  // write; otherwise the copy is made from the position the edit session opened at.
  scenarioDraw.duplicateSelected();
}

function doDelete() {
  // Goes through the armed-tool owner so any open session settles before the write.
  scenarioDraw.deleteSelected();
  clearSelection();
}
</script>

<template>
  <div>
    <DetailsPanelHeader leading-align="center">
      <template v-if="item" #leading>
        <component
          :is="getGeometryIcon(item)"
          class="size-6"
          :style="supported ? { color: strokeColor } : undefined"
          :class="supported ? '' : 'text-muted-foreground'"
        />
      </template>
      <template #title>
        <EditableLabel v-if="item" v-model="itemName" @update-value="updateName" />
        <PanelTitle v-else-if="isMultiMode">
          {{ selectedIds.size }} control measures selected
        </PanelTitle>
      </template>
      <template v-if="item" #subtitle>
        <span class="flex items-center gap-1">
          {{ kindName }}
          <span
            v-if="!supported"
            class="flex items-center"
            :title="`Unsupported control measure kind '${item.graphicKind}' — kept in the scenario, but not drawn`"
          >
            <IconAlertOutline class="size-4" />
            <span class="sr-only">Unsupported</span>
          </span>
        </span>
      </template>
      <template #trailing>
        <Button
          v-if="isMultiMode"
          variant="outline"
          type="button"
          size="sm"
          @click="clearSelection()"
        >
          Clear
        </Button>
      </template>
      <template #actions>
        <IconButton title="Zoom to control measure" @click="doZoom()">
          <ZoomIcon class="size-5" />
        </IconButton>
        <IconButton v-if="item" title="Duplicate control measure" @click="doDuplicate()">
          <DuplicateIcon class="size-5" />
        </IconButton>
        <IconButton
          v-if="item"
          title="Change control measure style"
          @click="showStylePanel()"
        >
          <StyleIcon class="size-5" />
        </IconButton>
        <IconButton
          v-if="item"
          :disabled="!canEditShape"
          :title="
            canEditShape
              ? 'Edit shape'
              : 'Editing control measures requires the MapLibre map'
          "
          @click="toggleEditShape()"
        >
          <ShapeIcon class="size-5" :class="isEditingShape ? 'text-amber-500' : ''" />
        </IconButton>
        <IconButton v-if="item" title="Edit data" @click="toggleEditMode()">
          <EditIcon class="size-5" />
        </IconButton>
      </template>
    </DetailsPanelHeader>

    <div
      v-if="isEditingShape"
      class="border-border bg-muted/50 mb-4 flex flex-col gap-2 rounded-md border p-2 text-sm"
    >
      <div class="flex items-center justify-between gap-2">
        <p class="text-muted-foreground">
          {{
            labelDragModel
              ? "Click a label to select it, then drag or rotate it."
              : "Drag the handles to reshape."
          }}
          Ctrl+Z undoes within the edit.
        </p>
        <div class="flex shrink-0 items-center gap-1">
          <Button
            v-if="scenarioDraw.controlMeasureCanReverse.value"
            type="button"
            variant="ghost"
            size="icon-sm"
            title="Reverse direction"
            aria-label="Reverse direction"
            @click="scenarioDraw.reverseControlMeasure()"
          >
            <ArrowLeftRight />
          </Button>
          <Button type="button" variant="outline" size="sm" @click="toggleEditShape()">
            Done
          </Button>
        </div>
      </div>
      <div class="flex items-center justify-between gap-2">
        <label class="flex items-center gap-2">
          <Switch v-model="labelDragModel" />
          <span>Move labels</span>
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          title="Reset label positions to their default placement"
          @click="resetLabelPositions()"
        >
          Reset positions
        </Button>
      </div>
      <div
        v-if="scenarioDraw.controlMeasureSupportsWidthGrips.value"
        class="flex flex-wrap items-center justify-between gap-2"
      >
        <Toggle
          v-model="widthGripsModel"
          variant="outline"
          size="sm"
          aria-label="Toggle width grips"
          title="Alt+click a width grip to reset it"
        >
          Width grips
        </Toggle>
        <Button
          v-if="scenarioDraw.controlMeasureCanResetVertexWidths.value"
          type="button"
          variant="outline"
          size="sm"
          @click="scenarioDraw.resetControlMeasureVertexWidths()"
        >
          Reset arrow widths
        </Button>
      </div>
    </div>

    <div v-if="item" class="-mx-4">
      <ScrollTabs :items="tabList" v-model="selectedTabString">
        <TabsContent value="0" class="mx-4">
          <PanelDataGrid class="mt-4">
            <ControlMeasureStyleSettings
              :graphic-kind="item.graphicKind"
              :measure-style="item.style"
              :standard-identity="item.standardIdentity"
              :color-mode="item.colorMode"
              :status="item.status"
              :options="shapeOptions"
              :show-heading="false"
              @update="doStyleUpdate"
            />
            <ControlMeasureEchelonSelect
              :graphic-kind="item.graphicKind as ControlMeasureId"
              :options="shapeOptions"
              inline
              @update="doControlMeasureOptionsUpdate"
            />
            <div></div>
            <Button
              v-if="resetSizeOptions"
              type="button"
              variant="outline"
              size="sm"
              aria-label="Reset size for current zoom"
              @click="resetSizeForCurrentZoom"
            >
              <ResetIcon class="mr-1 size-4" />
              Reset size
            </Button>
          </PanelDataGrid>
          <ControlMeasureDimensionFields
            v-if="supported"
            class="mt-4"
            :graphic-kind="item.graphicKind as ControlMeasureId"
            :control-points="shapeControlPoints"
            :options="shapeOptions"
            @edit="applyTopologyEdit"
          />
          <ControlMeasureExtendedStyleSettings
            v-if="supported"
            :graphic-kind="item.graphicKind"
            :options="shapeOptions"
            :get-resolution="constructionResolution"
            @update="doControlMeasureOptionsUpdate"
          />
          <ControlMeasureFlows
            v-if="flowKind"
            class="mt-5"
            :graphic-kind="flowKind"
            :control-points="shapeControlPoints"
            :options="shapeOptions"
            :selected-part="selectedFlow"
            :selected-parts="selectedFlows"
            :editing="isEditingShape"
            :can-add-flow="scenarioDraw.controlMeasureCanAddFlow.value"
            :add-flow-armed="scenarioDraw.controlMeasureAddFlowArmed.value"
            :trunk-label="item.textAmplifiers?.T"
            @update:add-flow-armed="scenarioDraw.setControlMeasureAddFlowArmed"
            @update:trunk-label="updateTrunkLabel"
            @select="selectFlow"
            @select-parts="selectFlows"
            @patch="patchFlows"
            @edit="applyTopologyEdit"
          />
        </TabsContent>
        <TabsContent value="2" class="mx-4">
          <ControlMeasureAmplifiers
            v-if="supported"
            :graphic-kind="item.graphicKind as ControlMeasureId"
            :text-amplifiers="item.textAmplifiers"
            :options="shapeOptions"
            @update="doAmplifierUpdate"
            @update-options="doControlMeasureOptionsUpdate"
          />
          <p v-else class="text-muted-foreground pt-4 text-sm">
            Amplifiers are unavailable for this unsupported control measure.
          </p>
        </TabsContent>
        <TabsContent value="3" class="mx-4">
          <PanelDataGrid class="mt-4">
            <div class="text-muted-foreground">Kind</div>
            <div class="truncate">{{ kindName }}</div>
            <template v-if="kindMetadata">
              <div class="text-muted-foreground">Entity</div>
              <div>{{ kindMetadata.entity }}</div>
              <div class="text-muted-foreground">Type</div>
              <div>{{ kindMetadata.entityType }}</div>
            </template>
          </PanelDataGrid>

          <p
            v-if="kindDescription"
            data-test="control-measure-kind-description"
            class="text-muted-foreground mt-4 text-sm"
          >
            {{ kindDescription }}
          </p>

          <div v-if="isEditMode" class="mt-4">
            <EditMetaForm
              :item="item"
              @update="doMetaUpdate"
              @cancel="toggleEditMode()"
            />
          </div>
          <div v-else-if="item.description" class="prose prose-sm dark:prose-invert mt-4">
            <div v-html="hDescription"></div>
          </div>
        </TabsContent>
        <TabsContent value="4" class="mx-4">
          <ScenarioLayerItemState :item="item" heading="Control measure state" />
        </TabsContent>
        <TabsContent
          v-if="uiStore.debugMode"
          value="5"
          class="prose prose-sm dark:prose-invert mx-4 max-w-none"
        >
          <pre>{{ item }}</pre>
        </TabsContent>
      </ScrollTabs>
    </div>

    <div v-else-if="isMultiMode" class="mt-4 flex flex-col gap-4">
      <ControlMeasureSizeSettings
        :targets="sizeTargets"
        :get-resolution="constructionResolution"
        @update="updateSizes"
      />
      <Button type="button" variant="outline" size="sm" @click="doDelete()">
        Delete selected
      </Button>
    </div>
  </div>
</template>
