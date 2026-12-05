<script setup lang="ts">
import { readSpreadsheet } from "@/extlib/xlsx-read-lazy";

import type { ImportedFileInfo } from "@/importexport/fileHandling";
import { detectSpreadsheetDialect } from "@/importexport/spreadsheets/utils";
import {
  odinDragonPreviewUnits,
  parseOdinDragon,
} from "@/importexport/spreadsheets/odinDragon";
import type { BuildOdinUnitsOptions } from "@/importexport/odin/types";
import ImportOdinStep from "@/components/ImportOdinStep.vue";
import ImportGenericStep from "@/components/ImportGenericStep.vue";
import BaseButton from "@/components/BaseButton.vue";

interface Props {
  fileInfo: ImportedFileInfo;
}

const props = defineProps<Props>();
const emit = defineEmits(["cancel", "loaded"]);

const workbook = readSpreadsheet(
  props.fileInfo.dataAsArrayBuffer || props.fileInfo.dataAsString,
  props.fileInfo.dataAsArrayBuffer ? undefined : { type: "string" },
);
const dialect = detectSpreadsheetDialect(workbook);
const odinPreview = dialect === "ODIN_DRAGON" ? odinDragonPreviewUnits(workbook) : [];

function buildOdinDragonUnits(options: BuildOdinUnitsOptions) {
  return parseOdinDragon(workbook, options).rootUnits;
}
</script>

<template>
  <div class="h-full">
    <ImportOdinStep
      v-if="dialect === 'ODIN_DRAGON'"
      :preview="odinPreview"
      :build="buildOdinDragonUnits"
      subtitle="Import units from an ODIN DRAGON spreadsheet"
      @cancel="emit('cancel')"
      @loaded="emit('loaded')"
    />
    <div
      v-else-if="dialect === 'ODIN_DRAGON_NAMES'"
      class="mx-auto max-w-prose space-y-4 p-6"
    >
      <p>
        This DATE World spreadsheet uses the newer DRAGON format, which ORBAT Mapper does
        not read. Export the force structure from DATE World again with IOA Data Only, and
        import the JSON file it downloads instead. It holds the same units, equipment and
        personnel.
      </p>
      <BaseButton small @click="emit('cancel')">Close</BaseButton>
    </div>
    <ImportGenericStep
      v-else-if="dialect === 'generic'"
      :workbook="workbook"
      @cancel="emit('cancel')"
      @loaded="emit('loaded')"
    />
    <div v-else class="p-6 text-center">
      <p class="text-red-500">Unsupported spreadsheet format.</p>
    </div>
  </div>
</template>
