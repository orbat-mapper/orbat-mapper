<script setup lang="ts">
import ImportOdinStep from "@/components/ImportOdinStep.vue";
import {
  buildOdinUnits,
  type OdinExport,
  odinPreviewUnits,
} from "@/importexport/odin/odinJson";
import type { BuildOdinUnitsOptions } from "@/importexport/odin/types";

interface Props {
  data: OdinExport;
}

const props = defineProps<Props>();
const emit = defineEmits(["cancel", "loaded"]);

const preview = odinPreviewUnits(props.data);

function build(options: BuildOdinUnitsOptions) {
  return buildOdinUnits(props.data, options);
}
</script>

<template>
  <ImportOdinStep
    :preview="preview"
    :build="build"
    subtitle="Import units from a DATE World JSON export"
    @cancel="emit('cancel')"
    @loaded="emit('loaded')"
  />
</template>
