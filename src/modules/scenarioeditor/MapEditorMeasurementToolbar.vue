<script setup lang="ts">
import {
  IconMagnet as SnapIcon,
  IconMapMarkerDistance as ShowSegmentsIcon,
  IconSelectionEllipse as ShowCircleIcon,
  IconSelectMultipleMarker as ShowMultipleIcon,
  IconVectorRadius as GeodesicIcon,
  IconTrashCanOutline as TrashIcon,
  IconVectorLine as LengthIcon,
  IconVectorSquare as AreaIcon,
} from "@iconify-prerendered/vue-mdi";
import type { ControlMeasureId } from "@orbat-mapper/control-measures";
import MainToolbarButton from "@/components/MainToolbarButton.vue";
import ControlMeasurePreview from "@/modules/scenarioeditor/ControlMeasurePreview.vue";
import { getControlMeasureKindOption } from "@/modules/scenarioeditor/controlMeasurePicker";
import MapEditorSubToolbar from "@/modules/scenarioeditor/MapEditorSubToolbar.vue";
import { useMainToolbarStore } from "@/stores/mainToolbarStore";
import { onKeyDown } from "@vueuse/core";
import {
  activeScenarioMapEngineKey,
  measurementInteractionFactoryKey,
  scenarioDrawKey,
} from "@/components/injects";
import { injectStrict } from "@/utils";
import { useMapLibreMeasurementInteraction } from "@/composables/maplibreMeasurement";
import { storeToRefs } from "pinia";
import { useMeasurementsStore } from "@/stores/geoStore";
import { useMapSettingsStore } from "@/stores/mapSettingsStore";
import { computed, inject } from "vue";
import { onUnmounted } from "vue";
import { useMapSelectStore } from "@/stores/mapSelectStore";

const mapEngineRef = injectStrict(activeScenarioMapEngineKey);

const store = useMainToolbarStore();
const selectStore = useMapSelectStore();
const {
  showSegments,
  clearPrevious,
  measurementType,
  measurementUnit,
  snap,
  showCircle,
  showGeodesicPaths,
} = storeToRefs(useMeasurementsStore());
const measurementInteractionFactory = inject(measurementInteractionFactoryKey, undefined);
const activeMapAdapter = mapEngineRef.value?.map;
const nativeMap = activeMapAdapter?.getNativeMap();
const isMapLibre = !!nativeMap && !measurementInteractionFactory;
const { mapProjection } = storeToRefs(useMapSettingsStore());
const showGeodesicToggle = computed(() => isMapLibre && mapProjection.value !== "globe");
const interactionOptions = {
  showSegments,
  clearPrevious,
  measurementUnit,
  snap,
  showCircle,
  showGeodesicPaths,
};
const { clear } = measurementInteractionFactory
  ? measurementInteractionFactory(measurementType, interactionOptions)
  : nativeMap
    ? useMapLibreMeasurementInteraction(
        activeMapAdapter!,
        measurementType,
        interactionOptions,
      )
    : { clear: () => {} };

/**
 * The measurement graphics: placed like any control measure, so they are kept in the
 * scenario, unlike the measurements above. Arming one opens a draw session, which
 * swaps this toolbar for the session's action bar until the graphic is placed.
 */
const MEASUREMENT_GRAPHICS: ControlMeasureId[] = ["range", "range-rings", "range-sector"];
const { arm, canControlMeasures } = injectStrict(scenarioDrawKey);

function graphicTitle(kind: ControlMeasureId) {
  if (!canControlMeasures.value) {
    return "Control measures are not supported by this map engine";
  }
  return getControlMeasureKindOption(kind)?.name ?? kind;
}

selectStore.unitSelectEnabled = false;
selectStore.featureSelectEnabled = false;

onKeyDown("Escape", () => store.clearToolbar());
onUnmounted(() => {
  clear();
  selectStore.unitSelectEnabled = true;
  selectStore.featureSelectEnabled = true;
});
</script>

<template>
  <MapEditorSubToolbar label="Measure">
    <MainToolbarButton
      title="Length"
      @click="measurementType = 'LineString'"
      :active="measurementType === 'LineString'"
    >
      <LengthIcon class="size-5" />
    </MainToolbarButton>
    <MainToolbarButton
      title="Area"
      @click="measurementType = 'Polygon'"
      :active="measurementType === 'Polygon'"
    >
      <AreaIcon class="size-5" />
    </MainToolbarButton>
    <div class="border-border mx-1 h-5 border-l" />
    <MainToolbarButton
      v-for="kind in MEASUREMENT_GRAPHICS"
      :key="kind"
      :title="graphicTitle(kind)"
      :disabled="!canControlMeasures"
      @click="arm({ kind: 'cmDraw', graphicKind: kind })"
    >
      <ControlMeasurePreview :kind="kind" class="size-5" />
    </MainToolbarButton>
    <div class="border-border mx-1 h-5 border-l" />
    <MainToolbarButton
      title="Show segment lengths"
      @click="showSegments = !showSegments"
      :active="showSegments"
    >
      <ShowSegmentsIcon class="size-5" />
    </MainToolbarButton>
    <MainToolbarButton
      title="Show multiple measurements"
      @click="clearPrevious = !clearPrevious"
      :active="!clearPrevious"
    >
      <ShowMultipleIcon class="size-5" />
    </MainToolbarButton>
    <MainToolbarButton
      title="Show range circle"
      @click="showCircle = !showCircle"
      :active="showCircle"
    >
      <ShowCircleIcon class="size-5" />
    </MainToolbarButton>
    <MainToolbarButton
      v-if="showGeodesicToggle"
      title="Show great-circle paths"
      @click="showGeodesicPaths = !showGeodesicPaths"
      :active="showGeodesicPaths"
    >
      <GeodesicIcon class="size-5" />
    </MainToolbarButton>
    <MainToolbarButton title="Toggle snapping" @click="snap = !snap" :active="snap">
      <SnapIcon class="size-5" />
    </MainToolbarButton>
    <MainToolbarButton title="Clear measurements" @click="clear()">
      <TrashIcon class="size-5" />
    </MainToolbarButton>
  </MapEditorSubToolbar>
</template>
