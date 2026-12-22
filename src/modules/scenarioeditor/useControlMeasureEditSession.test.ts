/**
 * Commit-on-settle for the *edit* half, over the shared medium-fidelity fake of the
 * host-owned `TacticalDrawSurface` seam (real `TacticalDrawAbortError` included).
 *
 * The behaviour that separates edit from draw is the settle disposition: where a draw
 * aborts, an edit closes and keeps its work. Both the "settled by the feed" and the
 * "closed on its own" paths are exercised. Nothing here simulates gestures — the
 * session is driven through the same handles a pointer would drive.
 */
import { describe, expect, it } from "vitest";
import { effectScope, nextTick } from "vue";
import { useNewScenarioStore } from "@/scenariostore/newScenarioStore";
import { useGeo } from "@/scenariostore/geo";
import type { NTacticalGraphicLayerItem } from "@/types/scenarioLayerItems";
import type { TScenario } from "@/scenariostore";
import { createTacticalDrawSurfaceFake } from "@/geo/engines/maplibre/tacticalDrawSurfaceFake";
import { createTacticalGraphicRenderFeedFake } from "@/modules/maplibreview/tacticalGraphicRenderFeedFake";
import { useControlMeasureEditSession } from "@/modules/scenarioeditor/useControlMeasureEditSession";
import type { SettleReason } from "@/modules/maplibreview/useTacticalGraphicRenderFeed";
import "@/dayjs";

/** The working geometry every session in here is moved to. */
const EDITED_POINTS = [
  [20, 70],
  [21, 71],
];

function createScenario(graphicKind = "phase-line"): TScenario {
  const store = useNewScenarioStore({
    id: "scenario-1",
    type: "ORBAT-mapper",
    version: "3.4.0",
    name: "Scenario",
    startTime: "2025-01-01T00:00:00Z",
    sides: [],
    events: [],
    layerStack: [
      {
        id: "layer-1",
        kind: "overlay",
        name: "Control measures",
        items: [
          {
            id: "cm-1",
            kind: "tacticalGraphic",
            graphicKind,
            controlPoints: [
              [10, 60],
              [11, 61],
            ],
          },
          {
            // An import can carry a pixel-denominated size; nothing drawn in the app
            // can, since every draw bakes to ground on commit.
            id: "cm-screen",
            kind: "tacticalGraphic",
            graphicKind: "boundary",
            controlPoints: [
              [10, 60],
              [11, 61],
            ],
            options: { echelon: "battalion", echelonSizePixels: 16 },
          },
          {
            id: "cm-unsupported",
            kind: "tacticalGraphic",
            graphicKind: "not-a-real-kind",
            controlPoints: [[10, 60]],
          },
        ],
      },
    ],
  } as any);
  return { store, geo: useGeo(store) } as unknown as TScenario;
}

function storedControlPoints(scenario: TScenario, id = "cm-1") {
  return (scenario.store.state.layerItemMap[id] as any).controlPoints;
}

function setup({ recordShape = false, graphicKind = "phase-line" } = {}) {
  const scenario = createScenario(graphicKind);
  // The session opens on the stored geometry and is moved to `EDITED_POINTS`, which is
  // what a settled edit must fold in.
  const fake = createTacticalDrawSurfaceFake({ editControlPoints: EDITED_POINTS });
  const { feed, renders } = createTacticalGraphicRenderFeedFake();
  const settled: {
    committed: boolean;
    featureId: string;
    settleReason?: SettleReason;
  }[] = [];
  const scope = effectScope();
  const edit = scope.run(() =>
    useControlMeasureEditSession({
      scenario,
      surface: () => fake.surface,
      renderFeed: feed,
      recordShape: () => recordShape,
      onSettled: (result) => settled.push(result as any),
    }),
  )!;
  return { scenario, edit, fake, feed, renders, settled, scope };
}

describe("useControlMeasureEditSession", () => {
  /**
   * Label drag is additive, not a mode swap: reshape and transform stay in the set, so
   * turning it on never takes the handles away. It is also sticky across sessions —
   * placing several labels means editing several graphics in a row.
   */
  describe("label drag mode", () => {
    it("is off by default and leaves the library's own mode set", () => {
      const { edit, fake } = setup();
      edit.start("cm-1");
      expect(edit.labelDrag.value).toBe(false);
      expect(fake.editSession!.modes).toEqual(["reshape", "transform"]);
    });

    it("adds the mode to the open session without closing it", () => {
      const { edit, fake, settled } = setup();
      edit.start("cm-1");
      edit.setLabelDrag(true);

      expect(fake.editSession!.modes).toEqual(["reshape", "transform", "labeldrag"]);
      // Nothing settled: mode is session state, not model state.
      expect(settled).toEqual([]);
      expect(edit.featureId.value).toBe("cm-1");
    });

    it("stays on for the next session and comes back off", () => {
      const { edit, fake } = setup();
      edit.setLabelDrag(true);
      edit.start("cm-1");
      expect(fake.editSession!.modes).toEqual(["reshape", "transform", "labeldrag"]);

      edit.stop();
      edit.setLabelDrag(false);
      edit.start("cm-1");
      expect(fake.editSession!.modes).toEqual(["reshape", "transform"]);
    });
  });

  // The point of the mode: a dragged label has to survive the session.
  it("folds a moved label's placement into the store", async () => {
    const { edit, scenario, fake } = setup();
    edit.start("cm-1");
    edit.setLabelDrag(true);
    fake.editSession!.setWorkingGraphic({
      ...fake.editSession!.startMeasure,
      amplifierPlacements: { T: { offset: [12, -8] } },
    } as any);
    edit.stop();
    await nextTick();

    expect(
      (scenario.store.state.layerItemMap["cm-1"] as any).amplifierPlacements,
    ).toEqual({ T: { offset: [12, -8] } });
  });

  // An edit must never silently re-anchor a graphic: reshaping a ground-sized boundary
  // must not freeze its glyph to the zoom that happened to be showing, and reshaping a
  // screen-anchored import must not bake it just because it was touched.
  it("edits at whatever size anchor the graphic already encodes", () => {
    const { edit, fake } = setup();

    edit.start("cm-1");
    edit.stop();
    edit.start("cm-screen");

    expect(fake.calls.editSizeAnchor).toEqual(["ground", "screen"]);
  });

  it("opens a session on a control measure and refuses everything else", () => {
    const { edit, fake } = setup();

    expect(edit.start("cm-1")).toBe(true);
    expect(edit.featureId.value).toBe("cm-1");
    expect(fake.calls.edit).toHaveLength(1);

    // Unknown kinds are filtered out of the render batch, so there is nothing to edit.
    expect(edit.start("cm-unsupported")).toBe(false);
    expect(edit.start("nope")).toBe(false);
  });

  it("writes nothing to the store while the session is open", () => {
    const { edit, scenario } = setup();
    edit.start("cm-1");
    expect(storedControlPoints(scenario)).toEqual([
      [10, 60],
      [11, 61],
    ]);
  });

  it("mirrors the working points and options while a session is open", () => {
    const { edit } = setup();
    expect(edit.liveShape.value).toBeNull();
    edit.start("cm-screen");
    expect(edit.liveShape.value).toMatchObject({
      controlPoints: EDITED_POINTS,
      options: { echelon: "battalion" },
    });
    edit.stop();
    expect(edit.liveShape.value).toBeNull();
  });

  it("closes and keeps its work when the feed settles, before the feed re-renders", async () => {
    const { edit, scenario, feed, renders, settled } = setup();
    edit.start("cm-1");

    // Exactly how a time scrub or a layer-visibility toggle reaches it.
    feed.render("render");

    // Folded synchronously, inside the settle, so the batch the feed then builds
    // already carries the new geometry — and the fold did not re-enter `render()`.
    expect(storedControlPoints(scenario)).toEqual(EDITED_POINTS);
    expect(renders).toEqual(["render"]);
    await nextTick();
    expect(settled).toEqual([
      { committed: true, featureId: "cm-1", settleReason: "render" },
    ]);
  });

  it("folds exactly once and re-renders when the session closes on its own", async () => {
    const { edit, scenario, fake, renders, settled } = setup();
    edit.start("cm-1");

    fake.editSession!.close();
    await nextTick();

    expect(storedControlPoints(scenario)).toEqual(EDITED_POINTS);
    expect(renders).toEqual(["commit"]);
    expect(settled).toEqual([{ committed: true, featureId: "cm-1" }]);
    expect(edit.featureId.value).toBeNull();

    // One changed, settled session; one undo step.
    scenario.store.undo();
    expect(storedControlPoints(scenario)).toEqual([
      [10, 60],
      [11, 61],
    ]);
  });

  it("never writes back the resolved style", () => {
    const { edit, scenario, fake } = setup();
    edit.start("cm-1");
    // Resolved at edit start from the identity projection. It must not come back.
    fake.editSession!.setWorkingGraphic({
      id: "cm-1",
      kind: "phase-line",
      controlPoints: EDITED_POINTS,
      style: { color: "#ff0000" },
    } as any);
    fake.editSession!.close();

    expect((scenario.store.state.layerItemMap["cm-1"] as any).style).toBeUndefined();
  });

  it("writes nothing when the session aborts", async () => {
    const { edit, scenario, fake, settled } = setup();
    edit.start("cm-1");

    fake.editSession!.abort();
    // Two ticks: the rejection propagates through the `.then` before the `.catch`.
    await nextTick();
    await nextTick();

    expect(storedControlPoints(scenario)).toEqual([
      [10, 60],
      [11, 61],
    ]);
    expect(settled).toEqual([{ committed: false, featureId: "cm-1" }]);
    expect(edit.featureId.value).toBeNull();
  });

  it("drives the session's own history rather than scenario undo", () => {
    const { edit, fake } = setup();
    edit.start("cm-1");
    const session = fake.editSession!;
    session.setHistory({ canUndo: true });

    expect(edit.canUndo.value).toBe(true);
    expect(edit.undo()).toBe(true);
    expect(session.undoCount).toBe(1);

    edit.stop();
    // Nothing open: the caller falls back to scenario undo.
    expect(edit.undo()).toBe(false);
  });

  it("records the settled shape into state[] when geometry recording is on", () => {
    const { edit, scenario } = setup({ recordShape: true });
    edit.start("cm-1");
    edit.stop();

    const item = scenario.store.state.layerItemMap["cm-1"] as any;
    // Top-level shape untouched; the patch projects over it at the current time.
    expect(item.controlPoints).toEqual([
      [10, 60],
      [11, 61],
    ]);
    expect(item.state).toHaveLength(1);
    expect(item.state[0].patch).toEqual({ controlPoints: EDITED_POINTS });
  });
});

describe("width grips", () => {
  it("toggles live and persists across sessions without changing the graphic", () => {
    const { edit, fake, scope } = setup({ graphicKind: "main-attack" });
    edit.start("cm-1");
    expect(edit.supportsWidthGrips.value).toBe(true);
    const before = structuredClone(fake.editSession!.session.workingGraphic);
    edit.setWidthGrips(true);
    expect(fake.editSession!.session.detailHandles).toBe(true);
    expect(fake.editSession!.session.workingGraphic).toEqual(before);
    edit.stop();
    edit.start("cm-1");
    expect(fake.editSession!.session.detailHandles).toBe(true);
    edit.setWidthGrips(false);
    expect(fake.editSession!.session.detailHandles).toBe(false);
    edit.start("cm-screen");
    expect(edit.supportsWidthGrips.value).toBe(false);
    scope.stop();
  });

  it("tracks live widths and resets both sides while preserving other options", () => {
    const { edit, fake, scenario, scope } = setup({ graphicKind: "main-attack" });
    edit.start("cm-1");
    expect(edit.canResetVertexWidths.value).toBe(false);
    const session = fake.editSession!.session;
    session.setOptions({
      vertexLeftWidthRatios: [0.4, 0.5],
      vertexRightWidthRatios: [0.3, 0.6],
      smooth: true,
    });
    expect(edit.canResetVertexWidths.value).toBe(true);
    edit.resetVertexWidths();
    expect(edit.canResetVertexWidths.value).toBe(false);
    expect(session.workingGraphic.options).toEqual({ smooth: true });
    edit.stop();
    expect(
      (scenario.store.state.layerItemMap["cm-1"] as NTacticalGraphicLayerItem).options,
    ).toEqual({
      smooth: true,
    });
    expect(edit.supportsWidthGrips.value).toBe(false);
    scope.stop();
  });
  it("leaves a corridor's anchor points alone: they are not widths", () => {
    const { edit, fake, scope } = setup({ graphicKind: "air-corridor" });
    edit.start("cm-1");
    expect(edit.supportsWidthGrips.value).toBe(false);
    const session = fake.editSession!.session;
    session.setOptions({ anchorPoints: [null, { kind: "ccp" }] });
    expect(edit.canResetVertexWidths.value).toBe(false);
    edit.resetVertexWidths();
    expect(session.workingGraphic.options).toMatchObject({
      anchorPoints: [null, { kind: "ccp" }],
    });
    scope.stop();
  });
});

describe("reverse direction", () => {
  it("runs a directed graphic the other way as one change, kept on settle", () => {
    const { edit, fake, scenario, scope } = setup({ graphicKind: "phase-line" });
    edit.start("cm-1");
    expect(edit.canReverse.value).toBe(true);
    const session = fake.editSession!.session;
    const before = [...session.controlPoints];
    let changes = 0;
    session.onChange(() => (changes += 1));
    edit.reverse();
    expect(changes).toBe(1);
    expect(session.controlPoints).toEqual([...before].reverse());
    edit.stop();
    expect(storedControlPoints(scenario)).toEqual(session.workingGraphic.controlPoints);
    expect(edit.canReverse.value).toBe(false);
    scope.stop();
  });

  it("keeps a corridor's moved segment labels on their segments", () => {
    const { edit, fake, scenario, scope } = setup({ graphicKind: "air-corridor" });
    edit.start("cm-1");
    const session = fake.editSession!.session;
    session.updateGraphic((graphic) => ({
      ...graphic,
      controlPoints: [
        [10, 60],
        [11, 60],
        [12, 60],
      ],
      amplifierPlacements: { "segment:0": [10.5, 60.1], T: [10, 61] },
    }));
    edit.reverse();
    const moved = { "segment:1": [10.5, 60.1], T: [10, 61] };
    expect(session.workingGraphic.amplifierPlacements).toEqual(moved);
    edit.stop();
    expect(
      (scenario.store.state.layerItemMap["cm-1"] as NTacticalGraphicLayerItem)
        .amplifierPlacements,
    ).toEqual(moved);
    scope.stop();
  });

  it("is not offered for a kind without a direction", () => {
    const { edit, scope } = setup({ graphicKind: "battle-position" });
    edit.start("cm-1");
    expect(edit.canReverse.value).toBe(false);
    scope.stop();
  });
});

describe("selected flows", () => {
  it("follows the engine's part selection, wherever it comes from", () => {
    const { edit, fake, scope } = setup({ graphicKind: "flow-arrow" });
    edit.start("cm-1");
    expect(edit.selectedPart.value).toBe(0);
    expect(edit.selectedParts.value).toEqual([0]);

    edit.selectPart(2, { extend: true });
    expect(edit.selectedPart.value).toBe(2);
    expect(edit.selectedParts.value).toEqual([0, 2]);

    // A Shift-click on the map reaches the session without going through the panel.
    fake.editSession!.session.selectPart(1, { extend: true });
    expect(edit.selectedParts.value).toEqual([0, 1, 2]);

    edit.selectParts([0, 1], 0);
    expect(edit.selectedPart.value).toBe(0);
    expect(edit.selectedParts.value).toEqual([0, 1]);
    scope.stop();
  });

  // Every panel write settles the edit and reopens it, so a selection that only lived
  // in the session would fall back to one flow after the first change.
  it("keeps the whole selection, and its primary, across a reopen", () => {
    const { edit, fake, scope } = setup({ graphicKind: "flow-arrow" });
    edit.start("cm-1");
    edit.selectParts([0, 1, 2], 1);

    edit.stop();
    edit.start("cm-1");

    expect(fake.editSession!.session.selectedParts).toEqual([0, 1, 2]);
    expect(fake.editSession!.session.selectedPart).toBe(1);
    expect(edit.selectedParts.value).toEqual([0, 1, 2]);
    expect(edit.selectedPart.value).toBe(1);
    scope.stop();
  });

  // Flows are indices, so once their number changes the remembered ones may be others.
  it("keeps only the primary when the flow count changed before a reopen", () => {
    const { edit, fake, scenario, scope } = setup({ graphicKind: "flow-arrow" });
    edit.start("cm-1");
    fake.editSession!.session.setOptions({
      flows: [{ count: 1 }, { count: 1 }, { count: 0 }],
    });
    edit.selectParts([0, 1, 2], 1);
    edit.stop();

    scenario.geo.updateTacticalGraphic("cm-1", {
      options: { flows: [{ count: 1 }, { count: 1 }] },
    });
    edit.start("cm-1");

    expect(edit.selectedPart.value).toBe(1);
    expect(edit.selectedParts.value).toEqual([1]);
    scope.stop();
  });

  it("has no selected flow while a point symbol is edited after an arrow", () => {
    const { edit, scenario, scope } = setup({ graphicKind: "flow-arrow" });
    edit.start("cm-1");
    expect(edit.selectedPart.value).toBe(0);

    scenario.geo.addFeature(
      {
        id: "symbol-1",
        kind: "pointSymbol",
        sidc: "10031000001211000000",
        location: [10, 60],
      } as never,
      "layer-1",
      { allowSpecializationMismatch: true },
    );
    edit.start("symbol-1");

    expect(edit.featureId.value).toBe("symbol-1");
    expect(edit.selectedPart.value).toBeUndefined();
    expect(edit.selectedParts.value).toEqual([]);
    scope.stop();
  });

  it("forgets the selection on another graphic", () => {
    const { edit, scope } = setup({ graphicKind: "flow-arrow" });
    edit.start("cm-1");
    edit.selectParts([0, 1], 1);

    edit.start("cm-screen");
    expect(edit.selectedPart.value).toBeUndefined();
    expect(edit.selectedParts.value).toEqual([]);

    edit.start("cm-1");
    expect(edit.selectedPart.value).toBe(0);
    expect(edit.selectedParts.value).toEqual([0]);
    scope.stop();
  });
});
