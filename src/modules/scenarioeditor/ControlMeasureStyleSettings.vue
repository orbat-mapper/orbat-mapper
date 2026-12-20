<script setup lang="ts">
/**
 * The styling controls for a control measure, as rows of a `PanelDataGrid` — the same
 * shape as the plain-feature `Scenario*Settings` components, and used both by the
 * details panel (editing one stored graphic) and by the draw toolbar's defaults
 * popover (editing the session-sticky defaults for the next one).
 *
 * Two things it does *not* do, both deliberate:
 *
 * - **No preview/rollback dance.** The feature panel writes non-undoably while a
 *   slider drags and rolls back on commit; nothing here ever writes mid-gesture, so
 *   every emit is already one settled change and the host can write it undoably once.
 * - **No gating anywhere but here.** Colour and fill controls are offered only for
 *   Generic Graphics kinds (ADR-0006), while stroke width follows the registry's
 *   paint capability. Those are UI judgements — the model and `toControlMeasure` stay
 *   uniform, so imported styling still renders.
 *
 * Defaults are edited for the toolbar's currently chosen kind, so the same capability
 * gate applies before and after a graphic is born.
 */
import { computed, toRaw } from "vue";
import type {
  ControlMeasureKind,
  ControlMeasureStyle,
} from "@orbat-mapper/control-measures";
import { Settings2 } from "@lucide/vue";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { standardIdentityValues } from "@/symbology/values";
import type { SidValue } from "@/symbology/values";
import type {
  TacticalGraphicColorMode,
  TacticalGraphicOptions,
  TacticalGraphicStatus,
} from "@/types/scenarioLayerItems";
import { resolveControlMeasureColorFrom } from "@/geo/controlMeasures";
import BufferedColorPicker from "@/components/BufferedColorPicker.vue";
import ControlMeasureStrokeWidthChoices from "@/modules/scenarioeditor/ControlMeasureStrokeWidthChoices.vue";
import {
  CONTROL_MEASURE_FILL_PATTERNS,
  CONTROL_MEASURE_STROKE_WIDTH_DEFAULT,
  type ControlMeasureFillPattern,
  type ControlMeasureStyleUpdate,
  canAuthorFillPattern,
  canAuthorStrokeWidth,
  canFillControlMeasureKind,
  isControlMeasureFillOn,
  canSmoothControlMeasureKind,
  canUseMultilineControlMeasureLabel,
  effectiveControlMeasureOptions,
  fillPatternLabel,
  getControlMeasureSmoothResolution,
  getSmoothResolutionParam,
  getSmoothModeParam,
  isControlMeasureSmoothed,
  isStyleableControlMeasureKind,
} from "@/modules/scenarioeditor/controlMeasureStyleOptions";

const props = defineProps<{
  /** The edited item kind, or the kind that the toolbar defaults will create. */
  graphicKind?: ControlMeasureKind;
  /** All edited kinds, when the host applies one control to a multi-selection. */
  graphicKinds?: ControlMeasureKind[];
  /** Identifies toolbar-default mode for its explanatory copy. */
  editingDefaults?: boolean;
  /** Named `measureStyle`, not `style`: Vue reserves `style` for the fallthrough attribute. */
  measureStyle?: ControlMeasureStyle;
  standardIdentity?: SidValue;
  colorMode?: TacticalGraphicColorMode;
  status?: TacticalGraphicStatus;
  /** The stored generator options — the source of the smoothing state. */
  options?: TacticalGraphicOptions;
  showHeading?: boolean;
}>();

const emit = defineEmits<{ (e: "update", value: ControlMeasureStyleUpdate): void }>();

const isDefaults = computed(() => {
  if (props.editingDefaults !== undefined) return props.editingDefaults;
  return props.graphicKind === undefined;
});
const editedKinds = computed(() =>
  props.graphicKinds?.length
    ? props.graphicKinds
    : props.graphicKind !== undefined
      ? [props.graphicKind]
      : [],
);
/**
 * A control is offered only when every kind in the (possibly multi-) selection can
 * author it — one gating rule, so a new control cannot pick up a different one.
 */
function gatedOnEveryKind(canAuthor: (kind: ControlMeasureKind) => boolean) {
  return computed(
    () => editedKinds.value.length > 0 && editedKinds.value.every(canAuthor),
  );
}

const showColor = gatedOnEveryKind(isStyleableControlMeasureKind);
const showFilled = gatedOnEveryKind(canFillControlMeasureKind);
const showFillPattern = gatedOnEveryKind(canAuthorFillPattern);
// `options` belongs to the edited item, so it can only refine a single-kind answer:
// a filled Curly Bracket paints no stroke.
const showStrokeWidth = computed(() =>
  editedKinds.value.length === 1
    ? canAuthorStrokeWidth(editedKinds.value[0], props.options)
    : editedKinds.value.length > 0 &&
      editedKinds.value.every((kind) => canAuthorStrokeWidth(kind)),
);

/** What the graphic actually draws as, authored colour or identity projection. */
const resolvedColor = computed(() =>
  resolveControlMeasureColorFrom({
    style: props.measureStyle,
    colorMode: props.colorMode,
    standardIdentity: props.standardIdentity,
  }),
);

const hasAuthoredColor = computed(() => props.measureStyle?.color !== undefined);

/**
 * The style field is replaced wholesale, so every write starts from a copy of the
 * stored one. `toRaw` first: the item is `reactive()`, and a reactive proxy must not
 * end up back in the store where `toControlMeasure` could hand it to the engine.
 * A raw object's own values are themselves raw, so the spread is raw all the way down.
 */
function nextStyle(patch: Partial<ControlMeasureStyle>): ControlMeasureStyle {
  const style: ControlMeasureStyle = { ...toRaw(props.measureStyle) };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete style[key as keyof ControlMeasureStyle];
    else (style as Record<string, unknown>)[key] = value;
  }
  return style;
}

function updateStyle(patch: Partial<ControlMeasureStyle>) {
  emit("update", { style: nextStyle(patch) });
}

// Bound with `v-model` rather than a change handler: the native select's own
// `update:modelValue` is typed without arguments, so a handler cannot read the value.
const identityModel = computed({
  get: () => props.standardIdentity ?? "",
  set: (value: string) => emit("update", { standardIdentity: value as SidValue }),
});

function updateColorMode(monochrome: boolean) {
  emit("update", {
    colorMode: (monochrome ? "monochrome" : "identity") as TacticalGraphicColorMode,
  });
}

const statusModel = computed({
  get: () => props.status ?? "present",
  set: (value: string) => emit("update", { status: value as TacticalGraphicStatus }),
});

const strokeWidthModel = computed({
  get: () => props.measureStyle?.strokeWidth ?? CONTROL_MEASURE_STROKE_WIDTH_DEFAULT,
  set: (value: number) => updateStyle({ strokeWidth: value }),
});

/**
 * Smoothing is a generator *option*, not a style — the emit carries `options`, and the
 * whole object is replaced from a raw copy for the same reason `nextStyle` does it.
 * Offered only for kinds whose registry entry declares a `smooth` param. Toolbar
 * defaults now belong to the currently chosen kind, so smoothing can be sticky too.
 */
const showSmooth = gatedOnEveryKind(canSmoothControlMeasureKind);

/** The smoothing-style picker, offered when every edited kind has the same styles. */
const smoothModeParam = computed(() => {
  const param = getSmoothModeParam(props.graphicKind);
  if (!param) return undefined;
  const values = param.options.map(({ value }) => value);
  const sharedByAll = editedKinds.value.every((kind) => {
    const other = getSmoothModeParam(kind)?.options;
    return (
      other && values.every((value) => other.some((option) => option.value === value))
    );
  });
  return sharedByAll ? param : undefined;
});
/** Compact labels for the toggle group; anything else shows the registry label. */
const SMOOTH_MODE_SHORT_LABELS: Record<string, string> = { "rounded-corners": "Rounded" };
/** The selected smoothing style, `""` when smoothing is off. */
const smoothModeValue = computed(() =>
  smoothModel.value
    ? String(
        effectiveControlMeasureOptions(props.graphicKind, props.options).smoothMode ?? "",
      )
    : "",
);
function updateSmoothMode(value: unknown) {
  const mode = smoothModeParam.value?.options.find(
    (option) => String(option.value) === String(value),
  );
  emit("update", {
    options: {
      ...toRaw(props.options),
      smooth: Boolean(mode),
      ...(mode ? { smoothMode: mode.value } : {}),
    },
  });
}

const smoothModel = computed({
  get: () => isControlMeasureSmoothed(props.graphicKind, props.options),
  set: (value: boolean) =>
    emit("update", {
      options: { ...toRaw(props.options), smooth: value } as TacticalGraphicOptions,
    }),
});

const showMultilineLabel = gatedOnEveryKind(canUseMultilineControlMeasureLabel);
const multilineLabelModel = computed({
  get: () =>
    effectiveControlMeasureOptions(props.graphicKind, props.options).multilineLabel ===
    true,
  set: (value: boolean) =>
    emit("update", {
      options: {
        ...toRaw(props.options),
        multilineLabel: value,
      } as TacticalGraphicOptions,
    }),
});

const smoothResolutionParam = computed(() => getSmoothResolutionParam(props.graphicKind));
const smoothResolutionModel = computed(() =>
  getControlMeasureSmoothResolution(props.graphicKind, props.options),
);

function updateSmoothResolution(value: number[] | undefined) {
  if (value?.[0] === undefined) return;
  emit("update", {
    options: {
      ...toRaw(props.options),
      smoothResolution: value[0],
    } as TacticalGraphicOptions,
  });
}

/** `""` is the "no authored pattern" option — the library's own default then applies. */
const fillPatternModel = computed({
  get: () => props.measureStyle?.fillPattern ?? "",
  set: (value: string) =>
    updateStyle({ fillPattern: (value || undefined) as ControlMeasureFillPattern }),
});

/** Filledness is a generator option; a pattern alone cannot make an outline fill. */
/** The Fill pattern select is live only while the kind actually paints a fill. */
const fillOn = computed(() =>
  editedKinds.value.every((kind) => isControlMeasureFillOn(kind, props.options)),
);

const filledModel = computed({
  // The effective value: a Curly Bracket is filled by default.
  get: () =>
    effectiveControlMeasureOptions(props.graphicKind, props.options).filled === true,
  set: (value: boolean) =>
    emit("update", {
      options: { ...toRaw(props.options), filled: value } as TacticalGraphicOptions,
    }),
});
</script>

<template>
  <div v-if="showHeading !== false" class="col-span-2 mt-2 -mb-1 font-semibold">
    Style
  </div>

  <label for="cm-identity" class="self-center">Identity</label>
  <NativeSelect
    id="cm-identity"
    class="w-full"
    wrapper-class="w-full"
    v-model="identityModel"
  >
    <NativeSelectOption
      v-for="identity in standardIdentityValues"
      :key="identity.code"
      :value="identity.code"
    >
      {{ identity.text }}
    </NativeSelectOption>
  </NativeSelect>

  <div></div>
  <label for="cm-color-mode" class="flex items-center gap-2">
    <Switch
      id="cm-color-mode"
      :model-value="colorMode === 'monochrome'"
      @update:model-value="updateColorMode(Boolean($event))"
    />
    <span>Monochrome</span>
  </label>

  <label for="cm-status" class="self-center">Status</label>
  <NativeSelect
    id="cm-status"
    class="w-full"
    wrapper-class="w-full"
    v-model="statusModel"
  >
    <NativeSelectOption value="present">Present</NativeSelectOption>
    <NativeSelectOption value="planned">Planned</NativeSelectOption>
  </NativeSelect>

  <template v-if="showStrokeWidth">
    <div class="self-center">Stroke width</div>
    <ControlMeasureStrokeWidthChoices v-model="strokeWidthModel" />
  </template>

  <template v-if="showColor">
    <div class="self-center">Color</div>
    <div class="flex items-center gap-1">
      <BufferedColorPicker
        :model-value="resolvedColor"
        @update:model-value="updateStyle({ color: $event })"
      />
      <Button
        v-if="hasAuthoredColor"
        type="button"
        variant="ghost"
        size="sm"
        title="Use the color the standard identity resolves to"
        @click="updateStyle({ color: undefined })"
      >
        Auto
      </Button>
    </div>
  </template>

  <template v-if="showFilled">
    <div></div>
    <label for="cm-filled" class="flex items-center gap-2">
      <Switch id="cm-filled" v-model="filledModel" />
      <span>Filled</span>
    </label>
  </template>

  <template v-if="showFillPattern">
    <label for="cm-fill-pattern" class="self-center">Fill pattern</label>
    <NativeSelect
      id="cm-fill-pattern"
      class="w-full"
      wrapper-class="w-full"
      v-model="fillPatternModel"
      :disabled="!fillOn"
    >
      <NativeSelectOption value="">Default</NativeSelectOption>
      <NativeSelectOption
        v-for="pattern in CONTROL_MEASURE_FILL_PATTERNS"
        :key="pattern"
        :value="pattern"
      >
        {{ fillPatternLabel(pattern) }}
      </NativeSelectOption>
    </NativeSelect>
  </template>

  <template v-if="showMultilineLabel">
    <label for="cm-multiline-label" class="self-center">Multiline label</label>
    <Switch
      id="cm-multiline-label"
      v-model="multilineLabelModel"
      title="Place the doctrinal label above Field T on separate centered lines"
    />
  </template>

  <template v-if="showSmooth">
    <label for="cm-smooth" class="self-center">Smooth</label>
    <div class="flex items-center gap-1.5">
      <ToggleGroup
        v-if="smoothModeParam"
        id="cm-smooth"
        type="single"
        variant="outline"
        size="sm"
        aria-label="Smooth geometry"
        :model-value="smoothModeValue"
        @update:model-value="updateSmoothMode"
      >
        <ToggleGroupItem
          v-for="option in smoothModeParam.options"
          :key="String(option.value)"
          :value="String(option.value)"
          :aria-label="`Smooth: ${option.label}`"
        >
          {{ SMOOTH_MODE_SHORT_LABELS[String(option.value)] ?? option.label }}
        </ToggleGroupItem>
      </ToggleGroup>
      <Switch
        v-else
        id="cm-smooth"
        v-model="smoothModel"
        title="Round the corners by curving through the control points"
      />
      <Popover v-if="smoothResolutionParam">
        <PopoverTrigger as-child>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title="Smooth resolution"
            aria-label="Smooth resolution settings"
          >
            <Settings2 />
          </Button>
        </PopoverTrigger>
        <PopoverContent side="top" align="end" class="flex w-56 flex-col gap-3 p-3">
          <div class="flex items-center justify-between gap-2">
            <Label for="cm-smooth-resolution">Smooth resolution</Label>
            <span class="text-muted-foreground text-xs tabular-nums">
              {{ smoothResolutionModel }}
            </span>
          </div>
          <Slider
            id="cm-smooth-resolution"
            :model-value="[smoothResolutionModel]"
            :min="smoothResolutionParam.min"
            :max="smoothResolutionParam.max"
            :step="smoothResolutionParam.step ?? 1"
            :disabled="!smoothModel"
            aria-label="Smooth resolution"
            @update:model-value="updateSmoothResolution"
          />
        </PopoverContent>
      </Popover>
    </div>
  </template>

  <p v-if="isDefaults" class="text-muted-foreground col-span-2 text-xs">
    These settings apply to new {{ graphicKind ? "graphics of this kind" : "graphics" }}.
  </p>
</template>
