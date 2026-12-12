import type { ComputedRef, InjectionKey, MaybeRef, Ref, ShallowRef } from "vue";
import type { EntityId } from "@/types/base";
import type { TScenario } from "@/scenariostore";
import type {
  BranchCutoffModalPromise,
  SidcModalPromise,
  TimeModalPromise,
} from "@/composables/modals";
import type { EventHook } from "@vueuse/core";
import type { FeatureId } from "@/types/scenarioGeoModels";
import type { ScenarioMapEngine } from "@/geo/contracts/scenarioMapEngine";
import type { EventSearchResult } from "@/components/types";
import type { PhotonSearchResult } from "@/composables/geosearching";
import type { ScenarioActions } from "@/types/constants";
import type { ControlMeasureId } from "@orbat-mapper/control-measures";
import type {
  MeasurementInteractionOptions,
  MeasurementTypes,
} from "@/geo/measurementTypes";
import type { MapOrbit } from "@/modules/maplibreview/useMapOrbit";
import type { MapHellfire } from "@/modules/maplibreview/useHellfire";
import type { TacticalGraphicRenderFeed } from "@/modules/maplibreview/useTacticalGraphicRenderFeed";
import type {
  ScenarioDraw,
  ScenarioKeyboardOwner,
} from "@/modules/scenarioeditor/useScenarioDraw";

export const activeParentKey = Symbol("Active unit") as InjectionKey<
  Ref<EntityId | undefined | null>
>;

export const activeLayerKey = Symbol("Active layer") as InjectionKey<
  Ref<FeatureId | undefined | null>
>;

export const activeScenarioKey = Symbol("Active scenario") as InjectionKey<TScenario>;
export const currentScenarioTabKey = Symbol("Current scenario tab") as InjectionKey<
  Ref<number>
>;

export const timeModalKey = Symbol("Time modal") as InjectionKey<{
  getModalTimestamp: TimeModalPromise;
}>;

export const sidcModalKey = Symbol("SIDC modal") as InjectionKey<{
  getModalSidc: SidcModalPromise;
}>;

export const branchCutoffModalKey = Symbol("Branch cutoff modal") as InjectionKey<{
  getBranchCutoff: BranchCutoffModalPromise;
}>;

export const searchActionsKey = Symbol("Search actions") as InjectionKey<{
  onUnitSelectHook: EventHook<{
    unitId: EntityId;
    // revealInOrbat defaults to true. Plain map selections pass false so that they only
    // change the selection, without opening the ORBAT panel or expanding the tree.
    options?: { noZoom?: boolean; revealInOrbat?: boolean };
  }>;
  onLayerSelectHook: EventHook<{ layerId: FeatureId }>;
  onImageLayerSelectHook: EventHook<{ layerId: FeatureId }>;
  onFeatureSelectHook: EventHook<{
    featureId: FeatureId;
    // Optional: the handler resolves the owning layer from the item itself when it is
    // not supplied, which is what a tactical-draw pick can offer.
    layerId?: FeatureId;
    options?: { noZoom?: boolean };
  }>;
  onEventSelectHook: EventHook<EventSearchResult>;
  onPlaceSelectHook: EventHook<PhotonSearchResult>;
  onScenarioActionHook: EventHook<{ action: ScenarioActions }>;
  // A control-measure kind picked in the command palette, to arm for drawing.
  onControlMeasureSelectHook: EventHook<{ kind: ControlMeasureId }>;
  // Set by the view that can arm a picked kind (the map view, while its engine can
  // draw), so the palette only offers control measures where picking one does something.
  controlMeasureSearchEnabled: Ref<boolean>;
}>;

export const activeScenarioMapEngineKey = Symbol(
  "Active scenario map engine",
) as InjectionKey<ShallowRef<ScenarioMapEngine | undefined>>;

export interface RouteDetailsPanelContext {
  activeRoutingUnitName: ComputedRef<string | null>;
  addRouteLeg: () => boolean;
  clearCurrentLeg: () => boolean;
  finishRoute: () => boolean;
  closeRouting: () => void;
  endRouting: () => void;
  handleEscape: () => boolean;
}

export interface MeasurementInteraction {
  clear: () => void;
}

/**
 * Engine specific factory for the map measurement interaction. Only provided by map views
 * that need to create the interaction themselves.
 */
export type MeasurementInteractionFactory = (
  measurementType: MaybeRef<MeasurementTypes>,
  options: MeasurementInteractionOptions,
) => MeasurementInteraction;

export const measurementInteractionFactoryKey = Symbol(
  "Measurement interaction factory",
) as InjectionKey<MeasurementInteractionFactory>;

export const routeDetailsPanelKey = Symbol(
  "Route details panel",
) as InjectionKey<RouteDetailsPanelContext>;

/**
 * The control-measure render feed. Provided by the MapLibre scenario view, which owns
 * the tactical-draw surface. M2's session owner registers its settle handler here and
 * re-renders through it after folding a commit.
 */
export const tacticalGraphicRenderFeedKey = Symbol(
  "Tactical graphic render feed",
) as InjectionKey<TacticalGraphicRenderFeed>;

/**
 * The armed-tool owner. Provided by whichever scenario map view is mounted, so the
 * draw toolbar and the details panel share one instance instead of each creating its
 * own — the toolbar is `v-if`'d and unmounts, and control-measure editing is driven
 * from the details panel with the toolbar closed.
 */
export const scenarioDrawKey = Symbol("Scenario draw") as InjectionKey<ScenarioDraw>;

/**
 * The map view's orbit mode. Provided by the MapLibre scenario view; the context menu
 * starts it and the scenario editor's Escape chain stops it.
 */
export const mapOrbitKey = Symbol("Map orbit") as InjectionKey<MapOrbit>;

/** Orbit mode's Hellfire missile. Provided by the MapLibre scenario view for the context menu. */
export const mapHellfireKey = Symbol("Map hellfire") as InjectionKey<MapHellfire>;

/**
 * Registration holder for the keyboard owner (Escape / Enter / Ctrl+Z).
 *
 * Provided by `ScenarioEditor`, *above* the map views, because that is where undo/redo
 * is bound and a component cannot inject what its descendant provides. The map view's
 * `useScenarioDraw` writes itself in and clears it on scope dispose.
 */
export const scenarioKeyboardOwnerKey = Symbol("Scenario keyboard owner") as InjectionKey<
  ShallowRef<ScenarioKeyboardOwner | null>
>;
