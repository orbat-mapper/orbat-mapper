<script setup lang="ts">
import type { ControlMeasureSearchResult } from "@/components/types";
import ControlMeasurePreview from "@/modules/scenarioeditor/ControlMeasurePreview.vue";

defineProps<{ item: ControlMeasureSearchResult }>();
</script>

<template>
  <div class="flex w-7 justify-center">
    <ControlMeasurePreview :kind="item.id" class="size-7 shrink-0" />
  </div>
  <div class="ml-3 min-w-0 flex-auto">
    <p class="truncate" v-html="item.highlight" />
    <p class="text-muted-foreground truncate text-xs">
      {{ [item.entity, item.qualifier].filter(Boolean).join(" · ") }}
    </p>
  </div>
</template>
