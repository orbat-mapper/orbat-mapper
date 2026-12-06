<script setup lang="ts">
import { reactive, useId, watch } from "vue";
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
  SOFT_HALO_DEFAULTS,
  SOFT_HALO_RANGES,
  type SoftHaloSettings,
  type UnitHaloStyle,
} from "@/symbology/softHalo";
import LabelledSlider from "./LabelledSlider.vue";

// How unit symbols on the map are set off from the basemap, and the soft glow's
// settings. The items keep the menu open, so the effect can be judged on the map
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

type SliderKey = keyof typeof SOFT_HALO_RANGES;
const SLIDERS: { key: SliderKey; label: string; percent?: boolean }[] = [
  { key: "blur", label: "Blur" },
  { key: "spread", label: "Spread" },
  { key: "opacity", label: "Opacity", percent: true },
  { key: "edge", label: "Edge" },
  { key: "textHalo", label: "Text halo" },
  { key: "textHaloOpacity", label: "Text halo opacity", percent: true },
];

// Every change gives each unit new symbol images, so the controls preview locally
// and apply on release.
const draft = reactive<SoftHaloSettings>({ ...mapSettings.mapSoftHalo });
watch(
  () => mapSettings.mapSoftHalo,
  (settings) => Object.assign(draft, settings),
);

function apply() {
  // An unchanged commit, such as a click on the slider's thumb, would still rebuild
  // every unit feature.
  if (JSON.stringify(draft) === JSON.stringify(mapSettings.mapSoftHalo)) return;
  mapSettings.mapSoftHalo = { ...draft };
}

// Reka commits a keyboard step before it updates the model, so take the committed
// value rather than the draft.
function commit(key: SliderKey, value: number | undefined) {
  if (value === undefined) return;
  draft[key] = value;
  apply();
}

// Input passes its value on after a tick, so take the picked color from the event.
function commitColor(event: Event) {
  draft.color = (event.target as HTMLInputElement).value;
  apply();
}

function reset() {
  Object.assign(draft, SOFT_HALO_DEFAULTS);
  apply();
}

function readout(key: SliderKey, percent?: boolean) {
  return percent ? `${Math.round(draft[key] * 100)}%` : String(draft[key]);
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
      <template v-if="mapSettings.mapUnitHaloStyle === 'soft'">
        <component :is="Separator" />
        <component :is="MenuLabel" inset>Glow settings</component>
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
          <Field v-for="slider in SLIDERS" :key="slider.key">
            <FieldLabel :id="`${id}-${slider.key}`"
              >{{ slider.label }}: {{ readout(slider.key, slider.percent) }}</FieldLabel
            >
            <LabelledSlider
              v-model="draft[slider.key]"
              :labelledby="`${id}-${slider.key}`"
              :min="SOFT_HALO_RANGES[slider.key].min"
              :max="SOFT_HALO_RANGES[slider.key].max"
              :step="SOFT_HALO_RANGES[slider.key].step"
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
