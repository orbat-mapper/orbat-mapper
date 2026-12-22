/**
 * Commit-on-settle over the shared medium-fidelity fake of the host-owned
 * `TacticalDrawSurface` seam, which rejects with the **real** `TacticalDrawAbortError`
 * so the abort path is exercised as the library actually produces it.
 *
 * Nothing here simulates gestures — the session is driven through the same handles a
 * pointer would drive.
 */
import { describe, expect, it } from "vitest";
import { effectScope, nextTick } from "vue";
import { useNewScenarioStore } from "@/scenariostore/newScenarioStore";
import { useGeo } from "@/scenariostore/geo";
import type { TScenario } from "@/scenariostore";
import { createTacticalDrawSurfaceFake } from "@/geo/engines/maplibre/tacticalDrawSurfaceFake";
import { createTacticalGraphicRenderFeedFake } from "@/modules/maplibreview/tacticalGraphicRenderFeedFake";
import { useControlMeasureDrawSession } from "@/modules/scenarioeditor/useControlMeasureDrawSession";
import type { NewControlMeasureDefaults } from "@/modules/scenarioeditor/controlMeasureDrawHelpers";
import { isNTacticalGraphicLayerItem } from "@/types/scenarioLayerItems";
import type { TacticalGraphicLayerItem } from "@/types/scenarioLayerItems";
import { useSelectedItems } from "@/stores/selectedStore";
import "@/dayjs";

function createScenario(): TScenario {
  const store = useNewScenarioStore({
    id: "scenario-1",
    type: "ORBAT-mapper",
    version: "3.4.0",
    name: "Scenario",
    startTime: "2025-01-01T00:00:00Z",
    sides: [],
    events: [],
    layerStack: [],
  } as any);
  return { store, geo: useGeo(store) } as unknown as TScenario;
}

function controlMeasureIds(scenario: TScenario): string[] {
  return scenario.geo.layersItems.value.flatMap(({ items }) =>
    items.filter(isNTacticalGraphicLayerItem).map((item) => item.id),
  );
}

function setup(defaults?: NewControlMeasureDefaults) {
  const scenario = createScenario();
  const fake = createTacticalDrawSurfaceFake({ generateId: () => "cm-1" });
  const { feed, renders } = createTacticalGraphicRenderFeedFake();
  const settled: { committed: boolean; graphicKind: string }[] = [];
  const scope = effectScope();
  const draw = scope.run(() =>
    useControlMeasureDrawSession({
      scenario,
      surface: () => fake.surface,
      renderFeed: feed,
      defaults: defaults ? () => defaults : undefined,
      onSettled: (result) => settled.push(result),
    }),
  )!;
  return { scenario, draw, fake, feed, renders, settled, scope };
}

describe("useControlMeasureDrawSession", () => {
  /**
   * The size-anchor handshake (ADR-0020, and how tactrace drives it): the draft carries
   * the kind's own defaults, several of which declare a *pixel* form of a dimension
   * alongside a meter one, and the pixel form wins while the gesture is live. The
   * default `"ground"` anchor then bakes it to meters at the committing resolution, so
   * an echelon glyph comes out sized for the zoom it was drawn at.
   */
  it("seeds a draw with the kind's default options, pixel size forms included", () => {
    const { draw, fake } = setup();
    draw.start("boundary");

    const draft = fake.calls.draw[0] as { options?: Record<string, unknown> };
    expect(draft.options).toMatchObject({
      echelon: "battalion",
      echelonSizePixels: 16,
    });
  });

  it("applies sticky smoothing over the kind's default options", () => {
    const { draw, fake } = setup({ options: { smooth: true } });
    draw.start("phase-line");

    const draft = fake.calls.draw[0] as { options?: Record<string, unknown> };
    expect(draft.options).toMatchObject({ smooth: true });
  });

  it("draws ground-anchored, so the pixel size bakes to meters at commit", () => {
    const { draw, fake } = setup();
    draw.start("boundary");
    expect(fake.calls.drawSizeAnchor).toEqual(["ground"]);
  });

  it("exposes the session's own point bounds while drawing", () => {
    const { draw } = setup();
    draw.start("phase-line");
    expect(draw.progress.value).toEqual({
      graphicKind: "phase-line",
      pointCount: 2,
      minControlPoints: 2,
      maxControlPoints: undefined,
      canCommit: true,
    });
  });

  it("writes nothing to the store mid-gesture", () => {
    const { draw, scenario, fake } = setup();
    draw.start("phase-line");
    fake.drawSession!.setControlPoints([
      [10, 60],
      [11, 61],
      [12, 62],
    ]);

    expect(draw.progress.value?.pointCount).toBe(3);
    expect(controlMeasureIds(scenario)).toEqual([]);
  });

  it("folds a settled session into the store exactly once and re-renders", async () => {
    const { draw, scenario, fake, renders, settled } = setup();
    draw.start("phase-line");
    fake.drawSession!.commit();
    await nextTick();
    await nextTick();

    expect(controlMeasureIds(scenario)).toEqual(["cm-1"]);
    expect(renders).toEqual(["commit"]);
    expect(settled).toEqual([
      { committed: true, graphicKind: "phase-line", featureId: "cm-1" },
    ]);
    expect(draw.progress.value).toBeNull();

    // One settled session, one undo step.
    scenario.store.undo();
    expect(controlMeasureIds(scenario)).toEqual([]);
  });

  it("selects the newly created control measure", async () => {
    const { activeFeatureId, selectedFeatureIds } = useSelectedItems();
    selectedFeatureIds.value.clear();
    selectedFeatureIds.value.add("previous-feature");
    const { draw, fake } = setup();

    draw.start("phase-line");
    fake.drawSession!.commit();
    await nextTick();
    await nextTick();

    expect(activeFeatureId.value).toBe("cm-1");
    expect([...selectedFeatureIds.value]).toEqual(["cm-1"]);
  });

  // The engine commits an ellipse only with the click that sets its size, so a dropped
  // one, which already has a size, is written without a draw.
  it("commits a dropped ellipse without an engine draw, as one undo step", async () => {
    const { draw, scenario, fake, settled } = setup();
    draw.start("ellipse", {
      controlPoints: [[10, 60]],
      options: { radiusX: 3000, radiusY: 1500 },
    });
    expect(fake.calls.draw).toEqual([]);
    expect(controlMeasureIds(scenario)).toEqual([]);

    expect(draw.commit()).toBe(true);
    await nextTick();
    await nextTick();

    const [id] = controlMeasureIds(scenario);
    expect(settled).toEqual([{ committed: true, graphicKind: "ellipse", featureId: id }]);
    const item = scenario.store.state.layerItemMap[id] as TacticalGraphicLayerItem;
    expect(item.controlPoints).toEqual([[10, 60]]);
    expect(item.options).toMatchObject({ radiusX: 3000, radiusY: 1500 });
    // The label is fixed to the ground, as it is on a drawn one.
    expect(item.options?.labelSize).toBeGreaterThan(0);
    expect(item.options?.labelSizePixels).toBeUndefined();
    expect(draw.commit()).toBe(false);

    scenario.store.undo();
    expect(controlMeasureIds(scenario)).toEqual([]);
  });

  it("treats an abort as a normal outcome that writes nothing", async () => {
    const { draw, scenario, feed, settled } = setup();
    draw.start("phase-line");
    // The settle-first guard's draw disposition, reached the way the feed reaches it.
    feed.settle("render");
    await nextTick();
    await nextTick();

    expect(controlMeasureIds(scenario)).toEqual([]);
    expect(settled).toEqual([{ committed: false, graphicKind: "phase-line" }]);
    expect(draw.progress.value).toBeNull();
  });

  it("ignores a superseded session's rejection", async () => {
    const { draw, settled, feed } = setup();
    draw.start("phase-line");
    feed.settle("arm");
    draw.start("boundary");
    await nextTick();
    await nextTick();

    expect(settled).toEqual([]);
    expect(draw.progress.value?.graphicKind).toBe("boundary");
  });

  it("does not cancel when it holds no session", () => {
    const { feed, fake } = setup();
    feed.settle("render");
    expect(fake.calls.cancel).toEqual([]);
  });

  it("rejects a draw against a missing surface without arming anything", () => {
    const scope = effectScope();
    const draw = scope.run(() =>
      useControlMeasureDrawSession({
        scenario: createScenario(),
        surface: () => null,
        onSettled: () => {},
      }),
    )!;
    draw.start("phase-line");
    expect(draw.progress.value).toBeNull();
  });

  it("writes nothing when the façade is detached mid-gesture", async () => {
    const scenario = createScenario();
    // No live façade: every authoring door rejects with `TacticalDrawAbortError`.
    const fake = createTacticalDrawSurfaceFake({ detached: true });
    const settled: { committed: boolean }[] = [];
    const scope = effectScope();
    const draw = scope.run(() =>
      useControlMeasureDrawSession({
        scenario,
        surface: () => fake.surface,
        onSettled: (result) => settled.push(result),
      }),
    )!;

    draw.start("phase-line");
    await nextTick();
    await nextTick();

    expect(controlMeasureIds(scenario)).toEqual([]);
    expect(settled).toEqual([{ committed: false, graphicKind: "phase-line" }]);
    scope.stop();
  });
});
