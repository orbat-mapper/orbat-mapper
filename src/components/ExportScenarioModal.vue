<script setup lang="ts">
import { computed, ref } from "vue";
import NProgress from "nprogress";
import { useClipboard } from "@vueuse/core";
import { ClipboardCopyIcon, CheckIcon } from "@lucide/vue";
import SimpleSelect from "@/components/SimpleSelect.vue";
import { type SelectItem } from "@/components/types";
import type { ExportFormat } from "@/types/importExport.ts";
import {
  exporters,
  findExporter,
  type ExportFile,
  type Exporter,
} from "@/importexport/export/exporters";
import { useExporterSettings } from "@/importexport/export/exporters/settings";
import { useNotifications } from "@/composables/notifications";
import ToggleField from "@/components/ToggleField.vue";
import { useExportStore } from "@/stores/importExportStore";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import NewSimpleModal from "@/components/NewSimpleModal.vue";
import ImportStepLayout from "@/components/ImportStepLayout.vue";
import { injectStrict } from "@/utils";
import { activeScenarioKey } from "@/components/injects";
import { saveBlobToLocalFile } from "@/utils/files";

const open = defineModel<boolean>({ default: false });
const emit = defineEmits(["cancel"]);

const scenario = injectStrict(activeScenarioKey);
const store = useExportStore();
const settingsFor = useExporterSettings(exporters);

const formatItems: (SelectItem<ExportFormat> & { description: string })[] = exporters.map(
  ({ id, label, description }) => ({ label, value: id, description }),
);

const format = ref<ExportFormat>(findExporter(store.currentFormat).id);
const exporter = computed(() => findExporter(format.value));
const settings = computed({
  get: () => settingsFor(exporter.value).value,
  set: (value) => (settingsFor(exporter.value).value = value),
});

const { send } = useNotifications();
const { copy, copied } = useClipboard({ copiedDuring: 2000 });

/** Which action is making a file, so both buttons stay disabled until it is done. */
const busy = ref<"export" | "copy" | null>(null);

/**
 * Makes the file and passes it to `use`. Errors from either step end in one error
 * toast. Does nothing while another export or copy is running.
 */
async function withFile(
  action: "export" | "copy",
  use: (file: ExportFile, used: Exporter<object>) => Promise<void>,
) {
  if (busy.value) return;
  busy.value = action;
  const used = exporter.value;
  NProgress.start();
  try {
    const file = await used.generate({ scenario }, settings.value);
    await use(file, used);
  } catch (error) {
    console.error(error);
    send({ type: "error", message: `Could not export the scenario as ${used.label}` });
  } finally {
    NProgress.done();
    busy.value = null;
  }
}

function sendWarnings(warnings: string[] | undefined) {
  if (!warnings?.length) return;
  const examples = warnings.slice(0, 2).join(" ");
  const andMore = warnings.length > 2 ? ` (+${warnings.length - 2} more)` : "";
  send({
    type: "warning",
    title: "Export used compatibility fallbacks",
    message: `${examples}${andMore}`,
    duration: 10000,
  });
}

function onExport() {
  return withFile("export", async (file, used) => {
    const blob =
      file.content instanceof Blob
        ? file.content
        : new Blob([file.content], { type: file.mimeType });
    const saved = await saveBlobToLocalFile(blob, file.fileName, {
      mimeTypes: [file.mimeType],
      extensions: [file.extension],
    });
    if (!saved) return;
    if (!store.keepOpen) open.value = false;
    store.currentFormat = used.id;
    send({ message: `Exported scenario as ${used.label}` });
    sendWarnings(file.warnings);
  });
}

function onCopyToClipboard() {
  return withFile("copy", async (file) => {
    if (typeof file.content !== "string" || !file.content) return;
    await copy(file.content);
    sendWarnings(file.warnings);
  });
}

function onCancel() {
  open.value = false;
  store.currentFormat = format.value;
  emit("cancel");
}
</script>

<template>
  <NewSimpleModal
    v-model="open"
    fixed-height
    @cancel="onCancel"
    class="grid h-[90vh] grid-rows-[auto_1fr] sm:max-w-xl md:max-w-4xl lg:max-w-[95vw]"
  >
    <div class="-mx-6 flex h-full flex-col overflow-hidden px-0">
      <DialogTitle class="sr-only">Export scenario</DialogTitle>
      <DialogDescription class="sr-only">
        Export scenario data for use with other software applications and tools
      </DialogDescription>
      <form class="min-h-0 flex-1 overflow-hidden" @submit.prevent="onExport">
        <ImportStepLayout
          title="Export scenario"
          subtitle="Export scenario data for use with other software applications and tools"
          help-url="https://docs.orbat-mapper.app/guide/export-data"
          has-sidebar
        >
          <template #actions>
            <Button variant="outline" type="button" size="sm" @click="onCancel">
              Cancel
            </Button>
            <Button
              v-if="exporter.canCopyToClipboard"
              variant="outline"
              type="button"
              size="sm"
              :disabled="!!busy"
              @click="onCopyToClipboard"
            >
              <Spinner v-if="busy === 'copy'" class="mr-1" />
              <component
                v-else
                :is="copied ? CheckIcon : ClipboardCopyIcon"
                class="mr-1 h-4 w-4"
              />
              {{ copied ? "Copied!" : "Copy" }}
            </Button>
            <Button type="submit" size="sm" :disabled="!!busy">
              <Spinner v-if="busy === 'export'" class="mr-1" />
              Export
            </Button>
          </template>

          <template #sidebar>
            <SimpleSelect
              class="lg:hidden"
              label="Export format"
              :items="formatItems"
              v-model="format"
            />

            <FieldSet class="hidden lg:block">
              <FieldLabel>Export format</FieldLabel>
              <FieldDescription
                >Select the format for your exported data</FieldDescription
              >
              <RadioGroup v-model="format" class="mt-3 flex flex-col gap-2">
                <FieldLabel
                  v-for="item in formatItems"
                  :key="item.value"
                  :for="`export-format-${item.value}`"
                >
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldTitle>{{ item.label }}</FieldTitle>
                      <FieldDescription>{{ item.description }}</FieldDescription>
                    </FieldContent>
                    <RadioGroupItem
                      :id="`export-format-${item.value}`"
                      :value="item.value"
                    />
                  </Field>
                </FieldLabel>
              </RadioGroup>
            </FieldSet>

            <p v-if="exporter.hint" class="text-muted-foreground text-sm lg:hidden">
              {{ exporter.hint }}
            </p>

            <ToggleField v-model="store.keepOpen">
              Keep dialog open on export
            </ToggleField>
          </template>

          <div class="min-h-0 flex-1 overflow-y-auto p-6">
            <div class="space-y-6">
              <component
                :is="exporter.settingsComponent"
                :key="exporter.id"
                v-model="settings"
              />
              <p v-if="exporter.note" class="text-sm">{{ exporter.note }}</p>
            </div>
          </div>
        </ImportStepLayout>
      </form>
    </div>
  </NewSimpleModal>
</template>
