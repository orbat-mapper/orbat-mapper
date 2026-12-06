<script setup lang="ts">
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDownIcon } from "@heroicons/vue/20/solid";
import { useUiStore } from "@/stores/uiStore";
import { LANDING_PAGE_ROUTE, MAP_EDIT_MODE_ROUTE } from "@/router/names";

import type { ScenarioActions, UiAction } from "@/types/constants";
import { useRoute } from "vue-router";
import { useMapSettingsStore } from "@/stores/mapSettingsStore";
import { storeToRefs } from "pinia";
import { useMeasurementsStore } from "@/stores/geoStore";
import { breakpointsTailwind, useBreakpoints } from "@vueuse/core";
import { injectStrict } from "@/utils";
import { activeScenarioKey } from "@/components/injects";
import { useOwnedUndoRedo } from "@/modules/scenarioeditor/useOwnedUndoRedo";
import { useShareHistory } from "@/composables/scenarioShare";
import { LockIcon, MoonStarIcon, SunIcon } from "@lucide/vue";
import { UseDark } from "@vueuse/components";
import TerrainMenu from "@/modules/maplibreview/TerrainMenu.vue";
import UnitHaloMenu from "@/modules/maplibreview/UnitHaloMenu.vue";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

const breakpoints = useBreakpoints(breakpointsTailwind);
const isMobile = breakpoints.smallerOrEqual("md");

const emit = defineEmits<{
  action: [value: ScenarioActions];
  uiAction: [value: UiAction];
}>();

const activeScenario = injectStrict(activeScenarioKey);
const {
  io: { hasDistinctOpenedBaseline, hasSavedBaseline },
} = activeScenario;
// Routed through the armed-tool owner, like the toolbar's Undo button and Ctrl+Z.
const { undo, redo, canUndo, canRedo } = useOwnedUndoRedo(activeScenario);

const route = useRoute();
const uiSettings = useUiStore();
const mapSettings = useMapSettingsStore();

const { coordinateFormat, showLocation, showScaleLine, showDayNightTerminator } =
  storeToRefs(useMapSettingsStore());

const { measurementUnit } = storeToRefs(useMeasurementsStore());

const { history: shareHistory, clearHistory: clearShareHistory } = useShareHistory();
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as="div" class="relative">
      <button class="group flex items-center">
        <svg
          class="block h-7 w-auto shrink-0 fill-[#aab074]/90 stroke-gray-900 dark:fill-gray-700 dark:stroke-gray-300"
          stroke="currentColor"
          viewBox="41 41 118 118"
        >
          <path d="m100 45 55 25v60l-55 25-55-25V70z" stroke-width="6" />
          <path d="m45 70 110 60m-110 0 110-60" stroke-width="6" />
          <circle cx="100" cy="70" r="10" class="fill-gray-900 dark:fill-gray-300" />
        </svg>
        <span
          class="ml-2 hidden font-medium tracking-tight whitespace-nowrap xl:inline-flex"
          >ORBAT-Mapper</span
        >
        <ChevronDownIcon
          class="text-muted-foreground group-hover:text-muted-foreground/80 ml-1 h-5 w-5"
          aria-hidden="true"
        />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent class="" align="start" :side-offset="10">
      <DropdownMenuItem as-child>
        <router-link :to="{ name: LANDING_PAGE_ROUTE }" class="font-medium"
          >Home
        </router-link>
      </DropdownMenuItem>

      <DropdownMenuSeparator />
      <UseDark v-if="isMobile" v-slot="{ isDark, toggleDark }">
        <DropdownMenuItem @select="toggleDark()">
          <SunIcon v-if="isDark" class="mr-2 h-4 w-4" />
          <MoonStarIcon v-else class="mr-2 h-4 w-4" />
          <span>{{ isDark ? "Light mode" : "Dark mode" }}</span>
        </DropdownMenuItem>
      </UseDark>
      <DropdownMenuSeparator v-if="isMobile" />
      <DropdownMenuItem @select="emit('uiAction', 'showSearch')"
        >Search
        <DropdownMenuShortcut class="ml-4">Ctrl/⌘ K</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>File</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuItem @select="emit('action', 'exportJson')"
            >Download scenario
          </DropdownMenuItem>
          <DropdownMenuItem @select="emit('action', 'exportEncrypted')"
            >Download encrypted scenario...
          </DropdownMenuItem>
          <DropdownMenuItem @select="emit('action', 'save')">
            Save scenario
          </DropdownMenuItem>
          <DropdownMenuItem @select="emit('action', 'loadNew')">
            Load scenario...
          </DropdownMenuItem>
          <DropdownMenuItem @select="emit('action', 'createNew')">
            New scenario...
          </DropdownMenuItem>

          <DropdownMenuSeparator />
          <DropdownMenuItem @select="emit('action', 'share')">
            Share scenario online...
          </DropdownMenuItem>

          <DropdownMenuItem @select="emit('action', 'shareAsUrl')">
            Share scenario as URL...
          </DropdownMenuItem>
          <DropdownMenuSub v-if="shareHistory.length > 0">
            <DropdownMenuSubTrigger>Recently shared</DropdownMenuSubTrigger>
            <DropdownMenuSubContent class="w-80">
              <DropdownMenuItem v-for="item in shareHistory" :key="item.id" as-child>
                <a
                  :href="item.url"
                  target="_blank"
                  class="flex flex-col items-start gap-1 overflow-hidden"
                >
                  <div class="flex w-full items-center gap-2">
                    <LockIcon v-if="item.encrypted" class="h-3 w-3 shrink-0" />
                    <span class="truncate">{{ item.name }}</span>
                    <span class="text-muted-foreground ml-auto shrink-0 text-xs"
                      >{{ dayjs(item.timestamp).fromNow() }}
                    </span>
                  </div>
                  <span class="text-muted-foreground w-full truncate text-xs">{{
                    item.url
                  }}</span>
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem @select="clearShareHistory"
                >Clear history</DropdownMenuItem
              >
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <DropdownMenuItem @select="emit('action', 'export')">
            Export scenario data...
          </DropdownMenuItem>
          <DropdownMenuItem @select="emit('action', 'exportToImage')">
            Export map as image
          </DropdownMenuItem>
          <DropdownMenuItem @select="emit('action', 'import')">
            Import data...
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem @select="emit('action', 'duplicate')">
            Duplicate scenario
          </DropdownMenuItem>
          <DropdownMenuItem @select="emit('action', 'showInfo')">
            Show scenario info
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger><span>Edit</span></DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuItem @select="undo()" :disabled="!canUndo">
            Undo
            <DropdownMenuShortcut class="ml-4">Ctrl/⌘ Z</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem @select="redo()" :disabled="!canRedo">
            Redo
            <DropdownMenuShortcut class="ml-4">Ctrl/⌘ shift Z</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            v-if="hasDistinctOpenedBaseline"
            @select="emit('action', 'restoreOriginal')"
          >
            Revert to opened state
          </DropdownMenuItem>
          <DropdownMenuItem
            @select="emit('action', 'revertToSaved')"
            :disabled="!hasSavedBaseline"
          >
            Revert to saved version
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem @select="emit('action', 'exportToClipboard')">
            Copy scenario to clipboard
          </DropdownMenuItem>
          <DropdownMenuItem @select="emit('action', 'pasteFromClipboard')">
            Paste from clipboard
            <DropdownMenuShortcut class="ml-4">Ctrl/⌘ V</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger><span class="mr-4">View</span></DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuCheckboxItem v-model="uiSettings.showToolbar" @select.prevent
            >Map toolbar
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem v-model="uiSettings.showTimeline" @select.prevent
            >Timeline
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            v-if="!isMobile"
            v-model="uiSettings.showLeftPanel"
            @select.prevent
            >ORBAT panel
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            v-model="uiSettings.showOrbatBreadcrumbs"
            @select.prevent
            >Unit breadcrumbs</DropdownMenuCheckboxItem
          >
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem v-model="showScaleLine" @select.prevent>
            Scale line
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem v-model="showLocation" @select.prevent>
            Pointer location
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem v-model="showDayNightTerminator" @select.prevent>
            Day/nigth terminator
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            v-model="mapSettings.mapUnitLabelBelow"
            @select.prevent
          >
            Unit labels below icons
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            v-model="mapSettings.mapWrapUnitLabels"
            @select.prevent
            v-if="mapSettings.mapUnitLabelBelow"
          >
            Wrap long unit labels
          </DropdownMenuCheckboxItem>
          <UnitHaloMenu kind="dropdown" />
          <!-- Only the MapLibre map in map edit mode renders terrain. -->
          <TerrainMenu kind="dropdown" v-if="route.name === MAP_EDIT_MODE_ROUTE" />

          <DropdownMenuSub>
            <DropdownMenuSubTrigger inset
              ><span class="pr-4">Measurement units</span></DropdownMenuSubTrigger
            >
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup v-model="measurementUnit">
                <DropdownMenuRadioItem value="metric" @select.prevent
                  >Metric
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="imperial" @select.prevent
                  >Imperial
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="nautical" @select.prevent
                  >Nautical
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger inset>Coordinate format</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup v-model="coordinateFormat">
                <DropdownMenuRadioItem value="dms" @select.prevent
                  >Degrees, minutes, seconds
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="dd" @select.prevent
                  >Decimal degrees
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="MGRS" @select.prevent
                  >MGRS
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSeparator />
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>Tools</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuItem @select="emit('action', 'browseSymbols')"
            >Browse symbols
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>Help</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuItem as-child
            ><a
              :href="
                route.meta.helpUrl ||
                'https://docs.orbat-mapper.app/guide/about-orbat-mapper'
              "
              target="_blank"
            >
              Documentation
            </a></DropdownMenuItem
          >
          <DropdownMenuItem @select="emit('uiAction', 'showKeyboardShortcuts')"
            >Keyboard shortcuts
            <DropdownMenuShortcut class="ml-4">?</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
