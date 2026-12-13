<script setup lang="ts">
/** A stand-in aerial scene previewing a grade, approximated with CSS. */
import { computed } from "vue";
import type { ColorGrade } from "@/lib/colorGrade/grade";

const props = defineProps<{ grade: ColorGrade }>();
const filter = computed(
  () =>
    `brightness(${1 + props.grade.brightness}) contrast(${1 + props.grade.contrast}) saturate(${1 + props.grade.saturation})`,
);
</script>

<template>
  <span class="relative block size-full overflow-hidden" aria-hidden="true">
    <span
      class="scene absolute inset-0"
      :class="{ wavy: grade.wobble > 0 }"
      :style="{ filter }"
    />
    <span
      v-if="grade.tint && grade.tintAmount > 0"
      class="absolute inset-0 mix-blend-color"
      :style="{ backgroundColor: grade.tint, opacity: grade.tintAmount }"
    />
    <span
      v-if="grade.thermal > 0"
      class="thermal absolute inset-0 mix-blend-color"
      :style="{ opacity: grade.thermal }"
    />
    <span
      v-if="grade.halftone > 0"
      class="halftone absolute inset-0"
      :style="{ opacity: grade.halftone * 0.8 }"
    />
    <span
      v-if="grade.paper > 0"
      class="paper absolute inset-0"
      :style="{ opacity: grade.paper }"
    />
    <span
      v-if="grade.vhs > 0"
      class="vhs absolute inset-0"
      :style="{ opacity: grade.vhs }"
    />
    <span
      v-if="grade.glitch > 0"
      class="glitch absolute inset-0"
      :style="{ opacity: grade.glitch }"
    />
    <span
      v-if="grade.crt > 0"
      class="crt absolute inset-0"
      :style="{ opacity: grade.crt }"
    />
    <span
      v-if="grade.vignette > 0"
      class="absolute inset-0"
      :style="{
        background: `radial-gradient(ellipse at center, transparent 45%, rgb(0 0 0 / ${grade.vignette}) 100%)`,
      }"
    />
  </span>
</template>

<style scoped>
.scene {
  background:
    radial-gradient(circle at 30% 35%, rgb(188 172 116 / 80%) 0 6%, transparent 7%),
    radial-gradient(circle at 72% 70%, rgb(220 210 190 / 85%) 0 5%, transparent 6%),
    linear-gradient(145deg, transparent 0 43%, #2f6a7c 44% 56%, transparent 57%),
    repeating-linear-gradient(35deg, transparent 0 10px, rgb(132 152 70 / 70%) 11px 20px),
    linear-gradient(20deg, #4d6a37, #8a8a4e 60%, #b9a77a);
}

.wavy {
  transform: skewX(-4deg) scale(1.1);
}

.thermal {
  background: linear-gradient(160deg, #40007f, #d91a59 45%, #ff9900 75%, #ffffd9);
}

.halftone {
  background: radial-gradient(circle, rgb(20 20 20 / 70%) 0 1.4px, transparent 1.6px) 0
    0 / 5px 5px;
}

.paper {
  background:
    radial-gradient(ellipse at center, transparent 50%, rgb(120 70 30 / 70%) 100%),
    radial-gradient(circle at 35% 40%, rgb(120 90 50 / 25%) 0 18%, transparent 30%),
    #e8d3a8;
  mix-blend-mode: multiply;
}

.vhs {
  background:
    linear-gradient(transparent 0 58%, rgb(255 255 255 / 55%) 60% 63%, transparent 65%),
    linear-gradient(90deg, rgb(255 0 80 / 18%), transparent 30% 70%, rgb(0 200 255 / 18%));
  mix-blend-mode: screen;
}

.glitch {
  background: linear-gradient(
    transparent 0 30%,
    rgb(255 0 200 / 55%) 30% 36%,
    transparent 36% 62%,
    rgb(0 255 255 / 50%) 62% 66%,
    transparent 66%
  );
  mix-blend-mode: screen;
}

.crt {
  background: repeating-linear-gradient(
    0deg,
    rgb(0 0 0 / 45%) 0 1px,
    transparent 1px 3px
  );
}
</style>
