import { describe, expect, it } from "vitest";
import { searchControlMeasures } from "@/components/commandPalette/controlMeasureSearch";
import { searchControlMeasureKinds } from "@/modules/scenarioeditor/controlMeasurePicker";

describe("control-measure palette search", () => {
  it("returns nothing for an empty query", () => {
    expect(searchControlMeasures("  ")).toEqual([]);
  });

  it("finds a kind by name, with the name highlighted", () => {
    const [hit] = searchControlMeasures("phase line");
    expect(hit).toMatchObject({
      category: "Control measures",
      id: "phase-line",
      entity: "Maneuver Lines",
    });
    expect(hit.highlight).toContain("<b>");
  });

  it("finds kinds by their taxonomy, falling back to the plain name", () => {
    const hits = searchControlMeasures("strong point");
    const strongPoint = hits.find((h) => h.id === "strong-point");
    expect(strongPoint).toBeDefined();

    const byEntity = searchControlMeasures("Maneuver Areas");
    expect(byEntity.length).toBeGreaterThan(0);
    for (const hit of byEntity) expect(hit.highlight).not.toContain("undefined");
  });

  it("finds what the toolbar picker finds, terms in any order", () => {
    for (const query of ["arrow block", "phase-line", "battle position"]) {
      const pickerIds = searchControlMeasureKinds(query).map((o) => o.id);
      const paletteIds = searchControlMeasures(query).map((h) => h.id);
      expect(paletteIds.length).toBe(Math.min(pickerIds.length, 10));
      expect(pickerIds).toEqual(expect.arrayContaining(paletteIds));
    }
  });

  it("caps the number of hits", () => {
    expect(searchControlMeasures("line").length).toBeLessThanOrEqual(10);
  });
});
