<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { AlertCircleIcon } from "@lucide/vue";
import SimpleSelect from "@/components/SimpleSelect.vue";
import { type SelectItem } from "@/components/types";
import type {
  GuessedImportFormat,
  ImportData,
  ImportFormat,
  ImportSettings,
} from "@/types/importExport.ts";
import { useNotifications } from "@/composables/notifications";
import NProgress from "nprogress";
import { useDropZone } from "@vueuse/core";
import { useImportStore } from "@/stores/importExportStore";
import { useScenarioImport } from "@/composables/scenarioImport";
import {
  guessImportFormat,
  guessTextImportFormat,
  type ImportedFileInfo,
} from "@/importexport/fileHandling";
import { convertGpxToGeoJSON } from "@/importexport/gpx";
import { useDragStore } from "@/stores/dragStore";
import type { OrbatGeneratorOrbat, SpatialIllusionsOrbat } from "@/types/externalModels";
import type { OdinExport } from "@/importexport/odin/odinJson";
import { getErrorMessage, isUrl } from "@/utils";
import type { FeatureCollection } from "geojson";
import ImportLoadStepBrowser from "@/modules/scenarioeditor/ImportLoadStepBrowser.vue";
import { type Scenario } from "@/types/scenarioModels";
import type { LoadableScenario } from "@/scenariostore/upgrade";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import ImportStepLayout from "@/components/ImportStepLayout.vue";
import BaseButton from "@/components/BaseButton.vue";

const emit = defineEmits<{
  cancel: [];
  loaded: [
    format: Exclude<ImportFormat, "gpx">,
    data: any,
    info: ImportedFileInfo | undefined,
  ];
  lod: [importData: ImportData];
}>();

const formatItems: SelectItem<ImportFormat>[] = [
  { label: "MilX", value: "milx" },
  { label: "GeoJSON", value: "geojson" },
  { label: "GPX", value: "gpx" },
  { label: "Spatial Illusions ORBAT builder", value: "unitgenerator" },
  { label: "Order of Battle Generator", value: "orbatgenerator" },
  { label: "KML/KMZ", value: "kml" },
  { label: "XLSX", value: "xlsx" },
  { label: "DATE World (ODIN) JSON", value: "odin" },
];

type InputSource = "file" | "url" | "browser" | "string";

const sourceItems: (SelectItem<InputSource> & { description: string })[] = [
  { label: "Local file", value: "file", description: "Upload from your computer" },
  { label: "URL", value: "url", description: "Load from a web address" },
  { label: "Browser", value: "browser", description: "Open a saved scenario" },
  { label: "Paste text", value: "string", description: "Paste raw data directly" },
];

const stringSource = ref("");
const urlSource = ref("");
const currentFilename = ref("");
const objectUrl = ref("");
const fileInfo = shallowRef<ImportedFileInfo>();
const fileInfos = shallowRef<ImportedFileInfo[]>([]);
const isError = ref(false);
const errorMessage = ref("");

const store = useImportStore();
const dragStore = useDragStore();

const dropZoneRef = ref<HTMLDivElement>();
const { isOverDropZone } = useDropZone(dropZoneRef, onDrop);

interface Form extends ImportSettings {
  format: ImportFormat;
}

const guessedFormat = ref<GuessedImportFormat>("unknown");

const form = ref<Form>({
  format: store.format,
  includeFeatures: false,
  includeUnits: true,
  fileName: "scenario.geojson",
  embedIcons: true,
  useShortName: true,
});

const { send } = useNotifications();

const isMilx = computed(() => form.value.format === "milx");
const isGeojson = computed(() => form.value.format === "geojson");
const isGpx = computed(() => form.value.format === "gpx");
const isUnitGenerator = computed(() => form.value.format === "unitgenerator");
const isOrbatGenerator = computed(() => form.value.format === "orbatgenerator");
const isOdin = computed(() => form.value.format === "odin");
const { importMilxStrings, importJsonString } = useScenarioImport();

async function onBrowserLoad(data: Scenario) {
  fileInfo.value = {
    format: "orbatmapper",
    dataAsString: "",
    objectUrl: "",
    isInvalid: false,
    errors: [],
    dialect: "unknown",
    isZipped: false,
    isJson: false,
    fileName: "indexed-db",
    hasMultipleFiles: false,
    fileSize: 0,
  };
  emit("loaded", "orbatmapper", data, fileInfo.value);
}

async function onLoad() {
  NProgress.start();
  try {
    await loadFormat(form.value.format);
  } catch (e) {
    isError.value = true;
    errorMessage.value = getErrorMessage(e);
  } finally {
    NProgress.done();
  }
}

async function loadFormat(format: ImportFormat) {
  if (format === "milx" && stringSource.value) {
    const data = await importMilxStrings(
      fileInfo.value?.milxSources ?? [stringSource.value],
    );
    send({ message: `Loaded data as ${format}` });
    emit("loaded", "milx", data, fileInfo.value!);
  }

  if (format === "kml" && stringSource.value) {
    send({ message: `Loaded data as ${format}` });
    const data =
      store.inputSource === "string"
        ? [
            URL.createObjectURL(
              new Blob([stringSource.value], {
                type: "application/vnd.google-earth.kml+xml",
              }),
            ),
          ]
        : fileInfos.value.filter((f) => f.format === "kml").map((d) => d.objectUrl);
    emit("lod", {
      format: "kml",
      data,
      fileInfo: fileInfos.value,
    });
  }

  if (format === "image" && objectUrl.value) {
    send({ message: `Loaded data as ${format}` });
    emit("loaded", "image", objectUrl.value, fileInfo.value!);
  }

  if (format === "geojson" && stringSource.value) {
    const data = importJsonString<FeatureCollection>(stringSource.value);
    send({ message: `Loaded data as ${format}` });
    emit("loaded", "geojson", data, fileInfo.value);
  }

  if (format === "gpx" && stringSource.value) {
    const data = convertGpxToGeoJSON(stringSource.value);
    send({ message: `Loaded data as ${format}` });
    emit("loaded", "geojson", data, fileInfo.value);
  }

  if (format === "unitgenerator" && stringSource.value) {
    const data = importJsonString<SpatialIllusionsOrbat>(stringSource.value);
    send({ message: `Loaded data as ${format}` });
    console.log(data);
    emit("loaded", "unitgenerator", data, fileInfo.value);
  }

  if (format === "orbatgenerator" && stringSource.value) {
    const data = importJsonString<OrbatGeneratorOrbat>(stringSource.value);
    send({ message: `Loaded data as ${format}` });
    emit("loaded", "orbatgenerator", data, fileInfo.value!);
  }

  if (format === "odin" && stringSource.value) {
    const data = importJsonString<OdinExport>(stringSource.value);
    send({ message: `Loaded data as ${format}` });
    emit("loaded", "odin", data, fileInfo.value);
  }

  if (format === "orbatmapper" && stringSource.value) {
    const data = importJsonString<LoadableScenario>(stringSource.value);
    emit("loaded", "orbatmapper", data, fileInfo.value);
  }

  if (format === "orbatmapper-encrypted" && stringSource.value) {
    const data = importJsonString<any>(stringSource.value);
    emit("loaded", "orbatmapper-encrypted", data, fileInfo.value);
  }

  if (format === "xlsx" && stringSource.value) {
    send({ message: `Loaded data as ${format}` });

    emit("loaded", "xlsx", stringSource.value, fileInfo.value);
  }

  if (format === "csv" && stringSource.value) {
    send({ message: `Loaded data as ${format}` });
    emit("loaded", "csv", stringSource.value, fileInfo.value);
  }

  if (format === "tsv" && stringSource.value) {
    send({ message: `Loaded data as ${format}` });
    emit("loaded", "tsv", stringSource.value, fileInfo.value);
  }
}

function onDrop(files: File[] | null) {
  if (files) {
    handleFiles(files);
    dragStore.draggedFiles = null;
  }
}

const onFileLoad = (e: Event) => {
  const target = <HTMLInputElement>e.target;
  if (!target?.files?.length) return;
  handleFiles(Array.from(target.files));
};

const onUrlLoad = async () => {
  const url = urlSource.value;
  if (!url) return;
  if (!isUrl(url)) {
    isError.value = true;
    errorMessage.value = `The url ${url} is not a valid url.`;
    return;
  }

  try {
    const response = await fetch(url);
    const buffer = await response.arrayBuffer();
    const file = new File([buffer], url.split("/").pop() || "", {
      type: response.headers.get("Content-Type") || "",
    });
    await handleFiles([file]);
  } catch (e: any) {
    send({ message: `Failed to load ${url}: ${e?.message}` });
    isError.value = true;
    errorMessage.value = `Failed to load ${url}: ${e?.message}`;
  }
};

async function handleFiles(files: File[]) {
  fileInfos.value = [];
  for (const f of files) {
    fileInfos.value.push(await guessImportFormat(f));
  }
  const info = fileInfos.value[0];
  const file = files[0];

  currentFilename.value = file.name;
  fileInfo.value = info;
  if (info.isInvalid) {
    info.errors.forEach((message) => send({ message }));
    return;
  }

  stringSource.value = info.dataAsString;
  objectUrl.value = info.objectUrl;
  applyGuessedFormat(info);
  if (info.format !== "unknown") await onLoad();
}

function applyGuessedFormat(info: ImportedFileInfo) {
  guessedFormat.value = info.format;
  if (info.format !== "unknown") form.value.format = info.format;
}

watch(stringSource, (text) => {
  if (store.inputSource !== "string" || !text) return;
  const info = guessTextImportFormat(text);
  fileInfo.value = info;
  fileInfos.value = [info];
  applyGuessedFormat(info);
});

onMounted(() => {
  if (dragStore.draggedFiles) onDrop(dragStore.draggedFiles);
});
</script>

<template>
  <ImportStepLayout
    title="Import data"
    subtitle="Import data for use in your scenario"
    help-url="https://docs.orbat-mapper.app/guide/import-data"
    has-sidebar
  >
    <template #actions>
      <BaseButton small @click="emit('cancel')" class="flex-1 sm:flex-none"
        >Cancel</BaseButton
      >
      <BaseButton
        type="submit"
        primary
        small
        :disabled="!stringSource"
        @click="onLoad"
        class="flex-1 sm:flex-none"
      >
        Load
      </BaseButton>
    </template>

    <template #sidebar>
      <!-- Input Source Selection -->
      <SimpleSelect
        class="lg:hidden"
        label="Input source"
        description="Select where to load your data from"
        :items="sourceItems"
        v-model="store.inputSource"
      />
      <FieldSet class="hidden lg:block">
        <FieldLabel>Input Source</FieldLabel>
        <FieldDescription>Select where to load your data from</FieldDescription>
        <RadioGroup v-model="store.inputSource" class="mt-3 flex flex-col gap-2">
          <FieldLabel v-for="item in sourceItems" :key="item.value" :for="item.value">
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>{{ item.label }}</FieldTitle>
                <FieldDescription>{{ item.description }}</FieldDescription>
              </FieldContent>
              <RadioGroupItem :id="item.value" :value="item.value" />
            </Field>
          </FieldLabel>
        </RadioGroup>
      </FieldSet>

      <!-- Format Selection (when data is loaded) -->
      <FieldSet v-if="stringSource" class="space-y-3">
        <FieldLabel>Import Format</FieldLabel>
        <p v-if="guessedFormat" class="text-muted-foreground text-sm">
          Detected format:
          <span class="text-accent-foreground font-medium">{{ guessedFormat }}</span>
        </p>
        <SimpleSelect
          label="Override format"
          :items="formatItems"
          v-model="form.format"
        />
        <div class="prose prose-sm dark:prose-invert">
          <p v-if="isMilx">
            Import units and control measures from MilX layers, e.g. from
            <a href="https://www.map.army/">map.army</a>
          </p>
          <p v-else-if="isGeojson">Import units and features.</p>
          <p v-else-if="isGpx">Import GPX tracks, routes, and waypoints.</p>
          <p v-else-if="isUnitGenerator">
            Import ORBAT generated with
            <a href="https://spatialillusions.com/unitgenerator2/" target="_blank"
              >Spatial Illusions Orbat builder</a
            >.
          </p>
          <p v-else-if="isOrbatGenerator">
            Import ORBAT generated with
            <a href="https://www.orbatgenerator.com/" target="_blank"
              >Order of Battle Generator</a
            >.
          </p>
          <p v-else-if="isOdin">
            Import a force structure exported with IOA Data Only from
            <a href="https://odin.tradoc.army.mil/DATEWORLD" target="_blank">DATE World</a
            >.
          </p>
        </div>
        <p v-if="isMilx" class="text-muted-foreground text-sm">
          Please note that the import functionality is experimental.
        </p>
      </FieldSet>
    </template>

    <!-- Main Content: File Loading Area -->
    <!-- Main Content: File Loading Area -->
    <div class="flex h-full min-h-0 flex-col" ref="dropZoneRef">
      <div v-if="store.inputSource === 'file'" class="flex min-h-0 flex-1 flex-col p-6">
        <div
          class="hover:border-muted-foreground relative flex h-full w-full items-center justify-center rounded-lg border-2 border-dashed p-4 ring-offset-2 focus-within:ring-2"
          :class="isOverDropZone ? 'cursor-crosshair border-green-500' : ''"
        >
          <input
            type="file"
            id="file"
            multiple
            @change="onFileLoad"
            class="absolute inset-0 opacity-0"
          />
          <label
            for="file"
            class="hover:text-accent-foreground flex h-full w-full cursor-pointer flex-col items-center justify-center gap-2"
          >
            <span class="text-base">Drag a file here or click to select local file</span>
            <span v-if="currentFilename" class="text-sm">
              Current file
              <span class="text-accent-foreground font-mono">{{ currentFilename }}</span>
            </span>
          </label>
        </div>
      </div>

      <Field v-else-if="store.inputSource === 'string'" class="min-h-0 flex-1 p-6">
        <FieldLabel for="rawText">Raw text</FieldLabel>
        <Textarea id="rawText" v-model="stringSource" class="min-h-0 flex-1" />
        <FieldDescription
          >Paste any of the supported text based sources into the text
          field</FieldDescription
        >
      </Field>

      <Field v-else-if="store.inputSource === 'url'" class="flex-1 p-6">
        <FieldLabel for="urlSource">URL</FieldLabel>
        <div class="flex gap-2">
          <Input id="urlSource" v-model="urlSource" type="text" />
          <div class="shrink-0">
            <Button variant="outline" @click="onUrlLoad">Load from URL</Button>
          </div>
        </div>
        <FieldDescription>
          Please note that the scenario host must be configured to allow CORS
          requests.</FieldDescription
        >
      </Field>

      <div
        v-else-if="store.inputSource === 'browser'"
        class="min-h-0 flex-1 overflow-y-auto"
      >
        <ImportLoadStepBrowser @loaded="onBrowserLoad" />
      </div>

      <div v-if="(isError && errorMessage) || objectUrl" class="px-6 pb-6">
        <Alert v-if="isError && errorMessage" variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{{ errorMessage }}</AlertDescription>
        </Alert>

        <img v-if="objectUrl" :src="objectUrl" alt="Loaded image" class="mt-4 max-h-64" />
      </div>
    </div>
  </ImportStepLayout>
</template>
