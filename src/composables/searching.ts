import fuzzysort from "fuzzysort";
import type { NUnit } from "@/types/internalModels";
import { groupBy, htmlTagEscape, injectStrict } from "@/utils";
import { activeScenarioKey } from "@/components/injects";
import type {
  ActionSearchResult,
  ControlMeasureSearchResult,
  EventSearchResult,
  MapLayerSearchResult,
  LayerFeatureSearchResult,
  UnitSearchResult,
} from "@/components/types";
import type { ScenarioActions } from "@/types/constants";

// fuzzysort (v2) scores a real match within a few hundred of 0 (a perfect match);
// a query matched only through scattered letters scores in the tens of thousands.
const WEAK_MATCH_SCORE = -1000;

// Groups that are the same in every scenario, as opposed to the scenario's own items.
const CATALOGUE_CATEGORIES = new Set(["Actions", "Control measures"]);

/**
 * Where a result group ranks in the palette, lowest first: the scenario's own items
 * when they match properly, then the app-wide catalogues, then anything matching only
 * weakly. Raw scores alone would put catalogue entries first, since fuzzysort
 * penalizes longer targets and catalogue names are short.
 */
function groupTier(group: readonly { score: number; category: string }[]): number {
  const top = group[0];
  if (!top || top.score <= WEAK_MATCH_SCORE) return 2;
  return CATALOGUE_CATEGORIES.has(top.category) ? 1 : 0;
}

export function useScenarioSearch(
  searchActions?: (query: string) => ActionSearchResult[],
  searchControlMeasures?: (query: string) => ControlMeasureSearchResult[],
) {
  const {
    unitActions,
    store: { state },
    geo,
    helpers: { getUnitById },
  } = injectStrict(activeScenarioKey);

  function searchUnits(query: string, limitToPosition = false): UnitSearchResult[] {
    const q = query.trim();
    if (!q) return [];
    const hits = fuzzysort.go(q, unitActions.units.value, {
      keys: ["name", "shortName"],
    });
    return hits
      .filter((h) => {
        if (limitToPosition) return getUnitById(h.obj.id)?._state?.location;
        return true;
      })
      .slice(0, 10)
      .map((u, i) => {
        const parent = u.obj._pid && ({ ...getUnitById(u.obj._pid) } as NUnit);
        if (parent) {
          parent.symbolOptions = unitActions.getCombinedSymbolOptions(parent);
          // Show the symbol projected for the current scenario time.
          parent.sidc = parent._state?.sidc ?? parent.sidc;
        }
        const nameHighlight =
          u[0] &&
          fuzzysort.highlight({
            ...u[0],
            score: u.score,
            target: htmlTagEscape(u[0].target),
          });
        return {
          name: u.obj.name,
          sidc: u.obj._state?.sidc ?? u.obj.sidc,
          id: u.obj.id,
          index: i,
          parent,
          // Rendered with v-html. A short-name-only match has no name
          // highlight, so fall back to the escaped name, never the raw one.
          highlight: nameHighlight || htmlTagEscape(u.obj.name),
          score: u.score,
          category: "Units",
          symbolOptions: unitActions.getCombinedSymbolOptions(u.obj),
          _state: u.obj._state,
        } as UnitSearchResult;
      });
  }

  function searchLayerFeatures(query: string) {
    const q = query.trim();
    if (!q) return [];

    const hits = fuzzysort.go(q, geo.itemsInfo.value, { key: ["name"] });

    return hits.slice(0, 10).map(
      (u, i) =>
        ({
          ...u.obj,
          highlight: fuzzysort.highlight({
            ...u,
            target: htmlTagEscape(u.target),
          }),
          score: u.score,
          category: "Features",
        }) as LayerFeatureSearchResult,
    );
  }

  function searchImageLayers(query: string) {
    const q = query.trim();
    if (!q) return [];

    const hits = fuzzysort.go(q, geo.mapLayers.value, { key: ["name"] });

    return hits.slice(0, 10).map(
      (u, i) =>
        ({
          ...u.obj,
          index: i,
          highlight: fuzzysort.highlight({
            ...u,
            target: htmlTagEscape(u.target),
          }),
          score: u.score,
          category: "Map layers",
        }) as MapLayerSearchResult,
    );
  }

  function searchEvents(query: string) {
    const q = query.trim();
    if (!q) return [];
    const mergedEvents = state.events.map((id) => state.eventMap[id]);

    const hits = fuzzysort.go(q, mergedEvents, { key: ["title"] });

    return hits.slice(0, 10).map(
      (u, i) =>
        ({
          ...u.obj,
          index: i,
          name: u.obj.title,
          highlight: fuzzysort.highlight({
            ...u,
            target: htmlTagEscape(u.target),
          }),
          score: u.score,
          category: "Events",
        }) as EventSearchResult,
    );
  }

  function combineHits(
    hits: (
      | UnitSearchResult[]
      | LayerFeatureSearchResult[]
      | EventSearchResult[]
      | MapLayerSearchResult[]
      | ActionSearchResult[]
      | ControlMeasureSearchResult[]
    )[],
  ) {
    const combinedHits = [...hits].sort((a, b) => {
      const tierA = groupTier(a);
      const tierB = groupTier(b);
      if (tierA !== tierB) return tierA - tierB;
      return (b[0]?.score ?? -Infinity) - (a[0]?.score ?? -Infinity);
    });
    return combinedHits.flat().map((e, index) => ({
      ...e,
      index,
    }));
  }

  function search(query: string) {
    const allHits = combineHits([
      searchUnits(query),
      searchLayerFeatures(query),
      searchEvents(query),
      searchImageLayers(query),
      searchActions?.(query) ?? [],
      searchControlMeasures?.(query) ?? [],
    ]);
    const numberOfHits = allHits.length;
    return { numberOfHits, groups: groupBy(allHits, "category") };
  }

  return { search };
}

interface ActionItem {
  action: ScenarioActions;
  label: string;
  icon?: string;
}

const actionItems: ActionItem[] = [
  { action: "browseSymbols", label: "Browse symbols" },
  {
    action: "save",
    label: "Save scenario",
    icon: "save",
  },
  {
    action: "restoreOriginal",
    label: "Revert scenario to opened state",
    icon: "history",
  },
  {
    action: "revertToSaved",
    label: "Revert scenario to saved version",
    icon: "history",
  },
  { action: "loadNew", label: "Load scenario", icon: "upload" },
  { action: "createNew", label: "Create new scenario", icon: "add" },
  {
    action: "exportJson",
    label: "Download scenario",
    icon: "download",
  },
  {
    action: "import",
    label: "Import data",
    icon: "upload",
  },
  {
    action: "export",
    label: "Export scenario data",
    icon: "download",
  },
  { action: "exportToImage", label: "Export map as image", icon: "image" },
  { action: "addEquipment", label: "Add new equipment", icon: "add" },
  { action: "addPersonnel", label: "Add new personnel category", icon: "add" },
  { action: "exportToClipboard", label: "Copy scenario to clipboard" },
  { action: "addSide", label: "Add side", icon: "add" },
  { action: "addTileJSONLayer", label: "Add TileJSON map layer", icon: "add" },
  { action: "addXYZLayer", label: "Add XYZ map layer", icon: "add" },
  { action: "addImageLayer", label: "Add image layer", icon: "add" },
  { action: "startPlayback", label: "Start playback", icon: "play" },
  { action: "stopPlayback", label: "Pause playback", icon: "pause" },
  { action: "increaseSpeed", label: "Speed up playback", icon: "increaseSpeed" },
  { action: "decreaseSpeed", label: "slow down playback", icon: "decreaseSpeed" },
  { action: "shareAsUrl", label: "Share scenario as URL", icon: "share" },
  { action: "share", label: "Share scenario online", icon: "share" },
  { action: "toggleHellfire", label: "Toggle Hellfire (orbit mode)", icon: "rocket" },
];

export function useActionSearch() {
  const {
    io: { hasDistinctOpenedBaseline, hasSavedBaseline },
  } = injectStrict(activeScenarioKey);

  function searchActions(query: string) {
    const q = query.trim();
    if (!q) return [];

    const availableActionItems = actionItems.filter(
      (item) =>
        (item.action !== "restoreOriginal" || hasDistinctOpenedBaseline.value) &&
        (item.action !== "revertToSaved" || hasSavedBaseline.value),
    );

    const hits = fuzzysort.go(q, availableActionItems, { key: ["label"] });

    return hits.map(
      (u, i) =>
        ({
          ...u.obj,
          id: i,
          name: u.obj.label,
          index: i,
          highlight: fuzzysort.highlight({
            ...u,
            target: htmlTagEscape(u.target),
          }),
          score: u.score,
          category: "Actions",
        }) as ActionSearchResult,
    );
  }

  return {
    searchActions,
    actionItems: actionItems.map((a, i): ActionSearchResult => ({
      ...a,
      category: "Actions",
      index: i,
      id: i,
      name: a.label,
      highlight: "",
      score: 0,
    })),
  };
}
