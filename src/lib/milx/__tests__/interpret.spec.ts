// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { Polygon } from "geojson";
import { haversineDistance, project, renderControlMeasure } from "@orbat-mapper/control-measures";
import {
  groundSizedOptions,
  interpretMilX,
  parseMilX,
  type MilXControlMeasure,
  type MilXSymbol,
} from "../index";
import { readRtf } from "../genericGraphics";
import { graphic, milx } from "./milxXml";
import gallery from "./fixtures/map-army-tactical-graphics.milxly?raw";

const interpret = (graphics: string) => interpretMilX(parseMilX(milx(graphics)));
const only = (graphics: string) => {
  const items = interpret(graphics).layers[0]!.items;
  expect(items).toHaveLength(1);
  return items[0]!;
};

describe("map.army tactical graphics gallery", () => {
  const result = interpretMilX(parseMilX(gallery));
  const items = result.layers.flatMap((layer) => layer.items);
  const named = (prefix: string) => items.find((item) => item.name.startsWith(prefix));
  const measure = (prefix: string) => named(prefix) as MilXControlMeasure;

  it("interprets what has an equivalent and returns the rest as sources", () => {
    expect(items.filter((item) => item.type === "control-measure")).toHaveLength(88);
    expect(items.filter((item) => item.type === "symbol")).toHaveLength(17);
    expect(result.unsupported).toHaveLength(16);
    expect(result.unsupported[0]!.name).toMatch(/^081 Minefields/);
    expect(result.skipped).toEqual([]);
    expect(result.omittedLayers).toEqual([]);
    expect(result.layers.map((layer) => layer.index)).toEqual(result.layers.map((_, i) => i));
  });

  it("maps symbol codes to control measure kinds and options", () => {
    expect(measure("001 Block").kind).toBe("block-mission-task");
    expect(measure("040 Boundaries")).toMatchObject({
      kind: "boundary",
      options: { echelon: "region" },
    });
    expect(measure("052 Boundaries").options).toMatchObject({ echelon: "team" });
    expect(measure("055 Forward Line").kind).toBe("flot");
    expect(measure("112 Bridge").kind).toBe("bridge-or-gap");
    expect(measure("079 Minefields").options).toMatchObject({ mineType: "antitank" });
    expect(named("081 Minefields")).toBeUndefined();
    expect(named("120 Polysector")).toBeUndefined();
    // An MSS corridor's Width (meters) becomes the air corridor's true width.
    expect(measure("105 Air Corridor").options).toMatchObject({ width: 5040.00020027161 });
    // Point graphics without a kind stay symbols.
    const checkPoint = named("030 Check Point") as MilXSymbol;
    expect(checkPoint.type).toBe("symbol");
    expect(checkPoint.sidc).toMatch(/^\d{4}25\d{4}130300/);
  });

  it("turns 2525C three-point forms into 2525E anchors", () => {
    const { controlPoints: screen } = measure("021 Screen");
    const vertex = [-35.0275, 34.5826];
    expect(screen).toHaveLength(4);
    // The arrow tips are the MSS tips; the opening sits around the vertex.
    expect(screen[0]![0]).toBeCloseTo(-34.9725, 4);
    expect(screen[3]![1]).toBeCloseTo(34.5374, 4);
    expect(Math.hypot(screen[1]![0]! - vertex[0]!, screen[1]![1]! - vertex[1]!)).toBeLessThan(0.02);
    const { controlPoints: seize } = measure("024 Seize");
    expect(seize).toHaveLength(4);
    expect(seize[3]![0]).toBeCloseTo(-34.1625, 4);
  });
});

describe("symbols and modifiers", () => {
  it("reads a unit's code, amplifiers, fill color and direction", () => {
    const unit = only(
      graphic(
        '<Symbol ID="SFGPUCI----D---"><Attribute ID="T">1-66</Attribute><Attribute ID="F">RD</Attribute><Attribute ID="XO">$000080FF</Attribute><Attribute ID="Q">45</Attribute></Symbol>',
        [[10, 60]],
        "1st Platoon",
      ),
    ) as MilXSymbol;
    expect(unit).toEqual({
      type: "symbol",
      name: "1st Platoon",
      letterSidc: "SFGPUCI----D---",
      sidc: expect.stringMatching(/^\d{3}3100014\d{10}$/),
      position: [10, 60],
      textAmplifiers: { T: "1-66", F: "(±)" },
      fillColor: "#ff8000",
      direction: 45,
    });
  });

  it("keeps a doctrinal measure's identity, status and text, without a style", () => {
    const points = [
      [10, 60],
      [11, 60],
    ];
    const line = only(
      graphic('<Symbol ID="GHGAGLP--------"><Attribute ID="T">BLUE</Attribute></Symbol>', points),
    );
    expect(line).toMatchObject({
      type: "control-measure",
      standardIdentity: "6",
      status: "planned",
      textAmplifiers: { T: "BLUE" },
    });
    expect(line).not.toHaveProperty("style");
  });

  it("reports unusable points and layers it cannot place", () => {
    const points = [
      [10, 95],
      [11, 60],
    ];
    const bad = interpret(graphic('<Symbol ID="GFGPGLP--------"/>', points, "Off the map"));
    expect(bad.layers[0]!.items).toEqual([]);
    expect(bad.skipped.map((source) => source.name)).toEqual(["Off the map"]);
    const utm = interpretMilX(
      parseMilX(milx("", "Grid").replace("<CoordSystemType>WGS84", "<CoordSystemType>UTM")),
    );
    expect(utm.layers).toEqual([]);
    expect(utm.omittedLayers.map((layer) => layer.name)).toEqual(["Grid"]);
  });
});

describe("free-format graphics", () => {
  const style = (line: string, fill = "") =>
    `<Attribute ID="XM"><Line Color="${line}"/>${fill}<Text Color="clBlack"/></Attribute>`;
  const measure = (symbol: string, points: number[][], radius?: number) =>
    only(graphic(symbol, points, "Shape", radius)) as MilXControlMeasure;
  const triangle = [
    [10, 60],
    [11, 60],
    [11, 61],
  ];

  it("reads polylines, polygons and Bézier shapes with their colors and the T amplifier", () => {
    const line = measure(
      `<Symbol ID="GF9PLP---------">${style("$0000C0FF")}<Attribute ID="T">Route A</Attribute></Symbol>`,
      triangle,
    );
    expect(line).toMatchObject({
      kind: "line",
      style: { strokeColor: "#ffc000" },
      options: { smooth: false },
      textAmplifiers: { T: "Route A" },
    });
    // Free-format codes carry no identity or status of their own.
    expect(line).not.toHaveProperty("standardIdentity");
    expect(line).not.toHaveProperty("status");
    const area = measure(
      `<Symbol ID="GF9PAP---------">${style("clRed", '<Fill Color="clRed" StyleEx="bsSolidGS" Transparency="75"/>')}</Symbol>`,
      [...triangle, triangle[0]!],
    );
    // The repeated closing vertex is dropped; 25% opacity is alpha 0x40.
    expect(area).toMatchObject({
      kind: "polygon",
      controlPoints: triangle,
      style: { strokeColor: "#ff0000", fillColor: "#ff000040" },
      options: { filled: true },
    });
    expect(
      measure(
        `<Symbol ID="GF9PAP---------">${style("clBlue", '<Fill StyleEx="bsClearGS"/>')}</Symbol>`,
        triangle,
      ),
    ).toMatchObject({ style: { fillColor: "#0000ff" }, options: { filled: false } });

    const points = [
      [10, 60],
      [10.3, 60.5],
      [10.7, 60.5],
      [11, 60],
    ];
    const bezier = { smooth: true, smoothMode: "bezier" };
    expect(measure(`<Symbol ID="GF9PLB---------"/>`, points)).toMatchObject({
      kind: "line",
      style: { strokeColor: "#000000" },
      options: bezier,
    });
    expect(measure(`<Symbol ID="GF9PAB---------"/>`, points)).toMatchObject({
      kind: "polygon",
      options: bezier,
    });
  });

  it.each([
    ["clRed", "#ff0000"],
    ["clLtGray", "#c0c0c0"],
    ["clMoneyGreen", "#c0dcc0"],
    ["$00C07000", "#0070c0"],
    // System colors have no fixed RGB, so the line falls back to black.
    ["clWindowText", "#000000"],
    ["$FF000008", "#000000"],
  ])("reads the Delphi color %s as %s", (color, strokeColor) => {
    expect(
      measure(`<Symbol ID="GF9PLP---------">${style(color)}</Symbol>`, triangle).style,
    ).toMatchObject({ strokeColor });
  });

  describe("line and fill styles", () => {
    const area = (xm: string, more = "") =>
      measure(
        `<Symbol ID="GF9PAP---------"><Attribute ID="XM">${xm}</Attribute>${more}</Symbol>`,
        triangle,
      );
    const green = '<Fill Color="$0000FE00" StyleEx="bsSolidGS" Transparency="0"/>';

    it.each([
      ["bsFDiagonalGS", "hatch"],
      ["bsBDiagonalGS", "reverse-hatch"],
      ["bsDiagCrossGS", "cross-hatch"],
      ["bsHorizontalGS", "horizontal"],
      ["bsVerticalGS", "vertical"],
    ])("fills %s with the %s pattern", (style, fillPattern) => {
      expect(
        area(`<Line Color="clRed"/><Fill Color="$0000FE00" StyleEx="${style}" Transparency="0"/>`),
      ).toMatchObject({ style: { fillPattern, fillColor: "#00fe00" }, options: { filled: true } });
    });

    it("gives a solid fill no pattern, and leaves an unknown style unfilled", () => {
      expect(area(`<Line Color="clRed"/>${green}`).style).not.toHaveProperty("fillPattern");
      const unknown = area('<Line Color="clRed"/><Fill Color="clRed" StyleEx="bsFutureGS"/>');
      expect(unknown).toMatchObject({ options: { filled: false } });
      expect(unknown.style).not.toHaveProperty("fillPattern");
    });

    it("draws no outline where MSS has none, on every filled shape", () => {
      expect(area(`<Line Style="psClear"/>${green}`).style).toMatchObject({
        strokeColor: "#00fe0000",
        fillColor: "#00fe00",
      });
      // The line's own color is kept, to show again as its opacity is raised.
      expect(area(`<Line Color="clRed" Style="psClear"/>${green}`).style).toMatchObject({
        strokeColor: "#ff000000",
      });
      const circle = measure(
        `<Symbol ID="GF9PAC---------"><Attribute ID="XM"><Line Style="psClear"/>${green}</Attribute></Symbol>`,
        [[10, 60]],
        5000,
      );
      expect(circle.style).toMatchObject({ strokeColor: "#00fe0000" });
    });

    it("keeps the outline of a shape that would vanish or lose its label without it", () => {
      // The label takes its color from the stroke.
      expect(
        area(`<Line Style="psClear"/>${green}`, '<Attribute ID="T">AO BLUE</Attribute>'),
      ).toMatchObject({ style: { strokeColor: "#00fe00" }, textAmplifiers: { T: "AO BLUE" } });
      expect(
        area(
          '<Line Style="psClear"/><Fill Color="$0000FE00" StyleEx="bsSolidGS" Transparency="100"/>',
        ).style,
      ).toMatchObject({ strokeColor: "#00fe00" });
      expect(area('<Line Style="psClear"/><Fill StyleEx="bsClearGS"/>').style).toMatchObject({
        strokeColor: "#000000",
      });
      expect(
        measure(
          `<Symbol ID="GF9PLP---------"><Attribute ID="XM"><Line Color="clRed" Style="psClear"/></Attribute></Symbol>`,
          triangle,
        ).style,
      ).toMatchObject({ strokeColor: "#ff0000" });
    });
  });

  it("turns an MSS rectangle's center and half axes into three corners", () => {
    const rectangle = measure(
      `<Symbol ID="GF9PAR---------"><Attribute ID="XM"><Line Color="clRed"/><Fill Color="clRed"/></Attribute></Symbol>`,
      [
        [10, 60],
        [10.2, 60],
        [10, 59.9],
      ],
    );
    // A fill color alone fills at MSS's default 50% transparency.
    expect(rectangle).toMatchObject({
      kind: "rectangle",
      style: { fillColor: "#ff000080" },
      options: { filled: true },
    });
    const [first, second, third] = rectangle.controlPoints;
    expect(first![0]).toBeCloseTo(9.8);
    expect(second![0]).toBeCloseTo(10.2);
    expect(second![1]).toBeCloseTo(first![1]!);
    expect(third![0]).toBeCloseTo(10.2);
    // The second half axis points south, so the far edge runs north of center.
    expect(first![1]).toBeGreaterThan(60);
    expect(third![1]).toBeLessThan(60);
    expect(first![1]! + third![1]!).toBeCloseTo(120, 2);
  });

  it("places a circle's radius point the MSS radius away from its center", () => {
    const circle = measure(`<Symbol ID="GF9PAC---------"/>`, [[10, 60]], 5000);
    expect(circle.kind).toBe("circle");
    expect(circle.controlPoints).toHaveLength(2);
    expect(haversineDistance(circle.controlPoints[0]!, circle.controlPoints[1]!)).toBeCloseTo(5000);
    expect(interpret(graphic(`<Symbol ID="GF9PAC---------"/>`, [[10, 60]])).skipped).toHaveLength(
      1,
    );
  });

  it("reads a text label from its RTF with the text color", () => {
    const text = measure(
      `<Symbol ID="GF9PT----------"><Attribute ID="XM"><Line Color="clRed"/><Text Color="$00785800"/></Attribute><Attribute ID="XN">{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0\\fnil Arial;}}\n{\\*\\generator Msftedit 5.41.21.2510;}\\viewkind4\\uc1\\pard\\qr\\f0\\fs20 Objective\\par Gr\\'fcn\\fs16\\par\n}</Attribute></Symbol>`,
      [[10, 60]],
    );
    expect(text).toMatchObject({
      kind: "text",
      style: { strokeColor: "#005878" },
      options: { text: "Objective\nGrün", textAlign: "right" },
      textAmplifiers: {},
    });
  });

  it("turns an MSS ellipse's center and half axes into radii and a rotation", () => {
    // The half axes are perpendicular on the ground; the first runs east-south-east.
    const points = [
      [10, 60],
      [10.01, 59.997],
      [9.997, 59.9975],
    ];
    const symbol = `<Symbol ID="GF9AAE---------"/>`;
    const { kind, controlPoints, options } = measure(symbol, points);
    expect(kind).toBe("ellipse");
    expect(controlPoints).toEqual([points[0]]);
    // The drawn outline passes through the ends of both axes.
    const outline = renderControlMeasure({ id: "ellipse", kind, controlPoints, options })
      .features[0]!.geometry as Polygon;
    for (const end of points.slice(1))
      expect(
        Math.min(...outline.coordinates[0]!.map((point) => haversineDistance(point, end))),
      ).toBeLessThan(40);
    const { radiusX, radiusY, rotation } = options as Record<string, number>;
    expect(radiusX).toBeCloseTo(haversineDistance(points[0]!, points[1]!), 0);
    expect(radiusY).toBeCloseTo(haversineDistance(points[0]!, points[2]!), 0);
    expect(rotation).toBeGreaterThan(320);
    expect(rotation).toBeLessThan(330);

    // Without both axes it has no size.
    expect(interpret(graphic(symbol, points.slice(0, 1))).skipped).toHaveLength(1);
  });

  it("reports free-format graphics without a counterpart", () => {
    const result = interpret(graphic(`<Symbol ID="GF9PP----------"/>`, [[10, 60]], "Pin"));
    expect(result.unsupported.map((source) => source.name)).toEqual(["Pin"]);
  });
});

describe("readRtf", () => {
  it("reads plain text, Unicode escapes and alignment, skipping destinations", () => {
    expect(readRtf("{\\rtf1{\\fonttbl{\\f0 Tahoma;}}\\pard\\qc A\\u8364?B \\{x\\}\\par}")).toEqual({
      text: "A€B {x}",
      textAlign: "center",
    });
    expect(readRtf("  plain  ")).toEqual({ text: "plain" });
  });
});

describe("groundSizedOptions", () => {
  const fortified = (controlPoints: number[][]) => ({
    kind: "fortified-line" as const,
    controlPoints,
    options: { toothSizePixels: 10, labelSizePixels: 12 },
  });
  const long = [
    [11, 60],
    [12, 61],
  ];

  it("turns decoration pixels into meters, leaving labels on screen", () => {
    expect(groundSizedOptions(fortified(long), 100)).toEqual({
      toothSize: 1000,
      labelSizePixels: 12,
    });
    // Without a scale the engine's default meters apply.
    expect(groundSizedOptions(fortified(long))).toEqual({ labelSizePixels: 12 });
  });

  it("caps decorations at a tenth of the extent, across the antimeridian too", () => {
    const tenth = (width: number) => (project(width, 0)[0]! - project(0, 0)[0]!) / 10;
    const sized = (points: number[][]) =>
      (groundSizedOptions(fortified(points), 1e6) as { toothSize: number }).toothSize;
    const short = [
      [20, 0],
      [20.01, 0],
    ];
    expect(sized(short)).toBeCloseTo(tenth(0.01), 0);
    const crossing = [
      [179.99, 0],
      [-179.99, 0],
    ];
    expect(sized(crossing)).toBeCloseTo(tenth(0.02), 0);
  });
});
