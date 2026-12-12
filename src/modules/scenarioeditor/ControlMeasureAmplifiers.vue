<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  CONTROL_MEASURE_METADATA,
  getDefaultOptions,
} from "@orbat-mapper/control-measures";
import { doctrinalControlMeasureParams } from "@/modules/scenarioeditor/controlMeasureStyleOptions";
import type {
  ControlMeasureId,
  TextAmplifierDescriptor,
  TextAmplifiers,
} from "@orbat-mapper/control-measures";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import ControlMeasurePreview from "@/modules/scenarioeditor/ControlMeasurePreview.vue";
import ControlMeasureFieldLabel from "@/modules/scenarioeditor/ControlMeasureFieldLabel.vue";
import ControlMeasureDoctrinalParameters from "@/modules/scenarioeditor/ControlMeasureDoctrinalParameters.vue";
import type { TacticalGraphicOptions } from "@/types/scenarioLayerItems";

const props = defineProps<{
  graphicKind: ControlMeasureId;
  textAmplifiers?: TextAmplifiers;
  options?: TacticalGraphicOptions;
}>();

const emit = defineEmits<{
  update: [textAmplifiers: TextAmplifiers];
  "update-options": [options: TacticalGraphicOptions];
}>();

/** Where a kind's amplifier means more than the registry says. */
const DESCRIPTION_OVERRIDES: Partial<Record<ControlMeasureId, Record<string, string>>> = {
  "split-arrow": {
    T: "The trunk's label. Each flow's label, and where every label sits, is with the flow's other fields in the Style tab.",
  },
};

const descriptors = computed<readonly TextAmplifierDescriptor[]>(() => {
  const overrides = DESCRIPTION_OVERRIDES[props.graphicKind];
  return (CONTROL_MEASURE_METADATA[props.graphicKind]?.textAmplifiers ?? []).map(
    (descriptor) =>
      overrides?.[descriptor.key]
        ? { ...descriptor, description: overrides[descriptor.key] }
        : descriptor,
  );
});
// The same filter the child renders from, so the section and the "nothing here"
// message can never disagree.
const hasDoctrinalParameters = computed(
  () =>
    doctrinalControlMeasureParams(props.graphicKind, props.options, {
      includeText: true,
      includeContent: true,
    }).length > 0,
);
const previewAmplifiers = computed<TextAmplifiers>(() =>
  Object.fromEntries(
    descriptors.value.map((descriptor) => [descriptor.key, `<${descriptor.key}>`]),
  ),
);
const isGenericText = computed(() => props.graphicKind === "text");
const genericText = ref("");

watch(
  () => [props.graphicKind, props.options?.text] as const,
  ([graphicKind, text]) => {
    const defaults = getDefaultOptions(graphicKind) as TacticalGraphicOptions;
    genericText.value = String(text ?? defaults.text ?? "");
  },
  { immediate: true },
);

// The registry's representative sample owns preview-only geometry tuning (for
// example Strong Point's rounded outline and compact tic/echelon sizing). Only
// the option edited in this panel should override that sample.
const previewOptions = computed<TacticalGraphicOptions | undefined>(() => {
  if (isGenericText.value) return { text: genericText.value };
  return props.options?.echelon === undefined
    ? undefined
    : { echelon: props.options.echelon };
});
const values = ref<TextAmplifiers>({});

watch(
  () => [props.graphicKind, props.textAmplifiers] as const,
  ([, textAmplifiers]) => {
    values.value = { ...(textAmplifiers ?? {}) };
  },
  { immediate: true, deep: true },
);

function valueFor(descriptor: TextAmplifierDescriptor): string {
  return values.value[descriptor.key] ?? "";
}

function setValue(key: TextAmplifierDescriptor["key"], value: string) {
  values.value = { ...values.value, [key]: value };
}

function commit() {
  const next = Object.fromEntries(
    Object.entries(values.value).filter(([, value]) => value.trim().length > 0),
  ) as TextAmplifiers;
  values.value = next;
  emit("update", next);
}

function setHostile(descriptor: TextAmplifierDescriptor, checked: boolean) {
  setValue(descriptor.key, checked ? (descriptor.placeholder ?? "ENY") : "");
  commit();
}

function commitGenericText() {
  emit("update-options", { ...props.options, text: genericText.value });
}
</script>

<template>
  <div class="space-y-5 pt-4">
    <div class="space-y-2">
      <p class="text-muted-foreground text-xs">
        Preview of the doctrinal field positions.
      </p>
      <div
        class="border-border bg-muted/30 text-foreground flex min-h-36 w-full items-center justify-center overflow-hidden rounded-md border p-3"
      >
        <ControlMeasurePreview
          :kind="graphicKind"
          :text-amplifiers="previewAmplifiers"
          :width="232"
          :height="116"
          :pad="14"
          :stroke-width="1"
          :fallback-font-size="10"
          :max-font-size="16"
          non-scaling-stroke
          :options="previewOptions"
          class="h-36 w-full"
        />
      </div>
    </div>

    <ControlMeasureDoctrinalParameters
      v-if="hasDoctrinalParameters"
      :graphic-kind="graphicKind"
      :options="options"
      include-text
      include-content
      field-layout
      @update="emit('update-options', $event)"
    />

    <Field v-if="isGenericText">
      <ControlMeasureFieldLabel
        for="control-measure-generic-text"
        label="Text"
        description="The text to render. Explicit line breaks are preserved."
      />
      <Textarea
        id="control-measure-generic-text"
        :model-value="genericText"
        placeholder="Text"
        @update:model-value="genericText = String($event)"
        @change="commitGenericText"
      />
    </Field>

    <div v-if="descriptors.length" class="space-y-4">
      <div v-for="descriptor in descriptors" :key="descriptor.key" class="space-y-1.5">
        <div class="flex items-center justify-between gap-3">
          <ControlMeasureFieldLabel
            :for="`control-measure-amplifier-${descriptor.key}`"
            :label="descriptor.label"
            :description="descriptor.description"
          />
          <span class="text-muted-foreground font-mono text-xs">
            {{ descriptor.key }}
          </span>
        </div>

        <Switch
          v-if="descriptor.key === 'N'"
          :id="`control-measure-amplifier-${descriptor.key}`"
          :model-value="valueFor(descriptor) === (descriptor.placeholder ?? 'ENY')"
          @update:model-value="setHostile(descriptor, Boolean($event))"
        />
        <Input
          v-else
          :id="`control-measure-amplifier-${descriptor.key}`"
          type="text"
          :model-value="valueFor(descriptor)"
          :placeholder="descriptor.placeholder"
          :maxlength="descriptor.maxLength"
          @update:model-value="setValue(descriptor.key, String($event))"
          @change="commit"
        />
      </div>
    </div>
    <p
      v-else-if="!isGenericText && !hasDoctrinalParameters"
      class="text-muted-foreground text-sm"
    >
      This control measure has no doctrinal amplifier fields.
    </p>
  </div>
</template>
