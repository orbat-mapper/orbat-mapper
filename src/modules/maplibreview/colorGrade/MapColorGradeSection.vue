<script setup lang="ts">
/** The Labs map color: presets first, sliders behind Fine-tune. */
import { computed, onBeforeUnmount, ref } from "vue";
import { ChevronDownIcon, EyeIcon, PaletteIcon, RotateCcwIcon } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Label } from "@/components/ui/label";
import { COLOR_GRADE_PRESETS, colorGradePreset } from "@/lib/colorGrade/presets";
import type { ColorGrade } from "@/lib/colorGrade/grade";
import LabelledSlider from "@/modules/maplibreview/LabelledSlider.vue";
import ColorGradeThumbnail from "@/modules/maplibreview/colorGrade/ColorGradeThumbnail.vue";
import {
  DEFAULT_TINT,
  SLIDER_GROUPS,
  type ColorGradeSlider,
} from "@/modules/maplibreview/colorGrade/sliders";
import { useMapColorGradeStore } from "@/stores/mapColorGradeStore";

const store = useMapColorGradeStore();

const activePreset = computed(() => colorGradePreset(store.grade));
/** Collapsed by default, to keep the Labs popover short. */
const open = ref(false);
// Open from the start for a grade no preset matches, so the sliders explain it.
const fineTune = ref(store.active && !activePreset.value);

const groups = [
  { title: "Looks", presets: COLOR_GRADE_PRESETS.filter((p) => p.kind === "look") },
  { title: "Just for fun", presets: COLOR_GRADE_PRESETS.filter((p) => p.kind === "fun") },
];

function change(part: Partial<ColorGrade>) {
  store.grade = { ...store.grade, ...part };
}

function set(slider: ColorGradeSlider, value: number) {
  // A tint turned up for the first time needs a color to tint toward.
  const tint =
    slider.key === "tintAmount" && !store.grade.tint && value > 0 ? DEFAULT_TINT : null;
  change({ [slider.key]: value, ...(tint ? { tint } : {}) });
}

const compare = (comparing: boolean) => (store.comparing = comparing);
onBeforeUnmount(() => compare(false));
</script>

<template>
  <Collapsible v-model:open="open" as="section" class="rounded-md border">
    <CollapsibleTrigger
      class="hover:bg-muted/50 flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-left"
    >
      <span class="flex items-center gap-2">
        <PaletteIcon class="size-4" />
        <span class="text-sm font-medium">Map color</span>
      </span>
      <span class="flex items-center gap-2">
        <span v-if="store.active" class="text-muted-foreground text-xs">{{
          activePreset?.label ?? "Custom"
        }}</span>
        <ChevronDownIcon
          aria-hidden="true"
          class="text-muted-foreground size-4 transition-transform"
          :class="{ '-rotate-90': !open }"
        />
      </span>
    </CollapsibleTrigger>
    <CollapsibleContent class="space-y-3 border-t px-3 py-3">
      <div class="flex items-center justify-between gap-2">
        <Label class="text-xs">Apply to</Label>
        <div class="flex gap-1" role="radiogroup" aria-label="Apply to">
          <Button
            type="button"
            size="sm"
            role="radio"
            :aria-checked="store.scope === 'basemap'"
            :variant="store.scope === 'basemap' ? 'default' : 'outline'"
            class="h-7 px-2 text-xs"
            title="Adjust the basemap; units and drawings keep their colors"
            @click="store.scope = 'basemap'"
            >Basemap</Button
          >
          <Button
            type="button"
            size="sm"
            role="radio"
            :aria-checked="store.scope === 'map'"
            :variant="store.scope === 'map' ? 'default' : 'outline'"
            class="h-7 px-2 text-xs"
            title="Adjust everything on the map, units and drawings included"
            @click="store.scope = 'map'"
            >Whole map</Button
          >
        </div>
      </div>
      <div
        v-for="group in groups"
        :key="group.title"
        role="radiogroup"
        :aria-label="group.title"
        class="grid grid-cols-3 gap-1.5"
      >
        <span class="text-muted-foreground col-span-full text-xs font-medium">{{
          group.title
        }}</span>
        <button
          v-for="preset in group.presets"
          :key="preset.id"
          type="button"
          role="radio"
          :aria-checked="activePreset?.id === preset.id"
          :title="preset.hint"
          class="focus-visible:ring-ring data-[checked=true]:border-primary relative h-11 cursor-pointer overflow-hidden rounded-md border-2 border-transparent text-left shadow-sm outline-none focus-visible:ring-2"
          :data-checked="activePreset?.id === preset.id"
          @click="store.grade = preset.grade"
        >
          <ColorGradeThumbnail :grade="preset.grade" class="absolute inset-0" />
          <span
            class="absolute inset-x-0 bottom-0 truncate bg-black/70 px-1.5 py-0.5 text-[11px] leading-tight font-semibold text-white"
            >{{ preset.label }}</span
          >
        </button>
      </div>

      <Collapsible v-model:open="fineTune" class="space-y-3">
        <div class="flex items-center justify-between gap-1">
          <CollapsibleTrigger as-child>
            <Button variant="ghost" size="sm" class="h-7 px-1.5 text-xs">
              <ChevronDownIcon
                aria-hidden="true"
                class="transition-transform"
                :class="{ '-rotate-90': !fineTune }"
              />
              Fine-tune{{ activePreset ? "" : " (custom)" }}
            </Button>
          </CollapsibleTrigger>
          <div class="flex gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="h-7 px-2 text-xs"
              :disabled="!store.active"
              title="Hold to see the original colors"
              @pointerdown="compare(true)"
              @pointerup="compare(false)"
              @pointerleave="compare(false)"
              @pointercancel="compare(false)"
              @keydown.space.prevent="compare(true)"
              @keyup.space="compare(false)"
              @blur="compare(false)"
            >
              <EyeIcon aria-hidden="true" />
              Compare
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="h-7 px-2 text-xs"
              :disabled="!store.active"
              @click="store.reset()"
            >
              <RotateCcwIcon aria-hidden="true" />
              Reset
            </Button>
          </div>
        </div>
        <CollapsibleContent class="space-y-3">
          <template v-for="group in SLIDER_GROUPS" :key="group.title ?? ''">
            <span
              v-if="group.title"
              class="text-muted-foreground block border-t pt-2 text-xs font-medium"
              >{{ group.title }}</span
            >
            <div v-for="slider in group.sliders" :key="slider.key" class="space-y-1">
              <div class="flex items-center justify-between gap-2">
                <Label
                  :id="`map-color-${slider.key}`"
                  class="text-xs"
                  :title="
                    (slider.hint ? `${slider.hint}. ` : '') + 'Double-click to reset'
                  "
                  @dblclick="set(slider, slider.neutral)"
                  >{{ slider.label }}</Label
                >
                <div class="flex items-center gap-1.5">
                  <input
                    v-if="slider.key === 'tintAmount'"
                    type="color"
                    aria-label="Tint color"
                    title="Tint color"
                    class="h-5 w-7 cursor-pointer rounded border"
                    :value="store.grade.tint ?? DEFAULT_TINT"
                    @input="change({ tint: ($event.target as HTMLInputElement).value })"
                  />
                  <span class="text-muted-foreground text-xs tabular-nums">{{
                    slider.format(store.grade[slider.key])
                  }}</span>
                </div>
              </div>
              <LabelledSlider
                :model-value="store.grade[slider.key]"
                :labelledby="`map-color-${slider.key}`"
                :min="slider.min"
                :max="slider.max"
                :step="slider.step"
                @update:model-value="set(slider, $event)"
              />
            </div>
          </template>
        </CollapsibleContent>
      </Collapsible>
      <p class="text-muted-foreground text-xs">
        Grades the colors the map draws. Remembered on this device, not saved with the
        scenario.
      </p>
    </CollapsibleContent>
  </Collapsible>
</template>
