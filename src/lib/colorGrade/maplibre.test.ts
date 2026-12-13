import { describe, expect, it, vi } from "vitest";
import type { Map as MlMap } from "maplibre-gl";
import { attachColorGrade } from "./maplibre";
import { NEUTRAL_COLOR_GRADE } from "./grade";

/** Just enough of a MapLibre map to see which layers the grade adds. */
function fakeMap(ids: string[] = ["basemap", "symbols"]) {
  const order = [...ids];
  const listeners = new Map<string, () => void>();
  const map = {
    style: {},
    getLayersOrder: vi.fn<() => string[]>(() => [...order]),
    getLayer: (id: string) => (order.includes(id) ? { id } : undefined),
    addLayer: vi.fn<(layer: { id: string }, before?: string) => void>((layer, before) => {
      order.splice(before ? order.indexOf(before) : order.length, 0, layer.id);
    }),
    moveLayer: vi.fn<() => void>(),
    removeLayer: vi.fn<(id: string) => void>((id) => {
      order.splice(order.indexOf(id), 1);
    }),
    on: (type: string, listener: () => void) => listeners.set(type, listener),
    off: (type: string) => listeners.delete(type),
    triggerRepaint: vi.fn<() => void>(),
    getPixelRatio: () => 1,
  };
  const restyle = () => listeners.get("styledata")?.();
  return { map, order, restyle, asMap: map as unknown as MlMap };
}

const DIM = { ...NEUTRAL_COLOR_GRADE, brightness: -0.4 };

describe("attachColorGrade", () => {
  it("adds no layer while there is no grade to draw", () => {
    const { map, order, restyle, asMap } = fakeMap();
    const grade = attachColorGrade(asMap, { placement: () => "symbols" });

    grade.setGrade(NEUTRAL_COLOR_GRADE);
    restyle();

    expect(map.addLayer).not.toHaveBeenCalled();
    expect(order).toEqual(["basemap", "symbols"]);
  });

  it("does not look through the style on a style change while there is no grade", () => {
    const { map, restyle, asMap } = fakeMap();
    attachColorGrade(asMap, { placement: () => "symbols" });
    map.getLayersOrder.mockClear();

    restyle();

    expect(map.getLayersOrder).not.toHaveBeenCalled();
  });

  it("adds the layer where placement says once a grade is picked", () => {
    const { order, asMap } = fakeMap();
    const grade = attachColorGrade(asMap, { placement: () => "symbols" });

    grade.setGrade(DIM);

    expect(order).toEqual(["basemap", "color-grade", "symbols"]);
  });

  it("takes the layer off again when the grade is reset", () => {
    const { order, asMap } = fakeMap();
    const grade = attachColorGrade(asMap, { placement: () => "symbols" });
    grade.setGrade(DIM);

    grade.setGrade(null);

    expect(order).toEqual(["basemap", "symbols"]);
  });

  it("puts the layer back after a style swap drops it", () => {
    const { order, restyle, asMap } = fakeMap();
    const grade = attachColorGrade(asMap, { placement: () => "symbols" });
    grade.setGrade(DIM);
    order.splice(order.indexOf("color-grade"), 1);

    restyle();

    expect(order).toEqual(["basemap", "color-grade", "symbols"]);
  });
});
