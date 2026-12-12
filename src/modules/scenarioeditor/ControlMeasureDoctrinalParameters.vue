<script setup lang="ts">
import { computed, toRaw } from "vue";
import { getDefaultOptions, roundToFixed } from "@orbat-mapper/control-measures";
import type {
  ControlMeasureId,
  ControlMeasureKind,
  ParamDescriptor,
} from "@orbat-mapper/control-measures";
import {
  doctrinalControlMeasureParams,
  effectiveControlMeasureOptions,
  parameterLengthUnit,
} from "@/modules/scenarioeditor/controlMeasureStyleOptions";
import { convertToMetric } from "@/utils/convert";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import BufferedColorPicker from "@/components/BufferedColorPicker.vue";
import ControlMeasureFieldLabel from "@/modules/scenarioeditor/ControlMeasureFieldLabel.vue";
import ControlMeasureEchelonSelect from "@/modules/scenarioeditor/ControlMeasureEchelonSelect.vue";
import type { TacticalGraphicOptions } from "@/types/scenarioLayerItems";

const props = defineProps<{
  graphicKind?: ControlMeasureKind;
  options?: TacticalGraphicOptions;
  includeText?: boolean;
  includeContent?: boolean;
  fieldLayout?: boolean;
}>();

const emit = defineEmits<{
  (e: "update", value: TacticalGraphicOptions): void;
}>();

const effectiveOptions = computed(() =>
  effectiveControlMeasureOptions(props.graphicKind, props.options),
);

/**
 * The compact toolbar omits text parameters; the amplifier panel opts into them.
 * Both surfaces follow the registry so a newly added doctrinal field does not require
 * another kind-specific component.
 */
const parameters = computed(() =>
  doctrinalControlMeasureParams(props.graphicKind, props.options, {
    includeText: props.includeText,
    includeContent: props.includeContent,
  }),
);

function valueFor(parameter: ParamDescriptor): string | number | boolean | undefined {
  return effectiveOptions.value[parameter.key] as string | number | boolean | undefined;
}

function lengthUnit(parameter: ParamDescriptor) {
  return parameterLengthUnit(parameter, effectiveOptions.value);
}

/** A number as typed and shown: a stored length in its chosen unit. */
function displayNumber(parameter: ParamDescriptor): number | undefined {
  const value = valueFor(parameter);
  const unit = lengthUnit(parameter);
  if (typeof value !== "number" || !unit) return value as number | undefined;
  return roundToFixed(value / convertToMetric(1, unit), 2);
}

function updateOption(key: string, value: unknown) {
  emit("update", {
    ...toRaw(props.options),
    [key]: value,
  } as TacticalGraphicOptions);
}

function updateNumber(
  parameter: Extract<ParamDescriptor, { type: "number" }>,
  event: Event,
) {
  const value = (event.target as HTMLInputElement).valueAsNumber;
  const unit = lengthUnit(parameter);
  if (Number.isFinite(value)) {
    updateOption(parameter.key, unit ? convertToMetric(value, unit) : value);
  } else if (
    // Emptied: an optional number (no default, such as a corridor altitude) is unset;
    // one with a default keeps its value.
    (getDefaultOptions(props.graphicKind as ControlMeasureId) as Record<string, unknown>)[
      parameter.key
    ] === undefined
  ) {
    updateOption(parameter.key, undefined);
  }
}

function updateText(parameter: Extract<ParamDescriptor, { type: "text" }>, event: Event) {
  updateOption(parameter.key, (event.target as HTMLInputElement).value);
}
</script>

<template>
  <template v-for="parameter in parameters" :key="parameter.key">
    <ControlMeasureEchelonSelect
      v-if="parameter.key === 'echelon' && parameter.type === 'enum'"
      :graphic-kind="graphicKind as ControlMeasureId"
      :options="options"
      :inline="!fieldLayout"
      @update="$emit('update', $event)"
    />

    <Field
      v-else
      :orientation="parameter.type === 'boolean' ? 'horizontal' : undefined"
      :class="fieldLayout ? undefined : 'contents'"
    >
      <ControlMeasureFieldLabel
        :for="`cm-doctrinal-${parameter.key}`"
        :label="parameter.label"
        :description="fieldLayout ? parameter.description : undefined"
        :class="fieldLayout ? 'flex-1' : 'self-center'"
      >
        <template v-if="parameter.type === 'number' && parameter.unit">
          ({{ lengthUnit(parameter) ?? parameter.unit }})
        </template>
      </ControlMeasureFieldLabel>

      <NativeSelect
        v-if="parameter.type === 'enum'"
        :id="`cm-doctrinal-${parameter.key}`"
        class="w-full"
        wrapper-class="w-full"
        :title="parameter.description"
        :model-value="valueFor(parameter) as string | number | undefined"
        @update:model-value="updateOption(parameter.key, $event)"
      >
        <NativeSelectOption
          v-for="option in parameter.options"
          :key="String(option.value)"
          :value="option.value"
        >
          {{ option.label }}
        </NativeSelectOption>
      </NativeSelect>

      <Switch
        v-else-if="parameter.type === 'boolean'"
        :id="`cm-doctrinal-${parameter.key}`"
        :title="parameter.description"
        :model-value="Boolean(valueFor(parameter))"
        @update:model-value="updateOption(parameter.key, $event)"
      />

      <Input
        v-else-if="parameter.type === 'number'"
        :id="`cm-doctrinal-${parameter.key}`"
        type="number"
        :title="parameter.description"
        :model-value="displayNumber(parameter)"
        :min="lengthUnit(parameter) ? 0 : parameter.min"
        :max="lengthUnit(parameter) ? undefined : parameter.max"
        :step="lengthUnit(parameter) ? 'any' : parameter.step"
        @change="updateNumber(parameter, $event)"
      />

      <BufferedColorPicker
        v-else-if="parameter.type === 'color'"
        :model-value="String(valueFor(parameter) ?? '')"
        @update:model-value="updateOption(parameter.key, $event)"
      />

      <Textarea
        v-else-if="parameter.type === 'text' && parameter.multiline"
        :id="`cm-doctrinal-${parameter.key}`"
        :title="parameter.description"
        :model-value="String(valueFor(parameter) ?? '')"
        :placeholder="parameter.placeholder"
        :maxlength="parameter.maxLength"
        @change="updateText(parameter, $event)"
      />
      <Input
        v-else-if="parameter.type === 'text'"
        :id="`cm-doctrinal-${parameter.key}`"
        type="text"
        :title="parameter.description"
        :model-value="String(valueFor(parameter) ?? '')"
        :placeholder="parameter.placeholder"
        :maxlength="parameter.maxLength"
        @change="updateText(parameter, $event)"
      />
    </Field>
  </template>
</template>
