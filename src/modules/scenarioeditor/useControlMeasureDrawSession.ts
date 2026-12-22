/**
 * The control-measure draw session — the transient half of ADR-0006's commit-on-settle.
 *
 * A session lives entirely outside the scenario store. Nothing here writes while a
 * gesture is in flight; the settled `ControlMeasure` is folded in exactly once, by
 * `addScenarioControlMeasure`, and the feed is re-rendered immediately after because the
 * library hands its override back and expects the host's next render to be
 * authoritative.
 *
 * Aborts are a **normal outcome**, never an error: Escape, arming another tool and a
 * destroyed surface all reject the `draw()` promise with
 * `TacticalDrawAbortError`, and all of them simply end the session with nothing written.
 * The one thing that must not happen is a stale rejection disarming a tool the user has
 * since armed, which is what the generation token guards.
 */
import { nextTick, onScopeDispose, shallowRef } from "vue";
import type { Ref } from "vue";
import { isTacticalDrawAbortError } from "@orbat-mapper/tactical-draw";
import type { DrawMeasureDraft, DrawSession } from "@orbat-mapper/tactical-draw";
import { hasControlMeasureDrawOptionPoint } from "@orbat-mapper/control-measures";
import type { ControlMeasure, ControlMeasureKind } from "@orbat-mapper/control-measures";
import type { TScenario } from "@/scenariostore";
import type { TacticalDrawSurface } from "@/geo/engines/maplibre/tacticalDrawSurface";
import type { TacticalGraphicRenderFeed } from "@/modules/maplibreview/useTacticalGraphicRenderFeed";
import type { ControlMeasurePlacement } from "@/modules/scenarioeditor/controlMeasurePlacement";
import { useSelectedItems } from "@/stores/selectedStore";
import {
  addScenarioControlMeasure,
  draftOptionsForNewControlMeasure,
  draftStyleForNewControlMeasure,
  type NewControlMeasureDefaults,
} from "@/modules/scenarioeditor/controlMeasureDrawHelpers";
import { resetControlMeasureSizesForResolution } from "@/modules/scenarioeditor/controlMeasureStyleOptions";
import { nanoid } from "@/utils";

/**
 * What the transient hint strip shows.
 *
 * `minControlPoints` / `maxControlPoints` come off the live `DrawSession`, so there is
 * no host-side per-kind table to keep in step with the registry's 78 kinds.
 */
export interface ControlMeasureDrawProgress {
  graphicKind: ControlMeasureKind;
  pointCount: number;
  minControlPoints: number;
  maxControlPoints?: number;
  /** `true` when the current point count is in `[min, max]`. */
  canCommit: boolean;
}

export interface UseControlMeasureDrawSessionOptions {
  scenario: TScenario;
  /** Re-read on every use: the surface comes and goes with the map view. */
  surface: () => TacticalDrawSurface | undefined | null;
  /** The settle-first feed for tactical drawing. */
  renderFeed?: TacticalGraphicRenderFeed | null;
  /**
   * The session-sticky authoring defaults a new graphic of `graphicKind` is born
   * with. Taken per kind because the styling gate is per kind — see
   * `newControlMeasureDefaults`.
   */
  defaults?: (graphicKind: ControlMeasureKind) => NewControlMeasureDefaults;
  /** The compatible layer selected when the session opens. */
  destinationLayerId?: () => string | number | null | undefined;
  /**
   * A session ended on its own. The armed-tool owner decides what happens next —
   * re-arm drawing when `addMultiple`, edit the new measure otherwise, or disarm on
   * abort.
   */
  onSettled: (result: {
    committed: boolean;
    graphicKind: ControlMeasureKind;
    featureId?: string;
  }) => void;
}

export interface ControlMeasureDrawSession {
  /** Non-null exactly while a draw session is open. */
  readonly progress: Ref<ControlMeasureDrawProgress | null>;
  /** Session-sticky destination, non-null exactly while a draw is open. */
  readonly destinationLayerId: Ref<string | null>;
  /**
   * Open a draw session for `graphicKind`. `false` when no surface is available.
   * A `placement` seeds the session with its control points and options, ready to be
   * committed as dropped.
   */
  start(graphicKind: ControlMeasureKind, placement?: ControlMeasurePlacement): boolean;
  /** Give up ownership of any open session without committing. */
  stop(): void;
  /** Finish the open session if it has enough points. `false` when it does not. */
  commit(): boolean;
}

export function useControlMeasureDrawSession(
  options: UseControlMeasureDrawSessionOptions,
): ControlMeasureDrawSession {
  const { activeFeatureId } = useSelectedItems();
  const progress = shallowRef<ControlMeasureDrawProgress | null>(null);
  const openDestinationLayerId = shallowRef<string | null>(null);

  // Bumped by every `start`/`stop`, and captured by each session's callbacks. A
  // `draw()` promise settles a microtask after the abort that caused it, so without
  // this a preempted session's rejection would arrive *after* the replacement tool was
  // armed and disarm it.
  let generation = 0;
  // Never made reactive: the engine holds this object for the life of the session.
  let session: DrawSession | null = null;
  /** Writes a placement the engine cannot commit itself; see `start`. */
  let commitPlacement: (() => void) | null = null;

  function readProgress(
    live: DrawSession,
    graphicKind: ControlMeasureKind,
  ): ControlMeasureDrawProgress {
    return {
      graphicKind,
      pointCount: live.controlPoints.length,
      minControlPoints: live.minControlPoints,
      maxControlPoints: live.maxControlPoints,
      canCommit: live.canCommit,
    };
  }

  function stop() {
    generation += 1;
    session = null;
    commitPlacement = null;
    progress.value = null;
    openDestinationLayerId.value = null;
  }

  async function finish(
    token: number,
    graphicKind: ControlMeasureKind,
    measure: Parameters<typeof addScenarioControlMeasure>[1] | null,
    destinationLayerId?: string | number | null,
  ) {
    if (token !== generation) return;
    // Cleared before the write, so the settle this write's re-render triggers does not
    // try to cancel a session that has already settled.
    session = null;
    progress.value = null;
    openDestinationLayerId.value = null;
    if (!measure) {
      options.onSettled({ committed: false, graphicKind });
      return;
    }
    const added = addScenarioControlMeasure(
      options.scenario,
      measure,
      options.defaults?.(graphicKind) ?? {},
      destinationLayerId == null ? undefined : String(destinationLayerId),
    );
    if (!added) {
      options.onSettled({ committed: false, graphicKind });
      return;
    }
    // Match the ordinary-feature draw path: a successfully created graphic becomes
    // the sole active feature immediately, which also opens its details panel.
    activeFeatureId.value = added.id;
    // Required by the library's contract, not an optimisation: it hands the override
    // back and expects the host's next render to be authoritative.
    options.renderFeed?.render("commit");
    // That write bumped `featureStateCounter`, so the feed already has a second render
    // queued. Let it flush before anything re-arms, or its settle would abort the
    // session `onSettled` is about to open.
    await nextTick();
    if (token !== generation) return;
    options.onSettled({ committed: true, graphicKind, featureId: added.id });
  }

  function start(graphicKind: ControlMeasureKind, placement?: ControlMeasurePlacement) {
    stop();
    const token = generation;
    const destinationLayerId = options.destinationLayerId?.();
    const surface = options.surface();
    if (!surface) return false;
    const defaults = options.defaults?.(graphicKind) ?? {};
    openDestinationLayerId.value =
      destinationLayerId == null ? null : String(destinationLayerId);
    const draft = {
      kind: graphicKind,
      options: placement
        ? { ...placement.options }
        : draftOptionsForNewControlMeasure(graphicKind, defaults),
      style: draftStyleForNewControlMeasure(graphicKind, defaults),
      ...(placement
        ? { controlPoints: placement.controlPoints.map((position) => [...position]) }
        : {}),
    } as DrawMeasureDraft;
    if (placement && hasControlMeasureDrawOptionPoint(graphicKind)) {
      // The engine only commits such a draw (an ellipse) with the click that sets its
      // size. The placement already has one, so there is no draw to run: only the label
      // size is left to fix to the ground, as the engine does at commit.
      const measure = {
        ...draft,
        id: nanoid(),
        options:
          resetControlMeasureSizesForResolution(
            graphicKind,
            placement.options,
            surface.adapter.getResolution?.(),
          ) ?? draft.options,
      } as ControlMeasure;
      commitPlacement = () =>
        void finish(token, graphicKind, measure, destinationLayerId);
      return true;
    }
    surface
      .draw(draft, {
        // The default, stated because it is the whole point of seeding the pixel-form
        // size options above: `"ground"` bakes them to meters at the resolution the
        // gesture commits at, so the graphic is sized for the zoom it was drawn at and
        // is zoom-independent afterwards. `"screen"` would persist the pixel intent.
        sizeAnchor: "ground",
        onSession(live) {
          if (token !== generation) return;
          session = live;
          progress.value = readProgress(live, graphicKind);
          live.onChange((changed) => {
            if (token !== generation) return;
            progress.value = readProgress(changed, graphicKind);
          });
        },
      })
      .then((snapshot) =>
        finish(token, graphicKind, snapshot.graphic, destinationLayerId),
      )
      .catch((error) => {
        // Abort is the normal way a draw ends — Escape, another tool armed, a basemap
        // swap mid-gesture. Nothing is written and nothing is reported.
        if (!isTacticalDrawAbortError(error)) {
          console.error("[controlMeasureDraw] draw session failed", error);
        }
        return finish(token, graphicKind, null, destinationLayerId);
      });
    return true;
  }

  // The settle-first guard's draw disposition: a `DrawSession` has no way to keep
  // partial work, so it aborts. Registered on the feed rather than called from `arm()`
  // so a time scrub or a layer-visibility toggle settles through the same path.
  const unregisterSettle = options.renderFeed?.onSettle(() => {
    if (!session) return;
    options.surface()?.cancel("preempted");
  });

  onScopeDispose(() => {
    unregisterSettle?.();
    stop();
  });

  return {
    progress,
    destinationLayerId: openDestinationLayerId,
    start,
    stop,
    commit() {
      if (!commitPlacement) return session?.commit() ?? false;
      const write = commitPlacement;
      commitPlacement = null;
      write();
      return true;
    },
  };
}
