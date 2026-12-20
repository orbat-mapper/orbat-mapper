// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import type { Position } from "geojson";
import { getControlMeasureDimensions } from "@orbat-mapper/control-measures";
import type { ControlMeasureKind } from "@orbat-mapper/control-measures";
import type { TacticalGraphicOptions } from "@/types/scenarioLayerItems";
import ControlMeasureDimensionFields from "@/modules/scenarioeditor/ControlMeasureDimensionFields.vue";

type Edit = { controlPoints: Position[]; options: TacticalGraphicOptions };

const RINGS: Position[] = [
  [10, 60],
  [10, 60.09],
];
const ROUTE: Position[] = [
  [10, 60],
  [10.2, 60],
  [10.2, 60.1],
];

function fields(
  graphicKind: ControlMeasureKind,
  controlPoints: Position[],
  options: TacticalGraphicOptions = {},
) {
  return mount(ControlMeasureDimensionFields, {
    props: { graphicKind, controlPoints, options },
    attachTo: document.body,
  });
}

const input = (wrapper: ReturnType<typeof fields>, label: string) =>
  wrapper.get<HTMLInputElement>(`input[aria-label="${label}"]`);

function dimension(kind: ControlMeasureKind, edit: Edit, key: string) {
  return getControlMeasureDimensions({ kind, ...edit }).find((d) => d.key === key)!.value;
}

describe("ControlMeasureDimensionFields", () => {
  it("shows a distance in the graphic's unit and an azimuth in degrees", async () => {
    const wrapper = fields("range-rings", RINGS);
    expect(input(wrapper, "Radius in km").element.value).toBe("10.027");
    expect(input(wrapper, "Bearing in °").element.value).toBe("0");

    await wrapper.setProps({ options: { unit: "nm" } });
    expect(input(wrapper, "Radius in nm").element.value).toBe("5.414");
  });

  it("moves the control points to the typed value, keeping the options", async () => {
    const options = { unit: "km", bands: "alternate" };
    const wrapper = fields("range-rings", RINGS, options);

    await input(wrapper, "Radius in km").setValue("5");
    await input(wrapper, "Radius in km").trigger("blur");

    const [edit] = wrapper.emitted<[Edit]>("edit")!.at(-1)!;
    expect(edit.options).toEqual(options);
    expect(dimension("range-rings", edit, "radius")).toBeCloseTo(5000, 3);
    expect(dimension("range-rings", edit, "bearing")).toBeCloseTo(0, 6);
  });

  it("emits nothing for a value the graphic cannot take, and shows the current one again", async () => {
    const wrapper = fields("range-rings", RINGS);

    await input(wrapper, "Radius in km").setValue("0");
    await input(wrapper, "Radius in km").trigger("blur");

    expect(wrapper.emitted("edit")).toBeUndefined();
    expect(input(wrapper, "Radius in km").element.value).toBe("10.027");
  });

  it("shows a read-only dimension without letting it be typed", () => {
    const wrapper = fields("range", ROUTE);
    expect(input(wrapper, "Leg 2 bearing in °").element.readOnly).toBe(false);
    expect(input(wrapper, "Total in km").element.readOnly).toBe(true);
    expect(input(wrapper, "Total in km").element.value).toBe("22.301");
  });

  it("renders nothing for a kind without dimensions", () => {
    const wrapper = fields("circle", RINGS);
    expect(wrapper.find("input").exists()).toBe(false);
  });
});
