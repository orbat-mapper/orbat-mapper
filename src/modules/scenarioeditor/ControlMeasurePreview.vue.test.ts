// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { CONTROL_MEASURE_METADATA } from "@orbat-mapper/control-measures";
import ControlMeasurePreview from "@/modules/scenarioeditor/ControlMeasurePreview.vue";

function amplifierPlaceholders(kind: "no-fire-area-irregular" | "boundary") {
  return Object.fromEntries(
    (CONTROL_MEASURE_METADATA[kind]?.textAmplifiers ?? []).map(({ key }) => [
      key,
      `<${key}>`,
    ]),
  );
}

describe("ControlMeasurePreview", () => {
  const bandPaths = (kind: "range-rings" | "range-sector") =>
    mount(ControlMeasurePreview, { props: { kind } })
      .findAll("path")
      .filter((path) => path.attributes("fill") === "currentColor");

  it.each(["range-rings", "range-sector"] as const)(
    "paints %s bands translucent and without an outline",
    (kind) => {
      const bands = bandPaths(kind);
      expect(bands.length).toBeGreaterThan(0);
      for (const band of bands) {
        expect(Number(band.attributes("fill-opacity"))).toBeLessThan(1);
        expect(band.attributes("stroke")).toBe("none");
      }
    },
  );

  it("cuts the hole out of each Range Rings band past the first", () => {
    const rules = bandPaths("range-rings").map((band) => band.attributes("fill-rule"));
    expect(rules[0]).toBeUndefined();
    expect(rules.slice(1).every((rule) => rule === "evenodd")).toBe(true);
  });

  it("sets a label beside a line end off the line, as the map does", () => {
    // Light Line's "LL" sits on the line's tip, offset in its own frame.
    const label = mount(ControlMeasurePreview, { props: { kind: "light-line" } })
      .findAll("g")
      .find((group) => group.find("text").exists());

    expect(label?.attributes("transform")).toMatch(/translate\(/);
  });

  it("keeps amplifier labels readable over a patterned area", () => {
    const wrapper = mount(ControlMeasurePreview, {
      props: {
        kind: "no-fire-area-irregular",
        textAmplifiers: amplifierPlaceholders("no-fire-area-irregular"),
        width: 232,
        height: 116,
        pad: 14,
        strokeWidth: 1,
        nonScalingStroke: true,
      },
    });

    const labels = wrapper.findAll("text");
    expect(labels.map((text) => text.text())).toContain("NFA");
    expect(wrapper.findAll("g rect")).toHaveLength(5);
    expect(
      wrapper
        .findAll("g rect")
        .every((rect) => rect.attributes("fill") === "var(--background)"),
    ).toBe(true);
    const geometryPaths = wrapper
      .findAll("path[d]")
      .filter((path) => !path.element.closest("defs"));
    expect(
      geometryPaths.every(
        (path) => path.attributes("vector-effect") === "non-scaling-stroke",
      ),
    ).toBe(true);
  });

  it("caps ground-sized labels in the wide amplifier preview", () => {
    const wrapper = mount(ControlMeasurePreview, {
      props: {
        kind: "boundary",
        textAmplifiers: amplifierPlaceholders("boundary"),
        width: 232,
        height: 116,
        pad: 14,
        fallbackFontSize: 10,
        maxFontSize: 16,
      },
    });

    const fontSizes = wrapper
      .findAll("text")
      .map((text) => Number(text.attributes("font-size")));
    expect(Math.max(...fontSizes)).toBe(16);
  });
});
