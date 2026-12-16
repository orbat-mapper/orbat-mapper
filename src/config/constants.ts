import type { ScenarioVersion, SymbologyStandard } from "@/types/scenarioModels";

// 3.4.0 is a signal, not a migration: nothing in a 3.3.0 scenario needs rewriting,
// but a scenario containing tacticalGraphic items must make an older build warn
// (see applyScenarioObject in scenariostore/io.ts) rather than silently mishandle it.
// Deliberately no `compareVersions(..., "3.4.0", "<")` branch in upgrade.ts.
// 3.5.0 reverses Classic Arrow control points to tip-first (control-measures 0.32).
// 3.6.0 is a signal like 3.4.0: range ring groups and settings.rangeRingVisibility
// can hide rings, which an older build would show.
// 3.7.0 is a signal like 3.4.0: control-measure layers can hold pointSymbol items,
// which an older build drops as an unknown layer item kind.
export const SCENARIO_FILE_VERSION: ScenarioVersion = "3.7.0";
export const LOCALSTORAGE_KEY = "orbat-scenario4";
export const DEFAULT_SYMBOLOGY_STANDARD: SymbologyStandard = "2525d";
export const SHARE_HISTORY_LOCALSTORAGE_KEY = "orbat-share-history";

export const DEFAULT_BASEMAP_ID = "osm";
export const DEFAULT_MAPLIBRE_BASEMAP_ID = "openFreeMapPositron";
// custom symbol format: custom1:<sidc>:<symbolId>, see parseCustomSymbolCode
export const CUSTOM_SYMBOL_PREFIX = "custom1:";
// A custom symbol image is drawn this many times the symbol size by default: a square
// image of the symbol size looks small beside a milsymbol frame, about 1.5 times as wide.
export const DEFAULT_CUSTOM_ICON_SCALE = 1.7;
