// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import ControlMeasureDoctrinalParameters from "@/modules/scenarioeditor/ControlMeasureDoctrinalParameters.vue";
import {
  doctrinalControlMeasureParams,
  parameterLengthUnit,
} from "@/modules/scenarioeditor/controlMeasureStyleOptions";

const keys = (options: Parameters<typeof doctrinalControlMeasureParams>[2]) =>
  doctrinalControlMeasureParams("air-corridor", {}, options).map(({ key }) => key);

function mountCorridor(options: Record<string, unknown>) {
  return mount(ControlMeasureDoctrinalParameters, {
    props: { graphicKind: "air-corridor", options, includeContent: true },
  });
}

function input(wrapper: ReturnType<typeof mountCorridor>, key: string) {
  return wrapper.get<HTMLInputElement>(`#cm-doctrinal-${key}`);
}

async function type(
  wrapper: ReturnType<typeof mountCorridor>,
  key: string,
  value: string,
) {
  input(wrapper, key).element.value = value;
  await input(wrapper, key).trigger("change");
}

describe("content parameters", () => {
  it("are offered only where they are asked for, and never as free text", () => {
    expect(keys({})).not.toContain("widthUnit");
    expect(keys({ includeContent: true })).toEqual(
      expect.arrayContaining(["width", "widthUnit", "showInfoBox"]),
    );
    // The information box switch leads the list.
    expect(keys({ includeContent: true })[0]).toBe("showInfoBox");
    expect(
      doctrinalControlMeasureParams(
        "text",
        {},
        { includeText: true, includeContent: true },
      ),
    ).toEqual([]);
  });
});

describe("lengths shown in a chosen unit", () => {
  it("follows the option that picks the unit, for meter-valued numbers only", () => {
    const [width] = doctrinalControlMeasureParams("air-corridor", {});
    expect(parameterLengthUnit(width!, { widthUnit: "ft" })).toBe("ft");
    expect(parameterLengthUnit(width!, {})).toBeUndefined();
  });

  it("shows stored meters in the information box's units", () => {
    const wrapper = mountCorridor({ width: 914.4, minAltitude: 30.48 });
    expect(input(wrapper, "width").element.value).toBe("3000");
    expect(input(wrapper, "minAltitude").element.value).toBe("100");
    expect(wrapper.text()).toContain("Width (ft)");
  });

  it("stores typed lengths in meters, keeps the width when emptied and unsets an altitude", async () => {
    const wrapper = mountCorridor({ width: 914.4, minAltitude: 30.48, widthUnit: "m" });
    await type(wrapper, "width", "500");
    await type(wrapper, "width", "");
    await type(wrapper, "minAltitude", "");
    const updates = wrapper.emitted("update")!.map(([options]) => options);
    expect(updates).toEqual([
      { width: 500, minAltitude: 30.48, widthUnit: "m" },
      { width: 914.4, minAltitude: undefined, widthUnit: "m" },
    ]);
  });
});
