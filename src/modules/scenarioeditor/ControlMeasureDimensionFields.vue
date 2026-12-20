<script setup lang="ts">
import { computed, ref, useId } from "vue";
import type { Position } from "geojson";
import {
  getControlMeasureDimensions,
  setControlMeasureDimension,
} from "@orbat-mapper/control-measures";
import type {
  ControlMeasureDimension,
  ControlMeasureKind,
} from "@orbat-mapper/control-measures";
import type { TacticalGraphicOptions } from "@/types/scenarioLayerItems";
import { FieldLabel } from "@/components/ui/field";
import {
  NumberField,
  NumberFieldContent,
  NumberFieldInput,
} from "@/components/ui/number-field";

/**
 * A graphic's dimensions as numbers to type (engine ADR-0073): an exact range, bearing,
 * radius or sector width instead of one dragged to. Distances show in the graphic's own
 * unit, azimuths in degrees true. Nothing is stored: the values are read back from the
 * control points, and a typed value moves them. `edit` carries the new points (and the
 * unchanged options) for the caller to apply as one undo step.
 */
const props = defineProps<{
  graphicKind: ControlMeasureKind;
  controlPoints: readonly Position[];
  options: TacticalGraphicOptions;
}>();
const emit = defineEmits<{
  edit: [edit: { controlPoints: Position[]; options: TacticalGraphicOptions }];
}>();

const id = useId();

const measure = computed(() => ({
  kind: props.graphicKind,
  controlPoints: [...props.controlPoints],
  options: props.options as Record<string, unknown>,
}));
const dimensions = computed(() =>
  measure.value.controlPoints.length > 0
    ? getControlMeasureDimensions(measure.value)
    : [],
);

const DIGITS = 3;
const FORMAT = { maximumFractionDigits: DIGITS };

/** The value in its field's unit, rounded to what the field shows, so a field left as
 *  it was reads back equal and commits nothing. */
function shown(dimension: ControlMeasureDimension): number {
  const value =
    dimension.type === "distance"
      ? dimension.value / dimension.metersPerUnit
      : dimension.value;
  return Number(value.toFixed(DIGITS));
}

function unitSuffix(dimension: ControlMeasureDimension): string {
  return dimension.type === "distance" ? dimension.unit : "°";
}

/** Bumped when a typed value is refused, to remount the fields on the value the
 *  graphic still has. */
const revision = ref(0);

function commit(dimension: ControlMeasureDimension, typed: number | null | undefined) {
  if (typeof typed !== "number" || !Number.isFinite(typed) || typed === shown(dimension))
    return;
  const value = dimension.type === "distance" ? typed * dimension.metersPerUnit : typed;
  const controlPoints = setControlMeasureDimension(measure.value, dimension.key, value);
  if (controlPoints) emit("edit", { controlPoints, options: props.options });
  else revision.value += 1;
}
</script>

<template>
  <div
    v-if="dimensions.length > 0"
    data-test="control-measure-dimensions"
    class="grid grid-cols-2 gap-x-3 gap-y-2"
  >
    <div
      v-for="dimension in dimensions"
      :key="`${revision}-${dimension.key}`"
      class="flex flex-col gap-1"
    >
      <FieldLabel :for="`${id}-${dimension.key}`">{{ dimension.label }}</FieldLabel>
      <NumberField
        :id="`${id}-${dimension.key}`"
        class="gap-0"
        :model-value="shown(dimension)"
        :readonly="dimension.readOnly"
        :step="dimension.type === 'distance' ? 1 : 5"
        :step-snapping="false"
        :format-options="FORMAT"
        @update:model-value="(value) => commit(dimension, value)"
      >
        <NumberFieldContent>
          <NumberFieldInput
            :aria-label="`${dimension.label} in ${unitSuffix(dimension)}`"
            class="h-7 pr-8 pl-2 text-left text-xs tabular-nums shadow-none"
          />
          <span
            aria-hidden="true"
            class="text-muted-foreground pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs"
            >{{ unitSuffix(dimension) }}</span
          >
        </NumberFieldContent>
      </NumberField>
    </div>
  </div>
</template>
