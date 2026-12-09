<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import { Button } from "@/components/ui/button";
import {
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { menuControlKeys } from "@/components/menuControlKeys";
import { useMapSettingsStore } from "@/stores/mapSettingsStore";
import {
  HARD_HALO_DEFAULTS,
  HARD_HALO_RANGES,
  normalizeHardHaloSettings,
  normalizeSoftHaloSettings,
  SOFT_HALO_DEFAULTS,
  SOFT_HALO_RANGES,
  type UnitHaloStyle,
} from "@/symbology/unitHalo";
import LabelledSlider from "./LabelledSlider.vue";

// How unit symbols on the map are set off from the basemap, and the settings of the
// hard outline or soft glow. The items keep the menu open, so the effect can be judged on the map
// while adjusting. Glow lengths are in screen pixels.
// The map context menu and the main menu need their own menu family's items, but
// the items take the same props, so one template serves both.
const props = defineProps<{ kind: "context" | "dropdown" }>();

const MENU_ITEMS = {
  context: {
    Sub: ContextMenuSub,
    SubTrigger: ContextMenuSubTrigger,
    SubContent: ContextMenuSubContent,
    RadioGroup: ContextMenuRadioGroup,
    RadioItem: ContextMenuRadioItem,
    Separator: ContextMenuSeparator,
    Label: ContextMenuLabel,
  },
  dropdown: {
    Sub: DropdownMenuSub,
    SubTrigger: DropdownMenuSubTrigger,
    SubContent: DropdownMenuSubContent,
    RadioGroup: DropdownMenuRadioGroup,
    RadioItem: DropdownMenuRadioItem,
    Separator: DropdownMenuSeparator,
    Label: DropdownMenuLabel,
  },
};
const {
  Sub,
  SubTrigger,
  SubContent,
  RadioGroup,
  RadioItem,
  Separator,
  Label: MenuLabel,
} = MENU_ITEMS[props.kind];

const mapSettings = useMapSettingsStore();
const id = useId();

const STYLES: Record<UnitHaloStyle, string> = {
  none: "None",
  hard: "Hard outline",
  soft: "Soft glow",
};

type Slider = {
  key: string;
  label: string;
  percent?: boolean;
  min: number;
  max: number;
  step: number;
};
type HaloSettings = { color: string } & Record<string, string | number>;

// The adjustable styles: their settings, how a draft is saved, and the sliders that
// set them besides the color. A save assigns new settings: the map rebuilds the unit
// images when the settings object changes, not its fields.
const PANELS = {
  hard: {
    label: "Outline settings",
    read: (): HaloSettings => mapSettings.mapHardHalo,
    save: (draft: HaloSettings) => {
      mapSettings.mapHardHalo = normalizeHardHaloSettings(draft);
    },
    defaults: HARD_HALO_DEFAULTS,
    sliders: [
      { key: "width", label: "Width", ...HARD_HALO_RANGES.width },
      { key: "opacity", label: "Opacity", percent: true, ...HARD_HALO_RANGES.opacity },
    ],
  },
  soft: {
    label: "Glow settings",
    read: (): HaloSettings => mapSettings.mapSoftHalo,
    save: (draft: HaloSettings) => {
      mapSettings.mapSoftHalo = normalizeSoftHaloSettings(draft);
    },
    defaults: SOFT_HALO_DEFAULTS,
    sliders: [
      { key: "blur", label: "Blur", ...SOFT_HALO_RANGES.blur },
      { key: "spread", label: "Spread", ...SOFT_HALO_RANGES.spread },
      { key: "opacity", label: "Opacity", percent: true, ...SOFT_HALO_RANGES.opacity },
      { key: "edge", label: "Edge", ...SOFT_HALO_RANGES.edge },
      { key: "textHalo", label: "Text halo", ...SOFT_HALO_RANGES.textHalo },
      {
        key: "textHaloOpacity",
        label: "Text halo opacity",
        percent: true,
        ...SOFT_HALO_RANGES.textHaloOpacity,
      },
    ],
  },
} satisfies Record<
  Exclude<UnitHaloStyle, "none">,
  {
    label: string;
    read: () => HaloSettings;
    save: (draft: HaloSettings) => void;
    defaults: Readonly<HaloSettings>;
    sliders: Slider[];
  }
>;

const panel = computed(() => {
  const style = mapSettings.mapUnitHaloStyle;
  return style === "none" ? undefined : PANELS[style];
});

// Every change gives each unit new symbol images, so the controls preview locally
// and apply on release.
const draft = ref<HaloSettings>({ color: "" });
watch(
  () => panel.value?.read(),
  (settings) => settings && (draft.value = { ...settings }),
  { immediate: true },
);

function apply() {
  // An unchanged commit, such as a click on the slider's thumb, would still rebuild
  // every unit feature.
  if (!panel.value || JSON.stringify(draft.value) === JSON.stringify(panel.value.read()))
    return;
  panel.value.save(draft.value);
}

// Reka commits a keyboard step before it updates the model, so take the committed
// value rather than the draft.
function commit(key: string, value: number | undefined) {
  if (value === undefined) return;
  draft.value[key] = value;
  apply();
}

// Input passes its value on after a tick, so take the picked color from the event.
function commitColor(event: Event) {
  draft.value.color = (event.target as HTMLInputElement).value;
  apply();
}

function reset() {
  if (!panel.value) return;
  draft.value = { ...panel.value.defaults };
  apply();
}

function readout({ key, percent }: Slider) {
  const value = Number(draft.value[key]);
  return percent ? `${Math.round(value * 100)}%` : String(value);
}

// Several controls in one panel, so Tab stays inside to move between them.
const keepControlKeys = menuControlKeys();
</script>

<template>
  <component :is="Sub">
    <component :is="SubTrigger" inset>Unit halo</component>
    <component :is="SubContent">
      <component :is="RadioGroup" v-model="mapSettings.mapUnitHaloStyle">
        <component
          :is="RadioItem"
          v-for="(label, value) in STYLES"
          :key="value"
          :value="value"
          @select.prevent
          >{{ label }}
        </component>
      </component>
      <template v-if="panel">
        <component :is="Separator" />
        <component :is="MenuLabel" inset>{{ panel.label }}</component>
        <FieldGroup
          class="w-64 gap-4 p-3 pt-1"
          @keydown="keepControlKeys"
          @pointerdown.stop
          @click.stop
        >
          <!-- The native picker: a popover portals out of the menu, so pressing in
               it would close the menu. -->
          <Field orientation="horizontal">
            <FieldLabel :for="`${id}-color`">Color</FieldLabel>
            <Input
              :id="`${id}-color`"
              v-model="draft.color"
              type="color"
              class="w-16"
              @change="commitColor"
            />
          </Field>
          <Field v-for="slider in panel.sliders" :key="slider.key">
            <FieldLabel :id="`${id}-${slider.key}`"
              >{{ slider.label }}: {{ readout(slider) }}</FieldLabel
            >
            <LabelledSlider
              :model-value="Number(draft[slider.key])"
              @update:model-value="(v: number) => (draft[slider.key] = v)"
              :labelledby="`${id}-${slider.key}`"
              :min="slider.min"
              :max="slider.max"
              :step="slider.step"
              @value-commit="(v: number[]) => commit(slider.key, v[0])"
            />
          </Field>
          <Button variant="outline" size="sm" type="button" @click="reset">
            Reset to defaults
          </Button>
        </FieldGroup>
      </template>
    </component>
  </component>
</template>
