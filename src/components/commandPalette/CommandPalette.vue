<script setup lang="ts">
import { computed, defineAsyncComponent, ref, shallowRef, watch, watchEffect } from "vue";
import {
  ListboxContent,
  ListboxGroup,
  ListboxGroupLabel,
  ListboxItem,
  ListboxRoot,
} from "reka-ui";
import { ExclamationTriangleIcon } from "@heroicons/vue/24/outline";
import { useDebounce } from "@vueuse/core";
import { useActionSearch, useScenarioSearch } from "@/composables/searching.ts";
import CommandPaletteUnitItem from "@/components/commandPalette/CommandPaletteUnitItem.vue";
import CommandPaletteLayerFeatureItem from "@/components/commandPalette/CommandPaletteLayerFeatureItem.vue";
import type {
  ActionSearchResult,
  ControlMeasureSearchResult,
  EventSearchResult,
  LayerFeatureSearchResult,
  MapLayerSearchResult,
  UnitSearchResult,
} from "@/components/types.ts";
import CommandPaletteEventItem from "@/components/commandPalette/CommandPaletteEventItem.vue";
import { useGeoStore } from "@/stores/geoStore.ts";

import { type PhotonSearchResult, useGeoSearch } from "@/composables/geosearching.ts";
import CommandPalettePlaceItem from "@/components/commandPalette/CommandPalettePlaceItem.vue";
import { useUiStore } from "@/stores/uiStore.ts";
import CommandPaletteActionItem from "@/components/commandPalette/CommandPaletteActionItem.vue";
import CommandPaletteImageLayerItem from "@/components/commandPalette/CommandPaletteImageLayerItem.vue";
import CommandPaletteDialog from "@/components/commandPalette/CommandPaletteDialog.vue";
import CommandPaletteInput from "@/components/commandPalette/CommandPaletteInput.vue";
import CommandPaletteFooter from "@/components/commandPalette/CommandPaletteFooter.vue";
import { isGeoSearchAvailable } from "@/utils/runtimeEnvironment";
import { searchActionsKey } from "@/components/injects";
import { injectStrict } from "@/utils";

const loadControlMeasureItem = () =>
  import("@/components/commandPalette/CommandPaletteControlMeasureItem.vue");
const CommandPaletteControlMeasureItem = defineAsyncComponent(loadControlMeasureItem);

const emit = defineEmits([
  "select-unit",
  "select-layer",
  "select-feature",
  "select-place",
  "select-event",
  "select-action",
  "select-image-layer",
  "select-control-measure",
]);

const geoStore = useGeoStore();
const uiStore = useUiStore();
const { photonSearch } = useGeoSearch();
const { searchActions, actionItems } = useActionSearch();
const { controlMeasureSearchEnabled } = injectStrict(searchActionsKey);
const open = defineModel<boolean>({ default: false });

// Control-measure search is fetched the first time the palette opens where a picked
// kind can be drawn, together with its row component.
type ControlMeasureSearchModule =
  typeof import("@/components/commandPalette/controlMeasureSearch");
const controlMeasureSearch = shallowRef<ControlMeasureSearchModule>();
let controlMeasureSearchLoad: Promise<void> | undefined;
watchEffect(() => {
  if (!open.value || !controlMeasureSearchEnabled.value) return;
  controlMeasureSearchLoad ??= Promise.all([
    import("@/components/commandPalette/controlMeasureSearch"),
    loadControlMeasureItem(),
  ]).then(
    ([module]) => void (controlMeasureSearch.value = module),
    // Let the next open retry, e.g. after a dropped connection.
    () => void (controlMeasureSearchLoad = undefined),
  );
});

function searchControlMeasures(q: string): ControlMeasureSearchResult[] {
  if (!controlMeasureSearchEnabled.value) return [];
  return controlMeasureSearch.value?.searchControlMeasures(q) ?? [];
}

const rawQuery = ref("");
const query = computed(() => rawQuery.value.replace(/^[#@>]/, ""));
const showHelp = computed(() => rawQuery.value === "?");
// Place search needs the remote Photon service. A standalone file cannot reach it, so neither the
// "@" prefix nor the place mode toggle switches the palette into geo search there.
const geoSearchAvailable = isGeoSearchAvailable;
const isGeoSearch = computed(
  () => geoSearchAvailable && (uiStore.searchGeoMode || rawQuery.value.startsWith("@")),
);

const isActionSearch = computed(
  () => rawQuery.value.startsWith("#") || rawQuery.value.startsWith(">"),
);

const debouncedQuery = useDebounce(query, 200);
const geoDebouncedQuery = useDebounce(query, 500);
const { search } = useScenarioSearch(searchActions, searchControlMeasures);

interface ExtendedPhotonSearchResult extends PhotonSearchResult {
  category: "Places";
}

const groupedHits = ref<
  | ReturnType<typeof search>["groups"]
  | Map<"Places", ExtendedPhotonSearchResult[]>
  | Map<"Actions", ActionSearchResult[]>
>();
const mapCenter = ref<number[] | null | undefined>();

const hitCount = ref(0);

watch(open, (isOpen) => {
  if (isOpen) {
    if (geoStore.mapAdapter) {
      mapCenter.value = geoStore.mapAdapter.getCenter() ?? null;
    } else {
      mapCenter.value = null;
    }
  }
});

watchEffect(() => {
  if (
    !open.value ||
    isGeoSearch.value ||
    isActionSearch.value ||
    !debouncedQuery.value.trim()
  )
    return;
  const { numberOfHits, groups } = search(debouncedQuery.value);
  hitCount.value = numberOfHits;
  groupedHits.value = groups;
});

watch(
  () => isGeoSearch.value && geoDebouncedQuery.value.trim(),
  async (q) => {
    if (!q) return;
    const data = await photonSearch(q, { mapCenter: mapCenter.value });
    groupedHits.value = new Map([
      ["Places", data.map((d) => ({ ...d, category: "Places" }))],
    ]);
    hitCount.value = data.length;
  },
);

watch([() => isActionSearch.value, () => query.value.trim()], async ([isa, q]) => {
  if (!isa) return;
  const filteredActions = q ? searchActions(q) : actionItems;
  groupedHits.value = new Map([["Actions", filteredActions]]);
  hitCount.value = filteredActions.length;
});

type SearchHit =
  | UnitSearchResult
  | LayerFeatureSearchResult
  | EventSearchResult
  | ExtendedPhotonSearchResult
  | ActionSearchResult
  | MapLayerSearchResult
  | ControlMeasureSearchResult;

function onSelect(value: unknown) {
  const item = value as SearchHit | null;
  if (!item) return;
  if (item.category === "Units") emit("select-unit", item.id);
  else if (item.category === "Features") {
    if (item.type === "layer") {
      emit("select-layer", item.id);
    } else {
      emit("select-feature", item.id);
    }
  } else if (item.category === "Map layers") {
    emit("select-image-layer", item.id);
  } else if (item.category === "Events") {
    emit("select-event", item);
  } else if (item.category === "Places") {
    emit("select-place", item);
  } else if (item.category === "Actions") {
    emit("select-action", item.action);
  } else if (item.category === "Control measures") {
    emit("select-control-measure", item.id);
  }
  open.value = false;
}
</script>

<template>
  <CommandPaletteDialog v-model:open="open">
    <ListboxRoot
      data-slot="command"
      class="bg-popover text-popover-foreground flex h-full w-full flex-col overflow-hidden rounded-md"
      @update:modelValue="onSelect"
    >
      <CommandPaletteInput v-model="rawQuery" />
      <ListboxContent
        data-slot="command-list"
        class="max-h-[60vh] scroll-py-1 overflow-x-hidden overflow-y-auto"
      >
        <div role="presentation">
          <ListboxGroup
            v-for="[source, hits] in groupedHits"
            :key="source"
            :id="source"
            data-slot="command-group"
            class="text-foreground overflow-hidden p-1"
          >
            <ListboxGroupLabel
              data-slot="command-group-heading"
              class="text-muted-foreground px-2 py-1.5 text-xs font-medium"
            >
              {{ source }}
            </ListboxGroupLabel>
            <ListboxItem
              v-for="item in hits"
              :key="item.id"
              data-slot="command-item"
              :value="item"
              class="data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg:not([class*='text-'])]:text-muted-foreground relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
            >
              <CommandPaletteUnitItem v-if="item.category === 'Units'" :item />
              <CommandPaletteLayerFeatureItem
                v-else-if="item.category === 'Features'"
                :item
              />
              <CommandPaletteImageLayerItem
                v-else-if="item.category === 'Map layers'"
                :item
              />
              <CommandPaletteEventItem v-else-if="item.category === 'Events'" :item />
              <CommandPalettePlaceItem
                :item
                v-else-if="item.category === 'Places'"
                :center="mapCenter"
              />
              <CommandPaletteActionItem v-else-if="item.category === 'Actions'" :item />
              <CommandPaletteControlMeasureItem
                v-else-if="item.category === 'Control measures'"
                :item
              />
              <p v-else>{{ item }}</p>
            </ListboxItem>
          </ListboxGroup>
        </div>
      </ListboxContent>
    </ListboxRoot>
    <div
      v-if="geoDebouncedQuery !== '' && rawQuery !== '?' && hitCount === 0"
      class="px-6 py-14 text-center text-sm sm:px-14"
    >
      <ExclamationTriangleIcon
        class="text-muted-foreground mx-auto size-6"
        aria-hidden="true"
      />
      <p class="mt-4">No results found</p>
    </div>
    <CommandPaletteFooter
      :raw-query="rawQuery"
      @click-actions="rawQuery = '>'"
      class="border-border border-t"
    />
  </CommandPaletteDialog>
</template>
