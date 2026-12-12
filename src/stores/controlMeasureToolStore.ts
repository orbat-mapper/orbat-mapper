import { defineStore } from "pinia";
import { useLocalStorage } from "@vueuse/core";
import type { ControlMeasureId } from "@orbat-mapper/control-measures";
import { SID } from "@/symbology/values";
import type { NewControlMeasureDefaults } from "@/modules/scenarioeditor/controlMeasureDrawHelpers";
import type { PointSymbolSize } from "@/types/scenarioLayerItems";

/**
 * The kinds the draw toolbar shows as buttons before the user has picked anything.
 * A starting point, not a policy: the list is most-recently-used from the first pick.
 */
export const DEFAULT_PINNED_CONTROL_MEASURE_KINDS: ControlMeasureId[] = [
  "phase-line",
  "boundary",
  "main-attack",
  "area",
];

/**
 * The pins render as buttons on the draw toolbar, so the bound is toolbar width.
 * MRU-evicted: picking from the full catalog pins every kind, and without a cap the
 * strip would grow without end.
 */
export const MAX_PINNED_CONTROL_MEASURE_KINDS = 5;

/**
 * What a newly drawn control measure is born with before the user has changed
 * anything. Friend rather than Pending: a control measure is nearly always part of
 * one's own plan, and Pending yellow is the least useful thing to have to change on
 * every graphic.
 */
export const DEFAULT_NEW_CONTROL_MEASURE_DEFAULTS: NewControlMeasureDefaults = {
  standardIdentity: SID.Friend,
  colorMode: "identity",
  status: "present",
};

/**
 * UI state for the control-measure tools — pinned kinds and authoring defaults are
 * toolbar preferences, not scenario data, so they are never persisted into a scenario
 * and never reset when the `v-if`'d draw toolbar remounts. Pins and the last-used kind
 * additionally persist across reloads via localStorage; the authoring defaults stay
 * session-only.
 *
 * Authored style and generator options are kept ungated here and narrowed per kind on
 * the way out (`newControlMeasureDefaults`). A polygon fill or smoothing choice stays
 * remembered while the user works with a kind that cannot expose that control.
 */
export const useControlMeasureToolStore = defineStore("controlMeasureTool", {
  state: () => {
    const pinnedKinds = useLocalStorage<ControlMeasureId[]>("pinnedControlMeasureKinds", [
      ...DEFAULT_PINNED_CONTROL_MEASURE_KINDS,
    ]);
    // Lists saved under an earlier, larger cap.
    if (pinnedKinds.value.length > MAX_PINNED_CONTROL_MEASURE_KINDS) {
      pinnedKinds.value = pinnedKinds.value.slice(0, MAX_PINNED_CONTROL_MEASURE_KINDS);
    }
    return {
      pinnedKinds,
      // The last armed kind; the defaults popover sizes its options for it.
      lastKind: useLocalStorage<ControlMeasureId>(
        "lastControlMeasureKind",
        "main-attack",
      ),
      defaults: { ...DEFAULT_NEW_CONTROL_MEASURE_DEFAULTS } as NewControlMeasureDefaults,
      // Screen-sized by default, like unit symbols; ground-sized symbols scale with
      // the map from the size they had when placed.
      pointSymbolSizeUnit: "pixels" as PointSymbolSize["unit"],
    };
  },
  actions: {
    /**
     * Merge a patch into the defaults. An explicitly `undefined` value clears the
     * field, which is how the styling UI resets an authored colour back to the
     * identity projection.
     */
    setDefaults(patch: NewControlMeasureDefaults) {
      this.defaults = { ...this.defaults, ...patch };
    },
    /**
     * Pin a kind, most-recently-used first, evicting the least recently used once the
     * strip is full. Re-pinning an already pinned kind just moves it to the front.
     */
    pinKind(kind: ControlMeasureId) {
      this.pinnedKinds = [
        kind,
        ...this.pinnedKinds.filter((pinned) => pinned !== kind),
      ].slice(0, MAX_PINNED_CONTROL_MEASURE_KINDS);
    },
    /**
     * A kind picked to draw: remembered for the defaults popover and pinned, so the
     * kinds actually drawn end up one click away on the toolbar.
     */
    pickKind(kind: ControlMeasureId) {
      this.lastKind = kind;
      this.pinKind(kind);
    },
    unpinKind(kind: ControlMeasureId) {
      this.pinnedKinds = this.pinnedKinds.filter((pinned) => pinned !== kind);
    },
    togglePinnedKind(kind: ControlMeasureId) {
      if (this.pinnedKinds.includes(kind)) this.unpinKind(kind);
      else this.pinKind(kind);
    },
    /** Back to the starting pins; the remembered last-used kind is left alone. */
    resetPinnedKinds() {
      this.pinnedKinds = [...DEFAULT_PINNED_CONTROL_MEASURE_KINDS];
    },
  },
});
