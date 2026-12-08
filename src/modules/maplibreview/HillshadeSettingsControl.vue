<script setup lang="ts">
import { nextTick, onMounted, useId, useTemplateRef } from "vue";
import { Field, FieldGroup, FieldLabel, FieldDescription } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { menuControlKeys } from "@/components/menuControlKeys";
import { useTerrainStore } from "@/stores/terrainStore";
import LabelledSlider from "./LabelledSlider.vue";
import { HILLSHADE_COLORS } from "./hillshadeSettings";

const SLIDERS = [
  {
    key: "strength",
    label: "Strength",
    max: 1,
    step: 0.05,
    display: (value: number) => `${Math.round(value * 100)}%`,
    description: "",
  },
  {
    key: "direction",
    label: "Light direction",
    max: 359,
    step: 1,
    display: (value: number) => `${value}°`,
    description: "0° north · 90° east · 180° south · 270° west",
  },
] as const;
const settings = useTerrainStore();
const id = useId();
const panel = useTemplateRef<HTMLElement>("panel");
onMounted(async () => {
  await nextTick();
  // Keyboard-opened submenus focus their container; move into the first control.
  if (document.activeElement === panel.value?.closest("[role=menu]"))
    panel.value?.querySelector<HTMLElement>("[role=slider]")?.focus();
});

// Several controls in one panel, so Tab stays inside to move between them.
const keepControlKeys = menuControlKeys();
</script>

<template>
  <div ref="panel">
    <FieldGroup class="w-64 gap-4 p-3" @keydown="keepControlKeys">
      <Field v-for="slider in SLIDERS" :key="slider.key">
        <FieldLabel :id="`${id}-${slider.key}`"
          >{{ slider.label }}:
          {{ slider.display(settings.hillshadeSettings[slider.key]) }}</FieldLabel
        >
        <LabelledSlider
          :model-value="settings.hillshadeSettings[slider.key]"
          @update:model-value="settings.setHillshadeSettings({ [slider.key]: $event })"
          :labelledby="`${id}-${slider.key}`"
          :min="0"
          :max="slider.max"
          :step="slider.step"
        />
        <FieldDescription v-if="slider.description">{{
          slider.description
        }}</FieldDescription>
      </Field>
      <Field>
        <FieldLabel :id="`${id}-anchor`">Light anchored to</FieldLabel>
        <ToggleGroup
          type="single"
          variant="outline"
          :aria-labelledby="`${id}-anchor`"
          :model-value="settings.hillshadeSettings.anchor"
          @update:model-value="
            (value) => {
              if (value === 'map' || value === 'viewport')
                settings.setHillshadeSettings({ anchor: value });
            }
          "
        >
          <ToggleGroupItem value="map">Map</ToggleGroupItem>
          <ToggleGroupItem value="viewport">Viewport</ToggleGroupItem>
        </ToggleGroup>
      </Field>
      <template v-for="color in HILLSHADE_COLORS" :key="color.colorKey">
        <Field orientation="horizontal">
          <FieldLabel :for="`${id}-${color.colorKey}`"
            >{{ color.label }} color</FieldLabel
          >
          <Input
            :id="`${id}-${color.colorKey}`"
            :model-value="settings.hillshadeSettings[color.colorKey]"
            type="color"
            class="w-16"
            @update:model-value="
              settings.setHillshadeSettings({ [color.colorKey]: String($event) })
            "
          />
        </Field>
        <Field>
          <FieldLabel :id="`${id}-${color.opacityKey}`"
            >{{ color.label }} opacity:
            {{
              Math.round(settings.hillshadeSettings[color.opacityKey] * 100)
            }}%</FieldLabel
          >
          <LabelledSlider
            :model-value="settings.hillshadeSettings[color.opacityKey]"
            :labelledby="`${id}-${color.opacityKey}`"
            :min="0"
            :max="1"
            :step="0.01"
            @update:model-value="
              settings.setHillshadeSettings({ [color.opacityKey]: $event })
            "
          />
        </Field>
      </template>
      <Field>
        <FieldDescription v-if="settings.hillshadeLook === 'basemap'"
          >Following the basemap's look</FieldDescription
        >
        <Button variant="outline" size="sm" @click="settings.followBasemapHillshade"
          >Use basemap look</Button
        >
      </Field>
    </FieldGroup>
  </div>
</template>
