import { defineStore } from "pinia";
import { computed, markRaw, ref, shallowRef, watch } from "vue";
import type { RasterDEMSourceSpecification } from "maplibre-gl";
import { StorageSerializers, useLocalStorage } from "@vueuse/core";
import {
  DEFAULT_TERRAIN_DISPLAY,
  MAPTERHORN_ELEVATION_SOURCE,
  TERRAIN_EXAGGERATION_DEFAULT,
  TERRAIN_EXAGGERATION_MIN,
  TERRAIN_EXAGGERATION_MAX,
  type TerrainDisplay,
} from "@/modules/maplibreview/mapTerrain";
import {
  DEFAULT_HILLSHADE_SETTINGS,
  type HillshadeSettings,
} from "@/modules/maplibreview/hillshadeSettings";
import { isShallowEqual } from "@/utils/objects";
import { isOnlineElevationAvailable } from "@/utils/runtimeEnvironment";
import type { ConfigElevation } from "@/geo/mapConfig";
import { elevationTilesSource, type ElevationTiles } from "@/geo/elevationTiles";

function clampExaggeration(value: number) {
  return Number.isFinite(value)
    ? Math.min(TERRAIN_EXAGGERATION_MAX, Math.max(TERRAIN_EXAGGERATION_MIN, value))
    : TERRAIN_EXAGGERATION_DEFAULT;
}

export const ELEVATION_UNAVAILABLE_MESSAGE =
  "Elevation data is unavailable. Check your connection or toggle the feature off and on.";

export const ELEVATION_ARCHIVE_UNAVAILABLE_MESSAGE =
  "The elevation archive could not be read. Open it again or toggle the feature off and on.";

/**
 * The elevation archive the user chose, remembered between visits. Never the bytes: a file stays on
 * the user's disk, and on Chromium a handle to it may be stored in IndexedDB under
 * `ELEVATION_ARCHIVE_KEY`. An address is the whole archive, so it survives a reload by itself.
 *
 * "tiles" is not an archive but a DEM tile server, kept with everything its source is built from,
 * so it never needs opening.
 */
export type RememberedElevationArchive =
  | { kind: "file"; fileName: string }
  | { kind: "url"; url: string }
  | ({ kind: "tiles" } & ElevationTiles);

export function isSameElevationArchive(
  a: RememberedElevationArchive | null,
  b: RememberedElevationArchive | null,
): boolean {
  if (!a || !b) return a === b;
  return a.kind === b.kind && elevationArchiveLabel(a) === elevationArchiveLabel(b);
}

/** File name or address. */
export function elevationArchiveLabel(archive: RememberedElevationArchive): string {
  return archive.kind === "file" ? archive.fileName : archive.url;
}

/** What the user chose, in words: an archive, or a tile server. */
export function elevationArchiveNoun(archive: RememberedElevationArchive): string {
  return archive.kind === "tiles" ? "elevation tile server" : "elevation archive";
}

const ONLINE_ELEVATION_SOURCE = markRaw(MAPTERHORN_ELEVATION_SOURCE);

/**
 * Elevation data declared in `maplibreConfig.json`, which replaces the build default. "loading"
 * while the config is read, so the map does not reach for the online default in the meantime.
 * "failed" when the config declares elevation data that cannot be used: the online default is not
 * used in its place, since the config chose not to use it.
 */
export type ConfigElevationState =
  | { status: "none" }
  | { status: "loading" }
  | { status: "ready"; elevation: ConfigElevation }
  | { status: "failed" };

/**
 * Where the elevation source comes from, in order of precedence: what the user chose, the config,
 * then the online default. "none" when the build offers no online data and nothing else is given.
 */
export type ElevationOrigin =
  "archive" | "config" | "config-loading" | "config-failed" | "online" | "none";

/** Hillshade drawn as the basemap suggests, or with the user's own settings. */
export type HillshadeLook = "basemap" | HillshadeSettings;

const LEGACY_HILLSHADE_SETTINGS_KEY = "hillshadeSettings";

/**
 * The look to start from when none is stored: settings tuned before the basemap could suggest one,
 * else the basemap's.
 */
function legacyHillshadeLook(): HillshadeLook {
  try {
    const raw = localStorage.getItem(LEGACY_HILLSHADE_SETTINGS_KEY);
    if (!raw) return "basemap";
    const stored = {
      ...DEFAULT_HILLSHADE_SETTINGS,
      ...JSON.parse(raw),
    } as HillshadeSettings;
    return isShallowEqual(stored, DEFAULT_HILLSHADE_SETTINGS) ? "basemap" : stored;
  } catch {
    return "basemap";
  }
}

/** Display preferences remembered between visits; never scenario content. */
export const useTerrainStore = defineStore("terrain", () => {
  const terrainEnabled = useLocalStorage(
    "terrainEnabled",
    DEFAULT_TERRAIN_DISPLAY.enabled,
  );
  const hillshadeEnabled = useLocalStorage(
    "hillshadeEnabled",
    DEFAULT_TERRAIN_DISPLAY.hillshadeEnabled,
  );
  const exaggeration = useLocalStorage(
    "terrainExaggeration",
    DEFAULT_TERRAIN_DISPLAY.exaggeration,
  );
  // A stored value may predate the current bounds.
  exaggeration.value = clampExaggeration(exaggeration.value);
  const hillshadeLook = useLocalStorage<HillshadeLook>(
    "hillshadeLook",
    legacyHillshadeLook(),
    {
      serializer: StorageSerializers.object,
    },
  );
  /** The hillshade look the basemap on the map suggests, set by the map. */
  const basemapHillshade = shallowRef<HillshadeSettings>({
    ...DEFAULT_HILLSHADE_SETTINGS,
  });
  /** The hillshade on screen: the basemap's look while following it. A stored look missing a
   *  setting, such as one saved by a later build, takes the default for it. */
  const hillshadeSettings = computed<HillshadeSettings>(() =>
    hillshadeLook.value === "basemap"
      ? basemapHillshade.value
      : { ...DEFAULT_HILLSHADE_SETTINGS, ...hillshadeLook.value },
  );
  const elevationArchive = useLocalStorage<RememberedElevationArchive | null>(
    "elevationArchive",
    null,
    { serializer: StorageSerializers.object },
  );
  /**
   * The user asked for online elevation data in a build that does not offer it by default (the
   * standalone file). Remembered, so the choice is made once.
   */
  const onlineElevationChosen = useLocalStorage("onlineElevationChosen", false);
  /**
   * The archive opened in this session, with the descriptor it was opened for. A file must be
   * opened again after a reload.
   */
  const openedArchive = shallowRef<{
    archive: RememberedElevationArchive;
    source: RasterDEMSourceSpecification;
  } | null>(null);
  /**
   * The source of what the user chose. For an archive, the opened source while it still belongs to
   * the remembered archive: another tab may choose a different archive, and this tab then has none
   * open until it opens that one too. A tile server's source is built from what was kept.
   */
  const archiveSource = computed(() => {
    const remembered = elevationArchive.value;
    if (remembered?.kind === "tiles") return markRaw(elevationTilesSource(remembered));
    return openedArchive.value &&
      isSameElevationArchive(openedArchive.value.archive, remembered)
      ? openedArchive.value.source
      : null;
  });
  /** Aborted whenever the archive choice changes, here or in another tab. */
  let selection = new AbortController();
  watch(
    elevationArchive,
    () => {
      selection.abort();
      selection = new AbortController();
    },
    { flush: "sync" },
  );
  const configElevation = shallowRef<ConfigElevationState>({ status: "none" });
  const terrainError = ref(false);
  const hillshadeError = ref(false);

  function setExaggeration(value: number) {
    exaggeration.value = clampExaggeration(value);
  }

  /** Make the look the user's own, starting from what is on screen. */
  function setHillshadeSettings(patch: Partial<HillshadeSettings>) {
    hillshadeLook.value = { ...hillshadeSettings.value, ...patch };
  }

  /** Follow the basemap's suggested look again. */
  function followBasemapHillshade() {
    hillshadeLook.value = "basemap";
  }

  function setBasemapHillshade(look: HillshadeSettings) {
    basemapHillshade.value = look;
  }

  function setArchiveSource(
    remembered: RememberedElevationArchive,
    source: RasterDEMSourceSpecification,
  ) {
    elevationArchive.value = remembered;
    openedArchive.value = { archive: remembered, source: markRaw(source) };
  }

  /** Uses a DEM tile server, which replaces an opened archive. */
  function setTiles(tiles: ElevationTiles) {
    elevationArchive.value = { kind: "tiles", ...tiles };
    openedArchive.value = null;
  }

  function setConfigElevation(state: ConfigElevationState) {
    configElevation.value =
      state.status === "ready"
        ? {
            status: "ready",
            elevation: { ...state.elevation, source: markRaw(state.elevation.source) },
          }
        : state;
  }

  function clearArchive() {
    elevationArchive.value = null;
    openedArchive.value = null;
  }

  /**
   * Starts opening an archive. Any earlier opening is abandoned, and the returned signal aborts
   * when the archive choice changes before this one commits.
   */
  function beginArchiveSelection(): AbortSignal {
    selection.abort();
    selection = new AbortController();
    return selection.signal;
  }

  /**
   * Where elevation tiles come from: a chosen archive, then the config, then the build default. An
   * archive that is remembered but not open yet gives no source, rather than falling back to the
   * internet without the user knowing.
   */
  const elevationOrigin = computed<ElevationOrigin>(() => {
    if (elevationArchive.value) return "archive";
    const { status } = configElevation.value;
    if (status === "ready") return "config";
    if (status !== "none") return `config-${status}`;
    return isOnlineElevationAvailable || onlineElevationChosen.value ? "online" : "none";
  });

  const elevationSource = computed(() => {
    const config = configElevation.value;
    switch (elevationOrigin.value) {
      case "archive":
        return archiveSource.value;
      case "config":
        return config.status === "ready" ? config.elevation.source : null;
      case "online":
        return ONLINE_ELEVATION_SOURCE;
      default:
        return null;
    }
  });

  /** An archive is remembered, but its file has not been opened in this session. */
  const elevationArchivePending = computed(
    () => !!elevationArchive.value && !archiveSource.value,
  );

  const display = computed<TerrainDisplay>(() => ({
    source: elevationSource.value,
    enabled: terrainEnabled.value,
    hillshadeEnabled: hillshadeEnabled.value,
    exaggeration: exaggeration.value,
    hillshadeSettings: hillshadeSettings.value,
  }));

  /** Elevation tiles failed for a feature that is switched on. */
  const elevationUnavailable = computed(
    () =>
      (terrainEnabled.value && terrainError.value) ||
      (hillshadeEnabled.value && hillshadeError.value),
  );

  const elevationUnavailableMessage = computed(() =>
    elevationArchive.value && elevationArchive.value.kind !== "tiles"
      ? ELEVATION_ARCHIVE_UNAVAILABLE_MESSAGE
      : ELEVATION_UNAVAILABLE_MESSAGE,
  );

  return {
    terrainEnabled,
    hillshadeEnabled,
    exaggeration,
    hillshadeSettings,
    hillshadeLook,
    terrainError,
    hillshadeError,
    elevationUnavailable,
    elevationUnavailableMessage,
    elevationArchive,
    archiveSource,
    elevationSource,
    elevationArchivePending,
    configElevation,
    elevationOrigin,
    /** The build leaves online elevation data off until the user chooses it. */
    onlineElevationOptional: !isOnlineElevationAvailable,
    onlineElevationChosen,
    display,
    setArchiveSource,
    setConfigElevation,
    setTiles,
    clearArchive,
    beginArchiveSelection,
    setExaggeration,
    setHillshadeSettings,
    followBasemapHillshade,
    setBasemapHillshade,
  };
});
