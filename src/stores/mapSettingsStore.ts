import { defineStore } from "pinia";
import { type CoordinateFormatType } from "@/geo/coordinateFormat";
import { StorageSerializers, useLocalStorage } from "@vueuse/core";
import type { BasemapArchiveKind } from "@/geo/basemapArchive";
import type { CustomBasemap } from "@/geo/customBasemap";
// The settings modules directly: the barrel would pull the whole Atlas style into the initial
// chunk, which every visitor loads whether or not they use the map.
import {
  DEFAULT_ELEVATION_BAND_PRESET,
  isElevationBandPreset,
  type ElevationBandPreset,
} from "@/geo/atlasStyle/elevationBands";
import {
  ALL_ATLAS_LAYER_GROUPS,
  type AtlasLayerGroup,
} from "@/geo/atlasStyle/layerGroups";
import {
  isUnitHaloStyle,
  normalizeHardHaloSettings,
  normalizeSoftHaloSettings,
  HARD_HALO_DEFAULTS,
  SOFT_HALO_DEFAULTS,
  type HardHaloSettings,
  type SoftHaloSettings,
  type UnitHaloStyle,
} from "@/symbology/unitHalo";
import {
  DEFAULT_SMALLEST_PLACE,
  isSmallestPlace,
  type SmallestPlace,
} from "@/geo/atlasStyle/places";
import { DEFAULT_CUSTOM_ICON_SCALE } from "@/config/constants";

export type MapProjection = "globe" | "mercator";

/**
 * What we remember about a basemap archive between sessions. Not the bytes — a basemap archive is
 * a file on the user's disk that only the user can hand us again.
 */
export interface RememberedBasemapArchive {
  fileName: string;
  kind: BasemapArchiveKind;
  /** Archive key. Optional because entries written before this change do not have it. */
  key?: string;
}
export type MapLibreUnitRotationMode = "screen" | "mixed" | "map";
/** What an orbit-mode Hellfire strike does to the units caught in its blast. */
export type HellfireImpactAction =
  "none" | "hide" | "removeFromMap" | "delete" | "destroyed";

const LEGACY_REMEMBERED_ARCHIVE_KEY = "lastBasemapArchive";

/**
 * Reads the superseded single-archive key once and folds it into the list, so a user who opened an
 * archive before archives were remembered plural does not lose it.
 *
 * Deliberately not a VueUse ref: it runs once, when the store is first created, and then the key is
 * gone. Guarded for a missing `localStorage`, because the test environment has none.
 */
function migrateLegacyRememberedArchive(): RememberedBasemapArchive[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(LEGACY_REMEMBERED_ARCHIVE_KEY);
    if (!raw) return [];
    localStorage.removeItem(LEGACY_REMEMBERED_ARCHIVE_KEY);
    const parsed = JSON.parse(raw) as RememberedBasemapArchive | null;
    return parsed?.fileName ? [parsed] : [];
  } catch {
    return [];
  }
}

/** Stored JSON settings read through `normalize`, which makes a missing or bad
 *  value its default. */
function normalizedJsonSerializer<T>(normalize: (value: unknown) => T) {
  return {
    read: (value: string): T => {
      try {
        return normalize(JSON.parse(value));
      } catch {
        return normalize(undefined);
      }
    },
    write: (value: T) => JSON.stringify(value),
  };
}

export const useMapSettingsStore = defineStore("mapSettings", {
  state: () => ({
    showLocation: useLocalStorage("showLocation", true),
    coordinateFormat: useLocalStorage<CoordinateFormatType>(
      "coordinateFormat",
      "DecimalDegrees",
    ),
    showScaleLine: useLocalStorage("showScaleLine", true),
    showFeatureTooltip: useLocalStorage("showFeatureTooltip", true),
    // Empty uses the feature name. "en" prefers a name:en tag, then the feature name.
    featureTooltipLanguage: useLocalStorage("featureTooltipLanguage", ""),
    maplibreBaseLayerName: useLocalStorage("maplibreBaseLayerName", ""),
    // Only each archive's name, kind and key — never the bytes. On Chromium a file handle for the
    // same key may also be stored in IndexedDB, which lets the archive be opened again; elsewhere
    // all we can do after a reload is ask the user to select the file again.
    //
    // A list, because several archives can be open at once: the pmtiles protocol keys them
    // individually and each is its own base layer. Remembering only the last one lost the others
    // on reload and orphaned their stored handles.
    basemapArchives: useLocalStorage<RememberedBasemapArchive[]>(
      "basemapArchives",
      migrateLegacyRememberedArchive(),
      { serializer: StorageSerializers.object },
    ),
    // Basemaps the user added by address. The full address is kept, because it is the whole of
    // what a custom basemap is — there is no file and no handle. This is the only way to reach a
    // tile server that maplibreConfig.json does not declare, and the only way at all in the
    // standalone build, which cannot read that file.
    customBasemaps: useLocalStorage<CustomBasemap[]>("customBasemaps", [], {
      serializer: StorageSerializers.object,
    }),
    // Like the other basemap preferences these belong to the device, not to the scenario.
    atlasElevationBands: useLocalStorage<ElevationBandPreset>(
      "atlasElevationBands",
      DEFAULT_ELEVATION_BAND_PRESET,
      {
        serializer: {
          read: (value) =>
            isElevationBandPreset(value) ? value : DEFAULT_ELEVATION_BAND_PRESET,
          write: (value) => value,
        },
      },
    ),
    atlasSmallestPlace: useLocalStorage<SmallestPlace>(
      "atlasSmallestPlace",
      DEFAULT_SMALLEST_PLACE,
      {
        serializer: {
          read: (value) => (isSmallestPlace(value) ? value : DEFAULT_SMALLEST_PLACE),
          write: (value) => value,
        },
      },
    ),
    // Stores the hidden groups, so a group added later starts out shown.
    atlasHiddenLayerGroups: useLocalStorage<string[]>("atlasHiddenLayerGroups", [], {
      serializer: StorageSerializers.object,
    }),
    showDayNightTerminator: false,
    mapIconSize: useLocalStorage("mapIconSize", 25),
    // Units without a size of their own take their echelon's ratio of mapIconSize.
    mapSizeUnitsByEchelon: useLocalStorage("mapSizeUnitsByEchelon", false),
    // Only the rows a user changed; the rest read from the seed table.
    mapEchelonSizeRatios: useLocalStorage<Record<string, number>>(
      "mapEchelonSizeRatios",
      {},
      { serializer: StorageSerializers.object },
    ),
    mapCustomIconScale: useLocalStorage("mapCustomIconScale", DEFAULT_CUSTOM_ICON_SCALE),
    mapUnitLabelBelow: useLocalStorage("mapUnitLabelBelow", false),
    // Renamed key, so users who never saw wrapping on the map start with it on.
    mapWrapUnitLabels: useLocalStorage("mapUnitLabelWrap", true),
    mapWrapLabelWidth: useLocalStorage("mapWrapLabelWidth", 15),
    mapLabelSize: useLocalStorage("mapLabelSize", 12),
    // How unit symbols on the map are set off from the basemap: not at all,
    // milsymbol's crisp white outline, or a blurred glow behind the frame and icon.
    mapUnitHaloStyle: useLocalStorage<UnitHaloStyle>("mapUnitHaloStyle", "hard", {
      serializer: {
        read: (value) => (isUnitHaloStyle(value) ? value : "hard"),
        write: (value) => value,
      },
    }),
    mapHardHalo: useLocalStorage<HardHaloSettings>(
      "mapHardHalo",
      { ...HARD_HALO_DEFAULTS },
      { serializer: normalizedJsonSerializer(normalizeHardHaloSettings) },
    ),
    mapSoftHalo: useLocalStorage<SoftHaloSettings>(
      "mapSoftHalo",
      { ...SOFT_HALO_DEFAULTS },
      { serializer: normalizedJsonSerializer(normalizeSoftHaloSettings) },
    ),
    mapProjection: useLocalStorage<MapProjection>("mapProjection", "globe"),
    mapLibreUnitRotationMode: useLocalStorage<MapLibreUnitRotationMode>(
      "mapLibreUnitRotationMode",
      "screen",
    ),
    hellfireEnabled: useLocalStorage("hellfireEnabled", false),
    hellfireImpactAction: useLocalStorage<HellfireImpactAction>(
      "hellfireImpactAction",
      "none",
    ),
    hellfireShake: useLocalStorage("hellfireShake", true),
  }),
  getters: {
    /** The Atlas layer groups currently shown. */
    atlasLayerGroups: (state): AtlasLayerGroup[] =>
      ALL_ATLAS_LAYER_GROUPS.filter(
        (group) => !state.atlasHiddenLayerGroups.includes(group),
      ),
  },
  actions: {
    setAtlasLayerGroups(shown: readonly string[]) {
      this.atlasHiddenLayerGroups = ALL_ATLAS_LAYER_GROUPS.filter(
        (group) => !shown.includes(group),
      );
    },
    setAtlasLayerGroupShown(group: AtlasLayerGroup, shown: boolean) {
      const current = this.atlasLayerGroups;
      this.setAtlasLayerGroups(
        shown ? [...current, group] : current.filter((entry) => entry !== group),
      );
    },
  },
});
