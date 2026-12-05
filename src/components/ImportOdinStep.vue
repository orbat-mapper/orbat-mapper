<script setup lang="ts">
import { h, ref } from "vue";
import type { Unit } from "@/types/scenarioModels";
import SymbolCodeSelect from "@/components/SymbolCodeSelect.vue";
import { addUnitHierarchy } from "@/importexport/convertUtils";
import InputCheckbox from "@/components/InputCheckbox.vue";
import type { CellContext, ColumnDef, InitialTableState } from "@tanstack/vue-table";
import DataGrid from "@/modules/grid/DataGrid.vue";
import OrbatCellRenderer from "@/components/OrbatCellRenderer.vue";
import { ChevronRightIcon } from "@heroicons/vue/20/solid";
import { useRootUnits } from "@/composables/scenarioUtils";
import { injectStrict } from "@/utils";
import { activeScenarioKey } from "@/components/injects";
import BaseButton from "@/components/BaseButton.vue";
import ImportStepLayout from "@/components/ImportStepLayout.vue";
import type { BuildOdinUnitsOptions, OdinPreviewUnit } from "@/importexport/odin/types";

interface Props {
  /** The export's own unit structure, shown before importing. */
  preview: OdinPreviewUnit[];
  /** Builds the units to add, with or without template contents. */
  build: (options: BuildOdinUnitsOptions) => Unit[];
  subtitle: string;
}

const props = defineProps<Props>();
const emit = defineEmits(["cancel", "loaded"]);
const scenario = injectStrict(activeScenarioKey);

const expandTemplates = ref(true);
const includeEquipment = ref(true);
const includePersonnel = ref(true);

const { rootUnitItems, groupedRootUnitItems } = useRootUnits();
const parentUnitId = ref(rootUnitItems.value[0]?.code as string);

function renderExpandCell({
  getValue,
  row,
}: CellContext<OdinPreviewUnit, string | undefined>) {
  return h(OrbatCellRenderer, {
    value: getValue() ?? "",
    sidc: row.original.sidc,
    expanded: row.getIsExpanded(),
    level: row.depth,
    canExpand: row.getCanExpand(),
    onToggle: row.getToggleExpandedHandler(),
    symbolOptions: {},
  });
}

const columns: ColumnDef<OdinPreviewUnit, string | undefined>[] = [
  {
    accessorFn: (f) => f.name,
    id: "name",
    cell: renderExpandCell,
    header: ({ table }) => {
      return h(
        "button",
        {
          type: "button",
          title: "Expand/collapse all",
          onClick: table.getToggleAllRowsExpandedHandler(),
          class: "flex items-center gap-2",
        },
        [
          h(ChevronRightIcon, {
            class: [
              "size-6 transform transition-transform text-muted-foreground",
              table.getIsAllRowsExpanded() ? "rotate-90" : "",
            ],
          }),
          "Unit",
        ],
      );
    },
    enableGlobalFilter: true,
    size: 450,
    enableSorting: false,
  },
  {
    id: "templateName",
    header: "Template",
    size: 300,
    accessorFn: (u) => u.templateName,
  },
];

const initialTableState: InitialTableState = {
  expanded: true,
};

function countUnits(units: OdinPreviewUnit[]): number {
  return units.reduce((n, u) => n + 1 + countUnits(u.subUnits), 0);
}
const previewUnitCount = countUnits(props.preview);

function onLoad() {
  const rootUnits = props.build({
    expandTemplates: expandTemplates.value,
    includeEquipment: includeEquipment.value,
    includePersonnel: includePersonnel.value,
  });
  rootUnits.forEach((unit) => {
    addUnitHierarchy(unit, parentUnitId.value, scenario);
  });
  emit("loaded");
}
</script>
<template>
  <div class="h-full overflow-y-auto px-6">
    <ImportStepLayout
      title="Import units from ODIN"
      :subtitle="subtitle"
      help-url="https://docs.orbat-mapper.app/guide/import-data"
      has-sidebar
    >
      <template #actions>
        <BaseButton small @click="emit('cancel')" class="flex-1 sm:flex-none"
          >Cancel</BaseButton
        >
        <BaseButton primary small @click="onLoad" class="flex-1 sm:flex-none"
          >Import</BaseButton
        >
      </template>

      <template #sidebar>
        <div class="prose prose-sm dark:prose-invert max-w-none">
          <p>
            Import units exported from
            <a
              href="https://odin.tradoc.army.mil/DATEWORLD"
              target="_blank"
              rel="noopener noreferrer"
              >https://odin.tradoc.army.mil/DATEWORLD</a
            >. Export a force structure with IOA Data Only. Spreadsheets in the older
            DRAGON format also import.
          </p>
        </div>

        <section class="space-y-4">
          <InputCheckbox
            label="Expand unit templates"
            description="This will create a lot of units!"
            v-model="expandTemplates"
          />
          <template v-if="expandTemplates">
            <InputCheckbox
              label="Include equipment"
              v-model="includeEquipment"
              :disabled="!expandTemplates"
            />
            <InputCheckbox
              label="Include personnel"
              v-model="includePersonnel"
              :disabled="!expandTemplates"
            />
          </template>
        </section>

        <SymbolCodeSelect
          label="Select parent unit"
          :items="rootUnitItems"
          :groups="groupedRootUnitItems"
          v-model="parentUnitId"
        />
      </template>

      <div class="flex h-full min-h-0 flex-col p-6">
        <DataGrid
          :data="preview"
          :columns="columns"
          :row-count="previewUnitCount"
          :row-height="40"
          class="flex-1"
          show-global-filter
          :initial-state="initialTableState"
          :get-sub-rows="(row) => row.subUnits"
        />
      </div>
    </ImportStepLayout>
  </div>
</template>
